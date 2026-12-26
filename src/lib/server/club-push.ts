import "server-only";
import webpush from "web-push";
import type {SupabaseClient} from "@supabase/supabase-js";
import {pushEndpoint,pushKey} from "@/lib/delivery-contracts.mjs";
export function pushConfig(){
 const publicKey=process.env.CLUB_VAPID_PUBLIC_KEY||"",privateKey=process.env.CLUB_VAPID_PRIVATE_KEY||"",subject=process.env.CLUB_VAPID_SUBJECT||"";
 const enabled=process.env.CLUB_PUSH_ENABLED==="true"&&pushKey(publicKey,65)&&pushKey(privateKey,32)&&/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject);
 return {enabled,publicKey,privateKey,subject};
}
export async function sendClubPush(db:SupabaseClient){
 const c=pushConfig();if(!c.enabled)return {sent:0,failed:0};
 const claim=await db.rpc("club_claim_push_notices");if(claim.error)throw Error("Push queue unavailable");
 const rows=(claim.data||[]) as {endpoint:string;p256dh:string;auth_key:string}[];let sent=0,failed=0;
 for(let i=0;i<rows.length;i+=10){await Promise.all(rows.slice(i,i+10).map(async r=>{
 if(!pushEndpoint(r.endpoint)||!pushKey(r.p256dh,65)||!pushKey(r.auth_key,16)){failed++;return;}
 try{await webpush.sendNotification({endpoint:r.endpoint,keys:{p256dh:r.p256dh,auth:r.auth_key}},JSON.stringify({kind:"club-notice"}),{vapidDetails:{subject:c.subject,publicKey:c.publicKey,privateKey:c.privateKey},TTL:3600,timeout:5000,topic:"club-notice"});sent++;}
 catch(error){const status=(error as {statusCode?:number}).statusCode;if(status===404||status===410){await db.from("club_push_subscriptions").delete().eq("endpoint",r.endpoint);}else failed++;}
 }));}
 return {sent,failed};
}
