import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MemberNavigation from "@/components/MemberNavigation";
import SignOutButton from "@/components/SignOutButton";

type Member = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  occupation: string | null;
  membership_status: string;
  join_date: string;
  role: string;
};

type ProgressEntry = { member_id: string; status: string };

export default async function MemberDirectoryPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [
    { data: viewer, error: viewerError },
    { data: members, error: membersError },
    { data: progress, error: progressError }
  ] = await Promise.all([
    supabase.from("profiles").select("role,full_name").eq("id", user.id).maybeSingle(),
    supabase.from("profiles").select("id,full_name,avatar_url,occupation,membership_status,join_date,role").order("full_name"),
    supabase.from("member_progress").select("member_id,status")
  ]);
  if (viewerError || membersError || progressError) {
    console.error("Unable to load the member directory.", { viewerError, membersError, progressError });
    throw new Error("Unable to load the member directory.");
  }
  if (!viewer) redirect("/login");

  const activityByMember = new Map<string, { total: number; completed: number }>();
  for (const entry of (progress || []) as ProgressEntry[]) {
    const activity = activityByMember.get(entry.member_id) || { total: 0, completed: 0 };
    activity.total += 1;
    if (["Paid", "Completed", "Recorded"].includes(entry.status)) activity.completed += 1;
    activityByMember.set(entry.member_id, activity);
  }

  return <>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club</Link>
        <div className="flex items-center gap-3">
          {viewer.role === "admin" && <Link href="/admin" className="text-sm font-medium text-[#075e4b] hover:underline">Administration</Link>}
          <span className="hidden max-w-52 truncate text-sm text-slate-600 sm:block">{viewer.full_name || user.email}</span>
          <SignOutButton/>
        </div>
      </div>
    </header>
    <MemberNavigation/>
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#f7f7f2]">
      <div className="mx-auto max-w-5xl px-5 py-9">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="eyebrow">Together in purpose</div>
            <h1 className="serif mt-2 text-4xl text-[#102b3f]">Club members</h1>
            <p className="mt-2 max-w-2xl leading-7 text-slate-600">Meet the people moving our community forward. Open a member portal to see their profile and recorded club progress.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm text-slate-500">
            <Users size={17} aria-hidden="true" className="text-[#075e4b]"/>
            <span>{members?.length || 0} members</span>
          </div>
        </div>

        <section aria-label="All club members" className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {(members as Member[] || []).map((member, index) => {
            const activity = activityByMember.get(member.id) || { total: 0, completed: 0 };
            const progressScore = activity.total ? Math.round(activity.completed / activity.total * 100) : 0;
            return <Link key={member.id} href={`/members/${member.id}`} className={`group flex min-h-24 flex-col gap-4 px-5 py-5 transition-colors hover:bg-amber-50/60 focus-visible:bg-amber-50/60 sm:flex-row sm:items-center ${index > 0 ? "border-t border-slate-100" : ""}`}>
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e8f1ec] text-xl font-semibold text-[#075e4b]">
                {member.avatar_url
                  ? <Image src={member.avatar_url} alt="" fill sizes="56px" className="object-cover"/>
                  : (member.full_name || "M").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#102b3f] group-hover:text-[#075e4b]">{member.full_name || "Club member"}</span>
                  {member.role === "admin" && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">Administrator</span>}
                </span>
                <span className="mt-1 block text-sm text-slate-500">{member.occupation || "Idanre Jubilant Club"} · Member since {new Date(`${member.join_date}T00:00:00`).toLocaleDateString("en", { month: "short", year: "numeric" })}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:justify-end">
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${["Active", "Dues Paid"].includes(member.membership_status) ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{member.membership_status}</span>
                <span className="min-w-28 text-sm text-slate-500">{activity.total} {activity.total === 1 ? "activity" : "activities"} · {progressScore}% complete</span>
                <ArrowRight size={17} aria-hidden="true" className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#075e4b]"/>
              </span>
            </Link>;
          })}
          {members?.length === 0 && <p className="px-5 py-12 text-center text-sm text-slate-500">No member profiles are available yet.</p>}
        </section>
        <p className="mt-4 text-xs leading-5 text-slate-500">This directory and member portals are available to signed-in club accounts.</p>
      </div>
    </main>
  </>;
}
