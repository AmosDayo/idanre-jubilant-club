"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState, useRef } from "react";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {renewalPath,isExpiredConfirmation} from "@/lib/confirmation-renewal.mjs";

export default function ResetPasswordPage() {
  const [invitation, setInvitation] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight=useRef(false);

  useEffect(() => {
    let active = true;
    const query=new URLSearchParams(window.location.search);
    const params = new URLSearchParams(window.location.hash.slice(1));
    const isInvitation=query.get("invite")==="1"||["invite","signup","email"].includes(params.get("type")||"");
    setInvitation(isInvitation);
    // An expired implicit link must never fall through to an existing session.
    if(params.has("error")||params.has("error_code")||query.has("error")||query.has("error_code")){
      const expired=isExpiredConfirmation(params)||isExpiredConfirmation(query);
      window.location.replace(isInvitation?renewalPath(query.get("renewal"),expired):"/forgot-password?error=expired");
      return;
    }
    const supabase = createClient();
    async function checkLink(){
      const access_token=params.get("access_token"),refresh_token=params.get("refresh_token");
      if(access_token&&refresh_token&&["invite","signup","email","recovery"].includes(params.get("type")||"")){
        const {error}=await supabase.auth.setSession({access_token,refresh_token});
        query.delete("renewal");
        window.history.replaceState(null,"",window.location.pathname+(query.size?"?"+query.toString():""));
        if(error)throw error;
      }
      return supabase.auth.getUser();
    }
    void checkLink().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) console.error("Unable to check the password reset session.", sessionError);
      setHasSession(Boolean(data.user) && !sessionError);
      setCheckingSession(false);
    }).catch((failure) => {
      if (!active) return;
      console.error("Unable to check the password reset session.", failure);
      setHasSession(false);
      setCheckingSession(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(inFlight.current||!hasSession||password.length<8)return;
    setError("");
    if (password !== confirmation) {
      setError("The passwords don’t match. Check both fields and try again.");
      return;
    }

    inFlight.current=true;setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");setConfirmation("");
      const {error:signOutError}=await supabase.auth.signOut({scope:"local"});
      if(signOutError){setError("Password updated, but automatic sign-out failed. Sign out manually before continuing.");}
      setUpdated(true);
    } catch (failure) {
      console.error("Unable to update the member password.", failure);
      setError("This reset link may have expired. Request a new one and try again.");
    } finally {
      inFlight.current=false;setSaving(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f7f2] px-5 py-12">
    <section className="panel w-full max-w-md p-7 md:p-10">
      <Link href="/login" className="access-back"><ArrowLeft size={16} aria-hidden="true"/> Back to sign in</Link>
      <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5efe9] text-[#075e4b]"><ShieldCheck aria-hidden="true"/></div>
      <div className="eyebrow">{invitation?"Welcome to the club":"Account recovery"}</div>
      <h1 className="serif mt-2 text-4xl text-[#102b3f]">{invitation?"Create your password":"Choose a new password"}</h1>
      {checkingSession ? <p role="status" className="mt-4 text-sm text-slate-600">Verifying your secure link…</p>
        : updated ? <div className="mt-5 space-y-5">
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">{invitation?"Your account password is ready. You can now sign in.":"Your password has been updated."}</p>
          {error&&<p role="alert">{error}</p>}
          <Link href="/login?password=updated" className="btn btn-primary w-full">Sign in with your new password</Link>
        </div>
        : !hasSession ? <div className="mt-5 space-y-5">
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-950">This link is invalid or has expired. Request a new link to continue.</p>
          <Link href={invitation?"/confirmation-renewal":"/forgot-password"} className="btn btn-primary w-full">{invitation?"Renew confirmation link":"Request a new reset link"}</Link>
        </div>
        : <form onSubmit={submit} className="mt-6 space-y-5" aria-busy={saving}>
          <p className="text-sm leading-6 text-slate-600">Choose a password with at least 8 characters.</p>
          <div>
            <label htmlFor="new-password" className="block text-sm font-medium">New password</label>
            <div className="relative mt-2">
              <input id="new-password" className="field pr-12" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)}/>
              <button type="button" aria-label={showPassword ? "Hide passwords" : "Show passwords"} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-[#075e4b] focus-visible:outline">
                {showPassword ? <EyeOff size={18} aria-hidden="true"/> : <Eye size={18} aria-hidden="true"/>}
              </button>
            </div>
          </div>
          <label htmlFor="confirm-password" className="block text-sm font-medium">Confirm new password
            <input id="confirm-password" className="field mt-2" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)}/>
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}
          <button disabled={saving} className="btn btn-primary w-full !py-3 disabled:opacity-60">{saving ? "Updating password…" : invitation ? "Create password" : "Update password"}</button>
        </form>}
    </section>
  </main>;
}
