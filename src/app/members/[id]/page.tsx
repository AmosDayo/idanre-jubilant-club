import { displayClubPosition } from "@/lib/club-position";
import MemberEntries from "@/components/MemberEntries";
import Accountability from "@/components/Accountability";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  IdCard,
  Receipt,
  Settings,
  CalendarDays,
  Handshake,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MemberProgressManager, {
  type ProgressEntry,
} from "@/components/MemberProgressManager";
import ProfileEditor from "@/components/ProfileEditor";
import RoleNavigation from "@/components/RoleNavigation";
import MemberCard from "@/components/MemberCard";
import "./profile.css";
import { signedAvatarUrl } from "@/lib/supabase/avatars";

type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  membership_status: string;
  membership_number: string | null;
  join_date: string | null;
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
type Contribution = {
  id: string;
  title: string;
  amount: number;
  status: string;
  date: string | null;
  receipt_ref: string | null;
};
type SharedActivity = {
  id: string;
  entry_type: string;
  title: string;
  description: string | null;
  occurred_on: string;
};
type SharedContribution = {
  id: string;
  title: string;
  amount: number;
  status: string;
  date: string | null;
};
type SharedSummary = {
  membership_status: string;
  recorded_payment: number | null;
  club_participation: number | null;
  years_in_club: number;
};

