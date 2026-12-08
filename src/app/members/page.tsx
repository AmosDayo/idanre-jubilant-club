import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Search, Users } from "lucide-react";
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

export default async function MemberDirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const queryValue = Array.isArray(params.q) ? params.q[0] : params.q;
  const searchQuery = queryValue?.trim() || "";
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

  const directoryMembers = (members || []) as Member[];
  const normalizedQuery = searchQuery.toLocaleLowerCase();
  const filteredMembers = normalizedQuery
    ? directoryMembers.filter((member) => `${member.full_name} ${member.occupation || ""}`.toLocaleLowerCase().includes(normalizedQuery))
    : directoryMembers;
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
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
        <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#102b3f] px-6 py-8 text-white shadow-xl sm:px-10 sm:py-11">
          <div aria-hidden="true" className="absolute -right-12 -top-16 h-64 w-64 rounded-full border border-[#d8bd76]/20 sm:right-6 sm:top-1/2 sm:h-80 sm:w-80 sm:-translate-y-1/2"/>
          <div aria-hidden="true" className="absolute -right-3 top-0 h-48 w-48 rounded-full border border-[#d8bd76]/10 sm:right-15 sm:top-1/2 sm:h-64 sm:w-64 sm:-translate-y-1/2"/>
          <div className="relative max-w-3xl">
            <h1 className="serif text-4xl leading-tight tracking-tight sm:text-5xl">The people behind <span className="text-[#e4cf98] italic">our progress.</span></h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/80 sm:text-lg sm:leading-8">Get to know the people, milestones, and commitments that move Idanre Jubilant Club forward. Open any member portal to explore their story.</p>
            <div className="mt-7 flex items-center gap-3 text-sm font-medium text-white/75">
              <span className="h-px w-9 bg-[#d8bd76]"/>
              <span>{directoryMembers.length} {directoryMembers.length === 1 ? "member" : "members"} in the directory</span>
            </div>
          </div>
        </section>

        <section aria-labelledby="directory-title" className="mt-9">
          <div className="flex flex-col gap-5 border-b border-[#d8bd76]/50 pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="directory-title" className="serif text-2xl text-[#102b3f] sm:text-3xl">Member directory</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Browse the club and follow each member’s progress.</p>
            </div>
            <form action="/members" method="get" role="search" className="flex w-full max-w-md items-center gap-2 sm:w-auto">
              <label className="sr-only" htmlFor="member-search">Search members by name or occupation</label>
              <div className="relative min-w-0 flex-1">
                <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400"/>
                <input id="member-search" name="q" type="search" defaultValue={searchQuery} placeholder="Find a member…" className="field min-h-11 pl-10"/>
              </div>
              <button type="submit" className="btn min-h-11 !px-4 !py-2.5 !text-sm btn-primary">Search</button>
            </form>
          </div>

          <div className="flex items-center justify-between gap-4 py-4 text-xs font-medium uppercase tracking-[.12em] text-slate-500">
            <span aria-live="polite">{searchQuery ? `${filteredMembers.length} of ${directoryMembers.length} members` : `${directoryMembers.length} members`}</span>
            {searchQuery && <Link href="/members" className="text-[#075e4b] hover:underline">Clear search</Link>}
          </div>

          <ol aria-label="All club members" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_35px_rgba(16,43,63,.06)]">
          {filteredMembers.map((member, index) => {
            const activity = activityByMember.get(member.id) || { total: 0, completed: 0 };
            const progressScore = activity.total ? Math.round(activity.completed / activity.total * 100) : 0;
            return <li key={member.id} className={index > 0 ? "border-t border-slate-100" : ""}>
              <Link href={`/members/${member.id}`} className="group flex min-h-24 flex-col gap-4 px-4 py-5 transition-colors hover:bg-[#fbfaf6] focus-visible:bg-[#fbfaf6] sm:flex-row sm:items-center sm:px-6">
                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#d8bd76]/60 bg-[#e8f1ec] text-xl font-semibold text-[#075e4b]">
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
                <span className="flex items-center justify-between gap-4 sm:ml-5 sm:w-64 sm:shrink-0">
                  <span className="min-w-0 flex-1">
                    <span className="mb-2 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-500">{activity.total ? `${activity.total} ${activity.total === 1 ? "activity" : "activities"}` : "No activity yet"}</span>
                      {activity.total > 0 && <span className="font-semibold text-[#075e4b]">{progressScore}%</span>}
                    </span>
                    <span role="progressbar" aria-label={`${member.full_name || "Member"} recorded progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressScore} className="block h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <span aria-hidden="true" className="block h-full rounded-full bg-[#075e4b] transition-[width]" style={{ width: `${progressScore}%` }}/>
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${["Active", "Dues Paid"].includes(member.membership_status) ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{member.membership_status}</span>
                  <ArrowRight size={17} aria-hidden="true" className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#075e4b]"/>
                </span>
              </Link>
            </li>;
          })}
          {filteredMembers.length === 0 && <li className="px-5 py-12 text-center text-sm text-slate-500">{searchQuery ? "No members match that search. Try another name or occupation." : "No member profiles are available yet."}</li>}
          </ol>
        </section>
        <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-slate-500"><Users size={15} aria-hidden="true" className="shrink-0 text-[#075e4b]"/>Member portals are shared with signed-in club members.</p>
      </div>
    </main>
  </>;
}
