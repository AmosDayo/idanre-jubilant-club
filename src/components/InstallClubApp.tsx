"use client";

import Link from "next/link";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {CheckCircle2,Download,Ellipsis,Share,Smartphone} from "lucide-react";
import ClubMark from "@/components/ClubMark";

type InstallEvent=Event&{prompt:()=>Promise<unknown>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>};
type Platform="ios"|"android"|"desktop";
type InstallState={ready:boolean;installed:boolean;available:boolean;busy:boolean;platform:Platform;notice:string;install:()=>Promise<void>};
const InstallContext=createContext<InstallState>({ready:false,installed:false,available:false,busy:false,platform:"desktop",notice:"",install:async()=>{}});

// Capture the browser event at the application root, not only after visiting Settings.
// A prompt is consumed once and is invoked directly from a real user gesture.
export function ClubInstallProvider({children}:{children:ReactNode}){
 const deferred=useRef<InstallEvent|null>(null),inFlight=useRef(false),accepted=useRef(false);
 const [ready,setReady]=useState(false),[installed,setInstalled]=useState(false),[available,setAvailable]=useState(false),[busy,setBusy]=useState(false),[platform,setPlatform]=useState<Platform>("desktop"),[notice,setNotice]=useState("");
 useEffect(()=>{
  const standalone=window.matchMedia("(display-mode: standalone)");
  const fullscreen=window.matchMedia("(display-mode: fullscreen)");
  const nav=navigator as Navigator&{standalone?:boolean};
  const sync=()=>setInstalled(accepted.current||standalone.matches||fullscreen.matches||nav.standalone===true);
  const capture=(event:Event)=>{event.preventDefault();if(accepted.current)return;deferred.current=event as InstallEvent;setAvailable(true);};
  const complete=()=>{accepted.current=true;deferred.current=null;setAvailable(false);setInstalled(true);setNotice("Installation accepted. Open Jubilant from your home screen or app launcher.");};
  window.addEventListener("beforeinstallprompt",capture);
  window.addEventListener("appinstalled",complete);
  standalone.addEventListener("change",sync);
  fullscreen.addEventListener("change",sync);
  const ios=/iPhone|iPad|iPod/i.test(nav.userAgent)||(/Macintosh/i.test(nav.userAgent)&&nav.maxTouchPoints>1);
  setPlatform(ios?"ios":/Android/i.test(nav.userAgent)?"android":"desktop");
  sync();setReady(true);
  return()=>{window.removeEventListener("beforeinstallprompt",capture);window.removeEventListener("appinstalled",complete);standalone.removeEventListener("change",sync);fullscreen.removeEventListener("change",sync);};
 },[]);
 const install=useCallback(async()=>{
  const event=deferred.current;
  if(!event||inFlight.current)return;
  inFlight.current=true;deferred.current=null;setAvailable(false);setBusy(true);setNotice("");
  try{
   await event.prompt();
   const choice=await event.userChoice;
   if(choice.outcome==="accepted"){accepted.current=true;setInstalled(true);setNotice("Installation accepted. Look for Jubilant on your home screen or app launcher.");}
   else setNotice("Installation cancelled. You can still use your browser menu to install.");
  }catch{setNotice("The browser could not open its install prompt. Follow the browser instructions below.");}
  finally{inFlight.current=false;setBusy(false);}
 },[]);
 return <InstallContext.Provider value={{ready,installed,available,busy,platform,notice,install}}>{children}</InstallContext.Provider>;
}

// Keep the navigation compact and hide installation promotion inside the installed app.
export function InstallAppLink({className="",onNavigate}:{className?:string;onNavigate?:()=>void}){
 const {installed}=useContext(InstallContext);
 if(installed)return null;
 return <Link href="/install" className={className} onClick={onNavigate}><Download size={17} aria-hidden="true"/><span>Install app</span></Link>;
}

export default function InstallClubApp({dedicated=false,compact=false}:{dedicated?:boolean;compact?:boolean}){
 const {ready,installed,available,busy,platform,notice,install}=useContext(InstallContext);
 if(compact)return <div className="prefs-install"><strong>{!ready?"Checking installation…":installed?"App mode or installation accepted":"Install Jubilant"}</strong><p>{installed?"Open Jubilant from your home screen or launcher.":"Use the same secure club account in a standalone app window."}</p>{ready&&!installed&&available&&<button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void install()}>{busy?"Opening…":"Install app"}</button>}{ready&&!installed&&!available&&<Link href="/install" className="acct-action">Installation instructions <Download size={16}/></Link>}{notice&&<p role="status">{notice}</p>}</div>;
 if(installed&&!dedicated)return null;
 return <section className={dedicated?"ijc-install-card":"panel p-4 my-4 ijc-install-card"} aria-labelledby={dedicated?"club-install-title":"club-settings-install-title"}>
  <div className="ijc-install-identity">
   <ClubMark size={76}/>
   <div><p className="ijc-install-kicker">IDANRE JUBILANT CLUB</p><h2 id={dedicated?"club-install-title":"club-settings-install-title"}>{installed?"Jubilant is ready":"Install Jubilant"}</h2><p>Your club, always within reach.</p></div>
  </div>
  {installed?<div className="ijc-install-status" role="status"><CheckCircle2 size={22} aria-hidden="true"/><div><strong>App mode or installation accepted</strong><p>Open Jubilant from your home screen or app launcher.</p></div></div>:<>
   <p className="ijc-install-intro">Install directly from your browser for a home-screen icon, a standalone app window and the same secure club account. No app store or separate registration is needed.</p>
   {ready&&available&&<button className="btn btn-primary ijc-install-action" type="button" disabled={busy} onClick={()=>void install()}><Download size={19} aria-hidden="true"/>{busy?"Opening installation…":"Install app"}</button>}
   {busy&&<p role="status">Opening the browser installation dialog…</p>}
   {ready&&!available&&!busy&&<div className="ijc-install-steps">
    {platform==="ios"?<><h3><Share size={20} aria-hidden="true"/> Install on iPhone or iPad</h3><ol><li>Open this website in Safari.</li><li>Tap Share (or the browser menu, then Share).</li><li>Choose Add to Home Screen, enable Open as Web App if offered, then tap Add.</li></ol></>:
     platform==="android"?<><h3><Ellipsis size={20} aria-hidden="true"/> Install on Android</h3><ol><li>Open this website in Chrome.</li><li>Tap the three-dot browser menu.</li><li>Choose Install app or Add to Home screen, then confirm installation.</li></ol></>:
     <><h3><Smartphone size={20} aria-hidden="true"/> Install from your browser</h3><ol><li>Open this website in Chrome or Microsoft Edge.</li><li>Use the install icon in the address bar or the browser menu.</li><li>Choose Install app and confirm.</li></ol><p>On a phone, use Chrome on Android or Safari on iPhone and follow its home-screen installation option.</p></>}
   </div>}
   {!ready&&<p role="status">Checking your browser installation options…</p>}
   <p className="ijc-install-privacy">Updates are delivered through the website when you reopen the app. An internet connection is required for private records, payments and voting.</p>
  </>}
  {notice&&<p role="status" className="ijc-install-notice">{notice}</p>}
  {dedicated&&<Link href="/" className="btn btn-outline ijc-install-action">Continue to website</Link>}
 </section>;
}
