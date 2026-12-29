import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import RoleNavigation from "@/components/RoleNavigation";
import Birthdays from "./Birthdays";
import { CalendarCheck, ArrowRight, Cake } from "lucide-react";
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
      <main id="main-content" tabIndex={-1} className="bc-page">
        <header className="bc-hero"><Cake size={34}/><div><span className="bc-kicker">IDANRE JUBILANT CLUB · COMMUNITY</span><h1>Birthdays &amp; celebrations</h1><p>Celebrating the people who make our club special.</p></div></header>
        <Birthdays />
        <section id="attendance" className="panel community-attendance p-6"><div><div className="eyebrow">Participation</div><h2 className="text-xl font-bold">My attendance</h2><div className="community-metric">{count ?? "—"}</div><p className="text-sm">Events attended</p></div><CalendarCheck size={32} aria-hidden="true"/><a className="btn btn-outline" href="/events">Upcoming events and RSVPs <ArrowRight size={16}/></a></section>
      </main>
    </>
  );
}
