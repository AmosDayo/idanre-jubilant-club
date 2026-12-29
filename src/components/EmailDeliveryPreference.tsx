"use client";
import {useState,useRef} from "react";
import {createClient} from "@/lib/supabase/client";
import PreferenceSwitch from "./PreferenceSwitch";
export default function EmailDeliveryPreference({memberId,initial,verified}:{memberId:string;initial:boolean;verified:boolean}){
 const [saved,setSaved]=useState(initial),[busy,setBusy]=useState(false),[status,setStatus]=useState<{ok:boolean;text:string}|null>(null),lock=useRef(false);
 async function save(enabled:boolean){
 if(lock.current||enabled===saved)return;lock.current=true;setBusy(true);setStatus(null);
 try{const db=createClient(),{data:{user},error}=await db.auth.getUser();if(error||user?.id!==memberId)throw Error();
 const result=await db.from("profiles").update({email_notifications_enabled:enabled}).eq("id",memberId).select("email_notifications_enabled").single();
 if(result.error||!result.data)throw Error();setSaved(result.data.email_notifications_enabled===true);setStatus({ok:true,text:"Email preference saved."});
 }catch{setStatus({ok:false,text:"Email preference save could not be confirmed. Reopen this page before retrying."});}finally{lock.current=false;setBusy(false);}
 }
 return <PreferenceSwitch label="Email notifications" description={verified?"Receive supported club updates at your verified account email, when delivery is configured.":"Account email is not yet verified. Delivery requires verification and a configured service."} checked={saved} disabled={busy} onChange={v=>void save(v)} status={busy?<p role="status" className="prefs-feedback">Saving…</p>:status?<p role={status.ok?"status":"alert"} className="prefs-feedback">{status.text}</p>:null}/>;
}
