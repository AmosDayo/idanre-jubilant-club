"use client";

import Link from "next/link";
import { FormEvent, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AccessField from "@/components/AccessField";
import { normalizeEmail, emailValidationMessage, signupErrorMessage } from "@/lib/email-validation.mjs";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shareBirthday,setShareBirthday]=useState(true);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight=useRef(false);
  function move(n: number) {
    setError("");
    setStep(n);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading||inFlight.current) return;
    const address = normalizeEmail(email);
    if (step === 0 || step === 2) {
      if (!name.trim()) {
        move(0);
        setError("Enter your full name.");
        return;
      }
      if (!address) {
        move(0);
        setError(emailValidationMessage);
        return;
      }
      setEmail(address);
    }
    if (step < 2) {
      move(step + 1);
      return;
    }
    if (!address) return;
    if (password.length < 8) {
      move(1);
      setError("Choose a password with at least 8 characters.");
      return;
    }
    inFlight.current=true;
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const confirmationUrl = new URL("/auth/callback", window.location.origin);
      confirmationUrl.searchParams.set("next", "/dashboard");
      const prepared=await fetch("/api/auth/confirmation-renewal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"prepare",email:address})});
      if(prepared.ok){
        const {reference}=await prepared.json();
        if(typeof reference==="string")confirmationUrl.searchParams.set("renewal",reference);
      }
      const supabase = createClient();
      const { error: signupError } = await supabase.auth.signUp({
        email: address,
        password,
        options: {
          data: { full_name: name.trim(), phone: phone.trim() || null, birthday_policy:"v2", birthday_sharing:shareBirthday },
          emailRedirectTo: confirmationUrl.toString(),
        },
      });

      if (signupError) {
        // Safe diagnostic metadata only: no email address, password or raw error body.
        console.warn("Membership signup rejected.", { code: signupError.code, status: signupError.status });
        if (signupError.code === "email_address_invalid") move(0);
        setError(signupErrorMessage(signupError.code));
        return;
      }

      setPassword("");
      setMessage(
        "If a new account can be created with this email, check your inbox for any confirmation step. After signing in, you can see your membership status. New requests start as Pending while the club reviews them.",
      );
      router.refresh();
    } catch (failure) {
      console.error("Unable to submit a membership application.", failure);
      setError(
        "We couldn't submit your request. Check your connection and try again.",
      );
    } finally {
      inFlight.current=false;
      setLoading(false);
    }
  }

  const titles=["Your details","Account security","Review application"];
  const strength =
    password.length < 8
      ? 0
      : 1 +
        Number(password.length >= 12) +
        Number(
          password.length >= 16 ||
            (/[A-Z]/.test(password) &&
              /[0-9]/.test(password) &&
              /[^A-Za-z0-9]/.test(password)),
        );
  if (message)
    return (
      <main role="status">
        <div className="access-success">
          <Check size={34} />
        </div>
        <div className="access-kicker">Membership application</div>
        <h1>Request submitted</h1>
        <p>{message}</p>
        <Link className="access-primary" href="/login">
          Go to sign in <ArrowRight size={18} />
        </Link>
      </main>
    );
  return (
    <main>
      <Link className="access-back" href="/">
        <ArrowLeft size={16} /> Back to home
      </Link>
      <div className="access-pair access-kicker">
        Apply for membership <span>{step + 1} / 3</span>
      </div>
      <div
        className="access-progress"
        role="progressbar"
        aria-label="Application progress"
        aria-valuenow={step + 1}
        aria-valuemin={0}
        aria-valuemax={3}
      >
        {titles.map((title, i) => (
          <i key={title} data-active={i <= step} />
        ))}
      </div>
      <div className="access-step-labels">{titles.map((title,i)=><span key={title} data-current={i===step}>{title}</span>)}</div>
      <h1 ref={heading} tabIndex={-1} aria-live="polite">
        {titles[step]}
      </h1>
      <form method="post" onSubmit={submit} aria-busy={loading}>
        <div key={step} className="access-step">
          {step===0&&<><p>Enter your name and contact details for the club register.</p><AccessField signup kind="name" label="Full name" value={name} change={setName}/><AccessField signup kind="email" label="Email address" value={email} change={setEmail}/><p className="text-sm">Use any valid email provider, including Gmail, Yahoo, Outlook or your work email.</p><AccessField signup kind="tel" label="Phone (optional)" value={phone} change={setPhone}/></>}
          {step===1&&<><p>Choose a unique password with at least 8 characters.</p><AccessField signup kind="password" label="Create password" value={password} change={setPassword}/><div role="status" className="access-meter"><meter min={0} max={3} value={strength} aria-label="Estimated password strength"/> {" "}{password.length?["Too short","Basic","Good","Strong"][strength]:"Password strength"}</div><div className="access-note"><strong>Membership and privacy</strong><p>Applications start as Pending. Active members and verified administrators can see membership numbers, joining dates, attendance, service, dues, historical contributions and outstanding balances. Personal sharing settings do not hide these records.</p><Link href="/privacy" target="_blank" rel="noopener">Read the privacy notice ↗</Link></div></>}
          {step === 2 && (
            <>
              <p>Check your details before sending your application.</p><div className="access-note"><label className="flex items-start gap-3"><input type="checkbox" checked={shareBirthday} onChange={e=>setShareBirthday(e.target.checked)}/><span><strong>Share my birthday with approved club members</strong><span className="block text-sm">Once you add your birthday, the club can announce the day and month automatically. Your birth year and age stay private. Uncheck to keep it private; change anytime in settings.</span></span></label></div>
              <dl>
                {[
                  ["Full name", name, 0],
                  ["Email address", email, 0],
                  ["Phone", phone.trim() || "Not provided", 0],
                  ["Password", "••••••••", 1],
                ].map(([label, value, index]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{String(value).trim()}</dd>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => move(Number(index))}
                      aria-label={"Edit " + label}
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            {step === 2 && <Link href="/forgot-password">Reset password</Link>}
          </p>
        )}
        <div className="access-actions">
          {step > 0 && (
            <button
              type="button"
              disabled={loading}
              onClick={() => move(step - 1)}
            >
              Back
            </button>
          )}
          <button
            className="access-primary"
            type="submit"
            disabled={loading || (step === 1 && password.length < 8)}
          >
            {loading ? (
              <>
                <LoaderCircle className="animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                {step === 2 ? "Submit application" : "Continue"}
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </div>
      </form>
      <div className="access-switch">
        Already a member? <Link href="/login">Sign in</Link>
      </div>
    </main>
  );
}
