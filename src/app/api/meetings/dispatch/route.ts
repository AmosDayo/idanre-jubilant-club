import {NextResponse} from "next/server";
import {meetingService,runMeetingJob} from "@/lib/server/meeting-worker";
export const maxDuration=60;
export const dynamic="force-dynamic";
// The HTTP signal is not a credential. Only the private database scheduler can
// authorise a specific due job. Callers cannot select jobs or read results.
export async function POST(request:Request){
 if(request.headers.get("x-ijc-meeting-wakeup")!=="1")return NextResponse.json({error:"Invalid wake-up"},{status:400});
 try{
  const db=meetingService();
  const ticket=await db.rpc("club_consume_meeting_dispatch");
  if(ticket.error)return NextResponse.json({error:"Dispatch unavailable"},{status:503});
  const row=ticket.data?.[0];
  // Null job is reserved for an infrastructure probe. No user job is run.
  if(row?.job_id)await runMeetingJob(db,row.job_id);
  return NextResponse.json({accepted:true},{status:202});
 }catch{console.error("Meeting dispatch failed");return NextResponse.json({error:"Queue retained for retry"},{status:503});}
}
