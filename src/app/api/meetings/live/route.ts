import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {meetingService} from "@/lib/server/meeting-worker";
import {liveTranscribe,liveTranslate} from "@/lib/server/meeting-live";
import {isMeetingLanguage} from "@/lib/meeting-studio.mjs";
export const maxDuration=60;
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"Request not permitted"},{status:403});
 const db=await createClient(),{data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});
 if(Number(request.headers.get("content-length")||0)>400000)return NextResponse.json({error:"Section too large"},{status:413});
 let form:FormData;try{form=await request.formData();}catch{return NextResponse.json({error:"Invalid section"},{status:400});}
 const meeting=String(form.get("meetingId")||""),session=String(form.get("session")||""),seq=Number(form.get("seq")),offset=Number(form.get("offset")),duration=Number(form.get("duration")),source=String(form.get("source")||""),target=String(form.get("target")||""),audio=form.get("audio");
 if(!uuid.test(meeting)||!uuid.test(session)||!Number.isInteger(seq)||seq<0||seq>1000||!Number.isInteger(offset)||offset<0||offset>5400||!Number.isInteger(duration)||duration<1||duration>10||offset+duration>5410||!isMeetingLanguage(source)||!isMeetingLanguage(target)||form.get("consent")!=="true"||!(audio instanceof Blob)||audio.type!=="audio/wav"||audio.size<46||audio.size>320044)return NextResponse.json({error:"Invalid live section"},{status:400});
 const header=new DataView(await audio.slice(0,44).arrayBuffer());
 if(header.getUint32(0)!==0x52494646||header.getUint32(8)!==0x57415645||header.getUint32(12)!==0x666d7420||header.getUint32(16,true)!==16||header.getUint16(20,true)!==1||header.getUint16(22,true)!==1||header.getUint32(24,true)!==16000||header.getUint16(34,true)!==16||header.getUint32(36)!==0x64617461||header.getUint32(40,true)!==audio.size-44||Math.ceil((audio.size-44)/32000)!==duration)return NextResponse.json({error:"Invalid PCM audio section"},{status:400});
 const access=await db.rpc("club_meeting_document_allowed",{p_meeting:meeting});if(access.error||access.data!==true)return NextResponse.json({error:"Verified officer required"},{status:403});
 try{
  const service=meetingService();
  const reserved=await service.rpc("club_reserve_live_section",{p_meeting:meeting,p_user:user.id,p_session:session,p_seq:seq,p_offset:offset,p_duration:duration,p_source:source,p_target:target});
  if(reserved.error)return NextResponse.json({error:"Live processing unavailable"},{status:503});
  const row=reserved.data?.[0];if(!row)return NextResponse.json({error:"Section already processing or limit reached"},{status:409});
  if(row.status==="complete")return NextResponse.json({seq,transcript:row.transcript,translation:row.translation,translationPending:row.translation===null&&!!row.transcript});
  // Only request-local memory contains audio. Never upload audio or place it in a durable queue.
  let transcript:string;
  try{transcript=await liveTranscribe(audio,source,offset,form.get("diarize")==="true",seq,duration);}catch{
   await service.from("club_meeting_live_sections").update({status:"failed"}).eq("id",row.id).eq("status","processing");
   return NextResponse.json({error:"Speech service unavailable"},{status:503});
  }
  // Save the original immediately, even when translation subsequently fails.
  const saved=await service.from("club_meeting_live_sections").update({transcript,status:"complete",translation:source===target?transcript:null}).eq("id",row.id).eq("status","processing").select("id").single();
  if(saved.error)return NextResponse.json({error:"Transcript save unavailable"},{status:503});
  let translation:string|null=source===target?transcript:null;
  if(source!==target&&transcript){try{translation=await liveTranslate(transcript,target);const t=await service.from("club_meeting_live_sections").update({translation}).eq("id",row.id);if(t.error)translation=null;}catch{/* original remains saved */}}
  return NextResponse.json({seq,transcript,translation,translationPending:translation===null&&!!transcript});
 }catch{return NextResponse.json({error:"Live processing unavailable"},{status:503});}
}
