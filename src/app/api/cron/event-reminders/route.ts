import {sendClubPush} from "@/lib/server/club-push";
import {sendOperationalNotices} from "@/lib/server/notice-delivery";
import {sendFinanceWhatsApp} from "@/lib/server/finance-whatsapp";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {runMeetingJob} from "@/lib/server/meeting-worker";
import { broadcastClubUpdate } from "@/lib/server/broadcast";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret)return NextResponse.json({error:"Scheduler not configured"},{status:500});
 if(request.headers.get("authorization")!==`Bearer ${secret}`)return NextResponse.json({error:"Unauthorized"},{status:401});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.json({error:"Server credentials not configured"},{status:500});
 const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const source=request.headers.get("user-agent")?.startsWith("vercel-cron/")?"scheduler-reported":"unspecified";
 const started=await db.from("club_automation_runs").insert({source}).select("id").single();
 if(started.error||!started.data){console.error("Automation audit start failed",started.error?.code);return NextResponse.json({error:"Cannot record execution"},{status:503});}
 const id=started.data.id;
 let dues=0,reminded=0,recipients=0,notifications:number|null=null,emailSent=0,emailPending=0,birthdayNotices:number|null=null;
 const failures:string[]=[];
 try{
  const billing=await db.rpc("club_daily_monitored");
  if(billing.error){failures.push("Billing could not be completed");}else{dues=Number(billing.data?.dues_created||0);notifications=Number(billing.data?.notifications_created||0);}
  const personal=await db.rpc("club_personal_notices");if(personal.error){console.error("Personal notice routine failed",personal.error.code);failures.push("Member reminders could not be completed");}else if(notifications!==null)notifications+=Number(personal.data||0);
  const operational=await db.rpc("club_operational_notices");if(operational.error){console.error("Operational notices failed",operational.error.code);failures.push("Operational reminders could not be completed");}else if(notifications!==null)notifications+=Number(operational.data||0);
  const birthday=await db.rpc("club_birthday_notices");if(birthday.error){failures.push("Birthday notices could not be completed");}else{birthdayNotices=Number(birthday.data||0);if(notifications!==null)notifications+=birthdayNotices;}
  const meetingNotices=await db.rpc("club_meeting_reminders");if(meetingNotices.error){failures.push("Meeting reminders could not be completed");}else if(notifications!==null)notifications+=Number(meetingNotices.data||0);
  const now=new Date(),end=new Date(now.getTime()+86400000);
  const events=await db.from("events").select("id").is("cancelled_at",null).gt("event_date",now.toISOString()).lte("event_date",end.toISOString()).is("reminder_sent_at",null);
  if(events.error)failures.push("Upcoming events could not be checked");
  else for(const event of events.data||[]){
   try{
    const before=await db.from("notifications").select("id",{head:true,count:"exact"}).eq("type","event_reminder").eq("related_id",event.id);
    const result=await broadcastClubUpdate(db,"event_reminder",event.id);
    const after=await db.from("notifications").select("id",{head:true,count:"exact"}).eq("type","event_reminder").eq("related_id",event.id);
    if(before.error||after.error||notifications===null)notifications=null;else notifications+=Math.max(0,(after.count||0)-(before.count||0));
    recipients+=result.notified;emailSent+=result.emailSent;emailPending+=result.emailPending;
    const update=await db.from("events").update({reminder_sent_at:new Date().toISOString()}).eq("id",event.id);
    if(update.error)throw update.error;
    reminded++;
    if(result.emailStatus==="failed")failures.push("Event email delivery reported failure");
   }catch{failures.push("Event reminder failed");}
  }
 }catch{failures.push("Unexpected automation failure");}
 try{await runMeetingJob(db);}catch{console.error("Meeting queue processing failed");failures.push("Meeting processing could not be completed");}
 try{const sent=await sendOperationalNotices(db);emailSent+=sent.emailAccepted;if(sent.failed)failures.push("Some operational notices were not accepted");console.info("Operational notice delivery",{emailAccepted:sent.emailAccepted,whatsappAccepted:sent.whatsappAccepted,failed:sent.failed,configured:sent.configured});}catch{failures.push("Operational notice delivery processing failed");}
 try{await sendFinanceWhatsApp(db);}catch{failures.push("WhatsApp delivery processing failed");}
 try{const push=await sendClubPush(db);if(push.failed)failures.push("Some device alerts were not delivered");console.info("Device alert attempts",{sent:push.sent,failed:push.failed});}catch{failures.push("Device alert processing failed");}
 const status=failures.length?"Failed":"Success";
 const finished=await db.from("club_automation_runs").update({status,finished_at:new Date().toISOString(),dues_created:dues,events_reminded:reminded,birthday_notices:birthdayNotices,recipients,notifications_created:notifications,email_sent:emailSent,email_pending:emailPending,error_detail:failures.join("; ").slice(0,500)}).eq("id",id).select("id").single();
 if(finished.error){console.error("Automation audit finish failed",finished.error.code);return NextResponse.json({error:"Execution outcome could not be recorded",id},{status:500});}
 console.info("Club automation completed",{id,source,status,dues,reminded});
 return NextResponse.json({id,status,dues,reminded,birthdayNotices,notifications},{status:failures.length?500:200});
}
