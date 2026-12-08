import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Image, Megaphone, ShieldCheck, UserCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const currentYear = new Date().getFullYear();
  const [{ count: memberCount, error: membersError }, { data: contributions, error: contributionsError }, { count: pendingTasks, error: actionsError }, { data: recentMembers, error: recentMembersError }, { data: recentEvents, error: recentEventsError }, { count: activeCount, error: activeError }] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("contributions").select("amount,date").eq("status", "Paid").gte("date", `${currentYear}-01-01`).lt("date", `${currentYear + 1}-01-01`),
    supabase.from("pending_actions").select("id", { count: "exact", head: true }).eq("status", "Pending"),
    supabase.from("profiles").select("id,full_name,created_at").order("created_at", { ascending: false }).limit(5),
    supabase.from("events").select("id,title,event_date").order("created_at", { ascending: false }).limit(5),
    supabase.from("profiles").select("id", { count: "exact", head: true }).in("membership_status", ["Active", "Dues Paid"])
  ]);
  if (membersError || contributionsError || actionsError || recentMembersError || recentEventsError || activeError) {
    console.error("Unable to load administrator overview.", { membersError, contributionsError, actionsError, recentMembersError, recentEventsError, activeError });
    throw new Error("Unable to load the administrator overview.");
  }

  const duesCollected = (contributions || []).reduce((sum, entry) => sum + Number(entry.amount), 0);
  const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

  return <div className="mx-auto max-w-7xl px-5 py-9">
    <div className="eyebrow">Club administration</div>
    <h1 className="serif mt-2 text-4xl text-slate-900">Overview dashboard</h1>
    <p className="mt-2 text-slate-500">A quick view of membership, finances, and recent club activity.</p>
    <section aria-label="Club metrics" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Stat icon={<Users/>} title="Total members" value={String(memberCount || 0)} note="Registered club accounts"/>
      <Stat icon={<Users/>} title="Active members" value={String(activeCount || 0)} note="Active or dues-paid standing"/>
      <Stat icon={<span className="font-semibold">₦</span>} title="Dues collected" value={money.format(duesCollected)} note={`Paid contributions in ${currentYear}`}/>
      <Stat icon={<CalendarDays/>} title="Pending tasks" value={String(pendingTasks || 0)} note="Action items awaiting completion"/>
    </section>

    <section className="mt-8 grid gap-6 lg:grid-cols-2">
      <div className="panel p-6">
        <div className="flex items-center justify-between gap-4"><div><div className="eyebrow">Recent activity</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">New member accounts</h2></div><Link href="/admin/members" className="inline-flex items-center gap-1 text-sm font-medium text-[#075e4b] hover:underline">Members<ArrowRight size={15}/></Link></div>
        <div className="mt-5 divide-y divide-slate-100">{(recentMembers || []).map((member) => <div key={member.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate font-medium text-slate-800">{member.full_name || "New member"}</p><p className="text-xs text-slate-500">Member account created</p></div><time className="shrink-0 text-xs text-slate-400">{new Date(member.created_at).toLocaleDateString()}</time></div>)}{recentMembers?.length === 0 && <p className="py-5 text-sm text-slate-500">No member accounts yet.</p>}</div>
      </div>
      <div className="panel p-6">
        <div className="flex items-center justify-between gap-4"><div><div className="eyebrow">Club calendar</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Recently updated events</h2></div><Link href="/admin/events" className="inline-flex items-center gap-1 text-sm font-medium text-[#075e4b] hover:underline">Events<ArrowRight size={15}/></Link></div>
        <div className="mt-5 divide-y divide-slate-100">{(recentEvents || []).map((event) => <div key={event.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate font-medium text-slate-800">{event.title}</p><p className="text-xs text-slate-500">Event</p></div><time className="shrink-0 text-xs text-slate-400">{new Date(event.event_date).toLocaleDateString()}</time></div>)}{recentEvents?.length === 0 && <p className="py-5 text-sm text-slate-500">No events have been added.</p>}</div>
      </div>
    </section>

    <section className="mt-8">
      <h2 className="serif text-2xl text-[#102b3f]">Quick management</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickLink href="/admin/applications" icon={<UserCheck/>} title="Review applications" description="Approve or decline pending member accounts"/>
        <QuickLink href="/admin/members" icon={<Users/>} title="Manage members" description="Invitations, membership roles, and progress"/>
        <QuickLink href="/admin/audit-log" icon={<ShieldCheck/>} title="Review audit history" description="See recent administrator changes"/>
        <QuickLink href="/members" icon={<Users/>} title="View member directory" description="Browse member profiles and shared progress"/>
        <QuickLink href="/admin/content" icon={<Megaphone/>} title="Edit website content" description="Homepage copy, leadership, values, and links"/>
        <QuickLink href="/admin/media" icon={<Image/>} title="Manage media" description="Hero photography and public gallery"/>
        <QuickLink href="/admin/settings" icon={<span className="font-semibold">⚙</span>} title="Site settings" description="Social profiles and public contact"/>
      </div>
    </section>
  </div>;
}

function Stat({ icon, title, value, note }: { icon: ReactNode; title: string; value: string; note: string }) {
  return <article className="panel p-5"><div className="flex items-center justify-between text-sm text-slate-500"><span>{title}</span><span className="text-[#075e4b]">{icon}</span></div><p className="serif mt-4 text-3xl text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-400">{note}</p></article>;
}

function QuickLink({ href, icon, title, description }: { href: string; icon: ReactNode; title: string; description: string }) {
  return <Link href={href} className="panel group p-5 transition hover:-translate-y-0.5 hover:border-amber-300"><span className="text-[#075e4b]">{icon}</span><h3 className="mt-4 font-semibold text-slate-900">{title}</h3><p className="mt-1 text-sm leading-5 text-slate-500">{description}</p></Link>;
}
