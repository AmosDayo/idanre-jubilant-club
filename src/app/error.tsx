"use client";
import {useEffect} from "react";
import Link from "next/link";
export default function PageError({reset}:{error:Error & {digest?:string};reset:()=>void}){
 useEffect(()=>{const run=()=>{if(navigator.onLine&&document.visibilityState==="visible")reset();};const t=setInterval(run,15000);window.addEventListener("online",run);return()=>{clearInterval(t);window.removeEventListener("online",run);};},[reset]);
 return <main className="mx-auto max-w-2xl p-8"><h1 className="serif text-3xl">Temporarily unavailable</h1><p role="status">The page will attempt to reconnect automatically. Saved records remain on the server.</p><Link href="/">Return home</Link></main>;
}
