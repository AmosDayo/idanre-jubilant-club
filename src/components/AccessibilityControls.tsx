"use client";
import {useEffect,useState} from "react";
import {defaults,readPreferences,savePreferences,applyPreferences,preferenceEvent,preferenceKey,type AccessibilityPreferences} from "@/lib/accessibility";
export function AccessibilityRuntime(){
 const [offline,setOffline]=useState(false);
 useEffect(()=>{const sync=()=>applyPreferences(readPreferences());const connectivity=()=>setOffline(!navigator.onLine);sync();connectivity();const storage=(e:StorageEvent)=>{if(e.key===preferenceKey||e.key===null)sync();};window.addEventListener("storage",storage);window.addEventListener("online",connectivity);window.addEventListener("offline",connectivity);return()=>{window.removeEventListener("storage",storage);window.removeEventListener("online",connectivity);window.removeEventListener("offline",connectivity);};},[]);
 return offline?<div className="ijc-offline" role="status">You are offline. Reconnect before sending payments, votes or changes. Saved records are on the server.</div>:null;
}
export default function AccessibilityControls({compact=false}:{compact?:boolean}){
 const [prefs,setPrefs]=useState(defaults),[notice,setNotice]=useState("");
 useEffect(()=>{setPrefs(readPreferences());const sync=()=>setPrefs(readPreferences());window.addEventListener("storage",sync);return()=>window.removeEventListener("storage",sync);},[]);
 function update<K extends keyof AccessibilityPreferences>(key:K,value:AccessibilityPreferences[K]){const next={...prefs,[key]:value};setPrefs(next);setNotice(savePreferences(next)?"Preference saved on this device.":"Applied for this page; device storage is unavailable.");}
 const options=[["contrast","High contrast"],["motion","Reduce motion"],["simple","Simplified member dashboard"],["lowData","Low-data mode"]] as const;
 return <section className={compact?"ijc-access-options":"panel ijc-access-options mt-6 p-6"} aria-label="Accessibility preferences"><h2 className="serif text-2xl">Accessibility preferences</h2><p>Make Jubilant easier to read and use. These settings are saved on this device, not in your membership record.</p><fieldset><legend>Text size</legend><div className="ijc-size-options">{(["standard","large","extra"] as const).map(size=><label key={size}><input type="radio" name="ijc-text-size" checked={prefs.size===size} onChange={()=>update("size",size)}/>{size==="extra"?"Extra large":size==="large"?"Large":"Standard"}</label>)}</div></fieldset>{options.map(([key,label])=><label className="ijc-access-choice" key={key}><input type="checkbox" checked={prefs[key]} onChange={e=>update(key,e.target.checked)}/><span>{label}{key==="lowData"&&<small>Reduces automatic read refreshes. Essential security and financial controls stay active.</small>}</span></label>)}<button type="button" className="btn btn-outline" onClick={()=>{setPrefs(defaults);setNotice(savePreferences(defaults)?"Default preferences restored.":"Defaults applied for this page.");}}>Restore defaults</button><p role="status">{notice}</p></section>;
}
