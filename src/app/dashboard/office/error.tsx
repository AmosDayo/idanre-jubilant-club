"use client";
import { useEffect } from "react";
import Link from "next/link";
export default function OfficeError({error,reset}:{error:Error & {digest?:string};reset:()=>void}) {
  useEffect(()=>{console.error("Club office rendering failed",error.name,error.digest||"");const timer=setInterval(()=>{if(navigator.onLine&&document.visibilityState==="visible")reset();},15000);const online=()=>reset();window.addEventListener("online",online);return()=>{clearInterval(timer);window.removeEventListener("online",online);};},[error,reset]);
  return <main className="mx-auto max-w-3xl p-5 py-10"><section className="panel space-y-4 p-6">
    <div className="eyebrow">Club office</div><h1 className="serif text-3xl">Unable to display this page</h1>
    <p>The workspace could not be rendered. Your saved appointments and records have not been changed by this display error.</p>
    <div className="flex flex-wrap gap-3"><p role="status">Restoring the workspace automatically…</p><Link className="btn btn-outline" href="/dashboard/office">Club office</Link></div>
  </section></main>;
}
