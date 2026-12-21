"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SiteText, useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";

export default function RetryBilling() {
  const router = useRouter();
  const language = useSiteLanguage();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function retry() {
    if (pending || !confirm(siteLabel("Retry billing for the current month?", language))) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/automation/retry-billing", { method: "POST" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Unable to retry billing.");
      }
      setMessage("Billing retry completed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to retry billing.");
    } finally {
      setPending(false);
      router.refresh();
    }
  }

  return (
    <div className="mt-3">
      <button type="button" className="btn btn-outline min-h-11" disabled={pending} onClick={retry}>
        <SiteText>{pending ? "Retrying billing…" : "Retry billing"}</SiteText>
      </button>
      {message && <p className="mt-2" role="status"><SiteText>{message}</SiteText></p>}
    </div>
  );
}
