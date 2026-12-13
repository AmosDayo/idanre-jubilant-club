"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft } from "lucide-react";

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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="panel w-full max-w-xl p-7 md:p-10">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-500"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to home
        </Link>
        <h1 className="serif mt-2 text-4xl text-[#102b3f]">
          Apply for membership
        </h1>
        <p className="mt-3 leading-7 text-slate-600">
          Request a member account for Idanre Jubilant Club. New requests start
          as Pending while club administrators review them.
        </p>

        <p className="mt-4 text-sm">
          All active members and verified administrators can see membership
          numbers, joining dates, attendance, club service, dues, historical
          contributions and outstanding balances. Personal sharing choices do
          not hide official records.{" "}
          <Link className="underline" href="/privacy">
            Read the membership and privacy notice
          </Link>
          .
        </p>
        <form
          onSubmit={submit}
          className="mt-7 grid gap-4 sm:grid-cols-2"
          aria-busy={loading}
        >
          <label
            htmlFor="signup-name"
            className="text-sm font-medium sm:col-span-2"
          >
            Full name
            <input
              id="signup-name"
              className="field mt-2"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
            />
          </label>
          <label htmlFor="signup-email" className="text-sm font-medium">
            Email address
            <input
              id="signup-email"
              className="field mt-2"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </label>
          <div>
            <label htmlFor="signup-phone" className="text-sm font-medium">
              Phone number{" "}
              <span className="font-normal text-slate-600">(optional)</span>
            </label>
            <input
              id="signup-phone"
              className="field mt-2"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              aria-describedby="signup-phone-hint"
            />
            <p
              id="signup-phone-hint"
              className="mt-1 text-sm leading-5 text-slate-600"
            >
              You and club administrators can see this number; it isn&apos;t
              shown in the member directory.
            </p>
          </div>
          <label
            htmlFor="signup-password"
            className="text-sm font-medium sm:col-span-2"
          >
            Create password
            <input
              id="signup-password"
              className="field mt-2"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              aria-describedby="signup-password-hint"
            />
            <span
              id="signup-password-hint"
              className="mt-1 block text-sm text-slate-600"
            >
              Use at least 8 characters.
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2"
            >
              {error}
            </p>
          )}
          {message && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 sm:col-span-2"
            >
              {message}
            </p>
          )}
          <button
            disabled={loading}
            className="btn btn-primary sm:col-span-2 disabled:opacity-60"
          >
            {loading ? "Submitting request…" : "Submit application"}
          </button>
        </form>

        <section
          aria-labelledby="membership-next-steps"
          className="mt-7 border-t border-slate-200 pt-5"
        >
          <h2
            id="membership-next-steps"
            className="font-semibold text-[#102b3f]"
          >
            What happens next
          </h2>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-sm leading-6 text-slate-600">
            <li>
              Check your email and follow a confirmation link if one is sent.
            </li>
            <li>
              Sign in to see your status; new requests start as Pending during
              the club&apos;s review.
            </li>
          </ol>
        </section>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#075e4b]">
            Member sign in
          </Link>
          {" · "}
          <Link
            href="/forgot-password"
            className="font-semibold text-[#075e4b]"
          >
            Reset password
          </Link>
        </p>
      </div>
    </main>
  );
}
