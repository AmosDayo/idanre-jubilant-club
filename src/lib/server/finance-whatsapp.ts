import type {SupabaseClient} from "@supabase/supabase-js";
export async function sendFinanceWhatsApp(db:SupabaseClient){
 const token=process.env.WHATSAPP_ACCESS_TOKEN,number=process.env.WHATSAPP_PHONE_NUMBER_ID,version=process.env.WHATSAPP_GRAPH_VERSION,base=process.env.WHATSAPP_PAYMENT_BASE_URL;
 const templates:Record<string,string|undefined>={Dues:process.env.WHATSAPP_DUES_TEMPLATE,Levy:process.env.WHATSAPP_LEVY_TEMPLATE,Payment:process.env.WHATSAPP_PAYMENT_TEMPLATE,Refund:process.env.WHATSAPP_REFUND_TEMPLATE};
 if(!token||!number||!/^\d+$/.test(number)||!version||!/^v\d+\.\d+$/.test(version)||!base||!Object.values(templates).every(Boolean))return {configured:false,accepted:0};
 const origin=new URL(base);if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw Error("Invalid WhatsApp payment origin");
 const {data,error}=await db.rpc("club_whatsapp_claim");if(error)throw Error("WhatsApp queue unavailable");let accepted=0;
 for(const row of data||[]){let status="failed",provider:string|null=null;
  try{const charge=row.kind==="Dues"||row.kind==="Levy";const suffix=charge?"?obligation="+String(row.seq)+"#submit-payment":"";
  const components=[{type:"body",parameters:[{type:"text",text:"NGN "+Number(row.amount).toFixed(2)},{type:"text",text:row.period||"Not applicable"},{type:"text",text:"IJC-"+row.seq}]},...(charge?[{type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:suffix}]}]:[])];
  const response=await fetch("https://graph.facebook.com/"+version+"/"+number+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:String(row.phone).replace(/^\+/,""),type:"template",template:{name:templates[row.kind],language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||"en"},components}}),signal:AbortSignal.timeout(10000)});
  if(response.ok){const result=await response.json();provider=result.messages?.[0]?.id||null;if(provider){status="accepted";accepted++;}}else if(response.status===429)status="pending";
  }catch{/* Unknown network outcome: do not automatically resend. */}
  const done=await db.rpc("club_whatsapp_finish",{p_seq:row.seq,p_status:status,p_provider_id:provider});if(done.error)throw Error("WhatsApp outcome could not be recorded");
 }
 return {configured:true,accepted};
}
