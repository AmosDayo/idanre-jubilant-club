import ExecutiveSummary from "@/components/ExecutiveSummary";
import MyResponsibilities from "@/components/MyResponsibilities";
import { ShieldCheck as PageIcon } from "lucide-react";
import {
  ledger,
  sum,
  cash,
  money as ngn,
} from "@/app/dashboard/finance/ledger";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  const {data:position}=user?await supabase.from("member_directory").select("club_position").eq("id",user.id).maybeSingle():{data:null};
  const currentYear = new Date().getFullYear();
  const [
    { count: memberCount, error: membersError },
    { data: contributions, error: contributionsError },
    { count: pendingTasks, error: actionsError },
    { data: recentMembers, error: recentMembersError },
    { data: recentEvents, error: recentEventsError },
    { count: activeCount, error: activeError },
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.rpc("finance_read"),
    supabase
      .from("pending_actions")
      .select("id", { count: "exact", head: true })
      .eq("status", "Pending"),
    supabase
      .from("profiles")
      .select("id,full_name,created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("events")
      .select("id,title,event_date")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .in("membership_status", ["Active", "Dues Paid"]),
  ]);
  if (
    membersError ||
    contributionsError ||
    actionsError ||
    recentMembersError ||
    recentEventsError ||
    activeError
  ) {
    console.error("Unable to load administrator overview.", {
      membersError,
      contributionsError,
      actionsError,
      recentMembersError,
      recentEventsError,
      activeError,
    });
    throw new Error("Unable to load the administrator overview.");
  }

  const [officeResult,attendanceResult]=await Promise.all([supabase.rpc("club_overview"),supabase.rpc("accountability",{report_year:currentYear})]);
  const attendanceData=attendanceResult.data as {events:{id:string;day:string}[];members:{joined:string|null;attended:string[]}[]}|null;
  const attendance=attendanceResult.error||!attendanceData?null:attendanceData.members.reduce((out,m)=>{const eligible=attendanceData.events.filter(e=>!m.joined||e.day>=m.joined);const ids=new Set(m.attended);return {eligible:out.eligible+eligible.length,checked:out.checked+eligible.filter(e=>ids.has(e.id)).length};},{eligible:0,checked:0});
  const model = ledger(contributions);
  const duesCollected =
    sum(
      model.live.filter(
        (e) => e.kind === "Payment" && e.day.startsWith(String(currentYear)),
      ),
    ) / 100;
  const { data: statuses } = await supabase
    .from("profiles")
    .select("membership_status");
  const money = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  });

  return (
    <div className="mx-auto max-w-7xl px-5 py-9">
      <div className="portal-hero">
        <PageIcon size={25} />
        <div className="eyebrow">Club administration</div>
        <h1 className="serif mt-2 text-4xl text-slate-900">
          Overview dashboard
        </h1>
      </div>
      <ExecutiveSummary finance={contributions} active={activeCount} actions={pendingTasks} cases={officeResult.error?null:officeResult.data?.cases||[]} attendance={attendance}/>
      {position?.club_position && <MyResponsibilities role={position.club_position}/>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Cash balance", ngn(sum(model.live, cash))],
          [
            "Outstanding",
            ngn(Object.values(model.years).reduce((a, b) => a + b, 0)),
          ],
          ...["Pending", "Suspended"].map((s) => [
            s,
            statuses?.filter((p) => p.membership_status === s).length ?? "—",
          ]),
        ].map(([label, v]) => (
          <article
            key={label}
            className="rounded-2xl bg-[#102b3f] p-5 text-white"
          >
            <p className="text-sm text-amber-200">{label}</p>
            <strong className="text-xl">{v}</strong>
          </article>
        ))}
      </section>
      <p className="mt-2 text-slate-500">
        A quick view of membership, finances, and recent club activity.
      </p>
      <section
        aria-label="Club metrics"
        className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Stat
          icon={<Users />}
          title="Total members"
          value={String(memberCount || 0)}
          note="Registered club accounts"
        />
        <Stat
          icon={<Users />}
          title="Active members"
          value={String(activeCount || 0)}
          note="Active or dues-paid standing"
        />
        <Stat
          icon={<span className="font-semibold">₦</span>}
          title="Dues & levies paid"
          value={money.format(duesCollected)}
          note={`Shared ledger in ${currentYear}`}
        />
        <Stat
          icon={<CalendarDays />}
          title="Pending tasks"
          value={String(pendingTasks || 0)}
          note="Action items awaiting completion"
        />
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="panel p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="eyebrow">Recent activity</div>
              <h2 className="serif mt-2 text-2xl text-[#102b3f]">
                New member accounts
              </h2>
            </div>
            <Link
              href="/admin/members"
              className="inline-flex items-center gap-1 text-sm font-medium text-[#075e4b] hover:underline"
            >
              Members
              <ArrowRight size={15} />
            </Link>
          </div>
          <div className="mt-5 divide-y divide-slate-100">
            {(recentMembers || []).map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">
                    {member.full_name || "New member"}
                  </p>
                  <p className="text-xs text-slate-500">
                    Member account created
                  </p>
                </div>
                <time className="shrink-0 text-xs text-slate-400">
                  {new Date(member.created_at).toLocaleDateString()}
                </time>
              </div>
            ))}
            {recentMembers?.length === 0 && (
              <p className="py-5 text-sm text-slate-500">
                No member accounts yet.
              </p>
            )}
          </div>
        </div>
        <div className="panel p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="eyebrow">Club calendar</div>
              <h2 className="serif mt-2 text-2xl text-[#102b3f]">
                Recently updated events
              </h2>
            </div>
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1 text-sm font-medium text-[#075e4b] hover:underline"
            >
              Events
              <ArrowRight size={15} />
            </Link>
          </div>
          <div className="mt-5 divide-y divide-slate-100">
            {(recentEvents || []).map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">
                    {event.title}
                  </p>
                  <p className="text-xs text-slate-500">Event</p>
                </div>
                <time className="shrink-0 text-xs text-slate-400">
                  {new Date(event.event_date).toLocaleDateString()}
                </time>
              </div>
            ))}
            {recentEvents?.length === 0 && (
              <p className="py-5 text-sm text-slate-500">
                No events have been added.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function Stat({
  icon,
  title,
  value,
  note,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  note: string;
}) {
  return (
    <article className="panel p-5">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>{title}</span>
        <span className="text-[#075e4b]">{icon}</span>
      </div>
      <p className="serif mt-4 text-3xl text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{note}</p>
    </article>
  );
}
