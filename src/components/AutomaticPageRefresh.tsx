"use client";
import {useEffect,useTransition,useRef} from "react";
import {usePathname,useRouter} from "next/navigation";
import {startAutoRefresh} from "@/lib/auto-refresh";
export default function AutomaticPageRefresh(){
 const path=usePathname(),router=useRouter(),[pending,start]=useTransition(),inProgress=useRef(false);
 useEffect(()=>{inProgress.current=pending;},[pending]);
 useEffect(()=>{
 // Refresh server-rendered read views without replacing the document. Client workspaces
 // synchronize their own data; do not remount recorders, auth flows or editors.
 const readView=path==="/"||/^\/(members|events|updates|resources|knowledge)(\/|$)/.test(path)||["/dashboard","/dashboard/notifications","/dashboard/community","/admin","/admin/members","/admin/applications","/admin/audit-log","/admin/automation"].includes(path);
 if(!readView)return;
 let edited=false,disposed=false;
 const automation=path==="/admin/automation";
 const blocked=()=>edited||Boolean(document.activeElement?.matches("input,textarea,select,[contenteditable=true]"))||Boolean(document.querySelector("dialog[open]"));
 const active=()=>navigator.onLine&&document.visibilityState!=="hidden"&&!blocked();
 const sync=()=>{if(automation&&!disposed)document.documentElement.dataset.ijcAutoRefresh=active()?"active":"inactive";};
 const later=()=>queueMicrotask(sync);
 const dirty=(e:Event)=>{const el=e.target;if(el instanceof HTMLElement&&el.closest("form,[contenteditable=true]"))edited=true;sync();};
 const clear=()=>{edited=false;later();};
 document.addEventListener("input",dirty,true);document.addEventListener("change",dirty,true);document.addEventListener("reset",clear,true);
 const events=["visibilitychange","focusin","focusout","toggle","close"] as const;
 if(automation){for(const event of events)document.addEventListener(event,later,true);window.addEventListener("online",sync);window.addEventListener("offline",sync);sync();}
 const stop=startAutoRefresh(()=>{sync();if(inProgress.current||!active())return;start(()=>router.refresh());},30000,false);
 return()=>{disposed=true;stop();document.removeEventListener("input",dirty,true);document.removeEventListener("change",dirty,true);document.removeEventListener("reset",clear,true);if(automation){for(const event of events)document.removeEventListener(event,later,true);window.removeEventListener("online",sync);window.removeEventListener("offline",sync);delete document.documentElement.dataset.ijcAutoRefresh;}};
 },[path,router,start]);return null;
}
