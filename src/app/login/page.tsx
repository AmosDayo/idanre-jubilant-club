"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AccessField from "@/components/AccessField";
import { normalizeEmail, emailValidationMessage } from "@/lib/email-validation.mjs";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";

function getMemberReturnPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return "/dashboard";

  let destination:URL;try{destination=new URL(next,window.location.origin);}catch{return "/dashboard";}
  const allowedRoots = [
    "/application-status",
    "/events",
    "/dashboard",
    "/members",
    "/resources",
    "/updates",
  ];
  const isAllowed = allowedRoots.some(
    (root) =>
      destination.pathname === root ||
      destination.pathname.startsWith(`${root}/`),
  );

  return destination.origin === window.location.origin && isAllowed
    ? `${destination.pathname}${destination.search}${destination.hash}`
    : "/dashboard";
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [needsInvitationRenewal, setNeedsInvitationRenewal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const router = useRouter();
  const inFlight=useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    try {
      const saved = localStorage.getItem("ijc.rememberedEmail");
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch {}
    if (params.get("expired"))
      setNotice("Your session expired after inactivity. Sign in to continue.");
    if (params.get("error") === "invitation") {
      setNeedsInvitationRenewal(true);
      setError(
        "That invitation or confirmation link could not be verified. Use the confirmation renewal page or try signing in again.",
      );
    }
    if (params.get("password") === "updated") {
      setNotice(
        "Your password has been updated. Sign in with your new password.",
      );
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(inFlight.current)return;
    const address = normalizeEmail(email);
    if (!address) { setError(emailValidationMessage); return; }
    inFlight.current=true;
    setEmail(address);
    setError("");
    setNotice("");
    setCanResendConfirmation(false);
    setNeedsInvitationRenewal(false);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: address,
          password,
        });
      if (signInError || !data.user) {
        const isUnconfirmed = signInError?.code === "email_not_confirmed";
        setCanResendConfirmation(isUnconfirmed);
        setError(
          isUnconfirmed
            ? "Confirm your email address before signing in. You can request a new confirmation link below."
            : "We couldn't sign you in. Check your email and password, then try again.",
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,membership_status")
        .eq("id", data.user.id)
        .single();
      if (profileError || !profile) {
        console.error(
          "Unable to load the member profile after sign-in.",
          profileError,
        );
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError)
          console.error(
            "Unable to end a session with a missing member profile.",
            signOutError,
          );
        setError(
          signOutError
            ? "We couldn't load your member profile or safely end this session. Contact a club administrator."
            : "Your account is signed in, but its member profile isn't ready. Contact a club administrator.",
        );
        return;
      }

      try {
        if (remember) localStorage.setItem("ijc.rememberedEmail", address);
        else localStorage.removeItem("ijc.rememberedEmail");
      } catch {}
      router.replace(
        profile.role === "admin"
          ? "/admin-security"
          : ["Pending","Rejected","Suspended"].includes(profile.membership_status)
            ? "/application-status"
            : getMemberReturnPath(),
      );
      router.refresh();
    } catch (failure) {
      console.error("Unable to sign in.", failure);
      setError(
        "We couldn't complete sign-in. Check your connection and try again.",
      );
    } finally {
      inFlight.current=false;
      setLoading(false);
    }
  }

  async function resendConfirmation() {
    if(inFlight.current)return;
    const address = normalizeEmail(email);
    if (!address) { setError(emailValidationMessage); return; }
    inFlight.current=true;
    setEmail(address);
    setError("");
    setNotice("");
    setResending(true);
    try {
      const response=await fetch("/api/auth/confirmation-renewal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"renew",email:address})});
      if(!response.ok)throw new Error("Unable to request a confirmation link");
      setCanResendConfirmation(false);
      setNotice(
        "If this address is eligible, a new link will be sent. If you recently requested one, check your inbox and spam folder.",
      );
    } catch (failure) {
      console.error("Unable to resend the email confirmation.", failure);
      setError(
        "We couldn't send a confirmation link. Check your connection and try again.",
      );
    } finally {
      inFlight.current=false;
      setResending(false);
    }
  }

  return (
    <main>
      <Link className="access-back" href="/">
        <ArrowLeft size={16} /> Back to home
      </Link>
      <div className="access-kicker">Member portal</div>
      <h1>Welcome back</h1>
      <p>Sign in to your private club dashboard.</p>
      <form method="post" onSubmit={submit} aria-busy={loading}>
        <AccessField
          kind="email"
          label="Email address"
          value={email}
          change={setEmail}
          disabled={loading||resending}
        />
        <AccessField
          kind="password"
          label="Password"
          value={password}
          change={setPassword}
          disabled={loading||resending}
        />
        <div className="access-pair">
          <label>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                setRemember(e.target.checked);
                if (!e.target.checked)
                  try {
                    localStorage.removeItem("ijc.rememberedEmail");
                  } catch {}
              }}
            />{" "}
            Remember my email
          </label>
          <Link href="/forgot-password">Forgot password?</Link>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700"
          >
            {error}
          </p>
        )}
        {needsInvitationRenewal && (
          <Link href="/confirmation-renewal" className="text-sm font-semibold text-[#075e4b] underline underline-offset-2">Renew an expired confirmation link</Link>
        )}
        {canResendConfirmation && (
          <button
            type="button"
            disabled={resending || loading}
            onClick={() => void resendConfirmation()}
            className="text-sm font-semibold text-[#075e4b] underline underline-offset-2 disabled:opacity-60"
          >
            {resending
              ? "Sending confirmation link…"
              : "Resend confirmation email"}
          </button>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 p-3 text-sm leading-6 text-emerald-800"
          >
            {notice}
          </p>
        )}

        <button className="access-primary" disabled={loading || resending}>
          {loading ? (
            <>
              <LoaderCircle className="animate-spin" />
              Signing in…
            </>
          ) : (
            <>
              Sign in securely <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>
      <div className="access-switch">
        New to the club? <Link href="/signup">Apply for membership</Link>
      </div>
    </main>
  );
}
