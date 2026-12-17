import {Inbox} from "lucide-react";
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

  return <main className="pd-page premium-admin pd-applications mx-auto max-w-5xl px-5 py-9"><header className="premium-hero"><div><div className="premium-kicker">MEMBERSHIP ADMINISTRATION</div><h1>Membership applications</h1><p>Review new member accounts. Approved members gain access to member-only resources and event RSVPs.</p></div><div className="premium-hero-emblem"><Inbox size={42}/></div></header><section className="premium-panel pd-register"><AdminApplications initialApplications={applications || []}/></section>
  </main>;
}
