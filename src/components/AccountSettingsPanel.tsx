"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {ChevronDown,ChevronRight} from "lucide-react";
import Link from "next/link";
export function SettingsPanel({id,title,description,icon,children}:{id:string;title:string;description:string;icon:ReactNode;children:ReactNode}){
 const ref=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{const open=()=>{if(location.hash==="#"+id&&ref.current){ref.current.open=true;requestAnimationFrame(()=>ref.current?.scrollIntoView({block:"start"}));}};open();window.addEventListener("hashchange",open);return()=>window.removeEventListener("hashchange",open);},[id]);
 return <details id={id} className="prefs-disclosure" ref={ref}><summary className="prefs-row" data-disclosure-icon="custom"><span className="prefs-icon" aria-hidden="true">{icon}</span><span className="prefs-copy"><strong>{title}</strong><small>{description}</small></span><ChevronDown className="prefs-chevron" size={18} aria-hidden="true"/></summary><div className="prefs-body">{children}</div></details>;
}
export function SettingsLink({id,title,description,icon,href}:{id?:string;title:string;description:string;icon:ReactNode;href:string}){
 return <Link id={id} href={href} className="prefs-row prefs-row-link"><span className="prefs-icon" aria-hidden="true">{icon}</span><span className="prefs-copy"><strong>{title}</strong><small>{description}</small></span><ChevronRight size={18} aria-hidden="true"/></Link>;
}
