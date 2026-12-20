"use client";
import {useEffect,useId,useState,useRef} from "react";
import { Accessibility, Eye, Gauge, Layers2, Move, Type } from "lucide-react";
import {createClient} from "@/lib/supabase/client";
import {defaults,normalizePreferences,readPreferences,savePreferences,applyPreferences,preferenceEvent,preferenceKey,type AccessibilityPreferences} from "@/lib/accessibility";
export function AccessibilityRuntime(){
 const [offline,setOffline]=useState(false);
 useEffect(()=>{const sync=()=>applyPreferences(readPreferences());const connectivity=()=>setOffline(!navigator.onLine);sync();connectivity();if("serviceWorker" in navigator&&window.isSecureContext)void navigator.serviceWorker.register("/ijc-offline-worker.js").catch(()=>{});const storage=(e:StorageEvent)=>{if(e.key===preferenceKey||e.key===null)sync();};window.addEventListener("storage",storage);window.addEventListener("online",connectivity);window.addEventListener("offline",connectivity);return()=>{window.removeEventListener("storage",storage);window.removeEventListener("online",connectivity);window.removeEventListener("offline",connectivity);};},[]);
 return offline?<div className="ijc-offline" role="status">You are offline. Reconnect before sending payments, votes or changes. Saved records are on the server.</div>:null;
}
export default function AccessibilityControls({compact=false}:{compact?:boolean}){
 const [prefs,setPrefs]=useState(defaults),[notice,setNotice]=useState(""),[account,setAccount]=useState(false),[saving,setSaving]=useState(false);const revision=useRef(0);
 useEffect(()=>{setPrefs(readPreferences());const sync=()=>setPrefs(readPreferences());window.addEventListener("storage",sync);let alive=true;const db=createClient();const start=revision.current;void (async()=>{const {data:{user}}=await db.auth.getUser();if(!alive||!user)return;setAccount(true);if(compact)return;const r=await db.from("member_accessibility_preferences").select("preferences").eq("member",user.id).maybeSingle();if(alive&&revision.current===start&&!r.error&&r.data){const p=normalizePreferences(r.data.preferences);setPrefs(p);savePreferences(p);}})().catch(()=>{});return()=>{alive=false;window.removeEventListener("storage",sync);};},[compact]);
 function update<K extends keyof AccessibilityPreferences>(key:K,value:AccessibilityPreferences[K]){revision.current++;const next=normalizePreferences({...prefs,[key]:value});setPrefs(next);setNotice(savePreferences(next)?"Preference saved on this device.":"Applied for this page; device storage is unavailable.");}
 async function syncAccount(){setSaving(true);try{const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)throw Error("Sign in required");const r=await db.from("member_accessibility_preferences").upsert({member:user.id,preferences:prefs,updated_at:new Date().toISOString()},{onConflict:"member"});if(r.error)throw r.error;setNotice("Preferences saved to your account. Open settings on another device to restore them.");}catch{setNotice("Account sync unavailable. Your device preferences remain active.");}finally{setSaving(false);}}
 const id = useId();
 const options = [
   { key: "contrast", label: "High contrast", description: "Makes text and controls easier to distinguish.", Icon: Eye },
   { key: "motion", label: "Reduce motion", description: "Limits animations and transitions.", Icon: Move },
   { key: "simple", label: "Simplified member dashboard", description: "Shows fewer sections on the member dashboard.", Icon: Layers2 },
   { key: "lowData", label: "Low-data mode", description: "Reduces background refreshes while keeping essential controls active.", Icon: Gauge },
 ] as const;
 return (
   <section className={compact ? "ijc-access-options" : "panel ijc-access-options ijc-access-panel mt-6"} aria-labelledby={id}>
     <header className={compact ? undefined : "ijc-access-header"}>
       {!compact && <span className="ijc-access-icon" aria-hidden="true"><Accessibility size={25} /></span>}
       <div>
         <h2 id={id} className="serif text-2xl">Accessibility preferences</h2>
         <p>Changes apply on this device. Save them to your account to restore them on another device.</p>
       </div>
     </header>
     <div className={compact ? "grid gap-3" : "ijc-access-reading"}>
       <fieldset>
         <legend>{!compact && <Type size={17} aria-hidden="true" />} Text size</legend>
         <div className="ijc-size-options">
           {(["standard","large","extra"] as const).map(size => (
             <label key={size}><input type="radio" name={id+"-size"} checked={prefs.size===size} onChange={()=>update("size",size)} />
               <span>{size==="extra"?"Extra large":size==="large"?"Large":"Standard"}</span>
             </label>
           ))}
         </div>
       </fieldset>
       <label className="ijc-access-language">
         <span>Help language / Èdè ìrànlọ́wọ́</span>
         <select className="field" value={prefs.language||"en"} onChange={e=>update("language",e.target.value==="yo"?"yo":"en")}>
           <option value="en">English</option><option value="yo">Yorùbá</option>
         </select>
       </label>
     </div>
     <div className={compact ? "grid gap-2" : "ijc-access-switches"}>
       {options.map(({key,label,description,Icon}) => (
         <label className="ijc-access-choice" key={key}>
           <input type="checkbox" checked={prefs[key]} onChange={e=>update(key,e.target.checked)} />
           {!compact && <Icon size={18} aria-hidden="true" />}
           <span>{label}{(!compact || key==="lowData") && <small>{description}</small>}</span>
         </label>
       ))}
     </div>
     <div className={compact ? "flex flex-wrap gap-2" : "ijc-access-actions"}>
       {account && <button type="button" className="btn btn-primary" disabled={saving} onClick={()=>void syncAccount()}>{saving?"Saving…":"Save preferences to my account"}</button>}
       <button type="button" className="btn btn-outline" onClick={()=>{revision.current++;setPrefs(defaults);setNotice(savePreferences(defaults)?"Default preferences restored.":"Defaults applied for this page.");}}>Restore defaults</button>
     </div>
     <p role="status" className="ijc-access-notice">{notice}</p>
   </section>
 );
}
