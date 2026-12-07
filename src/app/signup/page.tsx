"use client";
import Link from "next/link";
import { FormEvent,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function SignupPage(){
 const [name,setName]=useState("");const [email,setEmail]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [message,setMessage]=useState("");const [error,setError]=useState("");const [loading,setLoading]=useState(false);
 const router=useRouter();
 async function submit(e:FormEvent){e.preventDefault();setLoading(true);setError("");setMessage("");
  try {
   const confirmationUrl = new URL("/auth/callback", window.location.origin);
   confirmationUrl.searchParams.set("next", "/dashboard");
   const supabase=createClient();
   const {data,error}=await supabase.auth.signUp({
    email,
    password,
    options:{
     data:{full_name:name,phone},
     emailRedirectTo:confirmationUrl.toString()
    }
   });
   if(error){setError(error.message);return;}
   if(data.user){setMessage("Your request has been received. If email confirmation is enabled, please confirm your email before signing in. Membership status is pending club approval.");}
   router.refresh();
  } catch {
   setError("We couldn't submit your request. Check your connection and try again.");
  } finally {
   setLoading(false);
  }
 }
 return <main className="flex min-h-screen items-center justify-center px-5 py-12"><div className="panel w-full max-w-xl p-7 md:p-10"><Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Back to home</Link><div className="eyebrow">Join our community</div><h1 className="serif mt-2 text-4xl text-[#102b3f]">Membership access</h1><p className="mt-3 leading-7 text-slate-500">Create an account to request access to the Idanre Jubilant Club member portal. Membership status remains subject to club approval.</p>
 <form onSubmit={submit} className="mt-7 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium sm:col-span-2">Full name<input className="field mt-2" required value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label className="text-sm font-medium">Email address<input className="field mt-2" type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label><label className="text-sm font-medium">Phone number<input className="field mt-2" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel"/></label><label className="text-sm font-medium sm:col-span-2">Create password<input className="field mt-2" type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/><span className="mt-1 block text-xs text-slate-400">Use at least 8 characters.</span></label>{error&&<p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{message&&<p role="status" className="sm:col-span-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}<button disabled={loading} className="btn btn-primary sm:col-span-2 disabled:opacity-60">{loading?"Submitting request…":"Create account"}</button></form><p className="mt-6 text-center text-sm text-slate-500">Already registered? <Link href="/login" className="font-semibold text-[#075e4b]">Sign in</Link></p></div></main>
}
