import {NextResponse} from "next/server";
import {clubService} from "@/lib/server/club-service";
import {gatewayConfig,gatewayColumns,confirmGateway,type GatewayIntent} from "@/lib/server/paystack";
import {gatewayReference,verifyGatewaySignature} from "@/lib/delivery-contracts.mjs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=gatewayConfig();if(!c.usable||!c.signing.startsWith("whsec_"))return new NextResponse(null,{status:503});
 if(Number(request.headers.get("content-length")||0)>262144)return new NextResponse(null,{status:413});
 const raw=Buffer.from(await request.arrayBuffer());if(raw.length>262144)return new NextResponse(null,{status:413});
 if(!verifyGatewaySignature(raw,request.headers.get("paystack-signature"),c.signing))return new NextResponse(null,{status:401});
 try{const event=JSON.parse(raw.toString("utf8"));if(event.event!=="charge.success"||!gatewayReference(event.data?.reference))return new NextResponse(null,{status:200});
 const service=clubService(),found=await service.from("club_gateway_payments").select(gatewayColumns).eq("reference",event.data.reference).maybeSingle();
 if(found.error)return new NextResponse(null,{status:503});if(!found.data||found.data.state==="submitted")return new NextResponse(null,{status:200});
 const intent=found.data as GatewayIntent,proof=await confirmGateway(intent,c);if(!proof)return new NextResponse(null,{status:503});
 if(intent.member){const allowed=await service.rpc("club_delivery_eligible",{p_member:intent.member});if(allowed.error)return new NextResponse(null,{status:503});
 if(allowed.data===true){const notice=await service.from("notifications").upsert({user_id:intent.member,type:"announcement",related_id:intent.id,title:"Online payment confirmed",body:"The payment provider confirmed your transaction. Open the secure payment page and submit its allocation for independent review.",href:"/dashboard/payments"},{onConflict:"user_id,type,related_id",ignoreDuplicates:true});if(notice.error)return new NextResponse(null,{status:503});}}
 return new NextResponse(null,{status:200});
 }catch{return new NextResponse(null,{status:503});}
}
