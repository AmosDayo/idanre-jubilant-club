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

  return <div className="mx-auto max-w-5xl px-5 py-9">
    <h1 className="serif text-4xl text-slate-900">Membership applications</h1>
    <p className="mt-2 text-slate-600">Review new member accounts. Approved members gain access to member-only resources and event RSVPs.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminApplications initialApplications={applications || []}/></section>
  </div>;
}
