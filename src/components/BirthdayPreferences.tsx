"use client";
import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
import type {BirthdayPreferences as Prefs} from "@/lib/birthday-centre";
import PreferenceSwitch from "./PreferenceSwitch";
export default function BirthdayPreferences({mode}:{mode:"sharing"|"notices"}){
 const [prefs,setPrefs]=useState<Prefs|null>(null),[feedback,setFeedback]=useState<{ok:boolean;text:string}|null>(null),[busy,setBusy]=useState(false),lock=useRef(false);
 useEffect(()=>{let live=true;void Promise.resolve(createClient().rpc("club_birthday_preferences",{p_share:null,p_notices:null})).then(r=>{if(!live)return;if(r.error||!r.data)setFeedback({ok:false,text:"Birthday preferences unavailable."});else setPrefs(r.data);}).catch(()=>{if(live)setFeedback({ok:false,text:"Birthday preferences unavailable."});});return()=>{live=false;};},[]);
 async function save(value:boolean){if(lock.current||!prefs)return;lock.current=true;setBusy(true);setFeedback(null);try{const r=await createClient().rpc("club_birthday_preferences",{p_share:mode==="sharing"?value:null,p_notices:mode==="notices"?value:null});if(r.error||!r.data)throw Error();setPrefs(r.data);setFeedback({ok:true,text:"Preference saved."});}catch{setFeedback({ok:false,text:"Unable to confirm the save. Reopen this page before retrying."});}finally{lock.current=false;setBusy(false);}}
 const message=busy?<p className="prefs-feedback" role="status">Saving…</p>:feedback?<p className="prefs-feedback" role={feedback.ok?"status":"alert"}>{feedback.text}</p>:null;
 if(!prefs)return <div className="prefs-control"><p role={feedback?"alert":"status"}>{feedback?.text||"Loading birthday preferences…"}</p></div>;
 return <><PreferenceSwitch label={mode==="sharing"?"Birthday sharing":"Birthday & celebration alerts"} description={mode==="sharing"?"Share your name and day/month only. Previously delivered notices may remain in members’ history.":"Receive birthday and birthday-wish notices; external delivery follows channel preferences."} checked={mode==="sharing"?prefs.sharing:prefs.notices} disabled={busy} onChange={v=>void save(v)} status={message}/>{mode==="sharing"&&!prefs.has_date&&<p className="prefs-note">Add your birth date in <Link href="/dashboard/settings#account-profile">personal information</Link> before sharing can take effect.</p>}</>;
}
