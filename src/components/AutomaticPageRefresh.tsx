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
 let edited=false;
 const dirty=(e:Event)=>{const el=e.target;if(el instanceof HTMLElement&&el.closest("form,[contenteditable=true]"))edited=true;};
 const clear=()=>{edited=false;};
 document.addEventListener("input",dirty,true);document.addEventListener("change",dirty,true);document.addEventListener("reset",clear,true);
 const stop=startAutoRefresh(()=>{if(inProgress.current||edited||document.activeElement?.matches("input,textarea,select,[contenteditable=true]")||document.querySelector("dialog[open]"))return;start(()=>router.refresh());},30000,false);
 return()=>{stop();document.removeEventListener("input",dirty,true);document.removeEventListener("change",dirty,true);document.removeEventListener("reset",clear,true);};
 },[path,router,start]);return null;
}
