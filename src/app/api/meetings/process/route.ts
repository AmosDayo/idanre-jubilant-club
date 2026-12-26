import {NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
import {meetingService,runMeetingJob} from "@/lib/server/meeting-worker";
import {meetingLanguages} from "@/lib/meeting-studio.mjs";
export const maxDuration=60;
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)return NextResponse.json({error:"Request not permitted."},{status:403});
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Please sign in."},{status:401});
 let body;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=body.meetingId;if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Select a valid meeting."},{status:400});
 const access=await db.rpc("club_meeting_document_allowed",{p_meeting:id});if(access.error||access.data!==true)return NextResponse.json({error:"Verified meeting officer access required."},{status:403});
 if(body.consent!==true)return NextResponse.json({error:"Confirm participant consent before processing."},{status:400});
 const autoPublish=body.autoPublish===true&&body.publishConsent===true;
 const language=typeof body.language==="string"?body.language:"";
 if(body.action==="resume"){
  const jobId=body.jobId;
  if(typeof jobId!=="string"||!/^[0-9a-f-]{36}$/i.test(jobId))return NextResponse.json({error:"Invalid job."},{status:400});
  try{const service=meetingService();const job=await service.from("club_meeting_jobs").select("id,status").eq("id",jobId).eq("meeting_id",id).eq("requested_by",user.id).maybeSingle();
   if(job.error||!job.data)return NextResponse.json({error:"Job unavailable."},{status:404});
   if(job.data.status==="queued")await runMeetingJob(service,jobId);
   return NextResponse.json({id:jobId},{status:202});
  }catch{return NextResponse.json({error:"Job retained for retry."},{status:503});}
 }
 let payload;if(body.action==="transcribe"){const path=body.path;if(typeof path!=="string"||!path.startsWith(id+"/")||!/^[-a-zA-Z0-9_.]+$/.test(path.split("/")[1]||"")||path.split("/").length!==2)return NextResponse.json({error:"Select a recording for this meeting."},{status:400});payload={path,language:Object.hasOwn(meetingLanguages,language)?language:"auto",auto_minutes:body.autoMinutes===true,auto_publish:autoPublish};}else if(body.action==="minutes"){const transcript=typeof body.transcript==="string"?body.transcript.trim():"";if(!transcript||transcript.length>60000)return NextResponse.json({error:"Select up to 60,000 characters of transcript for each draft."},{status:400});payload={transcript,auto_publish:autoPublish};}else if(body.action==="translate"){const transcript=typeof body.transcript==="string"?body.transcript.trim():"";if(!transcript||transcript.length>6000||!Object.hasOwn(meetingLanguages,language))return NextResponse.json({error:"Choose a language and up to 6,000 characters to translate."},{status:400});payload={transcript,language};}else return NextResponse.json({error:"Select a supported action."},{status:400});
 try{const service=meetingService(),request_key=createHash("sha256").update(JSON.stringify([body.action,payload])).digest("hex");
 const prior=await service.from("club_meeting_jobs").select("id,status").eq("meeting_id",id).eq("requested_by",user.id).eq("request_key",request_key).maybeSingle();if(prior.error)throw Error();
 let job=prior.data;if(!job){const r=await service.from("club_meeting_jobs").insert({meeting_id:id,requested_by:user.id,action:body.action,payload,request_key}).select("id,status").single();if(r.error){const duplicate=await service.from("club_meeting_jobs").select("id,status").eq("meeting_id",id).eq("requested_by",user.id).eq("request_key",request_key).single();if(duplicate.error)throw Error();job=duplicate.data;}else job=r.data;}
 if(job.status==="queued")await runMeetingJob(service,job.id).catch(()=>console.error("Meeting request retained for retry"));
 return NextResponse.json({id:job.id},{status:202});
 }catch{return NextResponse.json({error:"Request could not be confirmed. Check your processing history before retrying."},{status:503});}
}
