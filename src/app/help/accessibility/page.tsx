import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import AccessibilityControls from "@/components/AccessibilityControls";
import RoleNavigation from "@/components/RoleNavigation";
import { SiteText } from "@/components/SiteLanguage";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Accessibility | Idanre Jubilant Club" };

export default async function AccessibilityPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  const { data: profile } = user
    ? await db.from("profiles").select("role, membership_status").eq("id", user.id).maybeSingle()
    : { data: null };
  const portalRole = profile && (profile.role === "admin" || profile.membership_status !== "Rejected")
    ? profile.role
    : undefined;

  return (
    <>
      {user && portalRole && <RoleNavigation role={portalRole} userId={user.id} />}
      <main id="main-content" tabIndex={-1} className="ijc-access-page ijc-v5-shell">
        <header className="ijc-v5-hero">
          <Link className="ijc-access-back" href={portalRole ? "/dashboard/help" : "/"}>
            <ChevronLeft size={18} aria-hidden="true" />
            <SiteText>{portalRole ? "Help" : "Home"}</SiteText>
          </Link>
          <p className="ijc-v5-kicker">IDANRE JUBILANT CLUB · ACCESSIBILITY</p>
          <h1><SiteText>Accessibility</SiteText></h1>
          <p className="mt-2 max-w-prose leading-6 text-slate-200">
            <SiteText>Adjust how the club website looks and behaves on your device.</SiteText>
          </p>
        </header>
        <AccessibilityControls memberId={user?.id} />
        <p className="ijc-v5-note"><SiteText>Yorùbá is available in navigation and accessibility settings. Some page content is still in English.</SiteText></p>
      </main>
    </>
  );
}
