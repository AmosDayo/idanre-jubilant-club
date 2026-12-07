import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, Handshake, ShieldCheck, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MemberProgressManager, { type ProgressEntry } from "@/components/MemberProgressManager";
import SignOutButton from "@/components/SignOutButton";
import ProfileEditor from "@/components/ProfileEditor";
import MemberNavigation from "@/components/MemberNavigation";

type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  membership_status: string;
  membership_number: string | null;
  join_date: string;
  avatar_url: string | null;
  bio: string | null;
  occupation: string | null;
  home_address: string | null;
  date_of_birth: string | null;
  gender: string | null;
  marital_status: string | null;
  nationality: string | null;
  state_of_origin: string | null;
  local_government: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
};
type Contribution = { id: string; title: string; amount: number; status: string; date: string | null; receipt_ref: string | null };

export default async function MemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: viewer, error: viewerError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (viewerError) {
    console.error("Unable to verify access to member detail.", viewerError);
    throw new Error("Unable to verify member access.");
  }
  const isAdmin = viewer.role === "admin";

  const [{ data: memberData, error: memberError }, { data: progressData, error: progressError }, { data: contributionsData, error: contributionsError }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("member_progress").select("id,entry_type,title,description,amount,status,occurred_on").eq("member_id", id).order("occurred_on", { ascending: false }),
    supabase.from("contributions").select("id,title,amount,status,date,receipt_ref").eq("user_id", id).order("date", { ascending: false })
  ]);
  if (memberError || progressError || contributionsError) {
    console.error("Unable to load member detail.", { memberError, progressError, contributionsError });
    throw new Error("Unable to load this member profile.");
  }
  if (!memberData) notFound();

  const member = memberData as Profile;
  const progress = (progressData || []) as ProgressEntry[];
  const contributions = (contributionsData || []) as Contribution[];
  const paidTotal = progress.filter((entry) => entry.amount !== null && entry.status === "Paid").reduce((total, entry) => total + Number(entry.amount), 0);
  const attendance = progress.filter((entry) => ["attendance", "meeting", "community_service"].includes(entry.entry_type)).length;
  const completed = progress.filter((entry) => ["Paid", "Completed", "Recorded"].includes(entry.status)).length;
  const progressScore = progress.length ? Math.min(100, Math.round(completed / progress.length * 100)) : 0;
  const currency = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
  const memberDetails: Array<[string, string | null]> = [
    ["Email", member.email], ["Phone", member.phone], ["Date of birth", member.date_of_birth],
    ["Gender", member.gender], ["Marital status", member.marital_status], ["Occupation", member.occupation],
    ["Nationality", member.nationality], ["State of origin", member.state_of_origin],
    ["Local government", member.local_government], ["Home address", member.home_address],
    ["Emergency contact", member.emergency_contact_name], ["Emergency phone", member.emergency_contact_phone],
    ["Membership number", member.membership_number], ["Joined", member.join_date]
  ];

  return <>
    <a className="skip-link" href="#member-overview">Skip to member overview</a>
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link href={isAdmin ? "/admin" : "/members"} className="inline-flex items-center gap-2 text-sm text-[#075e4b]"><ArrowLeft size={16}/>{isAdmin ? "Back to administration" : "Back to member directory"}</Link><SignOutButton/></div></header>
    {!isAdmin && <MemberNavigation/>}
    <main id="main-content" tabIndex={-1} className="min-h-screen pb-16">
    <div className="mx-auto max-w-7xl px-5 py-8">
      <section id="member-overview" tabIndex={-1} className="relative scroll-mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#102b3f] via-[#124c46] to-[#075e4b] p-6 text-white shadow-xl sm:p-10">
        <div className="absolute -right-12 -top-20 h-72 w-72 rounded-full border border-white/10"/>
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#d8bd76] bg-white/10 text-3xl text-[#e4cf98]">{member.avatar_url ? <Image src={member.avatar_url} alt={`${member.full_name}'s profile`} fill sizes="96px" className="object-cover"/> : member.full_name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1"><div className="eyebrow !text-[#e0c77f]">{member.role === "admin" ? "Club administrator" : "Member profile"}</div><h1 className="serif mt-2 text-4xl sm:text-5xl">{member.full_name || "Club member"}</h1><p className="mt-2 text-white/65">{member.occupation || "Idanre Jubilant Club"} · Member since {member.join_date}</p><div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-white/10 px-3 py-1.5 text-xs">ID {member.membership_number || "Not assigned"}</span><span className="rounded-full bg-[#d8bd76]/20 px-3 py-1.5 text-xs text-[#f2dfaa]">{member.membership_status}</span></div></div>
        </div>
        {member.bio && <p className="relative mt-7 max-w-3xl leading-7 text-white/75">{member.bio}</p>}
        {!isAdmin && <p className="relative mt-5 text-xs text-white/70">Visible to signed-in members of Idanre Jubilant Club.</p>}
      </section>

      <section aria-label="Member engagement summary" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Summary icon={<ShieldCheck/>} label="Membership standing" value={member.membership_status}/>
        <Summary icon={<Wallet/>} label="Recorded payments" value={currency.format(paidTotal)}/>
        <Summary icon={<Handshake/>} label="Club participation" value={`${attendance} activities`}/>
        <Summary icon={<CalendarDays/>} label="Years in the club" value={String(Math.max(1, new Date().getFullYear() - new Date(`${member.join_date}T00:00:00`).getFullYear() + 1))}/>
      </section>

      <nav aria-label="Member profile sections" className="sticky top-0 z-20 mt-6 flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
        {[["#member-overview", "Overview"], ["#member-details", "Member details"], ["#member-progress", "Activity"], ["#financial-ledger", "Financial ledger"]].map(([href, label]) => <a key={href} href={href} className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-900 hover:text-white">{label}</a>)}
      </nav>

      <div className="mt-6 grid gap-6 lg:grid-cols-[.7fr_1.3fr]">
        <section id="member-details" tabIndex={-1} className="panel scroll-mt-24 p-6">
          <div className="eyebrow">Your journey</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Engagement milestones</h2>
          <div className="mt-6 flex items-center justify-between text-sm"><span>Progress recorded</span><span className="font-semibold text-[#075e4b]">{progressScore}%</span></div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-[#075e4b] to-[#c6a45b] transition-all" style={{ width: `${progressScore}%` }}/></div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Based on recorded dues, events, meetings and community activities.</p>
          {user.id === member.id && isAdmin && <div id="profile-settings" className="scroll-mt-6 border-t border-slate-100 pt-5"><div className="eyebrow">Account settings</div><h3 className="serif mt-1 text-xl text-[#102b3f]">Update your profile</h3><div className="mt-3"><ProfileEditor memberId={member.id} initial={{ full_name: member.full_name, phone: member.phone, bio: member.bio, occupation: member.occupation, home_address: member.home_address, avatar_url: member.avatar_url, date_of_birth: member.date_of_birth, gender: member.gender, marital_status: member.marital_status, nationality: member.nationality, state_of_origin: member.state_of_origin, local_government: member.local_government, emergency_contact_name: member.emergency_contact_name, emergency_contact_phone: member.emergency_contact_phone }}/></div></div>}
          <div className="mt-7 border-t border-slate-100 pt-5"><h3 className="text-sm font-semibold text-[#102b3f]">Member information</h3><dl className="mt-4 grid gap-x-5 gap-y-4 text-sm sm:grid-cols-2">{memberDetails.map(([label, value]) => <div key={label}><dt className="text-xs text-slate-400">{label}</dt><dd className="mt-1 break-words font-medium">{value || "Not provided"}</dd></div>)}</dl></div>
        </section>
        <section id="member-progress" tabIndex={-1} className="panel scroll-mt-6 p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><div className="eyebrow">Member activity</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Dues, attendance & milestones</h2></div>{isAdmin && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">Administrator view</span>}</div>
          <div className="mt-5"><MemberProgressManager memberId={member.id} initialEntries={progress} readOnly={!isAdmin}/></div>
        </section>
        <section id="financial-ledger" tabIndex={-1} className="panel mt-0 scroll-mt-6 overflow-hidden p-6 lg:col-span-2"><div className="eyebrow">Financial history</div><h2 className="serif mt-2 text-2xl text-[#102b3f]">Contribution ledger</h2><p className="mt-1 text-sm text-slate-500">Recorded contributions for this membership account.</p><div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Contribution</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{contributions.map((entry) => <tr key={entry.id} className="border-t border-slate-100"><td className="px-4 py-3 font-medium">{entry.title}</td><td className="px-4 py-3 text-slate-500">{entry.date || "—"}</td><td className="px-4 py-3 text-slate-500">{entry.receipt_ref || "—"}</td><td className="px-4 py-3">{currency.format(Number(entry.amount))}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">{entry.status}</span></td></tr>)}{contributions.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No contribution payments have been recorded.</td></tr>}</tbody></table></div></section>
      </div>
    </div>
    </main>
  </>;
}

function Summary({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="panel p-5"><div className="flex items-center justify-between text-sm text-slate-500"><span>{label}</span><span className="text-[#075e4b]">{icon}</span></div><div className="serif mt-4 text-2xl text-[#102b3f]">{value}</div></div>;
}
