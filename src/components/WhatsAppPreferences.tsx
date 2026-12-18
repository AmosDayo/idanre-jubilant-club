"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
export default function WhatsAppPreferences({admin=false}:{admin?:boolean}){
 const [enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[counts,setCounts]=useState<Record<string,number>>({});
 async function update(value?:boolean){setBusy(true);const r=await createClient().rpc(admin?"club_whatsapp_admin":"club_whatsapp_preferences",value===undefined?{}:{p_enabled:value});if(r.error){setMessage(admin?"Verified administrator access required or settings unavailable.":"Unable to update. Check your international phone number in profile settings.");}else{setEnabled(!!r.data.enabled);setCounts(r.data.counts||{});setReady(true);setMessage(value===undefined?"":"Preference saved.");}setBusy(false);}
 useEffect(()=>{void update()},[admin]);
 return <section className="panel mt-6 p-6"><h2 className="serif text-2xl">WhatsApp financial notifications</h2><p>{admin?"Enable only after configuring the official WhatsApp Business credentials and templates. Disabling cancels pending messages.":"Opt in to dues, levy, payment and refund messages on your saved phone number. You can withdraw consent at any time."}</p><label className="flex items-center gap-3 mt-4"><input type="checkbox" checked={enabled} disabled={!ready||busy} onChange={e=>void update(e.target.checked)}/> {admin?"Enable WhatsApp delivery":"Receive financial WhatsApp notifications"}</label>{admin&&<p className="mt-3">{Object.entries(counts).map(([k,v])=>k+": "+v).join(" · ")||"No queued messages"}</p>}<p role="status">{message}</p></section>;
}
