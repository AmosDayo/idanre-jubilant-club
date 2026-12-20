import {Inbox} from "lucide-react";
import MembershipWorkspaceTabs from "@/components/MembershipWorkspaceTabs";
import { SiteText } from "@/components/SiteLanguage";
import AdminApplications from "@/components/AdminApplications";
import { createClient } from "@/lib/supabase/server";

export default async function AdminApplicationsPage() {
  const supabase = await createClient();
  const { data: applications, error } = await supabase
    .from("profiles")
    .select("id,full_name,email,created_at")
    .eq("membership_status", "Pending")
    .eq("role", "member")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Unable to load membership applications.", error);
    throw new Error("Unable to load membership applications.");
  }

  return (
    <div className="pd-page premium-admin pd-applications mx-auto max-w-7xl px-4 py-7 sm:px-5 sm:py-9">
      <header className="premium-hero">
        <div className="min-w-0">
          <h1><SiteText>Membership management</SiteText></h1>
          <p>Review new accounts before granting access to member resources and event RSVPs.</p>
        </div>
        <div className="premium-hero-emblem"><Inbox size={42} aria-hidden="true" /></div>
      </header>
      <MembershipWorkspaceTabs active="applications" />
      <section className="premium-panel pd-register" aria-label="Membership applications">
        <AdminApplications initialApplications={applications || []} />
      </section>
    </div>
  );
}
