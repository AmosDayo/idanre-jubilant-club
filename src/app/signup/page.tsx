"use client";

import Link from "next/link";
import { FormEvent, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AccessField from "@/components/AccessField";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";

function getSignupErrorMessage(code?: string): string {
  if (code === "weak_password") {
    return "Choose a stronger password and try again.";
  }
  if (code === "over_email_send_rate_limit") {
    return "A confirmation email was sent recently. Wait a few minutes before trying again.";
  }
  return "We couldn't process your request. Check the details and try again. If you already have an account, sign in or reset your password.";
}

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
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
    if (loading) return;
    if (step < 4) {
      move(step + 1);
      return;
    }
    if (!name.trim()) return move(0);
    if (!email.trim()) return move(1);
    if (password.length < 8) return move(3);
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const confirmationUrl = new URL("/auth/callback", window.location.origin);
      confirmationUrl.searchParams.set("next", "/dashboard");
      const supabase = createClient();
      const { error: signupError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim(), phone: phone.trim() || null },
          emailRedirectTo: confirmationUrl.toString(),
        },
      });

      if (signupError) {
        setError(getSignupErrorMessage(signupError.code));
        return;
      }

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
      setLoading(false);
    }
  }

  const titles = [
    "Your name",
    "Contact details",
    "Club membership",
    "Create a password",
    "Review your details",
  ];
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
        Apply for membership <span>{step + 1} / 5</span>
      </div>
      <div
        className="access-progress"
        role="progressbar"
        aria-label="Application progress"
        aria-valuenow={step + 1}
        aria-valuemin={0}
        aria-valuemax={5}
      >
        {titles.map((title, i) => (
          <i key={title} data-active={i <= step} />
        ))}
      </div>
      <h1 ref={heading} tabIndex={-1} aria-live="polite">
        {titles[step]}
      </h1>
      <form method="post" onSubmit={submit} aria-busy={loading}>
        <div key={step} className="access-step">
          {step === 0 && (
            <>
              <p>
                Enter your full name as it should appear in the club register.
              </p>
              <AccessField
                signup
                kind="name"
                label="Full name"
                value={name}
                change={setName}
              />
            </>
          )}
          {step === 1 && (
            <>
              <p>
                Use an email address you can access to confirm your account.
              </p>
              <AccessField
                signup
                kind="email"
                label="Email address"
                value={email}
                change={setEmail}
              />
              <AccessField
                signup
                kind="tel"
                label="Phone number (optional)"
                value={phone}
                change={setPhone}
              />
            </>
          )}
          {step === 2 && (
            <>
              <p>
                New applications start as <strong>Pending</strong>. Club
                administrators review each request before granting member
                access.
              </p>
              <div className="access-note">
                <strong>What other members can see</strong>
                <p>
                  Active members and verified administrators can see membership
                  numbers, joining dates, attendance, service, dues, historical
                  contributions and outstanding balances. Personal sharing
                  settings do not hide these records.
                </p>
                <Link href="/privacy" target="_blank" rel="noopener">
                  Membership and privacy notice ↗
                </Link>
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <p>
                Use at least 8 characters. A long, unique passphrase is best.
              </p>
              <AccessField
                signup
                kind="password"
                label="Create password"
                value={password}
                change={setPassword}
              />
              <div role="status" className="access-meter">
                <meter
                  min={0}
                  max={3}
                  value={strength}
                  aria-label="Estimated password strength"
                />{" "}
                {password.length
                  ? ["Too short", "Basic", "Good", "Strong"][strength]
                  : "Password strength"}
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <p>Check your details before sending your application.</p>
              <dl>
                {[
                  ["Full name", name, 0],
                  ["Email address", email, 1],
                  ["Phone", phone.trim() || "Not provided", 1],
                  ["Password", "••••••••", 3],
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
            {step === 4 && <Link href="/forgot-password">Reset password</Link>}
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
            disabled={loading || (step === 3 && password.length < 8)}
          >
            {loading ? (
              <>
                <LoaderCircle className="animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                {step === 4 ? "Submit application" : "Continue"}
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
