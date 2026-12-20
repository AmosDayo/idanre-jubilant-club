import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import RoleNavigation from "@/components/RoleNavigation";
import Birthdays from "./Birthdays";
import { CalendarCheck, ArrowRight, Users } from "lucide-react";
export default async function Community() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await db
    .from("profiles")
    .select("full_name,membership_status,role,join_date")
    .eq("id", user.id)
    .single();
  if (!p || !(await db.rpc("finance_allowed")).data)
    redirect(p?.role === "admin" ? "/admin-security" : "/dashboard");
  const { count } = await db
    .from("event_attendance")
    .select("id", { head: true, count: "exact" })
    .eq("member_id", user.id);
  return (
    <>
      <RoleNavigation role={p.role} userId={user.id} />
      <main className="community-page mx-auto max-w-5xl space-y-6 px-5 py-10">
        <header className="rounded-3xl bg-[#102b3f] p-5 text-white sm:p-8">
          <Users className="mb-4 text-amber-200" aria-hidden="true" />
          <h1 className="serif text-3xl sm:text-4xl">Birthdays &amp; celebrations</h1>
          <p className="mt-3 break-words font-semibold">{p.full_name}</p>
          <p className="mt-1 text-sm text-slate-200">
            Membership · {p.membership_status}
            {p.join_date && " · Joined " + p.join_date}
          </p>
        </header>
        <section id="attendance" className="panel community-attendance p-6"><div><div className="eyebrow">Participation</div><h2 className="text-xl font-bold">My attendance</h2><div className="community-metric">{count ?? "—"}</div><p className="text-sm">Events attended</p></div><CalendarCheck size={32} aria-hidden="true"/><a className="btn btn-outline" href="/events">Upcoming events and RSVPs <ArrowRight size={16}/></a></section>
        <Birthdays />
      </main>
    </>
  );
}
