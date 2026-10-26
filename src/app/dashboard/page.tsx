import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, CheckCircle2, CircleDollarSign, ShieldCheck, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import ProfileEditor from "@/components/ProfileEditor";
import MemberProgressManager, { type ProgressEntry } from "@/components/MemberProgressManager";

const money = (amount: number) => new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0
}).format(amount || 0);

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [{ data: profile, error: profileError }, { data: contributions, error: contributionsError }, { data: actions, error: actionsError }, { data: events, error: eventsError }, { data: progressData, error: progressError }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("contributions").select("id,title,amount,status,date,receipt_ref").eq("user_id", user.id).order("date", { ascending: false }),
    supabase.from("pending_actions").select("id,task_description,due_date,status").eq("user_id", user.id).order("due_date"),
    supabase.from("events").select("id,title,event_date,venue,category").gte("event_date", new Date().toISOString()).order("event_date").limit(5),
    supabase.from("member_progress").select("id,entry_type,title,description,amount,status,occurred_on").eq("member_id", user.id).order("occurred_on", { ascending: false })
  ]);
  if (profileError || contributionsError || actionsError || eventsError || progressError) {
    console.error("Unable to load member dashboard data.", { profileError, contributionsError, actionsError, eventsError, progressError });
    throw new Error("Unable to load member dashboard data.");
  }
  if (profile.role === "admin") redirect("/admin");

  const progress = (progressData || []) as ProgressEntry[];
  const paidTotal = (contributions || []).filter((entry) => entry.status === "Paid").reduce((sum, entry) => sum + Number(entry.amount), 0);
  const pendingCount = (contributions || []).filter((entry) => entry.status === "Pending").length;
  const attendance = progress.filter((entry) => ["attendance", "meeting", "community_service"].includes(entry.entry_type)).length;
  const profileEditorInitial = {
    full_name: profile.full_name || "",
    phone: profile.phone || null,
    bio: profile.bio || null,
    occupation: profile.occupation || null,
    home_address: profile.home_address || null,
    avatar_url: profile.avatar_url || null,
    date_of_birth: profile.date_of_birth || null,
    gender: profile.gender || null,
    marital_status: profile.marital_status || null,
    nationality: profile.nationality || null,
    state_of_origin: profile.state_of_origin || null,
    local_government: profile.local_government || null,
    emergency_contact_name: profile.emergency_contact_name || null,
    emergency_contact_phone: profile.emergency_contact_phone || null
  };

  return <>
    <a className="skip-link" href="#member-overview">Skip to member overview</a>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
        <Link href="/" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club</Link>
        <div className="flex items-center gap-4"><span className="hidden text-sm text-slate-500 sm:block">{profile.full_name || user.email}</span><SignOutButton/></div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#f7f7f2]">
    <div className="mx-auto max-w-7xl px-5 py-9">
      <section id="member-overview" tabIndex={-1} className="scroll-mt-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><div className="eyebrow">Member portal</div><h1 className="serif mt-2 text-4xl text-[#102b3f]">Good day, {(profile.full_name || "Member").split(" ")[0]}.</h1><p className="mt-2 text-slate-500">Here’s your personal membership overview.</p></div>
          <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${["Active", "Dues Paid"].includes(profile.membership_status || "") ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{profile.membership_status || "Pending"} membership</span>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat title="Paid contributions" value={money(paidTotal)} icon={<CircleDollarSign/>} note="Your recorded payments"/>
          <Stat title="Pending contributions" value={String(pendingCount)} icon={<ShieldCheck/>} note="Items awaiting payment"/>
          <Stat title="Open action items" value={String((actions || []).filter((action) => action.status === "Pending").length)} icon={<CheckCircle2/>} note="Your outstanding tasks"/>
          <Stat title="Upcoming events" value={String((events || []).length)} icon={<CalendarDays/>} note="Scheduled club activities"/>
        </div>
      </section>

      <nav aria-label="Dashboard sections" className="sticky top-0 z-20 mt-6 -mx-5 flex gap-2 overflow-x-auto border-y border-slate-200 bg-[#f7f7f2]/95 px-5 py-2 backdrop-blur">
        {[["#profile-settings", "Profile"], ["#member-progress", "Activity"], ["#membership-card", "Membership card"], ["#financial-ledger", "Financial ledger"], ["#action-items", "Action items"], ["#upcoming-events", "Events"]].map(([href, label]) => <a key={href} href={href} className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-900 hover:text-white">{label}</a>)}
      </nav>

      <section id="profile-settings" tabIndex={-1} className="panel mt-6 flex scroll-mt-24 flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e8f1ec] text-2xl text-[#075e4b]">{profile.avatar_url ? <Image src={profile.avatar_url} alt={`${profile.full_name || "Member"} profile photo`} fill sizes="80px" className="object-cover"/> : (profile.full_name || "M").slice(0, 1).toUpperCase()}</div>
        <div className="min-w-0 flex-1"><div className="eyebrow">Personal membership profile</div><h2 className="serif mt-1 text-2xl text-[#102b3f]">{profile.full_name || "Club member"}</h2><div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500"><span className="rounded-full bg-slate-100 px-2.5 py-1">ID {profile.membership_number || "Pending"}</span><span className="rounded-full bg-slate-100 px-2.5 py-1">Joined {profile.join_date || "—"}</span><span className="rounded-full bg-slate-100 px-2.5 py-1">{attendance} recorded activities</span></div><p className="mt-2 text-sm text-slate-500">{profile.occupation || "Member"}{profile.bio ? ` · ${profile.bio}` : ""}</p></div>
        <div className="flex flex-wrap gap-2"><ProfileEditor memberId={user.id} initial={profileEditorInitial}/><Link href={`/members/${user.id}`} className="btn btn-outline">View full profile</Link></div>
      </section>

      <section id="member-progress" tabIndex={-1} className="panel mt-6 scroll-mt-24 p-5 md:p-7">
        <div className="mb-5"><div className="eyebrow">Your club journey</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Progress & participation</h2><p className="mt-1 text-sm text-slate-500">A personal timeline of dues, attendance, and community contributions.</p></div>
        <MemberProgressManager memberId={user.id} initialEntries={progress} readOnly/>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
        <section id="membership-card" tabIndex={-1} className="panel scroll-mt-24 p-6">
          <div className="flex items-center gap-2"><UserRound className="text-[#075e4b]"/><h2 className="serif text-2xl text-[#102b3f]">Membership card</h2></div>
          <div className="mt-5 rounded-2xl bg-gradient-to-br from-[#075e4b] to-[#102b3f] p-6 text-white"><div className="flex justify-between"><span className="eyebrow !text-[#dfc77f]">Idanre Jubilant Club</span><span className="text-xs text-white/50">MEMBER</span></div><div className="serif mt-12 text-2xl">{profile.full_name || "Member name"}</div><div className="mt-2 text-xs tracking-widest text-white/60">MEMBERSHIP · {profile.join_date || "—"}</div><div className="mt-6 flex justify-between border-t border-white/20 pt-4 text-xs text-white/65"><span>{profile.email || user.email}</span><span>{profile.membership_status || "Pending"}</span></div></div>
          <h3 className="mt-7 font-semibold">Contact details</h3><p className="mt-3 text-sm text-slate-500">Email: {profile.email || user.email}</p><p className="mt-2 text-sm text-slate-500">Phone: {profile.phone || "Not added"}</p><p className="mt-4 text-xs leading-5 text-slate-400">Update your personal and emergency contact details in <Link href="/dashboard/settings" className="font-medium text-[#075e4b] hover:underline">profile settings</Link>.</p>
        </section>

        <section id="financial-ledger" tabIndex={-1} className="panel scroll-mt-24 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 p-6"><div><div className="eyebrow">Personal records</div><h2 className="serif mt-1 text-2xl text-[#102b3f]">Contribution ledger</h2></div><Link href="/dashboard/ledger" className="text-sm font-semibold text-[#075e4b] hover:underline">Full ledger</Link></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-6 py-4">Contribution</th><th className="px-4 py-4">Date</th><th className="px-4 py-4">Amount</th><th className="px-6 py-4">Status</th></tr></thead><tbody>{(contributions || []).map((entry) => <tr key={entry.id} className="border-t border-slate-100"><td className="px-6 py-4 font-medium">{entry.title}</td><td className="px-4 py-4 text-slate-500">{entry.date || "—"}</td><td className="px-4 py-4">{money(Number(entry.amount))}</td><td className="px-6 py-4"><Badge value={entry.status}/></td></tr>)}{!contributions?.length && <tr><td colSpan={4} className="px-6 py-12 text-center text-slate-400">No contributions have been recorded yet.</td></tr>}</tbody></table></div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section id="action-items" tabIndex={-1} className="panel scroll-mt-24 p-6"><h2 className="serif text-2xl text-[#102b3f]">My action items</h2><div className="mt-4 space-y-3">{(actions || []).map((action) => <div key={action.id} className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-4"><div><p className="font-medium">{action.task_description}</p><p className="mt-1 text-xs text-slate-500">Due {action.due_date || "date not set"}</p></div><Badge value={action.status}/></div>)}{!actions?.length && <p className="py-6 text-sm text-slate-500">You have no assigned action items.</p>}</div></section>
        <section id="upcoming-events" tabIndex={-1} className="panel scroll-mt-24 p-6"><h2 className="serif text-2xl text-[#102b3f]">Upcoming events</h2><div className="mt-4 space-y-3">{(events || []).map((event) => <div key={event.id} className="flex gap-4 rounded-xl bg-slate-50 p-4"><div className="min-w-14 rounded-lg bg-white p-2 text-center"><div className="text-xs uppercase text-[#075e4b]">{new Date(event.event_date).toLocaleString("en", { month: "short" })}</div><div className="serif text-2xl">{new Date(event.event_date).getDate()}</div></div><div><p className="font-semibold">{event.title}</p><p className="mt-1 text-sm text-slate-500">{event.venue || "Venue to be confirmed"}</p><p className="mt-1 text-xs text-slate-400">{event.category || "Club event"}</p></div></div>)}{!events?.length && <p className="py-6 text-sm text-slate-500">No upcoming events have been published.</p>}</div></section>
      </div>
    </div>
    </main>
  </>;
}

function Stat({ title, value, icon, note }: { title: string; value: string; icon: ReactNode; note: string }) {
  return <article className="panel p-5"><div className="flex items-center justify-between"><span className="text-sm text-slate-500">{title}</span><span className="text-[#075e4b]">{icon}</span></div><div className="serif mt-4 text-3xl text-[#102b3f]">{value}</div><p className="mt-1 text-xs text-slate-400">{note}</p></article>;
}

function Badge({ value }: { value: string }) {
  const positive = ["Paid", "Completed", "Active"].includes(value);
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${positive ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{value}</span>;
}
