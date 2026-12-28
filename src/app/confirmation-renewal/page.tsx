"use client";
import Link from "next/link";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowLeft,Mail,MailCheck,LoaderCircle} from "lucide-react";
import AccessField from "@/components/AccessField";
import {normalizeEmail,emailValidationMessage} from "@/lib/email-validation.mjs";

export default function ConfirmationRenewalPage(){
 const [email,setEmail]=useState(""),[state,setState]=useState<"checking"|"ready"|"sending"|"accepted"|"failed">("checking");
 const [validationError,setValidationError]=useState("");
 const started=useRef(false),inFlight=useRef(false);
 async function renew(payload:{reference:string}|{email:string}){
   if(inFlight.current)return;
   inFlight.current=true;setState("sending");
   try{
     const response=await fetch("/api/auth/confirmation-renewal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"renew",...payload})});
     if(!response.ok)throw new Error("Renewal unavailable");
     setState("accepted");
   }catch{setState("failed");}
   finally{inFlight.current=false;}
 }
 useEffect(()=>{
   if(started.current)return;started.current=true;
   const reference=new URLSearchParams(window.location.search).get("renewal");
   // Strip the opaque reference immediately, including from history/referrers.
   window.history.replaceState(null,"",window.location.pathname);
   if(reference)void renew({reference});else setState("ready");
 },[]);
 function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const address=normalizeEmail(email);if(!address){setValidationError(emailValidationMessage);return;}setValidationError("");setEmail(address);void renew({email:address});}
 const busy=state==="checking"||state==="sending";
 return <main className="flex min-h-screen items-center justify-center bg-[#f7f7f2] px-5 py-12">
   <section className="panel w-full max-w-md p-7 md:p-10">
     <Link href="/login" className="access-back"><ArrowLeft size={16} aria-hidden="true"/> Back to sign in</Link>
     <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5efe9] text-[#075e4b]">{state==="accepted"?<MailCheck aria-hidden="true"/>:<Mail aria-hidden="true"/>}</div>
     <div className="eyebrow">Secure member onboarding</div>
     <h1 className="serif mt-2 text-4xl text-[#102b3f]">{state==="accepted"?"Confirmation renewal requested":"Renew your confirmation link"}</h1>
     {busy?<p role="status" className="mt-4 flex items-center gap-2 text-sm leading-6 text-slate-600"><LoaderCircle size={18} className="animate-spin" aria-hidden="true"/> Requesting a fresh confirmation email…</p>:
     <>
       {state==="accepted"?<div role="status" className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">If your account is awaiting confirmation, a fresh link will be sent to your registered email. Check your inbox and spam folder, including any recently sent confirmation. Open the newest link to create your password. Already confirmed? Sign in instead.</div>:
       <p className="mt-3 text-sm leading-6 text-slate-600">Your previous confirmation link may have expired. Enter your registered email below to receive a new link without creating another account.</p>}
       {state==="failed"&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">We couldn’t request a new link. Please try again.</p>}
       <form onSubmit={submit} className="mt-6 space-y-4">
         <AccessField kind="email" label="Registered email address" value={email} change={setEmail}/>
         {validationError&&<p role="alert" className="text-sm text-red-700">{validationError}</p>}
         <button className="btn btn-primary w-full !py-3" type="submit"><Mail size={17} aria-hidden="true"/>{state==="accepted"?"Try another confirmation request":"Send new confirmation link"}</button>
         <p className="text-xs leading-5 text-slate-500">For security, renewal attempts are limited to one every five minutes. Use the newest email.</p>
       </form>
       <div className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-[#075e4b]">Already confirmed? Sign in</Link></div>
     </>}
   </section>
 </main>;
}
