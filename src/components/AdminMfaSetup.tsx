"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import SignOutButton from "@/components/SignOutButton";

type Stage = "enroll" | "challenge" | "verify";

export default function AdminMfaSetup({ email }: { email: string }) {
  const [stage, setStage] = useState<Stage>("enroll");
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function checkFactors() {
      try {
        const { data, error: factorsError } = await createClient().auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const verified = data.totp.find((factor) => factor.status === "verified");
        if (active && verified) {
          setFactorId(verified.id);
          setStage("challenge");
        }
      } catch (failure) {
        console.error("Unable to check administrator authenticator status.", failure);
        if (active) setError("Authenticator status could not be checked. Try continuing again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void checkFactors();
    return () => { active = false; };
  }, []);

  async function beginEnrollment() {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;

      const verified = factors.totp.find((factor) => factor.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        setStage("challenge");
        return;
      }

      const pendingFactors = factors.totp.filter((factor) => factor.status !== "verified");
      for (const factor of pendingFactors) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (removeError) throw removeError;
      }

      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Idanre Club admin (${email})`
      });
      if (enrollError) throw enrollError;
      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setStage("verify");
    } catch (failure) {
      console.error("Unable to start administrator authenticator setup.", failure);
      setError("Authenticator setup could not be started. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode() {
    if (!factorId || !/^\d{6,8}$/.test(code)) {
      setError("Enter the current 6–8 digit code from your authenticator app.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code
      });
      if (verifyError) throw verifyError;

      router.replace("/admin");
      router.refresh();
    } catch (failure) {
      console.error("Unable to verify administrator authenticator code.", failure);
      setError("That code could not be verified. Check your authenticator clock and try the current code again.");
      setCode("");
    } finally {
      setLoading(false);
    }
  }

  return <main className="min-h-screen bg-[#f7f7f2]">
    <header className="border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
        <div><p className="serif text-xl">Idanre Jubilant Club</p><p className="mt-1 text-xs text-amber-400">ADMIN SECURITY</p></div>
        <SignOutButton/>
      </div>
    </header>
    <section className="mx-auto max-w-xl px-5 py-12 sm:py-16">
      <div className="panel p-6 sm:p-8">
        <h1 className="serif text-3xl text-[#102b3f]">Secure administrator access</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Administrator accounts must verify a time-based code from an authenticator app before accessing member records or club controls.</p>

        {stage === "enroll" && <div className="mt-7">
          <h2 className="font-semibold text-slate-900">Set up an authenticator</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Use an authenticator app such as Google Authenticator, Microsoft Authenticator, or 1Password. You will scan a QR code and confirm a code from the app.</p>
          <button type="button" disabled={loading} onClick={() => void beginEnrollment()} className="btn btn-primary mt-5 disabled:opacity-60">{loading ? "Checking authenticator…" : "Set up authenticator"}</button>
        </div>}

        {stage === "challenge" && <div className="mt-7">
          <h2 className="font-semibold text-slate-900">Verify your authenticator</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Enter the current code for your administrator authenticator.</p>
          <label htmlFor="admin-mfa-code" className="mt-5 block text-sm font-medium">Authenticator code</label>
          <input id="admin-mfa-code" className="field mt-2 max-w-xs tracking-[0.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}/>
          <button type="button" disabled={loading || code.length < 6} onClick={() => void verifyCode()} className="btn btn-primary mt-4 disabled:opacity-60">{loading ? "Verifying…" : "Verify and continue"}</button>
        </div>}

        {stage === "verify" && <div className="mt-7">
          <h2 className="font-semibold text-slate-900">Scan and confirm</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Scan this code with your authenticator app. Keep the setup key private.</p>
          {qrCode && <Image src={qrCode} alt="QR code for the administrator authenticator" width={192} height={192} unoptimized className="mt-5 rounded-xl border border-slate-200 bg-white p-3"/>}
          <label htmlFor="admin-mfa-secret" className="mt-5 block text-sm font-medium">Setup key</label>
          <code id="admin-mfa-secret" className="mt-2 block break-all rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{secret}</code>
          <label htmlFor="admin-mfa-enroll-code" className="mt-5 block text-sm font-medium">Authenticator code</label>
          <input id="admin-mfa-enroll-code" className="field mt-2 max-w-xs tracking-[0.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}/>
          <button type="button" disabled={loading || code.length < 6} onClick={() => void verifyCode()} className="btn btn-primary mt-4 disabled:opacity-60">{loading ? "Verifying…" : "Enable MFA and continue"}</button>
        </div>}

        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </div>
    </section>
  </main>;
}
