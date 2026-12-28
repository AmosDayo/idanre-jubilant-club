"use client";
import {useEffect,useState} from "react";
import {Smartphone} from "lucide-react";
export default function PushPreferences({premium=false}:{premium?:boolean}={}){
 const [enabled,setEnabled]=useState(false),[supported,setSupported]=useState(false),[registered,setRegistered]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[publicKey,setPublicKey]=useState("");
 async function request(body:object){const r=await fetch("/api/notifications/push",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok)throw Error();return r.json();}
 useEffect(()=>{let live=true;async function load(){const capable="serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;setSupported(capable);if(!capable)return;try{const r=await fetch("/api/notifications/push",{cache:"no-store"}),v=await r.json();if(!live||!r.ok)return;setEnabled(v.enabled===true);setPublicKey(v.publicKey||"");const reg=await navigator.serviceWorker.getRegistration("/");const sub=await reg?.pushManager.getSubscription();if(sub){const status=await request({action:"status",endpoint:sub.endpoint});if(live)setRegistered(status.registered===true);}}catch{if(live)setNotice("Device notification settings unavailable.");}}void load();return()=>{live=false;};},[]);
 async function toggle(){
 if(busy||!supported)return;setBusy(true);setNotice("");let created:PushSubscription|null=null;
 try{
 if(!registered){if(!enabled||!publicKey)throw Error();const permission=await Notification.requestPermission();if(permission!=="granted"){setNotice("Notification permission was not granted.");return;}}
 const reg=await navigator.serviceWorker.getRegistration("/")||await navigator.serviceWorker.register("/ijc-offline-worker.js",{scope:"/",updateViaCache:"none"});const ready=await navigator.serviceWorker.ready;let sub=await ready.pushManager.getSubscription();
 if(registered){if(sub){await request({action:"disable",endpoint:sub.endpoint});await sub.unsubscribe();}setRegistered(false);setNotice("Device notifications disabled.");return;}
 const key=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(publicKey.length/4)*4,"=")),c=>c.charCodeAt(0));
 if(sub&&sub.options.applicationServerKey){const current=new Uint8Array(sub.options.applicationServerKey);if(current.length!==key.length||current.some((v,i)=>v!==key[i])){await sub.unsubscribe();sub=null;}}
 if(!sub){sub=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=sub;}
 const v=await request({action:"enable",...sub.toJSON()});if(v.registered!==true)throw Error();setRegistered(true);setNotice("Device notification subscription saved.");void reg;
 }catch{if(created)await created.unsubscribe().catch(()=>{});setNotice("Device notification settings could not be changed.");}finally{setBusy(false);}
 }
 return <section className={premium?"nc-channel":"panel mt-6 p-6"}><div className={premium?"nc-channel-head":"flex items-center gap-3"}><span className={premium?"nc-icon":""}><Smartphone size={22}/></span><div><h2 className="serif text-2xl">Device push notifications</h2>{premium&&<p>{registered?"Enabled on this device":"Not enabled on this device"}</p>}</div></div><p className="text-sm mt-2">Optional generic alerts when new unread club notices are available. Background delivery uses the daily club scheduler, not instant delivery. No personal, financial or meeting details appear on the lock screen. Alerts can arrive after sign-out; disable them on shared devices.</p>
 {!supported?<p>Push is not supported on this browser. On supported iPhones, install the club web app first.</p>:!enabled&&!registered?<p>Background push delivery is not currently configured.</p>:<button type="button" className={premium?"nc-button nc-secondary":"btn btn-outline mt-3"} disabled={busy} onClick={()=>void toggle()}>{busy?"Updating…":registered?"Disable on this device":"Enable on this device"}</button>}
 {notice&&<p role="status" className="mt-2">{notice}</p>}</section>;
}
