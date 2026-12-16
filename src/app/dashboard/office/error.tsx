"use client";
import { useEffect } from "react";
import Link from "next/link";
export default function OfficeError({error,reset}:{error:Error & {digest?:string};reset:()=>void}) {
  useEffect(()=>{console.error("Club office rendering failed",error.name,error.digest||"");},[error]);
  return <main className="mx-auto max-w-3xl p-5 py-10"><section className="panel space-y-4 p-6">
    <div className="eyebrow">Club office</div><h1 className="serif text-3xl">Unable to display this page</h1>
    <p>The workspace could not be rendered. Your saved appointments and records have not been changed by this display error.</p>
    <div className="flex flex-wrap gap-3"><button className="btn btn-primary" onClick={reset}>Try again</button><button className="btn btn-outline" onClick={()=>window.location.reload()}>Reload page</button><Link className="btn btn-outline" href="/dashboard/office">Club office</Link></div>
  </section></main>;
}
