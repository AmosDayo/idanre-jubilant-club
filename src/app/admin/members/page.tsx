import AdminMembers from "@/components/AdminMembers";
import { createClient } from "@/lib/supabase/server";

export default async function AdminMembersPage() {
  const supabase = await createClient();
  const [{ data: { user } }, { data: members, error }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("id,full_name,email,phone,role,membership_status,join_date,membership_number").order("full_name")
  ]);
  if (error) {
    console.error("Unable to load administrator member directory.", error);
    throw new Error("Unable to load member management.");
  }

  return <div className="mx-auto max-w-7xl px-5 py-9">
    <div className="eyebrow">Membership administration</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Member directory</h1>
    <p className="mt-2 text-slate-500">Invite members, manage membership status and roles, and inspect individual progress.</p>
    <section className="panel mt-7 p-5 md:p-7"><AdminMembers initialMembers={members || []} currentUserId={user?.id || ""}/></section>
  </div>;
}
