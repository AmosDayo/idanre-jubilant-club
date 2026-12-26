"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";
import "./expense-approvals.css";
import Finance from "../finance/Finance";

import WelfareRequests from "./WelfareRequests";
import ExecutiveOfficers from "@/components/ExecutiveOfficers";
import MeetingRecorder from "@/components/MeetingRecorder";
import MeetingCentre from "@/components/MeetingCentre";
import RoleDuties from "@/components/RoleDuties";
import RoleDutyHistory from "@/components/RoleDutyHistory";
import OfficerActivity from "@/components/OfficerActivity";
import {projectWatch,decisionRecords} from "@/lib/operational-insights.mjs";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Vote, Search, Download, Plus, ShieldCheck, Users, Pencil, UserPlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import {
  ledger,
  today,
  money,
  download,
  type Snapshot,
} from "../finance/ledger";
import { loadActiveDirectory } from "./active-directory";
import { eligibleOfficerCandidates } from "./officer-eligibility";
type Case = {
  id: string;
  author: string;
  label: string;
  detail: string;
  kind: string;
  amount: number;
  day: string;
  response: string;
  stage: string;
  voted: boolean;
  yes: number;
  no: number;
};
type Office = {
  monthly: number;
  role: string;
  verified: boolean;
  me: string;
  cases: Case[];
  officers: Record<string, string>;
  history: {
    id: number;
    action: string;
    subject: string;
    actor: string;
    at_time: string;
  }[];
  archive: {
    id: string;
    name: string;
    title: string;
    amount: number;
    date: string;
  }[];
};
type AppointedProfile = {
  id: string;
  full_name: string;
  role: string;
  membership_status: string;
};
const sections: Record<string, [string, string, string]> = {
  meetings: [
    "Meetings & minutes",
    "Meeting",
    "View agendas, published minutes and decisions. Authorised officers can use Meeting Studio.",
  ],
  projects: [
    "Projects",
    "Project",
    "Track planned amounts and published outcomes.",
  ],
  polls: [
    "Advisory polls",
    "Poll",
    "One vote per account. These polls are not secret elections.",
  ],
  disputes: [
    "Payment disputes",
    "Dispute",
    "Ask the Financial Secretary to review a payment.",
  ],
  welfare: [
    "Welfare requests & history",
    "Welfare",
    "Request support privately and follow the progress of your requests.",
  ],
  approvals: [
    "Expense approvals",
    "Expense",
    "Treasurer verification, presidential approval and final posting.",
  ],
  budgets: [
    "Budgets",
    "Budget",
    "Approved budget entries add to the total for their year.",
  ],
  officers: ["Executive Officers","","View current office holders, vacant positions and their responsibilities."],
  roles: [
    "Roles & permissions",
    "",
    "Appoint officers and manage financial responsibilities.",
  ],
  website: ["Club details", "", "Maintain approved club identity and public information."],
  billing: [
    "Billing & reconciliation",
    "",
    "Manage monthly charges and review historical contributions.",
  ],
  audit: [
    "Officer activity",
    "",
    "Review recorded office decisions and authorised officer actions.",
  ],
};
export default function OfficePage({ section,meetingId }: { section: string;meetingId?:string }) {
  const [roleTab,setRoleTab]=useState("Appointments");
  const [roleQuery,setRoleQuery]=useState("");
  const [roleStatus,setRoleStatus]=useState("all");
  const [selectedRole,setSelectedRole]=useState("");
  const [selectedMember,setSelectedMember]=useState("");
  const [appointmentReason,setAppointmentReason]=useState("");
  const [createRoleOpen,setCreateRoleOpen]=useState(false);
  const appointmentForm=useRef<HTMLFormElement>(null);
  const createRoleDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=createRoleDialog.current;if(createRoleOpen && dialog && !dialog.open)dialog.showModal();else if(!createRoleOpen && dialog?.open)dialog.close();},[createRoleOpen]);
  const [filter, setFilter] = useState(""),
    [stage, setStage] = useState("all"),[watchOnly,setWatchOnly]=useState(false);
  const [title, kind, description] = sections[section] || [
    "Club office",
    "",
    "Choose a service or review your assigned responsibilities.",
  ];
  const db = useMemo(() => createClient(), []);
  const [state, set] = useState<{
    o: Office;
    f: Snapshot;
    info: Record<string, string>;
    appointedProfiles: AppointedProfile[];
    directoryMembers: AppointedProfile[];
    roles: string[];
  } | null>(null);
  const [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [factor, enrol] = useState({ id: "", secret: "" });
  const revision=useRef(0);
  const [refreshError,setRefreshError]=useState("");
  const load = useCallback(async () => {
    const request=++revision.current;
    const [o, f, info] = await Promise.all([
      db.rpc("club_overview"),
      db.rpc("finance_read"),
      db.from("club_identity").select("info").maybeSingle(),
    ]);
    if (request!==revision.current) return;
    if (o.error || f.error || !o.data || !f.data) {
      const failures=[o.error,f.error].filter(Boolean);
      if (!failures.length || !failures.every(e=>isTransientRefresh(e))) set(null);
      setRefreshError("Club office refresh failed. Reconnecting automatically; changes are paused.");
      say(
        "Club office requires active membership. Administrators should verify through the admin dashboard.",
      );
      return;
    }
    // Reject malformed or incomplete snapshots before the render path.
    if (!Array.isArray(o.data.cases) || !Array.isArray(o.data.history) ||
        !Array.isArray(o.data.archive) || !o.data.officers ||
        typeof o.data.officers !== "object" || Array.isArray(o.data.officers) ||
        !Array.isArray(f.data.events) || !Array.isArray(f.data.people)) {
      set(null);
      setRefreshError("The office returned incomplete records. Reconnecting automatically.");
      return;
    }
    const appointedIds = [
      ...new Set(
        [...Object.values(o.data.officers || {}), f.data.secretary || ""].filter(
          Boolean,
        ),
      ),
    ];
    let appointedProfiles: AppointedProfile[] = [];
    let directoryMembers: AppointedProfile[] = [];
    let roles: string[] = [];
    if (f.data.admin) {
      const [roleResult, directoryResult] = await Promise.all([
        db.rpc("club_role_list"),
        loadActiveDirectory(db),
      ]);
      if (request!==revision.current) return;
      if (roleResult.error) {
        if (!isTransientRefresh(roleResult.error)) set(null);
        setRefreshError("Officer roles could not be loaded. Reconnecting automatically; changes are paused.");
        return;
      }
      if (request!==revision.current) return;
      if (directoryResult.error) {
        if (!isTransientRefresh(directoryResult.error)) set(null);
        setRefreshError("The member directory could not be loaded. Reconnecting automatically; changes are paused.");
        return;
      }
      if (!Array.isArray(roleResult.data) || !roleResult.data.every((role:unknown)=>typeof role==="string") || !Array.isArray(directoryResult.data)) {
        set(null);
        setRefreshError("The appointment directory returned incomplete records. Reconnecting automatically.");
        return;
      }
      roles = roleResult.data;
      directoryMembers = directoryResult.data || [];
      if (appointedIds.length) {
        const current = await db
          .from("profiles")
          .select("id,full_name,role,membership_status")
          .in("id", appointedIds);
        if (request!==revision.current) return;
      if (current.error) {
        if (!isTransientRefresh(current.error)) set(null);
        setRefreshError("Current officer assignments could not be loaded. Reconnecting automatically; changes are paused.");
        return;
      }
        appointedProfiles = current.data || [];
      }
    }
    if (request!==revision.current) return;
    setRefreshError("");
    set({
      o: o.data,
      f: f.data,
      info: info.data?.info || {},
      appointedProfiles,
      directoryMembers,
      roles,
    });
  }, [db]);
  useEffect(() => {
    const stop = startAutoRefresh(load);
    const channel = db.channel("office-member-updates").on("postgres_changes", { event: "UPDATE", schema: "public", table: "finance_control" }, load).subscribe();
    return () => {
      revision.current++;
      stop();
      void db.removeChannel(channel);
    };
  }, [db, load]);
  if (!state)
    return (
      <main className="p-8">
        <Link href="/dashboard">← Dashboard</Link>
        <p>{refreshError || msg || "Opening club office…"}</p>
      </main>
    );
  const { o, f, info, appointedProfiles, directoryMembers, roles } = state,
    admin = f.admin,
    secretary = o.role === "Financial Secretary" || (admin && o.verified),
    welfareOfficer = (admin && o.verified) || ["Welfare Officer", "Social/ Welfare Director"].includes(o.role),
    publish = admin || ["General Secretary", "Secretary", "President"].includes(o.role);
  const assignedId=(name:string)=>(name==="Financial Secretary"?f.secretary:o.officers[name])||"";
  const allRoles=roles.filter(name=>!/^(ordinary member|members?\*?)$/i.test(name.trim()));
  const shownRoles=allRoles.filter(name=>{const id=assignedId(name);return (roleStatus==="all"||(roleStatus==="assigned"?!!id:!id))&&(name+" "+(appointedProfiles.find(p=>p.id===id)?.full_name||"")).toLowerCase().includes(roleQuery.trim().toLowerCase());});
  const memberName=(id:string)=>appointedProfiles.find(p=>p.id===id)?.full_name || directoryMembers.find(p=>p.id===id)?.full_name || (id ? "Current office holder" : "Not assigned");
  function selectAppointment(role:string, clear=false) {
    setSelectedRole(role);setSelectedMember(clear?"":assignedId(role));setAppointmentReason("");
  }
  function editAppointment(role:string, clear=false) {
    selectAppointment(role,clear);
    requestAnimationFrame(()=>{appointmentForm.current?.scrollIntoView({block:"nearest",behavior:"instant"});appointmentForm.current?.querySelector<HTMLSelectElement>(clear?'select[name="person"]':'select[name="kind"]')?.focus({preventScroll:true});});
  }
  const options = [
    "Dispute",
    "Welfare",
    ...(o.verified && publish ? ["Meeting", "Project", "Poll"] : []),
    ...(o.verified && secretary ? ["Expense", "Budget"] : []),
  ];
  const visible = Object.entries(sections).filter(([key]) => {
    if (key === "roles") return section === "roles" && admin && o.verified;
    if (key === "website") return admin;
    if (key === "billing") return secretary;
    if (key === "audit") return admin || o.role === "Auditor";
    if (key === "approvals")
      return (admin && o.verified) || [
        "Financial Secretary",
        "Treasurer",
        "President",
        "Auditor",
      ].includes(o.role);
    return true;
  });
  const permitted = !section || visible.some(([key]) => key === section);
  const projectIndicators=kind==="Project"?projectWatch(o.cases,today()):[];
  const decisions=kind==="Meeting"?decisionRecords(o.cases):[];
  const watched=new Set(kind==="Project"?projectIndicators.filter(p=>p.overdue).map(p=>p.id):decisions.map(d=>d.id));
  const rows = o.cases.filter(
    (c) =>
      c.kind === kind &&
      (!watchOnly || watched.has(c.id)) &&
      (stage === "all" || c.stage === stage) &&
      [c.detail, c.label, c.response, c.day]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const model = ledger(f);
  async function run(
    action: string,
    fields: Record<string, string> = {},
    form?: HTMLFormElement,
  ) {
    if (busy || refreshError) {if(refreshError) say("Waiting for automatic workspace verification.");return;}
    wait(true);
    say("");
    try {
      if (action === "Verify") {
        const mfa = db.auth.mfa;
        if (!factor.id) {
          const result = await mfa.listFactors();
          if (result.error) throw result.error;
          const current = result.data.totp[0];
          if (current) enrol({ id: current.id, secret: "" });
          else {
            const result = await mfa.enroll({ factorType: "totp" });
            if (result.error) throw result.error;
            enrol({ id: result.data.id, secret: result.data.totp.secret });
          }
          return;
        }
        const result = await mfa.challengeAndVerify({
          factorId: factor.id,
          code: fields.code,
        });
        if (result.error) throw result.error;
        enrol({ id: "", secret: "" });
      } else {
        let batch: Record<string, string>[] = [];
        if (action === "Create" && fields.kind === "Expense" && fields.welfare)
          fields.detail = "[Welfare] " + fields.detail;
        if (action === "Create" && fields.kind === "Project") {
          fields.detail = [
            fields.detail,
            "Coordinator: " + fields.coordinator,
            "Target: " + fields.target,
            "Progress: " + fields.progress + "%",
            "Milestones: " + fields.milestones,
          ].join("\n");
          if (fields.detail.length > 1200)
            throw Error("Shorten the project details to fit 1,200 characters.");
        }
        if (action === "Bill") {
          const amount = fields.amount,
            month = fields.period;
          batch = f.people
            .filter(
              (p) =>
                !model.live.some(
                  (e) =>
                    e.member === p.id &&
                    e.kind === "Dues" &&
                    e.period?.startsWith(month),
                ),
            )
            .map((p) => ({
              member: p.id,
              period: month + "-01",
              kind: "Dues",
              day: today(),
              amount,
              note: "Membership dues " + month,
            }));
          if (!batch.length) throw Error("No unbilled members for this month.");
        }
        if (action === "Legacy")
          batch = [
            { kind: "Legacy", source: fields.source, class: fields.class },
          ];
        if (action === "Post")
          batch = [{ kind: "Expense", approval: fields.id }];
        if (action === "Office") {
          if (!allRoles.includes(fields.kind)) throw Error("Choose an available club role.");
          if (!admin || !o.verified) throw Error("Verified administrator required.");
          if (fields.person === undefined) throw Error("Select an active member or Vacant.");
          if (fields.person && !directoryMembers.some(p=>p.id===fields.person && ["Active","Dues Paid"].includes(p.membership_status))) throw Error("Choose an active member.");
          if ((fields.person||"")===assignedId(fields.kind)) {say("No appointment change needed.");return;}
          if (fields.kind === "Financial Secretary") {const note=fields.note?.trim()||"";if(note.length<2||note.length>180)throw Error("Enter a reason (2–180 characters).");batch=[{kind:"Assign",member:fields.person,day:today(),note}];}
        }
        if (
          !confirm(
            action === "Bill"
              ? "Charge " +
                  batch.length +
                  " members ₦" +
                  fields.amount +
                  " each for " +
                  fields.period +
                  "?"
              : action === "Legacy"
                ? "Publish this reviewed payment in the shared ledger? Confirm no duplicate or opening balance overlap."
                : action === "Office"
                  ? fields.person
                    ? "Appoint " +
                      (directoryMembers.find((p) => p.id === fields.person)
                        ?.full_name ||
                        f.people.find((p) => p.id === fields.person)?.name ||
                        appointedProfiles.find((p) => p.id === fields.person)?.full_name ||
                        "the selected member") +
                      " as " +
                      fields.kind +
                      "?"
                    : "Remove the current " +
                      fields.kind +
                      " and leave the office vacant?"
                  : action === "AddRole"
                    ? "Add “" + fields.name + "” as a new member-level role?"
                  : "Confirm " + action + "?",
          )
        )
          return;
        const result = batch.length
          ? await db.rpc("finance_post", {
              items: batch,
              token: crypto.randomUUID(),
            })
          : action === "Office"
            ? await db.rpc("club_role_assign", {
                p_role: fields.kind,
                p_person: fields.person || null,
              })
            : action === "AddRole"
              ? await db.rpc("club_role_save_duties", { p_name: fields.name, p_description: fields.description, p_duties: fields.duties, p_reports_to: fields.reports_to, p_create:true })
              : await db.rpc("club_action", { payload: { ...fields, action } });
        if (result.error) throw result.error;
        if(action==="Office") {
          const [nextOffice,nextFinance]=await Promise.all([db.rpc("club_overview"),db.rpc("finance_read")]);
          if(nextOffice.error||nextFinance.error)throw Error("Appointment submitted but verification unavailable. Refresh before retrying.");
          const actual=(fields.kind==="Financial Secretary"?nextFinance.data.secretary:nextOffice.data.officers[fields.kind])||"";
          if(actual!==(fields.person||""))throw Error("Appointment could not be confirmed. Refresh before retrying.");
          if(fields.person&&(Object.entries(nextOffice.data.officers).some(([name,id])=>id===fields.person&&name!==fields.kind)||(fields.kind!=="Financial Secretary"&&nextFinance.data.secretary===fields.person)))throw Error("Conflicting appointment detected. Refresh before retrying.");
          window.dispatchEvent(new Event("club-members-changed"));
        }
      }
      form?.reset();
      if(action==="Office") {setSelectedRole("");setSelectedMember("");setAppointmentReason("");}
      if(action==="AddRole") setCreateRoleOpen(false);
      say(
        action === "Office"
          ? fields.kind +
              (fields.person ? " appointment saved." : " is now vacant.")
          : action === "AddRole"
            ? "Role added. It has member-level permissions until explicitly configured."
          : "Saved.",
      );
      await load();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const submit =
    (action: string, extra: Record<string, string> = {}) =>
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      void run(
        action,
        {
          ...(Object.fromEntries(new FormData(e.currentTarget)) as Record<
            string,
            string
          >),
          ...extra,
        },
        e.currentTarget,
      );
    };
  const button = (action: string, id: string) => (
    <button disabled={busy || !!refreshError} onClick={() => run(action, { id })}>
      {action}
    </button>
  );
  if (section === "audit" && permitted && o.verified) {
    const people = [...f.people, ...directoryMembers.map(p=>({id:p.id,name:p.full_name})), ...appointedProfiles.map(p=>({id:p.id,name:p.full_name}))];
    return <OfficerActivity entries={o.history} people={people} error={refreshError}/>;
  }
  if (section === "welfare" && permitted) {
    return <WelfareRequests
      records={o.cases.filter(record => record.kind === "Welfare")}
      member={o.me}
      review={o.verified && welfareOfficer}
      busy={busy}
      error={refreshError}
      notice={msg}
      submit={submit("Create", { kind: "Welfare" })}
      resolve={id => submit("Resolve", { id })}
    />;
  }
  return (
    <main
      className={`office pd-office mx-auto px-5 py-8 ${
        section === "meetings" ? "max-w-7xl space-y-5" : section === "roles"
          ? "max-w-7xl space-y-6 role-page"
          : section === "approvals" ? "max-w-7xl space-y-5 expense-workspace finance-task-workspace" : section === "polls" ? "max-w-6xl space-y-5 polls-workspace" : section === "billing" ? "max-w-6xl space-y-5 finance-task-workspace" : "max-w-5xl space-y-5"
      }`}
    >
      {section && !["approvals", "billing"].includes(section) && (
        <Link
          className="inline-block text-sm underline"
          href={section === "roles" ? "/admin" : "/dashboard/office"}
        >
          {section === "roles" ? "Administration →" : "All office services →"}
        </Link>
      )}
      {section === "polls" ? (
        <header className="club-workspace-hero">
          <div><h1>Advisory polls</h1><p>Vote on club questions and view totals after a poll closes.</p></div>
          <span className="club-workspace-emblem"><Vote size={34} aria-hidden="true" /></span>
        </header>
      ) : <header
        className={
          section === "roles"
            ? "relative isolate overflow-hidden rounded-3xl border border-[#d6bd7a]/20 bg-[#102b3f] p-7 text-white shadow-[0_18px_48px_rgba(16,43,63,0.14)] sm:p-9"
            : ["billing","approvals","disputes"].includes(section) ? "office-finance-hero" : "rounded-3xl bg-[#102b3f] p-7 text-white"
        }
      >
        {section === "roles" ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-[#d6bd7a]/15"
            />
            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <h1 className="serif text-4xl leading-tight sm:text-5xl">
                  Roles &amp; permissions
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-6 sm:text-base">
                  {admin
                    ? "Appoint club officers with clear responsibilities while keeping elevated permissions deliberate and secure."
                    : "Administrator access is required to manage club roles."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {admin ? (
                  <>
                    <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#d6bd7a]/35 bg-white/[.06] px-4 text-[#f2d693]">
                      <ShieldCheck size={16} aria-hidden="true" />
                      Administrator
                    </span>
                    <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-4 text-white/90">
                      <Users size={16} aria-hidden="true" />
                      {directoryMembers.length} directory members
                    </span>
                  </>
                ) : (
                  <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-4 text-white/90">
                    <ShieldCheck size={16} aria-hidden="true" />
                    Administrator access required
                  </span>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className={["billing","approvals","disputes"].includes(section)?"finance-hero-copy":undefined}>
              {!["billing","approvals","disputes"].includes(section) && <span className="text-sm text-amber-200">{o.role}</span>}
              <h1 className="serif text-4xl">{permitted ? title : "Section unavailable"}</h1>
              <p>{permitted ? description : "This section is unavailable for your role."}</p>
              {["billing","approvals","disputes"].includes(section)&&<div className="finance-hero-meta"><span><ShieldCheck size={14} aria-hidden="true"/>{o.role}</span></div>}
            </div>
            {["billing","approvals","disputes"].includes(section)&&<div className="finance-hero-emblem" aria-hidden="true"><ShieldCheck size={36}/></div>}
          </>
        )}
      </header>}
      {refreshError && <div role="alert" className="rounded-xl bg-amber-100 p-3 text-slate-950">{refreshError}</div>}
      {msg && (
        <p
          role="status"
          className="sticky top-2 z-10 rounded-xl bg-amber-100 p-4 text-slate-950"
        >
          {msg}
        </p>
      )}
      {!o.verified && o.role !== "Member" && (
        <form onSubmit={submit("Verify")}>
          <h2>Verify your office</h2>
          {factor.secret && (
            <p>
              Add this private setup key to your authenticator: {factor.secret}
            </p>
          )}
          {factor.id && (
            <label>
              Authenticator code
              <input
                name="code"
                required
                pattern="[0-9]{6}"
                inputMode="numeric"
              />
            </label>
          )}
          <button disabled={busy || !!refreshError}>
            {factor.id ? "Verify" : "Use authenticator"}
          </button>
        </form>
      )}
      {(!section || !permitted) && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(([slug, [name, type, desc]]) => (
            <Link
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-amber-500"
              href={"/dashboard/office/" + slug}
              key={slug}
            >
              <strong className="text-lg">{name} →</strong>
              <p className="my-2 text-sm">{desc}</p>
              {type && (
                <small>
                  {
                    o.cases.filter(
                      (c) =>
                        c.kind === type &&
                        !["Closed", "Rejected", "Posted"].includes(c.stage),
                    ).length
                  }{" "}
                  active
                </small>
              )}
            </Link>
          ))}
          {secretary && <Link className="btn btn-primary" href="/dashboard/payments">Review submitted payments →</Link>}
          {secretary && (
            <Link className="btn btn-primary" href="/dashboard/finance/manage">
              Post transactions
            </Link>
          )}
        </div>
      )}
      {section === "officers" && permitted && <ExecutiveOfficers appointments={{...o.officers,"Financial Secretary":f.secretary||""}}/>}
      {admin && (
        <>
          {section === "roles" && o.verified && (
            <div className="space-y-6">
              <div className="portal-filterbar">{["Appointments","Roles & duties","Permissions","History"].map(t=><button type="button" key={t} aria-pressed={roleTab===t} onClick={()=>{setCreateRoleOpen(false);setRoleTab(t)}}>{t}</button>)}</div>
              {roleTab==="Roles & duties" && <RoleDuties roles={roles} disabled={!!refreshError}/>}
              {roleTab==="History" && <RoleDutyHistory/>}
              {roleTab==="Permissions" && <section className="panel p-5"><h2>Access permissions</h2><p>System administrators manage appointments. Verified administrators and the Financial Secretary may post ledger entries, manage billing and reconcile accounts. Independent reviewers remain required. Officer appointments do not grant system administration access. Independent expense approvals remain mandatory.</p><p>Custom roles have member permissions.</p></section>}
              {roleTab==="History" && <section className="panel p-5"><h2>Recent officer and secretary appointment history</h2>{o.history.filter(h=>h.action.startsWith("Office")).map(h=><p key={h.id}>{h.at_time} · {h.action} · {h.actor} · {h.subject}</p>)}{f.events.filter(e=>e.kind==="Assign").map(e=><p key={e.seq}>{e.day} · Financial Secretary · {e.person||"Vacant"} · {e.author} · {e.note}</p>)}</section>}
              {roleTab==="Appointments" && <div className="role-workspace">
                <div className="role-stat-grid">{[["Club roles",allRoles.length],["Assigned",allRoles.filter(r=>assignedId(r)).length],["Vacant",allRoles.filter(r=>!assignedId(r)).length]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
                <section className="role-appointment-panel" aria-labelledby="office-appointments-heading">
                  <div className="role-section-heading"><div><h2 id="office-appointments-heading"><UserPlus size={19}/> Assign a club role</h2><p>Choose an active member and an office. Reassignment transfers their previous office.</p></div></div>
                  <form ref={appointmentForm} className="role-single-form" onSubmit={submit("Office")}>
                    <label>Club role<select name="kind" required value={selectedRole} onChange={e=>selectAppointment(e.target.value)}><option value="" disabled>Select a role</option>{allRoles.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
                    <label>Member<select name="person" disabled={!selectedRole||busy||!!refreshError} value={selectedMember} onChange={e=>setSelectedMember(e.target.value)}><option value="">Vacant / remove appointment</option>{eligibleOfficerCandidates(directoryMembers.map(p=>({id:p.id,name:p.full_name,role:p.role,membership_status:p.membership_status})),o.officers,f.secretary,selectedRole,appointedProfiles).map(person=><option key={person.id} value={person.id} disabled={person.assignable===false}>{person.name}{person.id===f.secretary?" · Financial Secretary":Object.entries(o.officers).find(([,id])=>id===person.id)?.[0]?" · "+Object.entries(o.officers).find(([,id])=>id===person.id)?.[0]:""}</option>)}</select></label>
                    {selectedRole==="Financial Secretary"&&<label className="role-reason">Reason for appointment change<input name="note" required minLength={2} maxLength={180} value={appointmentReason} onChange={e=>setAppointmentReason(e.target.value)} placeholder="Enter the reason"/></label>}
                    <div className="role-form-actions"><button type="submit" className="office-role-save" disabled={busy||!!refreshError||!selectedRole||selectedMember===assignedId(selectedRole)}>Save appointment</button><button type="button" className="role-secondary" disabled={busy} onClick={()=>selectAppointment("")}>Clear</button></div>
                  </form>
                </section>
                <section className="role-register" aria-labelledby="role-register-heading">
                  <div className="role-section-heading"><div><h2 id="role-register-heading">Club role register</h2><p>Review current appointments and vacant positions.</p></div><div className="role-register-actions"><button type="button" className="role-secondary" disabled={busy||!!refreshError} onClick={()=>setCreateRoleOpen(true)}><Plus size={16}/> New role</button><button type="button" className="role-secondary" disabled={!!refreshError} onClick={()=>download([["Role","Assigned member","Status"],...allRoles.map(name=>[name,assignedId(name)?memberName(assignedId(name)):"",""+(assignedId(name)?"Assigned":"Vacant")])],"officer-register")}><Download size={16}/> Export</button></div></div>
                  <div className="portal-filterbar role-filters"><div className="portal-search-field"><Search size={17}/><input type="search" aria-label="Search roles or members" placeholder="Search roles or members" value={roleQuery} onChange={e=>setRoleQuery(e.target.value)}/></div><select aria-label="Appointment status" value={roleStatus} onChange={e=>setRoleStatus(e.target.value)}><option value="all">All statuses</option><option value="assigned">Assigned</option><option value="vacant">Vacant</option></select><span className="portal-result-count">{shownRoles.length} roles</span></div>
                  <div className="role-register-list">
                    {shownRoles.map(name=>{const id=assignedId(name);return <article className="role-register-row" key={name}><span className="role-register-icon"><ShieldCheck size={18}/></span><div className="role-register-name"><h3>{name}</h3><p>{memberName(id)}</p></div><span className="role-register-status" data-assigned={!!id}>{id?"Assigned":"Vacant"}</span><div className="role-row-actions"><button type="button" className="role-icon-action" aria-label={"Edit "+name} title={"Edit "+name} disabled={busy||!!refreshError} onClick={()=>editAppointment(name)}><Pencil size={16}/></button>{id&&<button type="button" className="role-icon-action role-remove" aria-label={"Remove "+name+" appointment"} title="Remove appointment" disabled={busy||!!refreshError} onClick={()=>editAppointment(name,true)}><X size={17}/></button>}</div></article>})}
                    {!shownRoles.length&&<p className="role-empty">No roles match your filters.</p>}
                  </div>
                </section>
                <dialog ref={createRoleDialog} className="role-create-dialog" onCancel={()=>setCreateRoleOpen(false)} onClose={()=>setCreateRoleOpen(false)}>
                  <div className="role-section-heading"><h2>Create club role</h2><button type="button" className="role-icon-action" aria-label="Close" onClick={()=>setCreateRoleOpen(false)}><X size={19}/></button></div>
                  <p>New roles begin with member-level permissions.</p>
                  <form className="role-single-form" onSubmit={submit("AddRole")}><label>Role name<input name="name" maxLength={48} minLength={2} required placeholder="Enter role name"/></label><label>Reporting authority<input name="reports_to" maxLength={150}/></label><label className="role-reason">Role description<input name="description" required minLength={3} maxLength={500}/></label><label className="role-reason">Duties and responsibilities<textarea name="duties" required minLength={3} maxLength={3000} className="field min-h-24"/></label><p className="role-reason text-sm">Access: member permissions. Appointment availability: active.</p><button className="office-role-save" disabled={busy||!!refreshError}>Add role</button></form>
                </dialog>
              </div>}
            </div>
          )}
          {section === "website" && (
            <details open>
              <summary>Official club identity and public details</summary>
              <Link href="/admin/content" className="underline">
                Edit homepage and leadership →
              </Link>
              <form onSubmit={submit("Identity")}>
                <label>
                  Official email
                  <input name="email" type="email" defaultValue={info.email} />
                </label>
                <label>
                  Crest image URL
                  <input
                    name="crest"
                    type="url"
                    pattern="https://.+"
                    defaultValue={info.crest}
                  />
                </label>
                {["history", "welcome", "rules", "impact"].map((k) => (
                  <label key={k}>
                    {k === "welcome"
                      ? "President’s welcome"
                      : k === "rules"
                        ? "Membership rules"
                        : k}
                    <textarea
                      name={k}
                      defaultValue={info[k]}
                      maxLength={1800}
                    />
                  </label>
                ))}
                <button disabled={busy || !!refreshError}>Publish details</button>
              </form>
            </details>
          )}
        </>
      )}
      {section === "billing" && secretary && o.verified && (
        <>
          <section className="pd-kpis" aria-label="Billing summary">{[["Monthly dues",o.monthly?money(Math.round(o.monthly*100)):"Off"],["Historical items awaiting review",String(o.archive.length)],["Billing schedule",o.monthly?"Enabled":"Disabled"]].map(([label,v])=><div className="pd-kpi" key={label}><small>{label}</small><strong>{v}</strong></div>)}</section>
          <div className="pd-section-head"><h2>Billing operations</h2></div><Finance section="billing" postingOnly/>
          <details>
            <summary>
              Automatic monthly dues ·{" "}
              {o.monthly ? money(Math.round(o.monthly * 100)) : "Off"}
            </summary>
            <form onSubmit={submit("Schedule")}>
              <p>
                Starts next month. Charges active members who joined by the
                first day. Reassigning the secretary clears this schedule. Set
                zero to disable. Requires the daily server task.
              </p>
              <label>
                Monthly dues (₦)
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step=".01"
                  required
                />
              </label>
              <button disabled={busy || !!refreshError}>Update schedule</button>
            </form>
          </details>
          <details>
            <summary>Bill active members</summary>
            <form onSubmit={submit("Bill")}>
              <p>
                Charges every active member without dues for the selected month.
                Check membership dates and exemptions before using this option.
              </p>
              <label>
                Billing month
                <input name="period" type="month" required />
              </label>
              <label>
                Amount per member (₦)
                <input
                  name="amount"
                  type="number"
                  min=".01"
                  step=".01"
                  required
                />
              </label>
              <button disabled={busy || !!refreshError}>Review batch</button>
            </form>
          </details>
          <details>
            <summary>
              Historical contributions awaiting review ({o.archive.length})
            </summary>
            <p>
              Check the original payment and opening balance first. Dues and
              levies create a matching charge and payment in the original month.
              Income posts without a member name.
            </p>
            {o.archive.map((a) => (
              <form key={a.id} onSubmit={submit("Legacy", { source: a.id })}>
                <p>
                  {a.date} · {a.name} · {a.title} ·{" "}
                  {money(Math.round(a.amount * 100))}
                </p>
                <label>
                  Classification
                  <select name="class" required>
                    <option value="">Choose</option>
                    <option>Dues</option>
                    <option>Levy</option>
                    <option>Income</option>
                  </select>
                </label>
                <button disabled={busy || !!refreshError}>Publish once</button>
              </form>
            ))}
          </details>
        </>
      )}
      {permitted && kind==="Expense" && <section className="ea-summary" aria-label="Expense approval pipeline"><div className="ea-intro"><div><h2>Approval pipeline</h2><p>Select a stage to review its records. Expenses enter the ledger after final posting.</p></div></div><div className="ea-stages">{[["Open","Awaiting verification","Treasurer"],["Verified","Awaiting approval","President"],["Approved","Ready to post","Financial Secretary"],["Posted","Posted to ledger","Completed"]].map(([value,label,owner],i)=>{const entries=o.cases.filter(c=>c.kind==="Expense"&&c.stage===value);return <button type="button" key={value} className="ea-stage" aria-pressed={stage===value} onClick={()=>setStage(stage===value?"all":value)}><span className="ea-step">{i+1}</span><small>{owner}</small><strong>{entries.length}</strong><span>{label}</span><b>{money(entries.reduce((sum,c)=>sum+Math.round(Number(c.amount||0)*100),0))}</b></button>})}</div></section>}
      {permitted && kind==="Meeting"&&<MeetingCentre meetings={o.cases.filter(c=>c.kind==="Meeting")} selectedId={meetingId} canManage={o.verified&&publish} blocked={busy||!!refreshError} onRefresh={load} onPublish={id=>submit("Resolve",{id})}/>}
      {permitted && kind && kind!=="Expense" && kind!=="Meeting" && <section className="pd-kpis" aria-label="Workspace summary">{[["Total records",o.cases.filter(c=>c.kind===kind).length],["Open",o.cases.filter(c=>c.kind===kind&&c.stage==="Open").length],["In review / approved",o.cases.filter(c=>c.kind===kind&&["Verified","Approved"].includes(c.stage)).length],["Closed / posted",o.cases.filter(c=>c.kind===kind&&["Closed","Posted"].includes(c.stage)).length]].map(([label,v])=><div className="pd-kpi" key={label}><small>{label}</small><strong>{v}</strong></div>)}</section>}
      {permitted && kind!=="Meeting" && options.includes(kind) && (
        <details className={kind==="Expense"?"office-create-panel ea-create":"office-create-panel"} open={kind==="Dispute"}>
          <summary>
            {kind === "Expense"
              ? <><span className="ea-form-icon"><Plus size={21} aria-hidden="true"/></span><span className="ea-form-title"><strong>Submit an expense</strong><small>Create a request for independent verification and approval</small></span></>
              : "New " + kind.toLowerCase()}
          </summary>
          <form className="office-record-form" onSubmit={submit("Create", { kind })}>
            {kind==="Expense"?<div className="ea-form-intro"><ShieldCheck size={22} aria-hidden="true"/><div><strong>Expense approval request</strong><p>Submit the amount, date and purpose. Treasurer verification and President approval are required before the Financial Secretary posts the expense. Supporting evidence can be attached to the submitted record. The description becomes visible to members.</p></div></div>:<p>
              {{
                Dispute:
                  "Only you and the Financial Secretary. Include the transaction reference.",
                Expense:
                  "Treasurer review → President approval → Financial Secretary posts. Description becomes visible to members.",
                Poll: "Members see totals after the poll closes. Votes cannot be changed.",
              }[kind] || "Visible to all members."}
            </p>}
            <label>
              {kind === "Poll"
                ? "Last voting day (WAT)"
                : kind === "Budget"
                  ? "Budget year (select a date)"
                  : kind==="Expense"?"Expense date":"Date"}
              <input name="day" type="date" required defaultValue={today()} />
            </label>
            {kind === "Project" && (
              <>
                <label>
                  Coordinator
                  <input required name="coordinator" maxLength={100} />
                </label>
                <label>
                  Target completion
                  <input name="target" type="date" required />
                </label>
                <label>
                  Completion (%)
                  <input
                    name="progress"
                    type="number"
                    min="0"
                    max="100"
                    required
                  />
                </label>
                <label>
                  Milestones
                  <textarea name="milestones" required maxLength={350} />
                </label>
              </>
            )}
             {["Budget", "Expense", "Project"].includes(kind) && (
              <label>
                {kind === "Project" ? "Approved budget (₦)" : "Amount (₦)"}
                <input
                  name="amount"
                  type="number"
                  min=".01"
                  step=".01"
                  required
                />
              </label>
            )}
            <label>
              {kind === "Meeting"
                ? "Meeting and agenda"
                : kind === "Poll"
                  ? "Yes/no question"
                  : kind==="Expense"?"Expense purpose / description":"Details"}
              <textarea
                required
                minLength={3}
                maxLength={["Expense", "Budget"].includes(kind) ? 180 : 1200}
                name="detail"
                placeholder={kind==="Expense"?"Briefly describe the expense and its purpose.":undefined}
              />
              {kind==="Expense"&&<small className="ea-help">Maximum 180 characters. Do not include private bank details.</small>}
            </label>
            {kind==="Expense"&&<label className="ea-fund-choice"><input type="checkbox" name="welfare"/><span><strong>Charge welfare fund</strong><small>Leave unchecked for a general club expense.</small></span></label>}
            {kind==="Expense"?<div className="ea-form-footer"><small>Submission creates a pending request; it does not post an expense.</small><button disabled={busy || !!refreshError}>{busy?"Submitting…":"Submit for verification"}</button></div>:<button disabled={busy || !!refreshError}>Submit</button>}
          </form>
        </details>
      )}
      {permitted && kind && kind!=="Meeting" && (
        <>
          <div className="pd-section-head scroll-mt-24"><h2>{kind==="Expense"?"Expense approval register":kind==="Meeting"?"Meeting register":kind==="Project"?"Project portfolio":"Activity register"}</h2></div>
          {(kind==="Meeting"||kind==="Project")&&<section className="panel p-4 my-3"><h3 className="font-semibold">{kind==="Meeting"?"Published decisions register":"Project deadline watch"}</h3><p>{kind==="Meeting"?decisions.length+" closed meeting records with recorded outcomes. Search the original minutes and resolutions below.":projectIndicators.filter(p=>p.overdue).length+" open projects past their recorded target date; "+projectIndicators.filter(p=>!p.closed&&!p.target).length+" open projects without a recorded target."}</p><label className="flex gap-2 items-center mt-2"><input type="checkbox" checked={watchOnly} onChange={e=>{setWatchOnly(e.target.checked);setStage("all");}}/>{kind==="Meeting"?"Show only closed meetings with outcomes":"Show only overdue projects"}</label></section>}
          <div className="portal-filterbar office-record-toolbar">
            <div className="portal-search-field"><Search size={18} aria-hidden="true"/><input
              type="search"
              className="field portal-search-input flex-1"
              placeholder="Search name, date or text"
              aria-label="Search records"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            /></div>
            <select
              className="field"
              aria-label="Filter stage"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="all">All stages</option>
              {Array.from(
                new Set(
                  o.cases.filter((c) => c.kind === kind).map((c) => c.stage),
                ),
              ).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button type="button" className="portal-clear-filter" onClick={() => {setFilter("");setStage("all");setWatchOnly(false);}}>Reset</button>
            <span className="portal-result-count" aria-live="polite">{rows.length} records</span>
          </div>
          {kind === "Meeting" && (
            <Link className="underline" href="/events">
              Open event calendar and RSVP →
            </Link>
          )}

          {!rows.length && <div className="portal-empty"><Search size={28} aria-hidden="true"/><h3>{kind==="Expense"&&stage==="all"&&!filter?"No expense requests yet":"No matching records"}</h3><p>{kind==="Expense"&&stage==="all"&&!filter?"Submitted expenses will appear here for review.":"Try another search or reset your filters."}</p></div>}
          <div className={kind==="Project"?"pd-project-grid":"pd-office-register"}>{rows.map((c) => (
            <article key={c.id} className={c.kind==="Expense"?"office-record-card pd-record ea-record":c.kind==="Poll"?"office-record-card pd-record club-workspace-card poll-card":"office-record-card pd-record"}>
              <div className="record-meta"><span>{c.kind} · {c.day} · {c.label}</span><span className="record-status" data-stage={c.stage}>{c.kind==="Expense"?({Open:"Awaiting verification",Verified:"Awaiting approval",Approved:"Ready to post",Posted:"Posted",Rejected:"Rejected"} as Record<string,string>)[c.stage]||c.stage:c.stage}</span></div>
              <h3 className="whitespace-pre-line font-semibold">{c.detail}</h3>
              {c.kind === "Project" && /(?:^|\n)Progress: (\d+)%/.test(c.detail) && <div className="project-meter"><span>Completion</span><strong>{c.detail.match(/(?:^|\n)Progress: (\d+)%/)?.[1]}%</strong><progress max={100} value={Math.min(100, Number(c.detail.match(/(?:^|\n)Progress: (\d+)%/)?.[1]))}/></div>}
              {c.kind==="Project"&&projectIndicators.find(p=>p.id===c.id)?.overdue&&<p className="font-semibold text-red-700">Target date overdue</p>}
              {c.amount != null && <div className="record-amount"><span>{c.kind === "Project" ? "Approved budget" : "Amount"}</span><strong>{money(Math.round(c.amount * 100))}</strong></div>}
              {c.response && (
                <div>
                  <p className="whitespace-pre-line">{c.response}</p>
                </div>
              )}
              {c.kind === "Expense" && o.verified && (
                <Evidence
                  id={c.id}
                  upload={secretary && c.stage === "Open" && c.author === o.me}
                />
              )}
              {c.kind === "Poll" &&
                (c.stage === "Closed" ? (
                  <div className="poll-summary" aria-label="Poll results">
                    <span>Yes <strong>{c.yes}</strong></span><span>No <strong>{c.no}</strong></span>
                  </div>
                ) : c.day < today() ? (
                  publish && o.verified ? (
                    button("Close", c.id)
                  ) : (
                    "Awaiting results"
                  )
                ) : c.voted ? (
                  "Vote recorded"
                ) : (
                  <div className="poll-actions" aria-label="Vote in this poll">
                    {button("Yes", c.id)} {button("No", c.id)}
                  </div>
                ))}
              {o.verified &&
                c.kind === "Expense" &&
                c.author !== o.me && ((c.stage === "Open" && (admin || o.role === "Treasurer")) ||
                  (c.stage === "Verified" && (admin || o.role === "President"))) && (
                  <>
                    <div className="ea-actions"><button type="button" disabled={busy||!!refreshError} onClick={()=>run("Approve",{id:c.id})}>{c.stage==="Open"?"Verify expense":"Approve expense"}</button><button type="button" className="ea-reject" disabled={busy||!!refreshError} onClick={()=>run("Reject",{id:c.id})}>Reject</button></div>
                  </>
                )}
              {o.verified &&
                c.kind === "Expense" &&
                c.stage === "Approved" &&
                c.author === o.me && secretary &&
                <div className="ea-actions"><button type="button" disabled={busy||!!refreshError} onClick={()=>run("Post",{id:c.id})}>Post to ledger</button></div>}
              {c.kind==="Meeting"&&o.verified&&publish&&<MeetingRecorder meetingId={c.id} closed={c.stage!=="Open"||!!refreshError}/>}
              {o.verified &&
                c.stage === "Open" &&
                ((c.kind === "Dispute" && secretary) ||
                  (["Meeting", "Project"].includes(c.kind) && publish)) && (
                  <form onSubmit={submit("Resolve", { id: c.id })}>
                    <label>
                      {c.kind === "Meeting"
                        ? "Minutes and resolutions"
                        : "Outcome"}
                      <textarea name="detail" required minLength={3} />
                    </label>
                    <button disabled={busy || !!refreshError}>Close item</button>
                  </form>
                )}
            </article>
          ))}</div>
        </>
      )}
      {section === "audit" && permitted && !o.verified && (
        <p role="status">Verify your identity to review officer activity.</p>
      )}
    </main>
  );
}
function Evidence({ id, upload }: { id: string; upload: boolean }) {
  const [files, set] = useState<string[]>([]),
    [msg, say] = useState("");
  const bucket = useMemo(
    () => createClient().storage.from("expense-evidence"),
    [],
  );
  async function list() {
    const r = await bucket.list(id, { limit: 100 });
    if (r.error) say("Unable to complete the request. Please try again.");
    else set(r.data.map((f) => f.name));
  }
  async function save(file: File) {
    const ext: Record<string, string> = {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
    };
    if (!ext[file.type] || file.size > 5242880) {
      say("Choose a PDF, JPG or PNG up to 5 MB.");
      return;
    }
    say("Uploading…");
    const r = await bucket.upload(
      id + "/" + crypto.randomUUID() + "." + ext[file.type],
      file,
    );
    say(r.error ? "Upload failed. Please retry." : "Uploaded successfully.");
    await list();
  }
  async function open(name: string) {
    const r = await bucket.download(id + "/" + name);
    if (r.error || !r.data) {
      say("File unavailable.");
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(r.data);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void list();
      }}
    >
      <summary>Private supporting documents</summary>
      {upload && (
        <label>
          Attach a redacted PDF, JPG or PNG before verification (5 MB maximum)
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void save(f);
            }}
          />
        </label>
      )}
      <p role="status">{msg}</p>
      {files.length === 0 && <p>No documents loaded.</p>}
      {files.map((f, i) => (
        <button key={f} onClick={() => open(f)}>
          Download document {i + 1}
        </button>
      ))}
    </details>
  );
}
