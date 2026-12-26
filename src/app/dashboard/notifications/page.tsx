import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import NotificationsList from "@/components/NotificationsList";

export default async function NotificationsPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const [{ data: profile, error: profileError }, { data: notifications, error: notificationsError }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase
      .from("notifications")
      .select("id,title,body,href,created_at,read_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100)
  ]);
  if (profileError || notificationsError) {
    console.error("Unable to load member notifications.", { profileError, notificationsError });
    throw new Error("Unable to load your notifications.");
  }

  return <>
    <RoleNavigation userId={user.id} role={profile.role}/>
    <main className="min-h-screen bg-[#f7f7f2]">
      <div className="mx-auto max-w-4xl px-5 py-10">
        <h1 className="serif text-4xl text-[#102b3f]">Notifications</h1>
        <p className="mt-2 text-slate-600">Meeting invitations, payment updates and club announcements, gathered in one place.</p>
        <Link className="btn btn-outline mt-4 inline-flex" href="/dashboard/settings">Manage delivery preferences</Link><section className="panel mt-7 p-5 sm:p-8"><NotificationsList userId={user.id} initial={notifications || []}/></section>
      </div>
    </main>
  </>;
}
