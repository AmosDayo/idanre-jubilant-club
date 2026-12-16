import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Search, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import SignOutButton from "@/components/SignOutButton";
import { displayClubPosition } from "@/lib/club-position";
import { loadAllDirectoryMembers } from "@/app/dashboard/office/member-directory";
import { signedAvatarUrls } from "@/lib/supabase/avatars";

type Member = {
  id: string;
  membership_number: string | null;
  membership_status: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  occupation: string | null;
  join_date: string | null;
  role: string;
  club_position: string;
};

type ProgressEntry = { member_id: string };

export default async function MemberDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    view?: string;
    group?: string;
  }>;
}) {
  const params = await searchParams;
  const cards = params.view === "cards",
    group = typeof params.group === "string" ? params.group.trim() : "";
  const queryValue = Array.isArray(params.q) ? params.q[0] : params.q;
  const searchQuery = queryValue?.trim() || "";
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [
    { data: viewer, error: viewerError },
    { data: members, error: membersError },
    { data: progress, error: progressError },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("role,full_name")
      .eq("id", user.id)
      .maybeSingle(),
    loadAllDirectoryMembers((from: number, to: number) => supabase
      .from("member_directory")
      .select("id,full_name,avatar_url,bio,occupation,join_date,role,membership_number,membership_status,club_position", { count: "exact" })
      .order("full_name").order("id").range(from, to)),
    supabase.from("member_shared_progress").select("member_id"),
  ]);
  if (viewerError || membersError || progressError) {
    console.error("Unable to load the member directory.", {
      viewerError,
      membersError,
      progressError,
    });
    throw new Error("Unable to load the member directory.");
  }
  if (!viewer) redirect("/login");

  const directoryMembers = (members || []) as Member[];
  const positions = Array.from(new Set(directoryMembers.map(m => displayClubPosition(m.club_position)))).sort((a,b) => a.localeCompare(b));
  const avatarUrls = await signedAvatarUrls(
    supabase,
    directoryMembers.map(({ id, avatar_url }) => ({ id, avatar_url })),
  );
  const normalizedQuery = searchQuery.toLocaleLowerCase();
  const filteredMembers = (
    normalizedQuery
      ? directoryMembers.filter((member) =>
          `${member.full_name} ${member.membership_number || ""} ${member.occupation || ""} ${member.bio || ""} ${displayClubPosition(member.club_position)}`
            .toLocaleLowerCase()
            .includes(normalizedQuery),
        )
      : directoryMembers
  ).filter((m) => !group || (group === "admin" ? m.role === "admin" : group === "member" ? m.role === "member" : displayClubPosition(m.club_position) === group));
  const activityByMember = new Map<string, number>();
  for (const entry of (progress || []) as ProgressEntry[]) {
    activityByMember.set(
      entry.member_id,
      (activityByMember.get(entry.member_id) || 0) + 1,
    );
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="serif text-xl text-[#102b3f]">
            Idanre Jubilant Club
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-52 truncate text-sm text-slate-600 sm:block">
              {viewer.full_name || user.email}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <RoleNavigation userId={user.id} role={viewer.role} />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-[#f7f7f2]"
      >
        <div className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
          <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#102b3f] px-6 py-8 text-white shadow-xl sm:px-10 sm:py-11">
            <div
              aria-hidden="true"
              className="absolute -right-12 -top-16 h-64 w-64 rounded-full border border-[#d8bd76]/20 sm:right-6 sm:top-1/2 sm:h-80 sm:w-80 sm:-translate-y-1/2"
            />
            <div
              aria-hidden="true"
              className="absolute -right-3 top-0 h-48 w-48 rounded-full border border-[#d8bd76]/10 sm:right-15 sm:top-1/2 sm:h-64 sm:w-64 sm:-translate-y-1/2"
            />
            <div className="relative max-w-3xl">
              <h1 className="serif text-4xl leading-tight tracking-tight sm:text-5xl">
                The people behind{" "}
                <span className="text-[#e4cf98] italic">our progress.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-white/80 sm:text-lg sm:leading-8">
                View official membership, contributions and service records.
              </p>
              <div className="mt-7 flex items-center gap-3 text-sm font-medium text-white/75">
                <span className="h-px w-9 bg-[#d8bd76]" />
                <span>
                  {directoryMembers.length}{" "}
                  {directoryMembers.length === 1 ? "member" : "members"} in the
                  directory
                </span>
              </div>
            </div>
          </section>

          <section aria-labelledby="directory-title" className="mt-9">
            <div className="flex flex-col gap-5 border-b border-[#d8bd76]/50 pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="directory-title"
                  className="serif text-2xl text-[#102b3f] sm:text-3xl"
                >
                  Member directory
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Personal details are optional.{" "}
                  <Link className="underline" href="/dashboard/accountability">
                    Compare payments and attendance →
                  </Link>
                </p>
              </div>
              <form
                action="/members"
                method="get"
                role="search"
                className="portal-filterbar directory-filterbar"
              >
                <label className="sr-only" htmlFor="member-search">
                  Search members by name, occupation, or introduction
                </label>
                <div className="portal-search-field relative min-w-0 flex-1">
                  <Search
                    size={17}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-3.5 text-slate-400"
                  />
                  <input
                    id="member-search"
                    name="q"
                    type="search"
                    defaultValue={searchQuery}
                    placeholder="Name, number or position…"
                    className="field min-h-11 pl-10"
                  />
                </div>
                <select
                  name="group"
                  aria-label="Filter club position"
                  defaultValue={group}
                  className="rounded-xl border p-2"
                >
                  <option value="">All club positions</option>
                  {positions.map(position => <option key={position} value={position}>{position}</option>)}
                  <optgroup label="Account access"><option value="admin">Administrators</option><option value="member">Member accounts</option></optgroup>
                </select>
                <input
                  type="hidden"
                  name="view"
                  value={cards ? "cards" : "list"}
                />
                <button
                  type="submit"
                  className="btn min-h-11 !px-4 !py-2.5 !text-sm btn-primary"
                >
                  Search
                </button>
              </form>
            </div>

            <div className="flex items-center justify-between gap-4 py-4 text-xs font-medium uppercase tracking-[.12em] text-slate-500">
              <span aria-live="polite">
                {(searchQuery || group)
                  ? `${filteredMembers.length} of ${directoryMembers.length} members`
                  : `${directoryMembers.length} members`}
              </span>
              <Link
                className="underline"
                href={{
                  pathname: "/members",
                  query: {
                    q: searchQuery,
                    group,
                    view: cards ? "list" : "cards",
                  },
                }}
              >
                {cards ? "List view" : "Card view"}
              </Link>
              {(searchQuery || group) && (
                <Link
                  href="/members"
                  className="text-[#075e4b] hover:underline"
                >
                  Clear search
                </Link>
              )}
            </div>

            <ol
              aria-label="All club members"
              className={
                cards
                  ? "member-cards grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                  : "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_35px_rgba(16,43,63,.06)]"
              }
            >
              {filteredMembers.map((member, index) => {
                const sharedActivityCount =
                  activityByMember.get(member.id) || 0;
                return (
                  <li
                    key={member.id}
                    className={cards ? "directory-member-card" : index > 0 ? "border-t border-slate-100" : ""}
                  >
                    <Link
                      href={`/members/${member.id}`}
                      className="directory-member-row group"
                    >
                      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#d8bd76]/60 bg-[#e8f1ec] text-xl font-semibold text-[#075e4b]">
                        {avatarUrls.has(member.id) ? (
                          <Image
                            src={avatarUrls.get(member.id)!}
                            alt=""
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        ) : (
                          (member.full_name || "M").slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded-full bg-[#f5efdf] px-2 py-0.5 text-[11px] font-semibold text-[#76551d]">
                            {displayClubPosition(member.club_position)}
                          </span>
                          <span className="font-semibold text-[#102b3f] group-hover:text-[#075e4b]">
                            {member.full_name || "Club member"}
                          </span>
                          {member.role === "admin" && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                              Administrator
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-sm text-slate-500">
                          {[
                            member.membership_number,
                            member.membership_status,
                            member.occupation,
                            member.join_date
                              ? `Member since ${new Date(`${member.join_date}T00:00:00`).toLocaleDateString("en", { month: "short", year: "numeric" })}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Idanre Jubilant Club"}
                        </span>
                      </span>
                      <span className="flex items-center gap-3 sm:ml-5 sm:shrink-0">
                        {sharedActivityCount > 0 && (
                          <span className="text-sm text-slate-500">
                            {sharedActivityCount} recorded{" "}
                            {sharedActivityCount === 1
                              ? "milestone"
                              : "milestones"}
                          </span>
                        )}
                        <ArrowRight
                          size={17}
                          aria-hidden="true"
                          className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#075e4b]"
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
              {filteredMembers.length === 0 && (
                <li className="px-5 py-12 text-center text-sm text-slate-500">
                  {(searchQuery || group)
                    ? "No members match that search. Try another name or occupation."
                    : "No member profiles are available yet."}
                </li>
              )}
            </ol>
          </section>
          <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-slate-500">
            <Users
              size={15}
              aria-hidden="true"
              className="shrink-0 text-[#075e4b]"
            />
            Contact, emergency, and financial details are visible only to each
            member and club administrators.
          </p>
        </div>
      </main>
    </>
  );
}
