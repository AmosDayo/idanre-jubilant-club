"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ShieldCheck, ArrowLeft } from "lucide-react";

export default function LoginPage() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  const router=useRouter();
  async function submit(e:FormEvent){e.preventDefault();setError("");setLoading(true);
    try {
      const supabase=createClient();
      const {data,error}=await supabase.auth.signInWithPassword({email,password});
      if(error){setError("We couldn't sign you in. Check your email and password, then try again.");return;}
      const {data:profile}=await supabase.from("profiles").select("role").eq("id",data.user.id).single();
      router.replace(profile?.role==="admin"?"/admin":"/dashboard");router.refresh();
    } catch {
      setError("We couldn't complete sign-in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }
  return <main className="grid min-h-screen bg-[#f7f7f2] md:grid-cols-2">
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#102b3f] p-12 text-white md:flex"><Link href="/" className="serif text-xl">Idanre Jubilant Club</Link><div className="relative z-10 max-w-lg"><div className="eyebrow !text-[#d8bd76]">A private members’ community</div><h1 className="serif mt-5 text-5xl leading-tight">Your club.<br/><i className="text-[#d8bd76]">Your community.</i></h1><p className="mt-5 leading-8 text-white/85">Stay connected to the people, commitments and moments that matter.</p></div><div className="text-xs text-white/75">Secure member access · Built around trust</div><div className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full border border-[#d8bd76]/20"/></aside>
    <section className="flex items-center justify-center px-6 py-14"><div className="w-full max-w-md"><Link href="/" className="mb-12 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Back to home</Link><div className="mb-8 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5efe9] text-[#075e4b]"><ShieldCheck/></div><div className="eyebrow">Member access</div><h2 className="serif mt-2 text-4xl text-[#102b3f]">Welcome back</h2><p className="mt-3 text-slate-500">Sign in to access your private club dashboard.</p>
      <form onSubmit={submit} className="mt-8 space-y-5"><label className="block text-sm font-medium">Email address<input className="field mt-2" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label className="block text-sm font-medium">Password<input className="field mt-2" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password"/></label>{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button disabled={loading} className="btn btn-primary w-full !py-3 disabled:opacity-60">{loading?"Signing you in…":"Sign in securely"}</button></form>
      <p className="mt-7 text-center text-sm text-slate-500">Need an account? <Link className="font-semibold text-[#075e4b]" href="/signup">Request membership access</Link></p><p className="mt-8 text-center text-xs leading-5 text-slate-400">Your membership information is protected by account-based access controls.</p>
    </div></section>
  </main>;
}
