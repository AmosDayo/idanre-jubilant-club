"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";

function getMemberReturnPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return "/dashboard";

  const destination = new URL(next, window.location.origin);
  const allowedRoots = ["/events","/dashboard", "/members", "/resources", "/updates"];
  const isAllowed = allowedRoots.some((root) =>
    destination.pathname === root || destination.pathname.startsWith(`${root}/`)
  );

  return destination.origin === window.location.origin && isAllowed
    ? `${destination.pathname}${destination.search}${destination.hash}`
    : "/dashboard";
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "invitation") {
      setError("That invitation or confirmation link could not be verified. Ask a club administrator for a new invitation, or try signing in again.");
    }
    if (params.get("password") === "updated") {
      setNotice("Your password has been updated. Sign in with your new password.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setCanResendConfirmation(false);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (signInError || !data.user) {
        const isUnconfirmed = signInError?.code === "email_not_confirmed";
        setCanResendConfirmation(isUnconfirmed);
        setError(isUnconfirmed
          ? "Confirm your email address before signing in. You can request a new confirmation link below."
          : "We couldn't sign you in. Check your email and password, then try again.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,membership_status")
        .eq("id", data.user.id)
        .single();
      if (profileError || !profile) {
        console.error("Unable to load the member profile after sign-in.", profileError);
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) console.error("Unable to end a session with a missing member profile.", signOutError);
        setError(signOutError
          ? "We couldn't load your member profile or safely end this session. Contact a club administrator."
          : "Your account is signed in, but its member profile isn't ready. Contact a club administrator.");
        return;
      }

      router.replace(profile.role === "admin"
        ? "/admin-security"
        : profile.membership_status === "Rejected"
          ? "/application-status"
          : getMemberReturnPath());
      router.refresh();
    } catch (failure) {
      console.error("Unable to sign in.", failure);
      setError("We couldn't complete sign-in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    setError("");
    setNotice("");
    setResending(true);
    try {
      const confirmationUrl = new URL("/auth/callback", window.location.origin);
      confirmationUrl.searchParams.set("next", "/dashboard");
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: confirmationUrl.toString() }
      });
      if (resendError) throw resendError;
      setCanResendConfirmation(false);
      setNotice("If this address has a pending confirmation, a new link has been sent. Check your inbox and spam folder.");
    } catch (failure) {
      console.error("Unable to resend the email confirmation.", failure);
      setError("We couldn't send a confirmation link. Check your connection and try again.");
    } finally {
      setResending(false);
    }
  }

  return <main className="grid min-h-screen bg-[#f7f7f2] md:grid-cols-2">
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#102b3f] p-12 text-white md:flex">
      <Link href="/" className="serif text-xl">Idanre Jubilant Club</Link>
      <div className="relative z-10 max-w-lg">
        <div className="eyebrow !text-[#d8bd76]">A private members’ community</div>
        <h1 className="serif mt-5 text-5xl leading-tight">Your club.<br/><i className="text-[#d8bd76]">Your community.</i></h1>
        <p className="mt-5 leading-8 text-white/85">Stay connected to the people, commitments and moments that matter.</p>
      </div>
      <div className="text-xs text-white/75">Secure member access · Built around trust</div>
      <div aria-hidden="true" className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full border border-[#d8bd76]/20"/>
    </aside>
    <section className="flex items-center justify-center px-6 py-14">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-12 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16} aria-hidden="true"/> Back to home</Link>
        <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e5efe9] text-[#075e4b]"><ShieldCheck aria-hidden="true"/></div>
        <div className="eyebrow">Member access</div>
        <h2 className="serif mt-2 text-4xl text-[#102b3f]">Welcome back</h2>
        <p className="mt-3 text-slate-500">Sign in to access your private club dashboard.</p>
        <form onSubmit={submit} className="mt-8 space-y-5" aria-busy={loading}>
          <label htmlFor="login-email" className="block text-sm font-medium">Email address
            <input id="login-email" className="field mt-2" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/>
          </label>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium">Password</label>
            <div className="relative mt-2">
              <input id="login-password" className="field pr-12" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password"/>
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-[#075e4b] focus-visible:outline">
                {showPassword ? <EyeOff size={18} aria-hidden="true"/> : <Eye size={18} aria-hidden="true"/>}
              </button>
            </div>
            <div className="mt-2 text-right"><Link className="text-sm font-semibold text-[#075e4b] underline-offset-2 hover:underline" href="/forgot-password">Forgot password?</Link></div>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}
          {canResendConfirmation && <button type="button" disabled={resending || loading} onClick={() => void resendConfirmation()} className="text-sm font-semibold text-[#075e4b] underline underline-offset-2 disabled:opacity-60">{resending ? "Sending confirmation link…" : "Resend confirmation email"}</button>}
          {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">{notice}</p>}
          <button disabled={loading || resending} className="btn btn-primary w-full !py-3 disabled:opacity-60">{loading ? "Signing you in…" : "Sign in securely"}</button>
        </form>
        <p className="mt-7 text-center text-sm text-slate-500">Need an account? <Link className="font-semibold text-[#075e4b]" href="/signup">Request membership access</Link></p>
        <p className="mt-8 text-center text-xs leading-5 text-slate-400">Your membership information is protected by account-based access controls.</p>
      </div>
    </section>
  </main>;
}

