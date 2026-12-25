"use client";
import { SiteText } from "@/components/SiteLanguage";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export default function PublicNavigationDisclosure({label,children,active=false}:{label:string;children:ReactNode;active?:boolean}){
 const ref=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
   const closeOutside=(event:PointerEvent)=>{if(event.target instanceof Node&&!ref.current?.contains(event.target)&&ref.current)ref.current.open=false;};
   const closeOnOther=(event:Event)=>{if((event as CustomEvent<HTMLDetailsElement>).detail!==ref.current&&ref.current)ref.current.open=false;};
   document.addEventListener("pointerdown",closeOutside);
   document.addEventListener("public-nav-open",closeOnOther);
   return()=>{document.removeEventListener("pointerdown",closeOutside);document.removeEventListener("public-nav-open",closeOnOther);};
 },[]);
 return <details ref={ref} className="public-nav-group" data-active={active} onToggle={event=>{if(event.currentTarget.open)document.dispatchEvent(new CustomEvent("public-nav-open",{detail:event.currentTarget}));}} onBlur={event=>{if(event.relatedTarget instanceof Node&&!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}} onClick={event=>{if(event.target instanceof Element&&event.target.closest("a"))event.currentTarget.open=false;}} onKeyDown={event=>{if(event.key==="Escape"&&event.currentTarget.open){event.preventDefault();event.currentTarget.open=false;event.currentTarget.querySelector("summary")?.focus();}}}>
  <summary><SiteText>{label}</SiteText><ChevronDown size={16} aria-hidden="true"/></summary>{children}
 </details>;
}
