import { displayClubPosition } from "@/lib/club-position";
import MemberCard from "@/components/MemberCard";
import { ledger, money, today } from "./finance/ledger";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import MemberNavigation from "@/components/MemberNavigation";
import MemberProgressManager, {
  type ProgressEntry,
} from "@/components/MemberProgressManager";
import { signedAvatarUrl } from "@/lib/supabase/avatars";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [
    { data: profile, error: profileError },
    { data: recentProgress, error: progressError },
    { count: activityCount, error: activityCountError },
    { count: openActionCount, error: actionsError },
    { data: events, error: eventsError },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("member_progress")
      .select("id,entry_type,title,description,amount,status,occurred_on")
      .eq("member_id", user.id)
      .order("occurred_on", { ascending: false })
      .limit(5),
    supabase
      .from("member_progress")
      .select("id", { count: "exact", head: true })
      .eq("member_id", user.id),
    supabase
      .from("pending_actions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "Pending"),
    supabase
      .from("events")
      .select("id,title,event_date,venue")
      .is("cancelled_at", null)
      .gte("event_date", new Date().toISOString())
      .order("event_date")
      .limit(3),
  ]);
  if (
    profileError ||
    progressError ||
    activityCountError ||
    actionsError ||
    eventsError
  ) {
    console.error("Unable to load member dashboard overview.", {
      profileError,
      progressError,
      activityCountError,
      actionsError,
      eventsError,
    });
    throw new Error("Unable to load the member dashboard.");
  }
  if (profile.role === "admin") redirect("/admin");
  const active = ["Active", "Dues Paid"].includes(profile.membership_status);
  const finance = active ? await supabase.rpc("finance_read") : null;
  const model = finance?.data ? ledger(finance.data) : null;
  const mine = model?.bills.filter((b) => b.id === user.id) || [];
  const [{ data: news }, { count: unread }, { data: office }] = active
    ? await Promise.all([
        supabase
          .from("announcements")
          .select("title,body,published_at")
          .order("published_at", { ascending: false })
          .limit(1),
        supabase
          .from("notifications")
          .select("id", { head: true, count: "exact" })
          .eq("user_id", user.id)
          .is("read_at", null),
        supabase.rpc("club_overview"),
      ])
    : [{ data: null }, { count: 0 }, { data: null }];
  const role = office?.role as string | undefined;
  const { data: positionRecord } = await supabase.from("member_directory").select("club_position").eq("id", user.id).maybeSingle();
  const clubPosition = displayClubPosition(positionRecord?.club_position || role);
  const annual = mine.filter((b) => b.month.startsWith(today().slice(0, 4)));
  const due = annual.reduce((a, b) => a + b.due, 0),
    paid = annual.reduce((a, b) => a + b.paid, 0);
  const { count: attendance } = await supabase
    .from("event_attendance")
    .select("id", { head: true, count: "exact" })
    .eq("member_id", user.id);
  const avatarPreviewUrl = await signedAvatarUrl(supabase, profile.avatar_url);

  const progress = (recentProgress || []) as ProgressEntry[];
  const profileComplete = Boolean(
    profile.full_name &&
    profile.phone &&
    profile.home_address &&
    profile.occupation,
  );

  return (
    <>
      <a className="skip-link" href="#member-overview">
        Skip to member overview
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/" className="serif text-xl text-[#102b3f]">
            Idanre Jubilant Club
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden max-w-52 truncate text-sm text-slate-600 sm:block">
              {profile.full_name || user.email}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <MemberNavigation userId={user.id} />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-[#f7f7f2]"
      >
        <div className="mx-auto max-w-7xl px-5 py-9">
          <section id="member-overview" tabIndex={-1}>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="eyebrow">Member portal</div>
                <h1 className="serif mt-2 text-4xl text-[#102b3f]">
                  Good day, {(profile.full_name || "Member").split(" ")[0]}.
                </h1>
                <p className="mt-2 text-slate-600">
                  Your membership at a glance.
                  <span className="club-position-badge ml-2">{clubPosition}</span>
                </p>
              </div>
              <span
                className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${["Active", "Dues Paid"].includes(profile.membership_status || "") ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950"}`}
              >
                {profile.membership_status || "Pending"} membership
              </span>
            </div>

            {profile.membership_status === "Pending" && (
              <aside className="mt-6 rounded-2xl border border-emerald-900/15 bg-emerald-50 p-6 text-emerald-950">
                <h2 className="text-2xl">Your application is under review</h2>
                <p className="mt-2">The club administrators will review your details. You can check your status here. There’s no need to apply again.</p>
                <Link className="mt-3 inline-block font-semibold underline" href="/club/contact">Contact the club</Link>
              </aside>
            )}
            <section
              aria-label="Membership summary"
              className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Stat
                title="Membership status"
                value={profile.membership_status || "Pending"}
                icon={<ShieldCheck />}
                note="Your current club standing"
              />
              <Stat
                title="Recorded activities"
                value={String(activityCount || 0)}
                icon={<CheckCircle2 />}
                note="Dues, attendance and service"
              />
              <Stat
                title="Open action items"
                value={String(openActionCount || 0)}
                icon={<CalendarDays />}
                note="Tasks assigned to you"
              />
              <Link href="/dashboard/notifications">
                <Stat
                  title="Unread notifications"
                  value={String(unread ?? "—")}
                  icon={<CalendarDays />}
                  note="Open notification centre →"
                />
              </Link>
            </section>
          </section>

          {active && (
            <section className="mt-5 rounded-3xl bg-[#102b3f] p-6 text-white">
              <p className="text-amber-200">
                Member {profile.membership_number} · Joined {profile.join_date}
              </p>
              <MemberCard
                id={user.id}
                name={profile.full_name}
                number={profile.membership_number}
                position={clubPosition}
              />{" "}
              {finance?.data ? (
                <div className="my-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    ["Billed this year", money(due)],
                    ["Paid toward this year", money(paid)],
                    [
                      "All outstanding",
                      money(mine.reduce((a, b) => a + b.due - b.paid, 0)),
                    ],
                    ["Events attended", attendance ?? "—"],
                  ].map(([label, v]) => (
                    <div key={label}>
                      <p className="text-sm text-white/75">{label}</p>
                      <strong className="text-xl">{v}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p>Ledger temporarily unavailable</p>
              )}
              {due > 0 && (
                <label className="my-5 block text-sm">
                  This year’s charges paid · {Math.round((paid * 100) / due)}%
                  <progress
                    value={paid}
                    max={due}
                    className="mt-2 block h-2 w-full accent-amber-300"
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-4 text-sm font-semibold underline">
                <Link href="/dashboard/ledger">My statement & receipts</Link>
                <Link href="/dashboard/finance">Club finances</Link>
                <Link href="/dashboard/office">Club office & requests</Link>
              </div>
            </section>
          )}
          {active && (
            <>
              <section className="mt-5 grid gap-4 sm:grid-cols-2">
                {role && role !== "Member" && (
                  <div className="panel p-5 sm:col-span-2">
                    <h2 className="serif text-2xl">{role} workspace</h2>
                    <div className="mt-3 flex flex-wrap gap-4">
                      {(role === "Financial Secretary"
                        ? [
                            ["Record payment", "finance/manage"],
                            ["Billing", "office/billing"],
                            ["Expenses", "office/approvals"],
                            ["Disputes", "office/disputes"],
                          ]
                        : ["Welfare Officer", "Social/ Welfare Director"].includes(role)
                          ? [["Review requests", "office/welfare"]]
                          : ["General Secretary", "Secretary"].includes(role)
                            ? [
                                ["Meetings", "office/meetings"],
                                ["Polls", "office/polls"],
                                ["Projects", "office/projects"],
                              ]
                            : role === "Auditor"
                              ? [
                                  ["Audit trail", "finance/audit"],
                                  ["Officer activity", "office/audit"],
                                ]
                              : [["Expense approvals", "office/approvals"]]
                      ).map(([title, url]) => (
                        <Link
                          className="btn btn-outline"
                          key={url}
                          href={"/dashboard/" + url}
                        >
                          {title} →
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <Link
                  href="/dashboard/finance/investments"
                  className="panel p-5"
                >
                  <div className="eyebrow">Club investments</div>
                  <h2 className="serif my-2 text-3xl">
                    {model
                      ? money(model.loans.reduce((s, x) => s + x.balance, 0))
                      : "Unavailable"}
                  </h2>
                  View investment portfolio →
                </Link>
                <Link className="panel p-5" href="/updates">
                  <div className="eyebrow">Latest announcement</div>
                  <h2 className="serif my-2 text-xl">
                    {news?.[0]?.title || "No announcements yet"}
                  </h2>
                  <p className="line-clamp-2 text-sm">{news?.[0]?.body}</p>All
                  announcements →
                </Link>
              </section>
              {model && (
                <section className="panel mt-5 p-5">
                  <h2 className="serif text-2xl">My recent payments</h2>
                  {model.live
                    .filter((e) => e.kind === "Payment" && e.member === user.id)
                    .slice(0, 3)
                    .map((e) => (
                      <Link
                        key={e.seq}
                        className="flex justify-between border-b py-3"
                        href={"/dashboard/ledger/" + e.seq}
                      >
                        <span>
                          {e.day} · IJC-{e.seq}
                        </span>
                        <strong>{money(Math.round(e.amount * 100))} →</strong>
                      </Link>
                    ))}
                  {!model.live.some(
                    (e) => e.kind === "Payment" && e.member === user.id,
                  ) && (
                    <p className="my-3">
                      No payments in your shared statement yet.
                    </p>
                  )}
                </section>
              )}
            </>
          )}
          <section
            aria-labelledby="profile-card-title"
            className="panel mt-6 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7"
          >
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e8f1ec] text-2xl font-semibold text-[#075e4b]">
              {avatarPreviewUrl ? (
                <Image
                  src={avatarPreviewUrl}
                  alt=""
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              ) : (
                (profile.full_name || "M").slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="eyebrow">Personal membership profile</div>
              <h2
                id="profile-card-title"
                className="serif mt-1 text-2xl text-[#102b3f]"
              >
                {profile.full_name || "Club member"}
              </h2>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                <span className="club-position-badge">{clubPosition}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1">
                  ID {profile.membership_number || "Pending"}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1">
                  Joined {profile.join_date || "—"}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1">
                  {profile.occupation || "Occupation not added"}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {profile.bio ||
                  "Add a short introduction to complete your member profile."}
              </p>
              {!profileComplete && (
                <p className="mt-2 text-sm font-medium text-amber-800">
                  Complete your contact and profile details to keep your
                  membership record up to date.
                </p>
              )}
            </div>
            {!profileComplete && (
              <Link
                href="/dashboard/settings"
                className="btn btn-outline min-h-11 shrink-0"
              >
                <Settings size={16} aria-hidden="true" />
                Complete profile
              </Link>
            )}
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
            <section
              aria-labelledby="recent-activity-title"
              className="panel min-w-0 p-5 md:p-7"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="eyebrow">Your club journey</div>
                  <h2
                    id="recent-activity-title"
                    className="serif mt-2 text-2xl text-[#102b3f]"
                  >
                    Recent activity
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Your latest recorded contributions and participation.
                  </p>
                </div>
                <Link
                  href={`/members/${user.id}#member-progress`}
                  className="text-sm font-semibold text-[#075e4b] hover:underline"
                >
                  View all activity
                </Link>
              </div>
              <div className="mt-5">
                <MemberProgressManager
                  memberId={user.id}
                  initialEntries={progress}
                  readOnly
                />
              </div>
            </section>

            <section
              aria-labelledby="upcoming-events-title"
              className="panel min-w-0 p-5 md:p-7"
            >
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="eyebrow">Stay connected</div>
                  <h2
                    id="upcoming-events-title"
                    className="serif mt-2 text-2xl text-[#102b3f]"
                  >
                    Upcoming events
                  </h2>
                </div>
                <Link
                  href="/events"
                  className="text-sm font-semibold text-[#075e4b] hover:underline"
                >
                  All events
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {(events || []).map((event) => (
                  <article
                    key={event.id}
                    className="flex min-w-0 gap-4 rounded-xl bg-slate-50 p-4"
                  >
                    <div className="w-14 shrink-0 rounded-lg bg-white p-2 text-center">
                      <div className="text-xs uppercase text-[#075e4b]">
                        {new Date(event.event_date).toLocaleString("en", {
                          month: "short",
                        })}
                      </div>
                      <div className="serif text-2xl">
                        {new Date(event.event_date).getDate()}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[#102b3f]">
                        {event.title}
                      </h3>
                      <p className="mt-1 break-words text-sm text-slate-600">
                        {event.venue || "Venue to be confirmed"}
                      </p>
                      <time
                        dateTime={event.event_date}
                        className="mt-1 block text-xs text-slate-600"
                      >
                        {new Date(event.event_date).toLocaleString("en", {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                  </article>
                ))}
                {!events?.length && (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
                    No upcoming events have been published.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}

function Stat({
  title,
  value,
  icon,
  note,
}: {
  title: string;
  value: string;
  icon: ReactNode;
  note: string;
}) {
  return (
    <article className="panel min-w-0 p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-slate-600">{title}</span>
        <span className="shrink-0 text-[#075e4b]">{icon}</span>
      </div>
      <div className="serif mt-4 break-words text-3xl text-[#102b3f]">
        {value}
      </div>
      <p className="mt-1 text-xs text-slate-600">{note}</p>
    </article>
  );
}
