import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {genericNotice} from "@/lib/notice-delivery.mjs";
type Row={id:string;category:string;recipient:string};
type Channel="email"|"meeting_whatsapp";
const portal="https://idanrejubilantclub.vercel.app/dashboard/notifications";
export async function sendOperationalNotices(db:SupabaseClient){
 const key=process.env.RESEND_API_KEY,from=process.env.RESEND_FROM_EMAIL;
 const token=process.env.WHATSAPP_ACCESS_TOKEN,number=process.env.WHATSAPP_PHONE_NUMBER_ID,version=process.env.WHATSAPP_GRAPH_VERSION,template=process.env.WHATSAPP_MEETING_TEMPLATE;
 const readyEmail=!!key&&!!from,readyWhatsApp=!!token&&!!number&&/^\d+$/.test(number)&&!!version&&/^v\d+\.\d+$/.test(version)&&!!template&&/^[a-z0-9_]+$/.test(template);
 let emailAccepted=0,whatsappAccepted=0,failed=0;
 for(const channel of ["email","meeting_whatsapp"] as Channel[]){
  if(channel==="email"?!readyEmail:!readyWhatsApp)continue;
  const claim=await db.rpc("club_notice_delivery_claim",{p_channel:channel});if(claim.error)throw Error("Notification queue unavailable");
  const rows=(claim.data||[]) as Row[];
  // Sequential sends respect conservative provider rate limits and cap execution time.
  for(const row of rows){
   let provider:string|null=null;
   try{
    if(channel==="email"){
     const c=genericNotice(row.category);
     const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"ijc-notice/"+row.id},body:JSON.stringify({from,to:[row.recipient],subject:c.subject,text:c.message+"\n\nOpen notifications: "+portal,html:"<main style=\"font:16px/1.6 system-ui;color:#102b3f\"><h1>"+c.subject+"</h1><p>"+c.message+"</p><p><a href=\""+portal+"\">Open secure notifications</a></p></main>"}),signal:AbortSignal.timeout(5000)});
     if(response.ok){const v=await response.json();if(typeof v.id==="string"&&v.id.length<=200)provider=v.id;}
    }else{
     const response=await fetch("https://graph.facebook.com/"+version+"/"+number+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:row.recipient.replace(/^\+/,""),type:"template",template:{name:template,language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||"en"}}}),signal:AbortSignal.timeout(5000)});
     if(response.ok){const v=await response.json(),id=v.messages?.[0]?.id;if(typeof id==="string"&&id.length<=200)provider=id;}
    }
   }catch{/* Unknown send outcome: no automatic retry. */}
   const done=await db.rpc("club_notice_delivery_finish",{p_id:row.id,p_channel:channel,p_status:provider?"accepted":"failed",p_provider_id:provider});if(done.error)throw Error("Notification outcome could not be saved");
   if(provider){if(channel==="email")emailAccepted++;else whatsappAccepted++;}else failed++;
  }
 }
 return {emailAccepted,whatsappAccepted,failed,configured:{email:readyEmail,meetingWhatsApp:readyWhatsApp}};
}
