"use client";
import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {Cake,ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
import type {BirthdayPreferences as Prefs} from "@/lib/birthday-centre";
import "@/app/dashboard/community/celebrations.css";
export default function BirthdayPreferences({onChange}:{onChange?:()=>void}){
 const [prefs,setPrefs]=useState<Prefs|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),lock=useRef(false);
 useEffect(()=>{let live=true;void createClient().rpc("club_birthday_preferences",{p_share:null,p_notices:null}).then(r=>{if(!live)return;if(r.error||!r.data)setError("Birthday preferences unavailable.");else setPrefs(r.data);});return()=>{live=false;};},[]);
 async function save(share:boolean|null,notices:boolean|null){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{const r=await createClient().rpc("club_birthday_preferences",{p_share:share,p_notices:notices});if(r.error||!r.data)throw Error();setPrefs(r.data);onChange?.();}catch{setError("Unable to save your birthday preference.");}finally{lock.current=false;setBusy(false);}}
 return <section className="bc-panel bc-preferences"><h2><Cake size={22}/> Birthday preferences</h2><p>Only your name and birthday day/month are shared. Your age and birth year stay private. Previously delivered notices remain in recipients’ history.</p>{error&&<p role="alert">{error}</p>}{prefs?<><label><input type="checkbox" checked={prefs.sharing} disabled={busy} onChange={e=>void save(e.target.checked,null)}/><span><strong>Share my birthday with members</strong><small>Allows the club to announce your birthday automatically.</small></span></label><label><input type="checkbox" checked={prefs.notices} disabled={busy} onChange={e=>void save(null,e.target.checked)}/><span><strong>Receive birthday and wish notifications</strong><small>In-app notices and opted-in email or push where configured.</small></span></label>{!prefs.has_date&&<p className="bc-note"><ShieldCheck size={18}/> Add your date of birth privately before sharing can take effect. <Link href="/dashboard/settings#account-profile">Update profile</Link></p>}<p role="status">{busy?"Saving…":prefs.sharing?"Birthday sharing enabled.":"Birthday sharing disabled."}</p></>:!error&&<p role="status">Loading preferences…</p>}</section>;
}
