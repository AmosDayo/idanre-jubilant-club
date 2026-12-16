"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Search, ArrowRight, Download, Plus, ShieldCheck, Users } from "lucide-react";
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
    "View agendas and decisions. For invitations and attendance, open Events.",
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
    "Welfare",
    "Welfare",
    "Send a private support request to the Welfare Officer.",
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
  roles: [
    "Roles & permissions",
    "",
    "Appoint officers and manage financial responsibilities.",
  ],
  website: ["Website management", "", "Update approved public information."],
  billing: [
    "Billing & reconciliation",
    "",
    "Manage monthly charges and review historical contributions.",
  ],
  audit: [
    "Officer activity",
    "",
    "Review the latest administrative decisions.",
  ],
};
export default function OfficePage({ section }: { section: string }) {
  const [roleTab,setRoleTab]=useState("Appointments");
  const [roleQuery,setRoleQuery]=useState("");
  const [roleStatus,setRoleStatus]=useState("all");
  const [filter, setFilter] = useState(""),
    [stage, setStage] = useState("all");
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
      setRefreshError("Club office refresh failed. Retry before making changes.");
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
      setRefreshError("The office returned incomplete records. Retry to reload the verified workspace.");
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
        setRefreshError("Officer roles could not be loaded. Retry before making changes.");
        return;
      }
      if (request!==revision.current) return;
      if (directoryResult.error) {
        if (!isTransientRefresh(directoryResult.error)) set(null);
        setRefreshError("The member directory could not be loaded. Retry before making changes.");
        return;
      }
      if (!Array.isArray(roleResult.data) || !roleResult.data.every((role:unknown)=>typeof role==="string") || !Array.isArray(directoryResult.data)) {
        set(null);
        setRefreshError("The appointment directory returned incomplete records. Please retry.");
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
        setRefreshError("Current officer assignments could not be loaded. Retry before making changes.");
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
    load();
    const t = setInterval(load, 30000);
    window.addEventListener("focus", load);
    window.addEventListener("club-members-changed", load);
    const channel = db.channel("office-member-updates").on("postgres_changes", { event: "UPDATE", schema: "public", table: "finance_control" }, load).subscribe();
    return () => {
      revision.current++;
      clearInterval(t);
      window.removeEventListener("focus", load);
      window.removeEventListener("club-members-changed", load);
      void db.removeChannel(channel);
    };
  }, [db, load]);
  if (!state)
    return (
      <main className="p-8">
        <Link href="/dashboard">← Dashboard</Link>
        <p>{refreshError || msg || "Opening club office…"}</p>{(refreshError || msg) && <button onClick={load}>Retry</button>}
      </main>
    );
  const { o, f, info, appointedProfiles, directoryMembers, roles } = state,
    admin = f.admin,
    secretary = o.role === "Financial Secretary",
    welfareOfficer = ["Welfare Officer", "Social/ Welfare Director"].includes(o.role),
    publish = admin || ["General Secretary", "Secretary", "President"].includes(o.role);
  const assignedId=(name:string)=>(name==="Financial Secretary"?f.secretary:o.officers[name])||"";
  const allRoles=roles.filter(name=>name!=="Members*");
  const shownRoles=allRoles.filter(name=>{const id=assignedId(name);return (roleStatus==="all"||(roleStatus==="assigned"?!!id:!id))&&(name+" "+(appointedProfiles.find(p=>p.id===id)?.full_name||"")).toLowerCase().includes(roleQuery.trim().toLowerCase());});
  const options = [
    "Dispute",
    "Welfare",
    ...(o.verified && publish ? ["Meeting", "Project", "Poll"] : []),
    ...(o.verified && secretary ? ["Expense", "Budget"] : []),
  ];
  const visible = Object.entries(sections).filter(([key]) => {
    if (key === "roles" || key === "website") return admin;
    if (key === "billing") return secretary;
    if (key === "audit") return admin || o.role === "Auditor";
    if (key === "approvals")
      return [
        "Financial Secretary",
        "Treasurer",
        "President",
        "Auditor",
      ].includes(o.role);
    return true;
  });
  const permitted = !section || visible.some(([key]) => key === section);
  const rows = o.cases.filter(
    (c) =>
      c.kind === kind &&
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
    if (busy || refreshError) {if(refreshError) say("Retry the refresh before making changes.");return;}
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
              ? await db.rpc("club_role_add", { p_name: fields.name })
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
  return (
    <main
      className={`office mx-auto px-5 py-8 ${
        section === "roles"
          ? "max-w-7xl space-y-6"
          : "max-w-5xl space-y-5"
      }`}
    >
      {section && (
        <Link
          className="inline-block text-sm underline"
          href="/dashboard/office"
        >
          All office services →
        </Link>
      )}
      <header
        className={
          section === "roles"
            ? "relative isolate overflow-hidden rounded-3xl border border-[#d6bd7a]/20 bg-[#102b3f] p-7 text-white shadow-[0_18px_48px_rgba(16,43,63,0.14)] sm:p-9"
            : "rounded-3xl bg-[#102b3f] p-7 text-white"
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
            <p className="text-sm text-amber-200">{o.role}</p>
            <h1 className="serif text-4xl">
              {permitted ? title : "Section unavailable"}
            </h1>
            <p>
              {permitted
                ? description
                : "This section is unavailable for your role."}
            </p>
          </>
        )}
      </header>
      {refreshError && <div role="alert" className="rounded-xl bg-amber-100 p-3 text-slate-950">{refreshError} <button type="button" onClick={load}>Retry</button></div>}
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
          {secretary && (
            <Link className="btn btn-primary" href="/dashboard/finance/manage">
              Post transactions
            </Link>
          )}
        </div>
      )}
      {admin && (
        <>
          {section === "roles" && (
            <div className="space-y-6">
              <div className="portal-filterbar">{["Appointments","Permissions","History"].map(t=><button type="button" key={t} aria-pressed={roleTab===t} onClick={()=>setRoleTab(t)}>{t}</button>)}</div>
              {roleTab==="Permissions" && <section className="panel p-5"><h2>Access permissions</h2><p>System administrators manage appointments. Only the verified, active Financial Secretary may post ledger entries, manage billing and reconcile accounts. Officer appointments do not grant system administration access. Independent expense approvals remain mandatory.</p><p>Custom roles have ordinary member permissions.</p></section>}
              {roleTab==="History" && <section className="panel p-5"><h2>Recent officer and secretary appointment history</h2>{o.history.filter(h=>h.action.startsWith("Office")).map(h=><p key={h.id}>{h.at_time} · {h.action} · {h.actor} · {h.subject}</p>)}{f.events.filter(e=>e.kind==="Assign").map(e=><p key={e.seq}>{e.day} · Financial Secretary · {e.person||"Vacant"} · {e.author} · {e.note}</p>)}</section>}
              {roleTab==="Appointments" && <><div className="finance-summary-grid">{[["Club roles",allRoles.length],["Assigned",allRoles.filter(r=>assignedId(r)).length],["Vacant",allRoles.filter(r=>!assignedId(r)).length]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="portal-filterbar"><input type="search" aria-label="Search roles or members" placeholder="Search roles or members" value={roleQuery} onChange={e=>setRoleQuery(e.target.value)}/><select aria-label="Appointment status" value={roleStatus} onChange={e=>setRoleStatus(e.target.value)}><option value="all">All roles</option><option value="assigned">Assigned</option><option value="vacant">Vacant</option></select></div><div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
                <section
                  aria-labelledby="office-appointments-heading"
                  className="min-w-0 space-y-4"
                >
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="max-w-2xl">
                      <h2
                        id="office-appointments-heading"
                        className="serif text-2xl sm:text-3xl"
                      >
                        Officer appointments
                      </h2>
                      <p className="mt-2 text-sm leading-6">
                        Every active directory member, including administrator
                        accounts, can hold an office. Reassigning a person moves
                        them from their current appointment.
                      </p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                      {
                        allRoles.length
                      }{" "}
                      assignable roles
                    </span>
                  </div>
                  <div className="grid gap-3 xl:grid-cols-2">
                    {shownRoles.map((roleName) => (
                        <form
                          className="office-role-assignment-form"
                          key={roleName + assignedId(roleName)}
                          onSubmit={submit("Office", { kind: roleName })}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-semibold text-[#102b3f]">
                                {roleName}
                              </h3>
                              <p className="mt-1 text-xs">
                                Assign an active directory member
                              </p>
                            </div>
                            <span
                              className={
                                assignedId(roleName)
                                  ? "shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                                  : "shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"
                              }
                            >
                              {assignedId(roleName) ? "Assigned" : "Vacant"}
                            </span>
                          </div>
                          <div className="office-role-assignment-controls">
                            <label>
                              Member
                              <select
                                name="person"
                                defaultValue={assignedId(roleName) || ""}
                              >
                                <option value="">Vacant</option>
                                {eligibleOfficerCandidates(
                                  directoryMembers.map(
                                    ({
                                      id,
                                      full_name,
                                      role,
                                      membership_status,
                                    }) => ({
                                      id,
                                      name: full_name,
                                      role,
                                      membership_status,
                                    }),
                                  ),
                                  o.officers,
                                  f.secretary,
                                  roleName,
                                  appointedProfiles,
                                ).map((person) => (
                                  <option
                                    key={person.id}
                                    value={person.id}
                                    disabled={person.assignable === false}
                                  >
                                    {person.name}
                                    {person.id === f.secretary
                                      ? " · currently Financial Secretary"
                                      : Object.entries(o.officers).find(
                                            ([, id]) => id === person.id,
                                          )?.[0]
                                        ? " · currently " +
                                          Object.entries(o.officers).find(
                                            ([, id]) => id === person.id,
                                          )?.[0]
                                        : ""}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {roleName==="Financial Secretary"&&<label>Reason for appointment change<input name="note" required minLength={2} maxLength={180}/></label>}
                            <button
                              className="office-role-save"
                              disabled={busy || !!refreshError}
                            >
                              Save appointment
                            </button>
                          </div>
                        </form>
                      ))}

                  </div>
                </section>

                <aside className="space-y-4">
                  <section className="office-role-guidance rounded-2xl border border-[#d7e1e4] bg-[#f1f5f5] p-5">
                    <div className="flex items-center gap-2 text-[#102b3f]">
                      <ShieldCheck size={18} aria-hidden="true" />
                      <h2 className="text-lg">How permissions work</h2>
                    </div>
                    <ul className="mt-4 space-y-3 text-sm leading-6">
                      <li>
                        Officer appointments do not change an administrator’s
                        existing privileges.
                      </li>
                      <li>
                        New roles start with member-level permissions; they do
                        not automatically grant finance, audit, welfare, or
                        administration access.
                      </li>
                      <li>
                        Financial Secretary appointments use the audited finance workflow here.
                      </li>
                    </ul>
                  </section>
                  <section className="office-role-default rounded-2xl border border-[#d7e1e4] bg-white p-5">
                    <h2 className="text-lg">Members*</h2>
                    <p className="mt-2 text-sm leading-6">
                      The standard member role needs no officer appointment and
                      keeps the existing member-level access.
                    </p>
                  </section>
                </aside>
              </div>

              <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <form
                  className="office-role-create-form"
                  onSubmit={submit("AddRole")}
                >
                  <div className="office-role-create-heading">
                    <h2 className="serif text-2xl">Create a future role</h2>
                    <p className="mt-1 text-sm leading-6">
                      New roles begin with member-level permissions.
                    </p>
                  </div>
                  <label>
                    Role name
                    <input
                      name="name"
                      maxLength={48}
                      minLength={2}
                      pattern="[A-Za-z0-9][A-Za-z0-9 /&amp;'.-]{1,47}"
                      title="Use 2–48 letters, numbers, spaces, or / & . - punctuation"
                      required
                    />
                  </label>
                  <button className="office-role-save" disabled={busy || !!refreshError}>
                    <Plus size={16} aria-hidden="true" />
                    Add role
                  </button>
                </form>
                <article className="office-role-export-card">
                  <h2 className="text-lg">Active roster</h2>
                  <p className="mt-1 text-sm leading-6">
                    Download the current active member list for offline review.
                  </p>
                  <button
                    className="office-role-export"
                    type="button"
                    onClick={() =>
                      download(
                        [
                          ["Member", "ID"],
                          ...directoryMembers.map((person) => [person.full_name, person.id]),
                        ],
                        "active-members",
                      )
                    }
                  >
                    <Download size={16} aria-hidden="true" />
                    Export active roster
                  </button>
                </article>
              </div></>}
            </div>
          )}
          {section === "website" && (
            <details open>
              <summary>Public website details</summary>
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
      {permitted && options.includes(kind) && (
        <details className="office-create-panel" open={["Dispute", "Welfare"].includes(kind)}>
          <summary>
            {kind === "Expense"
              ? "Submit an expense"
              : "New " + kind.toLowerCase()}
          </summary>
          <form className="office-record-form" onSubmit={submit("Create", { kind })}>
            <p>
              {{
                Dispute:
                  "Only you and the Financial Secretary. Include the transaction reference.",
                Welfare:
                  "Only you and the Welfare Officer. Avoid medical or banking details.",
                Expense:
                  "Treasurer review → President approval → Financial Secretary posts. Description becomes visible to members.",
                Poll: "Members see totals after the poll closes. Votes cannot be changed.",
              }[kind] || "Visible to all members."}
            </p>
            <label>
              {kind === "Poll"
                ? "Last voting day (WAT)"
                : kind === "Budget"
                  ? "Budget year (select a date)"
                  : "Date"}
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
            {kind === "Expense" && (
              <label>
                <input
                  type="checkbox"
                  name="welfare"
                  style={{ display: "inline", width: "auto" }}
                />{" "}
                Charge welfare fund
              </label>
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
                  : "Details"}
              <textarea
                required
                minLength={3}
                maxLength={["Expense", "Budget"].includes(kind) ? 180 : 1200}
                name="detail"
              />
            </label>
            <button disabled={busy || !!refreshError}>Submit</button>
          </form>
        </details>
      )}
      {permitted && kind && (
        <>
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
              className="rounded-xl border bg-white p-3"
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
            <button type="button" className="portal-clear-filter" onClick={() => {setFilter("");setStage("all");}}>Reset</button>
            <span className="portal-result-count" aria-live="polite">{rows.length} records</span>
          </div>
          {kind === "Meeting" && (
            <Link className="underline" href="/events">
              Open event calendar and RSVP →
            </Link>
          )}
          {kind === "Welfare" && (
            <Link className="underline" href="/dashboard/finance/welfare">
              View welfare fund →
            </Link>
          )}
          {!rows.length && <div className="portal-empty"><Search size={28} aria-hidden="true"/><h3>No matching records</h3><p>Try another search or reset your filters.</p></div>}
          {rows.map((c) => (
            <article key={c.id} className="office-record-card">
              <div className="record-meta"><span>{c.kind} · {c.day} · {c.label}</span><span className="record-status" data-stage={c.stage}>{c.stage}</span></div>
              <h3 className="whitespace-pre-line font-semibold">{c.detail}</h3>
              {c.kind === "Project" && /(?:^|\n)Progress: (\d+)%/.test(c.detail) && <div className="project-meter"><span>Completion</span><strong>{c.detail.match(/(?:^|\n)Progress: (\d+)%/)?.[1]}%</strong><progress max={100} value={Math.min(100, Number(c.detail.match(/(?:^|\n)Progress: (\d+)%/)?.[1]))}/></div>}
              {c.amount != null && <div className="record-amount"><span>{c.kind === "Project" ? "Approved budget" : "Amount"}</span><strong>{money(Math.round(c.amount * 100))}</strong></div>}
              {c.response && (
                <p className="whitespace-pre-line">{c.response}</p>
              )}
              {c.kind === "Expense" && o.verified && (
                <Evidence
                  id={c.id}
                  upload={secretary && c.stage === "Open" && c.author === o.me}
                />
              )}
              {c.kind === "Poll" &&
                (c.stage === "Closed" ? (
                  <p>
                    Yes {c.yes} · No {c.no}
                  </p>
                ) : c.day < today() ? (
                  publish && o.verified ? (
                    button("Close", c.id)
                  ) : (
                    "Awaiting results"
                  )
                ) : c.voted ? (
                  "Vote recorded"
                ) : (
                  <>
                    {button("Yes", c.id)} {button("No", c.id)}
                  </>
                ))}
              {o.verified &&
                c.kind === "Expense" &&
                ((c.stage === "Open" && o.role === "Treasurer") ||
                  (c.stage === "Verified" && o.role === "President")) && (
                  <>
                    {button("Approve", c.id)} {button("Reject", c.id)}
                  </>
                )}
              {o.verified &&
                c.kind === "Expense" &&
                c.stage === "Approved" &&
                secretary &&
                button("Post", c.id)}
              {o.verified &&
                c.stage === "Open" &&
                ((c.kind === "Dispute" && secretary) ||
                  (c.kind === "Welfare" && welfareOfficer) ||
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
          ))}
        </>
      )}
      {section === "audit" && permitted && o.verified && !o.history.length && (
        <p>No activity available.</p>
      )}
      {section === "audit" && permitted && o.history.length > 0 && (
        <details>
          <summary>Officer action history</summary>
          {o.history.map((h) => (
            <p key={h.id}>
              {h.at_time} · {h.action} · {h.actor} · {h.subject}
            </p>
          ))}
        </details>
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
    if (r.error) say(r.error.message);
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
    say(r.error?.message || "Uploaded.");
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
