"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "expired") {
      setError("That password reset link has expired or was already used. Request a new link below.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const redirectTo = new URL("/auth/callback", window.location.origin);
      redirectTo.searchParams.set("next", "/reset-password");
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectTo.toString()
      });
      if (resetError) throw resetError;
      setNotice("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.");
    } catch (failure) {
      console.error("Unable to request a password reset.", failure);
      setError("We couldn't send a reset link. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f7f2] px-5 py-12">
    <section className="panel w-full max-w-md p-7 md:p-10">
      <Link href="/login" className="mb-10 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16} aria-hidden="true"/> Back to sign in</Link>
      <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5efe9] text-[#075e4b]"><ShieldCheck aria-hidden="true"/></div>
      <div className="eyebrow">Account recovery</div>
      <h1 className="serif mt-2 text-4xl text-[#102b3f]">Reset your password</h1>
      <p className="mt-3 leading-7 text-slate-600">Enter the email address linked to your member account. We’ll send you a secure reset link.</p>
      <form onSubmit={submit} className="mt-7 space-y-5" aria-busy={loading}>
        <label htmlFor="recovery-email" className="block text-sm font-medium">Email address
          <input id="recovery-email" className="field mt-2" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/>
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">{notice}</p>}
        <button disabled={loading} className="btn btn-primary w-full !py-3 disabled:opacity-60">
          <Mail size={17} aria-hidden="true"/>{loading ? "Sending reset link…" : "Send reset link"}
        </button>
      </form>
      <p className="mt-7 text-center text-sm text-slate-500">Remember your password? <Link href="/login" className="font-semibold text-[#075e4b]">Sign in</Link></p>
    </section>
  </main>;
}
