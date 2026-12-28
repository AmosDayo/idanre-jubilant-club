"use client";
import {useState,type FormEvent} from "react";
import {Save} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
export default function EmailDeliveryPreference({memberId,initial}:{memberId:string;initial:boolean}){
 const [enabled,setEnabled]=useState(initial),[saved,setSaved]=useState(initial),[busy,setBusy]=useState(false),[status,setStatus]=useState<{ok:boolean;text:string}|null>(null);
 async function save(e:FormEvent<HTMLFormElement>){
 e.preventDefault();if(busy||enabled===saved)return;setBusy(true);setStatus(null);
 try{const db=createClient(),{data:{user},error}=await db.auth.getUser();if(error||user?.id!==memberId)throw Error();
 const result=await db.from("profiles").update({email_notifications_enabled:enabled}).eq("id",memberId).select("email_notifications_enabled").single();
 if(result.error||!result.data)throw Error();const value=result.data.email_notifications_enabled===true;setSaved(value);setEnabled(value);setStatus({ok:true,text:"Email preference saved."});
 }catch{setStatus({ok:false,text:"Email preference could not be saved. Try again."});}finally{setBusy(false);}
 }
 return <form className="grid gap-3" onSubmit={save}><p>Receive supported event, announcement, meeting and generic financial update emails when delivery is configured. In-app notices remain available.</p><label className="nc-switch">Email me club updates<input type="checkbox" role="switch" checked={enabled} disabled={busy} onChange={e=>{setEnabled(e.target.checked);setStatus(null);}}/></label>{status&&<p role={status.ok?"status":"alert"} className="nc-feedback" data-error={!status.ok}>{status.text}</p>}<button className="nc-button nc-primary" disabled={busy||enabled===saved}><Save size={17}/>{busy?"Saving…":"Save email preference"}</button></form>;
}
