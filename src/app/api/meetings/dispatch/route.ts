import {NextResponse} from "next/server";
import {meetingService,runMeetingJob} from "@/lib/server/meeting-worker";
export const maxDuration=60;
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const token=request.headers.get("x-ijc-meeting-dispatch");
 if(!token||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))return NextResponse.json({error:"Unauthorized"},{status:401});
 try{
  const db=meetingService(),ticket=await db.rpc("club_consume_meeting_dispatch",{p_token:token});
  if(ticket.error)return NextResponse.json({error:"Dispatch unavailable"},{status:503});
  const row=ticket.data?.[0];if(!row)return NextResponse.json({error:"Unauthorized"},{status:401});
  if(row.job_id)await runMeetingJob(db,row.job_id);
  return NextResponse.json({accepted:true},{status:202});
 }catch{console.error("Meeting dispatch failed");return NextResponse.json({error:"Queue retained for retry"},{status:503});}
}
