import {NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
import {clubService} from "@/lib/server/club-service";
import {gatewayConfig,gatewayColumns,providerRequest,confirmGateway,type GatewayIntent} from "@/lib/server/paystack";
import {gatewayReference,checkoutUrl} from "@/lib/delivery-contracts.mjs";
export const dynamic="force-dynamic";
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
type Obligation={seq:number;period:string;available:number;kind:string;note:string};
type Submission={id:string;member:string;reference:string;amount:number;status:string;allocations:{period:string;obligation_seq?:number}[]};
async function account(){const db=await createClient(),{data:{user}}=await db.auth.getUser();if(!user)return null;const allowed=await db.rpc("finance_allowed");if(allowed.error||allowed.data!==true)return null;return {db,user};}
async function ownIntents(member:string){const service=clubService();return service.from("club_gateway_payments").select(gatewayColumns).eq("member",member).order("created_at",{ascending:false}).limit(20);}
export async function GET(){
 try{const auth=await account();if(!auth)return json({error:"Active membership required"},403);
 const c=gatewayConfig();if(!c.usable)return json({enabled:false,records:[],obligations:[]});
 const service=clubService(),eligible=await service.rpc("club_delivery_eligible",{p_member:auth.user.id});
 const [records,obligations]=await Promise.all([ownIntents(auth.user.id),auth.db.rpc("club_payment_obligations",{p_member:auth.user.id})]);
 if(records.error||eligible.error||obligations.error)return json({error:"Online payment status unavailable"},503);
 const month=new Date(Date.now()+3600000).toISOString().slice(0,7);
 return json({enabled:c.enabled&&eligible.data===true,records:(records.data||[]).map(r=>({reference:r.reference,state:r.state,period:r.period,amount_kobo:r.amount_kobo,checkout_url:r.state==="initialized"?checkoutUrl(r.checkout_url):null})),obligations:((obligations.data||[]) as Obligation[]).filter(o=>o.available>0&&o.period.slice(0,7)<=month)});
 }catch{return json({error:"Online payment status unavailable"},503);}
}
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Request not permitted"},403);
 if(Number(request.headers.get("content-length")||0)>4096)return json({error:"Request too large"},413);
 try{
 const auth=await account();if(!auth)return json({error:"Active membership required"},403);
 const c=gatewayConfig(),raw=await request.text();if(raw.length>4096)return json({error:"Request too large"},413);
 const body=JSON.parse(raw),service=clubService(),member=auth.user.id;
 if(body.action==="start"){
 if(!c.enabled)return json({error:"Online checkout is not enabled"},503);
 const eligible=await service.rpc("club_delivery_eligible",{p_member:member});if(eligible.error||eligible.data!==true||!auth.user.email)return json({error:"Online checkout unavailable for this account"},403);
 const seq=Number(body.obligation);if(!Number.isSafeInteger(seq)||seq<1)return json({error:"Select an obligation"},400);
 const [obligations,list]=await Promise.all([auth.db.rpc("club_payment_obligations",{p_member:member}),auth.db.rpc("club_payment_list")]);
 if(obligations.error||list.error)return json({error:"Unable to verify outstanding charges"},503);
 const o=((obligations.data||[]) as Obligation[]).find(x=>Number(x.seq)===seq),month=new Date(Date.now()+3600000).toISOString().slice(0,7);
 if(!o||o.available<=0||o.period.slice(0,7)>month)return json({error:"This charge is not currently payable"},409);
 if(((list.data?.rows||[]) as Submission[]).some(r=>r.member===member&&r.status==="Pending"&&r.allocations.some(x=>x.period===o.period)))return json({error:"A payment for this period is already awaiting review"},409);
 const amount=Math.round(Number(o.available)*100);if(!Number.isSafeInteger(amount)||amount<1||amount>999999999999)return json({error:"Invalid charge amount"},400);
 const id=randomUUID(),reference="ijc-"+id;
 const reserved=await service.from("club_gateway_payments").insert({id,member,reference,obligation_seq:seq,period:o.period,amount_kobo:amount}).select("id").single();
 if(reserved.error?.code==="PBC01")return json({error:"The outstanding charge changed. Refresh before paying."},409);
 if(reserved.error)return json({error:"An online payment may already be open. Check your existing reference before attempting another payment."},409);
 try{
 const r=await providerRequest("/transaction/initialize",c.secret,{email:auth.user.email,amount,currency:"NGN",reference,callback_url:c.site+"/dashboard/payments?gateway=return"});
 const url=r.ok&&r.data?.reference===reference?checkoutUrl(r.data.authorization_url):null;
 if(!url){await service.from("club_gateway_payments").update({state:"review_required"}).eq("id",id).eq("state","initializing");return json({error:"Checkout could not be confirmed. Check this reference before retrying.",reference},503);}
 const stored=await service.from("club_gateway_payments").update({state:"initialized",checkout_url:url}).eq("id",id).eq("state","initializing").select("id").maybeSingle();
 if(stored.error||!stored.data)return json({error:"Checkout status requires review. Do not pay twice.",reference},503);
 return json({url,reference});
 }catch{await service.from("club_gateway_payments").update({state:"review_required"}).eq("id",id).eq("state","initializing");return json({error:"Checkout status is uncertain. Check the reference before retrying.",reference},503);}
 }
 if(body.action==="verify"){
 if(!c.usable||!gatewayReference(body.reference))return json({error:"Payment verification unavailable"},400);
 const found=await service.from("club_gateway_payments").select(gatewayColumns).eq("reference",body.reference).eq("member",member).maybeSingle();
 if(found.error)return json({error:"Payment status unavailable"},503);if(!found.data)return json({error:"Payment reference not found"},404);
 const intent=found.data as GatewayIntent;if(intent.state==="submitted")return json({submitted:true});
 const proof=await confirmGateway(intent,c);if(!proof)return json({error:"Payment has not been confirmed by Paystack. Do not submit or pay again until the reference is resolved."},409);
 const r=await auth.db.rpc("club_payment_submit_obligations",{p_member:member,p_id:intent.id,p_amount:intent.amount_kobo/100,p_day:proof.paidOn,p_reference:intent.reference,p_allocations:[{period:intent.period,amount:intent.amount_kobo/100,obligation_seq:intent.obligation_seq}],p_proof:null});
 if(r.error){
 const list=await auth.db.rpc("club_payment_list");
 const exists=!list.error&&((list.data?.rows||[]) as Submission[]).some(x=>x.id===intent.id&&x.member===member&&x.reference===intent.reference&&Math.round(Number(x.amount)*100)===intent.amount_kobo);
 if(!exists){await service.from("club_gateway_payments").update({state:"review_required"}).eq("id",intent.id).neq("state","submitted");return json({error:"Paystack confirmed the payment, but its allocation needs Financial Secretary review. Keep this reference; do not pay again.",verified:true},409);}
 }
 const marked=await service.from("club_gateway_payments").update({state:"submitted",submission_id:intent.id}).eq("id",intent.id);
 if(marked.error)return json({error:"Review submission may already exist. Check payment history before retrying.",verified:true},503);
 return json({submitted:true});
 }
 return json({error:"Unsupported request"},400);
 }catch{return json({error:"Payment request unavailable. Check existing references before retrying."},503);}
}