export default async function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: viewer, error: viewerError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (viewerError) {
    console.error("Unable to verify access to member detail.", viewerError);
    throw new Error("Unable to verify member access.");
  }
  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    console.error(
      "Unable to verify member profile access level.",
      assuranceError,
    );
    throw new Error("Unable to verify member profile access.");
  }
  if (viewer.role === "admin" && assurance.currentLevel !== "aal2")
    redirect("/admin-security");
  const isAdmin = viewer.role === "admin";
  const isOwn = id === user.id;
  const canViewPrivate = isAdmin || isOwn;

  const { data: positionRecord, error: positionError } = await supabase.from("member_directory").select("club_position").eq("id", id).maybeSingle();
  const clubPosition = positionError ? "Position unavailable" : displayClubPosition(positionRecord?.club_position);
  let member: Profile;
  let officialNumber: string | null = null;
  let progress: ProgressEntry[] = [];
  let sharedActivity: SharedActivity[] = [];
  let sharedContributions: SharedContribution[] = [];
  let sharedSummary: SharedSummary | null = null;
  let contributions: Contribution[] = [];

  if (canViewPrivate) {
    const [
      { data: memberData, error: memberError },
      { data: progressData, error: progressError },
      { data: contributionsData, error: contributionsError },
    ] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("member_progress")
        .select("id,entry_type,title,description,amount,status,occurred_on")
        .eq("member_id", id)
        .order("occurred_on", { ascending: false }),
      supabase
        .from("contributions")
        .select("id,title,amount,status,date,receipt_ref")
        .eq("user_id", id)
        .order("date", { ascending: false }),
    ]);
    if (memberError || progressError || contributionsError) {
      console.error("Unable to load private member records.", {
        memberError,
        progressError,
        contributionsError,
      });
      throw new Error("Unable to load this member profile.");
    }
    if (!memberData) notFound();
    member = memberData as Profile;
    officialNumber = member.membership_number;
    progress = (progressData || []) as ProgressEntry[];
    contributions = (contributionsData || []) as Contribution[];
  } else {
    const [
      { data: memberData, error: memberError },
      { data: activityData, error: activityError },
      { data: contributionData, error: contributionError },
    ] = await Promise.all([
      supabase
        .from("member_directory")
        .select(
          "id,full_name,avatar_url,bio,occupation,join_date,role,membership_status,recorded_payment,club_participation,years_in_club",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("member_shared_progress")
        .select("id,entry_type,title,description,occurred_on")
        .eq("member_id", id)
        .order("occurred_on", { ascending: false }),
      supabase
        .from("member_shared_contributions")
        .select("id,title,amount,status,date")
        .eq("member_id", id)
        .order("date", { ascending: false }),
    ]);
    if (memberError || activityError || contributionError) {
      console.error("Unable to load shared member details.", {
        memberError,
        activityError,
        contributionError,
      });
      throw new Error("Unable to load this member profile.");
    }
    if (!memberData) notFound();
    sharedSummary = memberData as SharedSummary;
    member = {
      ...(memberData as Omit<
        Profile,
        | "email"
        | "phone"
        | "membership_status"
        | "membership_number"
        | "home_address"
        | "date_of_birth"
        | "gender"
        | "marital_status"
        | "nationality"
        | "state_of_origin"
        | "local_government"
        | "emergency_contact_name"
        | "emergency_contact_phone"
      > & { membership_status: string }),
      email: "",
      phone: null,
      membership_status: sharedSummary.membership_status,
      membership_number: null,
      home_address: null,
      date_of_birth: null,
      gender: null,
      marital_status: null,
      nationality: null,
      state_of_origin: null,
      local_government: null,
      emergency_contact_name: null,
      emergency_contact_phone: null,
    };
    sharedActivity = (activityData || []) as SharedActivity[];
    sharedContributions = (contributionData || []) as SharedContribution[];
  }

  const activeMember = member.role === "member" && ["Active","Dues Paid"].includes(member.membership_status);
  const {data: duties} = activeMember && clubPosition !== "Position unavailable" ? await supabase.from("club_role_duties").select("description,duties,reports_to").eq("role_name",clubPosition==="Not assigned"?"Member":clubPosition).maybeSingle() : {data:null};
  const paidTotal = contributions
    .filter((entry) => entry.amount !== null && entry.status === "Paid")
    .reduce((total, entry) => total + Number(entry.amount), 0);
  const attendance = progress.filter((entry) =>
    ["attendance", "meeting", "project", "community_service"].includes(
      entry.entry_type,
    ),
  ).length;
  const now = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
  const yearsInClub = member.join_date
    ? Math.max(
        0,
        Number(now.slice(0, 4)) -
          Number(member.join_date.slice(0, 4)) -
          Number(now.slice(5) < member.join_date.slice(5)),
      )
    : "—";
  const avatarPreviewUrl = await signedAvatarUrl(supabase, member.avatar_url);
  const currency = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  });
  const memberDetails: Array<[string, string | null]> = [
    ["Email", member.email],
    ["Phone", member.phone],
    ["Date of birth", member.date_of_birth],
    ["Gender", member.gender],
    ["Marital status", member.marital_status],
    ["Occupation", member.occupation],
    ["Nationality", member.nationality],
    ["State of origin", member.state_of_origin],
    ["Local government", member.local_government],
    ["Home address", member.home_address],
    ["Emergency contact", member.emergency_contact_name],
    ["Emergency phone", member.emergency_contact_phone],
    ["Membership number", member.membership_number],
    ["Joined", member.join_date],
  ];

  return (
    <>
      <a className="skip-link" href="#member-overview">
        Skip to member overview
      </a>
      
      <RoleNavigation userId={user.id} role={viewer.role}/>
      <main id="main-content" tabIndex={-1} className="member-profile-premium min-h-screen pb-24">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="profile-context"><Link href={isAdmin?"/admin/members":"/members"}><ArrowLeft size={17}/> {isAdmin?"Manage members":"Member directory"}</Link><span>{isOwn?"Your profile":isAdmin?"Administrator view":"Member profile"}</span></div>
          <section
            id="member-overview"
            tabIndex={-1}
            className="profile-identity relative scroll-mt-6 overflow-hidden rounded-3xl p-6 text-white sm:p-10"
          >
            <div className="absolute -right-12 -top-20 h-72 w-72 rounded-full border border-white/10" />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#d8bd76] bg-white/10 text-3xl text-[#e4cf98]">
                {avatarPreviewUrl ? (
                  <Image
                    src={avatarPreviewUrl}
                    alt={`${member.full_name}'s profile`}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                ) : (
                  (member.full_name || "Member").trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join("")
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#e0c77f]">
                  <span className="club-position-badge">{clubPosition}</span>
                  {member.role === "admin" && <span className="ml-2 text-xs">Administrator access</span>}
                </p>
                <h1 className="serif mt-2 text-4xl sm:text-5xl">
                  {member.full_name || "Club member"}
                </h1>
                <div className="mt-3 flex flex-wrap gap-2"><span className="profile-status">{member.membership_status || "Pending"}</span>{officialNumber&&<span className="profile-status">ID · {officialNumber}</span>}</div>
                <p className="mt-3 text-white/85">
                  {member.occupation || "Idanre Jubilant Club"}
                  {member.join_date
                    ? ` · Member since ${new Date(`${member.join_date}T00:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" })}`
                    : ""}
                </p>
              </div>
            </div>
            {member.bio && (
              <p className="relative mt-7 max-w-3xl leading-7 text-white/90">
                {member.bio}
              </p>
            )}
            {!canViewPrivate && (
              <p className="relative mt-5 text-sm text-white/85">
                Official records are visible to active members. Photos,
                occupation and introductions are optional.
              </p>
            )}
          </section>

          {isOwn && (
            <div
              id="profile-settings"
              className="panel mt-5 p-5 flex scroll-mt-6 flex-wrap items-center gap-4"
            >
              <ProfileEditor
                memberId={member.id}
                initialAvatarPreviewUrl={avatarPreviewUrl}
                initial={{
                  full_name: member.full_name,
                  phone: member.phone,
                  bio: member.bio,
                  occupation: member.occupation,
                  home_address: member.home_address,
                  avatar_url: member.avatar_url,
                  date_of_birth: member.date_of_birth,
                  gender: member.gender,
                  marital_status: member.marital_status,
                  nationality: member.nationality,
                  state_of_origin: member.state_of_origin,
                  local_government: member.local_government,
                  emergency_contact_name: member.emergency_contact_name,
                  emergency_contact_phone: member.emergency_contact_phone,
                }}
              />
              <Link
                href="/dashboard/settings"
                className="text-sm font-semibold text-emerald-800 underline underline-offset-4"
              >
                Profile settings
              </Link>
            </div>
          )}

          {isOwn && activeMember && <section className="profile-actions panel mt-5 p-5"><h2 className="serif text-2xl">Quick actions</h2><p>Manage your membership in a few taps.</p><div className="profile-action-grid">{[{label:"Submit a payment",href:"/dashboard/payments",Icon:Wallet},{label:"My statement",href:"/dashboard/ledger",Icon:Receipt},{label:"Edit profile",href:"/dashboard/settings",Icon:Settings}].map(({label,href,Icon})=><Link key={href} href={href}><Icon size={20}/><span>{label}</span></Link>)}{officialNumber&&<a href="#membership-card"><IdCard size={20}/><span>Membership card</span></a>}</div></section>}
          {isAdmin&&!isOwn&&<section className="panel mt-5 p-5 profile-actions"><h2 className="serif text-2xl">Membership administration</h2><div className="profile-action-grid"><Link href="/admin/members"><UserRound size={20}/>Manage membership</Link><Link href="/admin/roles"><ShieldCheck size={20}/>Manage officer roles</Link></div></section>}
          {isOwn&&activeMember&&officialNumber&&<section id="membership-card" className="profile-card-section panel mt-5 p-5"><h2 className="serif text-2xl">Membership identification</h2><MemberCard id={id} name={member.full_name} number={officialNumber} position={clubPosition}/></section>}
          <section
            aria-label="Member engagement summary"
            className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Summary
              icon={<ShieldCheck />}
              label="Membership standing"
              value={member.membership_status}
            />
            <Summary
              icon={<Wallet />}
              label="Historical payments"
              value={
                canViewPrivate
                  ? currency.format(paidTotal)
                  : sharedSummary?.recorded_payment != null
                    ? currency.format(Number(sharedSummary.recorded_payment))
                    : "Unavailable"
              }
            />
            <Summary
              icon={<Handshake />}
              label="Club participation"
              value={
                canViewPrivate
                  ? `${attendance} ${attendance === 1 ? "activity" : "activities"}`
                  : sharedSummary?.club_participation != null
                    ? `${sharedSummary.club_participation} ${sharedSummary.club_participation === 1 ? "activity" : "activities"}`
                    : "Unavailable"
              }
            />
            <Summary
              icon={<CalendarDays />}
              label="Years in the club"
              value={String(yearsInClub)}
            />
          </section>

          <nav
            aria-label="Member profile sections"
            className="profile-section-nav mt-6 flex gap-2 overflow-x-auto rounded-2xl p-2"
          >
            <a
              href="#member-overview"
              className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
            >
              Overview
            </a>
            {activeMember&&<a href="#official" className="shrink-0 rounded-full px-3 py-2 text-sm font-medium">Finances & club record</a>}
            {activeMember&&<a href="#responsibilities" className="shrink-0 rounded-full px-3 py-2 text-sm font-medium">Responsibilities</a>}
            {canViewPrivate && (
              <>
                <a
                  href="#member-details"
                  className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
                >
                  Member details
                </a>
                <a
                  href="#financial-ledger"
                  className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
                >
                  Historical receipts
                </a>
              </>
            )}
            <a
              href="#member-progress"
              className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
            >
              {canViewPrivate ? "Activity" : "Participation"}
            </a>
            {!canViewPrivate && sharedContributions.length > 0 && (
              <a
                href="#shared-contributions"
                className="shrink-0 rounded-full px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-900 hover:text-white"
              >
                Contributions
              </a>
            )}
          </nav>

          {activeMember&&<section id="responsibilities" className="panel mt-6 p-5 profile-responsibilities"><div className="eyebrow">Club position</div><h2 className="serif text-2xl mt-2">{clubPosition}</h2>{duties?<><p className="mt-2">{duties.description}</p><ul className="mt-3 space-y-2 list-disc pl-5">{String(duties.duties).split(/[;\n]+/).map(d=>d.trim()).filter(Boolean).map((d,i)=><li key={i}>{d}</li>)}</ul><p className="mt-3 text-sm">Reports to: {duties.reports_to||"Not specified"}</p></>:<p className="mt-2">Responsibilities have not been recorded for this position.</p>}<Link href="/dashboard/office/officers" className="btn btn-outline mt-4">View club leadership</Link></section>}
          {activeMember&&<Accountability id={id}/>}
          <div className="mt-6 grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
            {canViewPrivate && (
              <section
                id="member-details"
                tabIndex={-1}
                className="panel scroll-mt-24 p-6"
              >
                <div className="eyebrow">Private information</div><h2 className="serif mt-2 text-2xl">Personal details</h2><p className="mt-2 text-sm">Only you and authorised administrators can see these details.</p><div className="mt-5">
                  <h3 className="text-sm font-semibold text-[#102b3f]">
                    Private member information
                  </h3>
                  <dl className="mt-4 grid gap-x-5 gap-y-4 text-sm sm:grid-cols-2">
                    {memberDetails.map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-1 break-words font-medium text-slate-900">
                          {value || "Not provided"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>
            )}
            <section
              id="member-progress"
              tabIndex={-1}
              className={`panel scroll-mt-6 p-6 ${canViewPrivate ? "" : "lg:col-span-2"}`}
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="eyebrow">
                    {canViewPrivate
                      ? "Member activity"
                      : "Official member activity"}
                  </div>
                  <h2 className="serif mt-2 text-2xl text-[#102b3f]">
                    {canViewPrivate
                      ? "Recorded activities & milestones"
                      : "Club milestones"}
                  </h2>
                </div>
                {isAdmin && (
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    Administrator view
                  </span>
                )}
              </div>
              <div className="mt-5">
                {canViewPrivate ? (
                  <MemberProgressManager
                    memberId={member.id}
                    initialEntries={progress}
                    readOnly={!isAdmin}
                  />
                ) : (
                  <>
                    <SharedActivityList entries={sharedActivity} />
                  </>
                )}
              </div>
            </section>
            {!canViewPrivate && sharedContributions.length > 0 && (
              <section
                id="shared-contributions"
                aria-labelledby="shared-contributions-title"
                className="panel scroll-mt-24 p-6 lg:col-span-2"
              >
                <div className="eyebrow">Shared financial activity</div>
                <h2
                  id="shared-contributions-title"
                  className="serif mt-2 text-2xl text-[#102b3f]"
                >
                  Contributions
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Historical contribution records are visible to all active
                  members. Receipt references are not shown.
                </p>
                <ol
                  aria-label="Shared contributions"
                  className="mt-4 divide-y divide-slate-100"
                >
                  {sharedContributions.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-2 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span>
                        <span className="block font-semibold text-[#102b3f]">
                          {entry.title}
                        </span>
                        <span className="mt-1 block text-sm text-slate-600">
                          {entry.date
                            ? new Date(
                                `${entry.date}T00:00:00`,
                              ).toLocaleDateString("en", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })
                            : "Date not recorded"}{" "}
                          · {entry.status}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-[#102b3f]">
                        {currency.format(Number(entry.amount))}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {canViewPrivate && (
              <section
                id="financial-ledger"
                tabIndex={-1}
                className="panel mt-0 scroll-mt-6 overflow-hidden p-6 lg:col-span-2"
              >
                <div className="eyebrow">Historical records</div>
                <h2 className="serif mt-2 text-2xl text-[#102b3f]">
                  Historical contribution receipts
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  These are archived contribution records, not your current ledger balance. Receipt references are private.
                </p>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Contribution</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Receipt</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contributions.map((entry) => (
                        <tr
                          key={entry.id}
                          className="border-t border-slate-100"
                        >
                          <td className="px-4 py-3 font-medium">
                            {entry.title}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {entry.date || "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {entry.receipt_ref || "—"}
                          </td>
                          <td className="px-4 py-3">
                            {currency.format(Number(entry.amount))}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {contributions.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-8 text-center text-slate-600"
                          >
                            No contribution payments have been recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {activeMember&&<section className="panel p-5 lg:col-span-2"><h2 className="serif text-2xl">Recorded contributions</h2><MemberEntries member={id}/></section>}
          </div>
        </div>
      </main>
    </>
  );
}

function SharedActivityList({ entries }: { entries: SharedActivity[] }) {
  return (
    <ol aria-label="Official member activity" className="space-y-3">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="flex flex-col gap-2 border-b border-slate-100 py-4 last:border-0 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <h3 className="font-semibold text-[#102b3f]">{entry.title}</h3>
            <p className="mt-1 text-sm capitalize text-slate-600">
              {entry.entry_type.replaceAll("_", " ")}
              {entry.description ? ` · ${entry.description}` : ""}
            </p>
          </div>
          <time
            dateTime={entry.occurred_on}
            className="shrink-0 text-sm text-slate-600"
          >
            {new Date(`${entry.occurred_on}T00:00:00`).toLocaleDateString(
              "en",
              { year: "numeric", month: "short", day: "numeric" },
            )}
          </time>
        </li>
      ))}
      {entries.length === 0 && (
        <li className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
          No activity milestones recorded.
        </li>
      )}
    </ol>
  );
}

function Summary({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{label}</span>
        <span className="text-[#075e4b]">{icon}</span>
      </div>
      <div className="serif mt-4 text-2xl text-[#102b3f]">{value}</div>
    </div>
  );
}
