import {NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
import {meetingService,runMeetingJob} from "@/lib/server/meeting-worker";
import {isMeetingLanguage,validRecordingBatch,splitMeetingText,MAX_MEETING_TEXT} from "@/lib/meeting-studio.mjs";
export const maxDuration=60;
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return NextResponse.json({error:"Request not permitted."},{status:403});
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Please sign in."},{status:401});
 let body;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=body.meetingId;if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Select a valid meeting."},{status:400});
 const access=await db.rpc("club_meeting_document_allowed",{p_meeting:id});if(access.error||access.data!==true)return NextResponse.json({error:"Verified meeting officer access required."},{status:403});
 // Resume only previously authorised jobs belonging to the current officer and meeting.
 if(body.action==="transcribe"||body.action==="transcribe_batch")return NextResponse.json({error:"Audio recording storage has been disabled. Start live transcription instead."},{status:410});
 if(body.action==="resume_pending"){
  try{const service=meetingService(),now=new Date().toISOString();
   const next=await service.from("club_meeting_jobs").select("id").eq("meeting_id",id).eq("requested_by",user.id).or("and(status.eq.queued,next_attempt.lte."+now+"),and(status.eq.running,lease_until.lte."+now+")").lt("attempts",4).order("next_attempt").limit(1).maybeSingle();
   if(next.error)throw Error();
   const processed=!!next.data&&await runMeetingJob(service,next.data.id);
   return NextResponse.json({processed,eligible:!!next.data},{status:202});
  }catch{return NextResponse.json({error:"Existing queue retained."},{status:503});}
 }
 if(body.consent!==true)return NextResponse.json({error:"Confirm participant consent before processing."},{status:400});
 const autoPublish=body.autoPublish===true&&body.publishConsent===true;
 const language=typeof body.language==="string"?body.language:"";
 if((body.action==="translate"||body.action==="transcribe"||body.action==="transcribe_batch")&&!isMeetingLanguage(language))return NextResponse.json({error:"Choose English, Yorùbá or Nigerian Pidgin."},{status:400});
 if(body.action==="resume"){
  const jobId=body.jobId;
  if(typeof jobId!=="string"||!/^[0-9a-f-]{36}$/i.test(jobId))return NextResponse.json({error:"Invalid job."},{status:400});
  try{const service=meetingService();const job=await service.from("club_meeting_jobs").select("id,status").eq("id",jobId).eq("meeting_id",id).eq("requested_by",user.id).maybeSingle();
   if(job.error||!job.data)return NextResponse.json({error:"Job unavailable."},{status:404});
   if(job.data.status==="queued")await runMeetingJob(service,jobId);
   return NextResponse.json({id:jobId},{status:202});
  }catch{return NextResponse.json({error:"Job retained for retry."},{status:503});}
 }
 const pathAllowed=(path:unknown)=>typeof path==="string"&&path.startsWith(id+"/")&&/^[-a-zA-Z0-9_.]+$/.test(path.split("/")[1]||"")&&path.split("/").length===2;
 if(body.action==="resume_batch"){
  const batchId=body.batchId;
  if(typeof batchId!=="string"||!/^[0-9a-f-]{36}$/i.test(batchId))return NextResponse.json({error:"Invalid batch."},{status:400});
  try{const service=meetingService();const b=await service.from("club_meeting_batches").select("id,status").eq("id",batchId).eq("meeting_id",id).eq("requested_by",user.id).maybeSingle();
   if(b.error||!b.data)return NextResponse.json({error:"Batch unavailable."},{status:404});
   const next=await service.from("club_meeting_jobs").select("id").eq("batch_id",batchId).eq("status","queued").lte("next_attempt",new Date().toISOString()).order("part_index").limit(1).maybeSingle();
   if(next.error)throw Error();
   const processed=!!next.data&&await runMeetingJob(service,next.data.id);
   return NextResponse.json({id:batchId,processed},{status:202});
  }catch{return NextResponse.json({error:"Batch retained for retry."},{status:503});}
 }
 let batch:{kind:string;parts:Record<string,unknown>[];options:Record<string,unknown>}|null=null;
 if(body.action==="translate"||body.action==="minutes"){
  const transcript=typeof body.transcript==="string"?body.transcript.trim():"";
  if(!transcript||transcript.length>MAX_MEETING_TEXT)return NextResponse.json({error:"Select up to 200,000 characters."},{status:400});
  if(body.action==="translate"){
   if(!isMeetingLanguage(language))return NextResponse.json({error:"Choose a supported translation language."},{status:400});
   if(transcript.length>4500)batch={kind:"translate",parts:splitMeetingText(transcript).map(text=>({transcript:text,language})),options:{language}};
  }else if(transcript.length>60000)batch={kind:"minutes",parts:splitMeetingText(transcript,30000).map(text=>({transcript:text,partial:true})),options:{auto_publish:autoPublish}};
 }
 if(body.action==="transcribe_batch"){
  const parts=body.parts;
  if(!validRecordingBatch(parts)||parts.some((p: {path:string})=>!pathAllowed(p.path)))return NextResponse.json({error:"Incomplete or invalid recording segments."},{status:400});
  batch={kind:"transcribe",parts:parts.map((p:{path:string;offset:number;duration:number})=>({path:p.path,offset:p.offset,duration:p.duration,language})),options:{auto_minutes:body.autoMinutes===true,auto_publish:autoPublish}};
 }
 if(batch){
  try{const service=meetingService();const key=createHash("sha256").update(JSON.stringify(batch)).digest("hex");
   const queued=await service.rpc("club_enqueue_meeting_batch",{p_meeting:id,p_user:user.id,p_kind:batch.kind,p_key:key,p_parts:batch.parts,p_options:batch.options});
   if(queued.error||!queued.data)throw Error();
   const next=await service.from("club_meeting_jobs").select("id").eq("batch_id",queued.data).eq("status","queued").lte("next_attempt",new Date().toISOString()).order("part_index").limit(1).maybeSingle();
   if(!next.error&&next.data)await runMeetingJob(service,next.data.id).catch(()=>{});
   return NextResponse.json({id:queued.data,batch:true},{status:202});
  }catch{return NextResponse.json({error:"Batch could not be confirmed. Check processing history."},{status:503});}
 }
 let payload;if(body.action==="transcribe"){const path=body.path;if(typeof path!=="string"||!path.startsWith(id+"/")||!/^[-a-zA-Z0-9_.]+$/.test(path.split("/")[1]||"")||path.split("/").length!==2)return NextResponse.json({error:"Select a recording for this meeting."},{status:400});if(/\/studio-[a-f0-9-]{36}-\d{6}-\d{3}-\d{2}\.wav$/.test(path))return NextResponse.json({error:"Process all recording sections together."},{status:400});payload={path,language,auto_minutes:body.autoMinutes===true,auto_publish:autoPublish};}else if(body.action==="minutes"){const transcript=typeof body.transcript==="string"?body.transcript.trim():"";if(!transcript||transcript.length>60000)return NextResponse.json({error:"Select up to 60,000 characters of transcript for each draft."},{status:400});payload={transcript,auto_publish:autoPublish};}else if(body.action==="translate"){const transcript=typeof body.transcript==="string"?body.transcript.trim():"";if(!transcript||transcript.length>4500||!isMeetingLanguage(language))return NextResponse.json({error:"Choose a supported language and text to translate."},{status:400});payload={transcript,language};}else return NextResponse.json({error:"Select a supported action."},{status:400});
 try{const service=meetingService(),request_key=createHash("sha256").update(JSON.stringify([body.action,payload])).digest("hex");
 const prior=await service.from("club_meeting_jobs").select("id,status").eq("meeting_id",id).eq("requested_by",user.id).eq("request_key",request_key).maybeSingle();if(prior.error)throw Error();
 let job=prior.data;if(!job){const r=await service.from("club_meeting_jobs").insert({meeting_id:id,requested_by:user.id,action:body.action,payload,request_key}).select("id,status").single();if(r.error){const duplicate=await service.from("club_meeting_jobs").select("id,status").eq("meeting_id",id).eq("requested_by",user.id).eq("request_key",request_key).single();if(duplicate.error)throw Error();job=duplicate.data;}else job=r.data;}
 if(job.status==="queued")await runMeetingJob(service,job.id).catch(()=>console.error("Meeting request retained for retry"));
 return NextResponse.json({id:job.id},{status:202});
 }catch{return NextResponse.json({error:"Request could not be confirmed. Check your processing history before retrying."},{status:503});}
}
