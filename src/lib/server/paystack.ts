import "server-only";
import {clubService} from "./club-service";
import {gatewayReference,verifiedPayment} from "@/lib/delivery-contracts.mjs";
export type GatewayIntent={id:string;member:string|null;reference:string;obligation_seq:number;period:string;amount_kobo:number;state:string;checkout_url:string|null;paid_on:string|null;verified_at:string|null;submission_id:string|null;created_at:string};
export const gatewayColumns="id,member,reference,obligation_seq,period,amount_kobo,state,checkout_url,paid_on,verified_at,submission_id,created_at";
export function gatewayConfig(){
 const secret=process.env.PAYSTACK_SECRET_KEY||"",signing=process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET||"",mode=secret.startsWith("sk_live_")?"live":secret.startsWith("sk_test_")?"test":"";
 let site="";try{const u=new URL(process.env.NEXT_PUBLIC_SITE_URL||"");if(u.protocol==="https:"&&!u.username&&!u.password)site=u.origin;}catch{/* disabled */}
 const usable=!!mode&&(process.env.VERCEL_ENV!=="production"||mode==="live");
 return {secret,signing,mode,site,usable,enabled:usable&&!!site&&signing.startsWith("whsec_")&&process.env.CLUB_ONLINE_PAYMENTS_ENABLED==="true"};
}
export async function providerRequest(path:string,secret:string,body?:object){
 const r=await fetch("https://api.paystack.co"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000),redirect:"error",cache:"no-store"});
 const v=await r.json();return {ok:r.ok&&v.status===true,data:v.data};
}
export async function confirmGateway(intent:GatewayIntent,config:ReturnType<typeof gatewayConfig>){
 if(!config.usable||!gatewayReference(intent.reference))return null;
 const r=await providerRequest("/transaction/verify/"+encodeURIComponent(intent.reference),config.secret);
 const confirmation=r.ok&&r.data?verifiedPayment(r.data,intent,config.mode):null;if(!confirmation)return null;
 const service=clubService(),updated=await service.from("club_gateway_payments").update({state:"verified",paid_on:confirmation.paidOn,verified_at:confirmation.verifiedAt}).eq("id",intent.id).in("state",["initializing","initialized","verified","review_required"]).select("id").maybeSingle();
 if(updated.error)throw Error("Receipt update failed");
 return confirmation;
}
