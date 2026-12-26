import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {clubService} from "@/lib/server/club-service";
import {pushConfig} from "@/lib/server/club-push";
import {pushEndpoint,pushKey} from "@/lib/delivery-contracts.mjs";
export const dynamic="force-dynamic";
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){try{const db=await createClient(),{data:{user}}=await db.auth.getUser();if(!user)return json({error:"Sign in required"},401);const c=pushConfig();return json({enabled:c.enabled,publicKey:c.enabled?c.publicKey:null});}catch{return json({error:"Notification settings unavailable"},503);}}
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Request not permitted"},403);
 if(Number(request.headers.get("content-length")||0)>4096)return json({error:"Request too large"},413);
 try{const db=await createClient(),{data:{user}}=await db.auth.getUser();if(!user)return json({error:"Sign in required"},401);
 const raw=await request.text();if(raw.length>4096)return json({error:"Request too large"},413);const body=JSON.parse(raw),endpoint=pushEndpoint(body.endpoint);
 if(!endpoint)return json({error:"Unsupported push endpoint"},400);const service=clubService();
 if(body.action==="disable"){const r=await service.from("club_push_subscriptions").delete().eq("endpoint",endpoint).eq("member",user.id);if(r.error)throw Error();return json({registered:false});}
 if(body.action==="status"){const r=await service.from("club_push_subscriptions").select("endpoint").eq("endpoint",endpoint).eq("member",user.id).maybeSingle();if(r.error)throw Error();return json({registered:!!r.data});}
 if(body.action!=="enable"||!pushConfig().enabled||!pushKey(body.keys?.p256dh,65)||!pushKey(body.keys?.auth,16))return json({error:"Push registration unavailable"},400);
 const [allowed,eligible]=await Promise.all([db.rpc("finance_allowed"),service.rpc("club_delivery_eligible",{p_member:user.id})]);if(allowed.error||eligible.error||allowed.data!==true||eligible.data!==true)return json({error:"Active membership required"},403);
 const count=await service.from("club_push_subscriptions").select("endpoint",{count:"exact",head:true}).eq("member",user.id);
 const existing=await service.from("club_push_subscriptions").select("endpoint").eq("endpoint",endpoint).eq("member",user.id).maybeSingle();
 if(count.error||existing.error)throw Error();if((count.count??0)>=10&&!existing.data)return json({error:"Device limit reached. Disable an existing device first."},409);
 const r=await service.from("club_push_subscriptions").upsert({endpoint,member:user.id,p256dh:body.keys.p256dh,auth_key:body.keys.auth,last_notified_at:new Date().toISOString(),last_attempt_day:null},{onConflict:"endpoint"});if(r.error)throw Error();return json({registered:true});
 }catch{return json({error:"Notification registration unavailable"},503);}
}
