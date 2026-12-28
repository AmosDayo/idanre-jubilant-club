"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";

import MemberEntries from "@/components/MemberEntries";
import MemberStatements from "./Statements";
import {
  ChartColumn,
  Users,
  Receipt,
  Landmark as Bank,
  FileText,
  Settings,
  Wallet, ShieldCheck, ArrowUpRight,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Landmark, RefreshCw, Download, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import {
  ledger,
  money,
  today,
  value,
  sum,
  cash,
  download,
  parseCSV,
  type Snapshot,
  verifiedSnapshot,
  cashMovement,
} from "./ledger";
import "./finance.css";
import "./finance-premium.css";
import "./ledger-posting.css";
import "./ledger-operations.css";
import Overview from "./Overview";
import FinanceAssurance from "@/components/FinanceAssurance";
import Refunds from "./Refunds";
import WelfareFund from "./WelfareFund";

import { loadActiveDirectory, type DirectoryMember } from "../office/active-directory";

const hints: Record<string, string> = {
  Payment:
    "Apply against dues or levies already charged for the selected month.",
  Dues: "Charge a member for one month. No cash moves.",
  Levy: "Charge a special levy for one month.",
  Investment:
    "Enter the institution and product in the description. Principal leaves cash.",
  Interest: "Record interest actually received.",
  Redemption: "Return principal to cash. Record interest separately.",
  Opening: "Enter the starting cash balance once, before other cash movements.",
  Reconcile: "Record the closing statement balance for comparison with cash.",
  Close:
    "Permanently lock all postings through this date, including corrections.",
  Reverse: "Reverse an incorrect entry in its original open period. Record the reason. This is not a bank transfer.",
};
const dateTime = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
const ledgerPageSize = 20;
const ledgerOperationGroups = [
  { label: "Cash entries", kinds: ["Income", "Opening", "Reconcile"] },
  { label: "Ledger maintenance", kinds: ["Reverse", "Close", "Import"] },
];
const entryLabels: Record<string, string> = {
  Income: "Record income",
  Opening: "Set opening balance",
  Reconcile: "Reconcile bank balance",
  Reverse: "Correct a ledger entry",
  Close: "Close an accounting period",
  Import: "Import a CSV file",
  Payment: "Record payment",
  Dues: "Charge dues",
  Levy: "Create levy",
  Investment: "Invest principal",
  Interest: "Record interest",
  Redemption: "Redeem principal",
};
const ledgerReviewLabels: Record<string, string> = {
  Reverse: "Review reversal",
  Close: "Review period close",
  Import: "Review CSV import",
};
const postingTypes: Record<string, string[]> = {
  manage: ledgerOperationGroups.flatMap(group => group.kinds),
  payments: ["Payment"],
  billing: ["Dues", "Levy"],
  investments: ["Investment", "Interest", "Redemption"],
};
export default function Finance({ section, postingOnly=false, reconciliation }: { section: string; postingOnly?: boolean; reconciliation?: ReactNode }) {
  const allowedKinds=postingTypes[section]||postingTypes.manage;
  const db = useMemo(() => createClient(), []);
  const [postingPeople,setPostingPeople]=useState<Snapshot["people"]>([]);
  const [directory, setDirectory] = useState<DirectoryMember[] | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [officers, setOfficers] = useState<Record<string, string>>({});
  const [budgets, setBudgets] = useState<
    { day: string; amount: number; kind: string }[] | null
  >(null);
  const [data, set] = useState<Snapshot | null>(null),
    [error, fail] = useState(""),
    [live, online] = useState(false),
    [busy, wait] = useState(false);
  const [q, search] = useState(""),
    [period, filter] = useState(""),
    [status, choose] = useState(""),
    [mine, personal] = useState(false);
  const [transactionType, setTransactionType] = useState("");
  const [page, setPage] = useState(0);
  const [kind, pick] = useState(allowedKinds[0]),
    [notice, say] = useState(""),
    [factor, enrol] = useState({ id: "", secret: "" });
  const version = useRef(0),
    token = useRef("");
  const refresh = useCallback(async () => {
    const id = ++version.current;
    const [{ data, error }, office, roster] = await Promise.all([
      db.rpc("finance_read"),
      db.rpc("club_overview"),
      db.rpc("club_roster"),
    ]);
    if (id !== version.current) return;
    if (error || !data) {
      if (!isTransientRefresh(error)) {set(null);setPostingPeople([]);setDirectory(null);setOfficers({});setBudgets(null);}
      fail(isTransientRefresh(error) ? "Connection interrupted. Showing the last verified financial records. Automatically reconnecting; posting is paused." : "Finance access could not be verified. Access will be checked automatically.");
      return;
    }
    let snapshot:Snapshot;
    try { snapshot=verifiedSnapshot(data,"official"); } catch(e) { set(null);setPostingPeople([]);setBudgets(null);fail((e as Error).message);return; }
    const directoryResult = snapshot.admin ? await loadActiveDirectory(db) : null;
    if (id !== version.current) return;
    setDirectory(directoryResult && !directoryResult.error ? directoryResult.data : null);
    set(snapshot);
    setPostingPeople(Array.from(new Map<string,Snapshot["people"][number]>([...snapshot.people,...(roster.error?[]:roster.data||[])].map((p:Snapshot["people"][number])=>[p.id,p] as const)).values()));
    if (!office.error) setOfficers(office.data?.officers || {});
    setBudgets(
      office.error
        ? null
        : office.data?.cases?.filter(
            (c: { kind: string }) => c.kind === "Budget",
          ) || [],
    );
    fail(
      error
        ? "Finance unavailable. Check your connection and active membership. Administrators must verify through the admin panel."
        : "",
    );
  }, [db]);
  useEffect(() => {
    const channel = db
      .channel("club-finance")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "finance_control" },
        refresh,
      )
      .subscribe((s) => online(s === "SUBSCRIBED"));
    const stop = startAutoRefresh(refresh);
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        version.current++;
        set(null);
        location.replace("/login");
      }
    });

    return () => {
      subscription.unsubscribe();
      stop();
      version.current++;
      void db.removeChannel(channel);
    };
  }, [db, refresh]);
  const model = useMemo(() => data && data.mode === "official" && ledger(data), [data]);
  const resetFilters = () => {
    search("");
    filter("");
    choose("");
    personal(false);
    setTransactionType("");
    setPage(0);
  };
  if (!data || !model || data.mode !== "official")
    return (
      <main className="p-8">
        <Link href="/dashboard">← Dashboard</Link>
        <p role={error?"alert":"status"}>{error || "Loading official financial records…"}</p>

      </main>
    );
  const { loans, bills, reversed } = model,
    entries = model.live;
  const secretary = data.me === data.secretary || (data.admin && data.verified),
    editor = secretary && data.verified;
  if(postingOnly&&!secretary)return null;
  const tabs = [
    "Overview",
    "Members",
    "Dues",
    "Outstanding",
    "Welfare",
    "Reports",
    "Investments",
    "Transactions",
    "Audit",
    ...(secretary ? ["Manage", "Refunds"] : []),
  ];
  const tab = postingOnly?"Manage":["mine", "register"].includes(section)
    ? "Members"
    : tabs.find((t) => t.toLowerCase() === section) || "Overview";
  const isLedgerOperations = !postingOnly && tab === "Manage" && section === "manage";
  const isDues = tab === "Dues" || tab === "Outstanding";
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const dueRows = bills.filter(
    (b) =>
      b.month.startsWith(period) &&
      (tab !== "Outstanding" || b.due > b.paid) &&
      matches(b.name) &&
      (!mine || b.id === data.me) &&
      (!status ||
        status === (b.paid === b.due ? "Paid" : b.paid ? "Partial" : "Unpaid")),
  );
  const showTransactionType = ["Transactions", "Audit", "Welfare"].includes(tab);
  const ledgerEntries = (tab === "Audit" ? data.events : entries).filter(
    (entry) => tab !== "Welfare" || entry.note.startsWith("[Welfare] "),
  );
  const transactionTypes = [...new Set(ledgerEntries.map((entry) => entry.kind))].sort();
  const list = ledgerEntries
    .filter(
      (e) =>
        e.day.startsWith(period) &&
        (!showTransactionType || !transactionType || e.kind === transactionType) &&
        matches([e.seq, e.person, e.kind, e.note, e.author].join(" ")) &&
        (!mine || e.member === data.me),
    )
    .sort((a, b) => b.day.localeCompare(a.day) || b.seq - a.seq);
  const portfolio = loans.filter(
    (e) => e.day.startsWith(period) && matches(e.note),
  );
  const movement=cashMovement(list.filter(e=>!reversed.has(e.seq)));
  const flow = (_rows: typeof entries, dir: number) => dir===1?movement.inflows:movement.outflows;
  const start = period.length === 4 ? period + "-01-01" : period + "-01";
  const opening = sum(
    entries.filter((e) => e.day < start),
    cash,
  );
  const report = isDues
    ? [
        ["Member", "Billing month", "Charged", "Paid", "Outstanding", "Status"],
        ...dueRows.map((b) => [
          b.name,
          b.month,
          b.due / 100,
          b.paid / 100,
          (b.due - b.paid) / 100,
          b.paid === b.due ? "Paid" : b.paid ? "Partial" : "Unpaid",
        ]),
      ]
    : tab === "Investments"
      ? [
          [
            "Investment",
            "Start",
            "Maturity",
            "Annual %",
            "Principal",
            "Remaining",
            "Interest received",
            "Original projection",
          ],
          ...portfolio.map((e) => [
            e.note,
            e.day,
            e.maturity!,
            e.rate!,
            e.amount,
            e.balance / 100,
            e.received / 100,
            e.projected / 100,
          ]),
        ]
      : [
          [
            "ID",
            "Effective date",
            "Type",
            "Description",
            "Member",
            "Billing month",
            "Amount NGN",
            "Cash change NGN",
            "Related ID",
            "Recorded by",
            "Posted",
            "Reversed",
          ],
          ...list.map((e) => [
            e.seq,
            e.day,
            e.kind,
            e.note,
            e.person || "",
            e.period?.slice(0, 7) || "",
            e.amount,
            cash(e) / 100,
            e.target || "",
            e.author,
            dateTime(e.created_at),
            reversed.has(e.seq) ? "Yes" : "",
          ]),
        ];
  const recordCount = report.length - 1;
  const pageCount = Math.max(1, Math.ceil(recordCount / ledgerPageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const firstVisibleRow = currentPage * ledgerPageSize;

  function chooseEntry(next: string) {
    pick(next);
    say("");
    token.current = "";
  }

  async function submit(form: HTMLFormElement) {
    if (busy || error) { if (error) say("Waiting for automatic access verification."); return; }
    const fields = new FormData(form);
    wait(true);
    say("");
    try {
      if (secretary && !editor) {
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
        } else {
          const result = await mfa.challengeAndVerify({
            factorId: factor.id,
            code: String(fields.get("code")),
          });
          if (result.error) throw result.error;
          enrol({ id: "", secret: "" });
          await refresh();
        }
        return;
      }
      const file = fields.get("file");
      let items: Record<string, FormDataEntryValue | boolean>[];
      if (file instanceof File) {
        if (file.size > 500000) throw Error("Maximum file size is 500 KB.");
        items = parseCSV(await file.text()).map((row) => ({
          ...row,
          kind: row.kind,
          imported: true,
        }));
        if (items.some((item) => item.kind === "Assign")) throw Error("Use Roles & Permissions to assign officers.");
        if (items.some((item) => item.kind === "Expense"))
          throw Error("Submit expenses in Club office for review.");
      } else {
        const row = Object.fromEntries(fields);
        if (!allowedKinds.includes(String(row.kind))) throw Error("Use the dedicated transaction workspace.");
        if (row.kind === "Assign" && (!directory || (row.member && !directory.some(p => p.id === row.member))))
          throw Error("Refresh the active member directory before assigning access.");
        if (row.kind === "Assign" && !data?.secretary && !row.member)
          throw Error("Choose an active member first.");
        if (row.period) row.period += "-01";
        if (row.welfare) row.note = "[Welfare] " + row.note;
        if (
          row.kind === "Payment" &&
          entries.some(
            (e) =>
              e.kind === "Payment" &&
              e.member === row.member &&
              e.day === row.day &&
              e.period === row.period &&
              e.amount === Number(row.amount),
          ) &&
          !confirm(
            "A similar payment exists for this member and date. Continue only if this is a separate payment.",
          )
        )
          return;
        items = [{ day: today(), ...row }];
      }
      if (
        !confirm(
          items.length > 1
            ? "Post all " +
                items.length +
                " rows? Check for duplicates before importing."
            : kind === "Import"
              ? "Post this CSV entry? Check for duplicates before importing."
              : items[0].kind === "Close"
                ? "Permanently close the ledger through " + items[0].day + "? Entries through this date will be locked."
                : items[0].kind === "Reverse"
                  ? "Reverse ledger entry #" + items[0].target + "? Reason: " + items[0].note
                  : items[0].kind === "Assign"
                    ? items[0].member
                      ? "Assign Financial Secretary access to " +
                        (directory?.find((p) => p.id === items[0].member)?.full_name || "the selected member") +
                        "?"
                      : "Remove Financial Secretary access?"
                    : "Confirm " + items[0].kind + " · " + items[0].note + "?",
        )
      )
        return;
      token.current ||= crypto.randomUUID();
      const result = await db.rpc("finance_post", {
        items,
        token: token.current,
      });
      if (result.error) throw result.error;
      token.current = "";
      form.reset();
      say(
        items[0].kind === "Assign"
          ? "Financial Secretary access updated."
          : "Saved to the club ledger.",
      );
      await refresh();
    } catch (e) {
      say(
        (e as Error).message ||
          "Unable to save. Check the ledger before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  const people = postingPeople.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  if (tab === "Welfare") {
    return <WelfareFund
      rows={list.slice(firstVisibleRow, firstVisibleRow + ledgerPageSize)}
      count={recordCount}
      summary={movement}
      search={q}
      period={period}
      type={transactionType}
      types={transactionTypes}
      mine={mine}
      page={currentPage}
      pages={pageCount}
      error={error}
      onSearch={value => { search(value); setPage(0); }}
      onPeriod={value => { filter(value); setPage(0); }}
      onType={value => { setTransactionType(value); setPage(0); }}
      onMine={value => { personal(value); setPage(0); }}
      onReset={resetFilters}
      onPage={setPage}
      onExport={() => download(report, "official-welfare")}
    />;
  }

  const Container=postingOnly?"section":"main";
  const secretaryName = directory?.find(p => p.id === data.secretary)?.full_name
    || data.people.find(p => p.id === data.secretary)?.name || "Unassigned or inactive";
  const closedThrough = data.closed;
  const reversalEntries = isLedgerOperations && closedThrough
    ? entries.filter(entry => entry.day > closedThrough)
    : entries;
  return (
    <Container className={"fin finance-premium"+(postingOnly?" lp-embedded-container":"")+(["Manage","Refunds","Reports"].includes(tab)?" finance-task-workspace":"")+(isLedgerOperations?" ledger-operations":"")} id={postingOnly?undefined:"main-content"}>
      {error && <div role="alert" className="mx-auto my-3 max-w-5xl rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950">{error}</div>}
      <div className={"wrap"+(postingOnly?" lp-embedded":"")}>
        {!postingOnly && <p className="fm-print-mode">OFFICIAL financial report</p>}
        {isLedgerOperations && (
          <header className="ledger-operations-hero">
            <div>
              <h1 className="serif">Ledger operations</h1>
              <p>Record income, reconcile bank balances and correct ledger entries.</p>
            </div>
            <Link className="ledger-operations-link" href="/dashboard/finance/transactions">
              View transactions <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </header>
        )}
        {!postingOnly&&!isLedgerOperations&&!["Overview","Refunds"].includes(tab) && (
          <section className="finance-page-hero" aria-labelledby="finance-hero-title">
            <div className="finance-hero-copy">

              <h1 id="finance-hero-title">{tab==="Members"?(section==="mine"?"My statement":section==="register"?"Financial register":"Member statements"):tab==="Manage"?"Ledger operations":tab==="Audit"?"Audit trail":tab==="Outstanding"?"Outstanding balances":tab}</h1>
              <p>{({Members:"View individual balances and the financial register.",Transactions:"Track posted income, expenses and member payments.",Dues:"Monitor monthly dues and levies.",Outstanding:"Identify unpaid member balances.",Reports:"Review and export cash statements.",Investments:"Monitor principal, returns and maturity dates.",Audit:"Review the complete posting and reversal history.",Manage:"Record income, reconcile the bank balance, and correct ledger entries.",Refunds:"Request, approve and record member refunds."} as Record<string,string>)[tab]}</p>
              <div className="finance-hero-meta"><span role="status"><RefreshCw size={14} aria-hidden="true"/>{error?"Reconnecting":live?"Live updates":"Automatic updates · 30s"}</span><span>{data.events.length?"Last ledger entry · "+dateTime(data.events[0].created_at):"No records posted yet"}</span></div>
            </div>
            <div className="finance-hero-emblem" aria-hidden="true"><Landmark size={36}/></div>
          </section>
        )}
        
        {tab === "Members" ? (
          <MemberStatements data={data} model={model} initial={section} onChanged={refresh} />
        ) : tab === "Overview" ? (
          <Overview
            data={data}
            budgets={budgets}
            live={live}
          />
        ) : tab === "Reports" ? (
          <>{reconciliation}<FinanceAssurance data={data} unavailable={Boolean(error)}/><Statements entries={entries} /></>
        ) : tab === "Refunds" ? (
          <Refunds data={data} entries={entries} onChanged={refresh} paused={!!error}/>
        ) : tab !== "Manage" ? (
          <>
            <section className="pd-kpis" aria-label="Filtered ledger summary">{(isDues?[["Billing records",String(dueRows.length)],["Charged",money(dueRows.reduce((n,b)=>n+b.due,0))],["Paid",money(dueRows.reduce((n,b)=>n+b.paid,0))],["Outstanding",money(dueRows.reduce((n,b)=>n+b.due-b.paid,0))]]:tab==="Investments"?[["Investments",String(portfolio.length)],["Principal outstanding",money(portfolio.reduce((n,l)=>n+l.balance,0))],["Interest received",money(portfolio.reduce((n,l)=>n+l.received,0))]]:[["Records",String(list.length)],["Cash inflows",money(flow(list,1))],["Cash outflows",money(flow(list,-1))],["Net cash movement",money(movement.net)]]).map(([label,v])=><div className="pd-kpi" key={label}><small>{label}</small><strong>{v}</strong></div>)}</section>
            <div id="contributions" className="controls portal-filterbar">
              <input
                type="search"
                className="portal-search-input"
                placeholder="Search records"
                aria-label="Search records"
                value={q}
                onChange={(e) => { search(e.target.value); setPage(0); }}
              />
              <input
                placeholder="YYYY or YYYY-MM"
                aria-label="Year or month"
                value={period}
                onChange={(e) => { filter(e.target.value); setPage(0); }}
              />
              {showTransactionType && (
                <select
                  aria-label="Transaction type"
                  value={transactionType}
                  onChange={(e) => { setTransactionType(e.target.value); setPage(0); }}
                >
                  <option value="">All transaction types</option>
                  {transactionTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
              )}
              {isDues && (
                <select
                  aria-label="Payment status"
                  value={status}
                  onChange={(e) => { choose(e.target.value); setPage(0); }}
                >
                  <option value="">All statuses</option>
                  <option>Paid</option>
                  <option>Partial</option>
                  <option>Unpaid</option>
                </select>
              )}
              {tab !== "Investments" && (
                <label>
                  <input
                    type="checkbox"
                    checked={mine}
                    onChange={(e) => { personal(e.target.checked); setPage(0); }}
                  />{" "}
                  My records
                </label>
              )}
              <button type="button" className="portal-clear-filter" onClick={resetFilters}>Reset filters</button>
              <button onClick={() => download(report, "official-"+tab)}>
                <Download size={16} />
                Excel CSV
              </button>
              <button onClick={() => window.print()}>
                <Printer size={16} />
                Print / PDF
              </button>
            </div>
            {tab === "Transactions" && (
              <article className="finance-cash-summary">
                {tab === "Transactions" &&
                  !mine &&
                  !q.trim() &&
                  !transactionType &&
                  /^\d{4}(-(?:0[1-9]|1[0-2]))?$/.test(period) && (
                    <p>
                      {period} · Opening cash {money(opening)} · Closing cash{" "}
                      {money(opening + sum(list, cash))}
                    </p>
                  )}
                <div className="finance-summary-grid">{[["Cash inflows",money(flow(list,1))],["Cash outflows",money(flow(list,-1))],["Net cash movement",money(movement.net)]].map(([label,amount])=><div key={label}><span>{label}</span><strong>{amount}</strong></div>)}</div>
              </article>
            )}
            {tab === "Investments" ? (
              <div className="finance-investments-grid">
                {portfolio.map((e) => (
                  <article key={e.seq}>
                    <small>
                      #{e.seq} · {e.day} → {e.maturity}
                    </small>
                    <h3>{e.note}</h3>
                    <strong>{money(e.balance)}</strong>
                    <p>
                      {!e.balance
                        ? "Redeemed"
                        : e.maturity! <= today()
                          ? "Matured"
                          : Math.round(
                              (Date.parse(e.maturity!) - Date.parse(today())) /
                                86400000,
                            ) + " days remaining"}{" "}
                      · {e.rate}% annual
                    </p>
                    <p>
                      Original principal {money(value(e))} · Projected maturity{" "}
                      {money(e.projected)} (simple, actual/365 before
                      withdrawals)
                    </p>
                    <p>Interest received {money(e.received)}</p>
                  </article>
                ))}
              </div>
            ) : (
              <>
              <div className="scroll finance-table">
                <table>
                  <thead>
                    <tr>
                      {report[0].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.slice(1).map((r, i) => (
                      <tr key={i} className={i < firstVisibleRow || i >= firstVisibleRow + ledgerPageSize ? "finance-page-hidden" : undefined}>
                        {r.map((c, j) => (
                          <td key={j} data-label={report[0][j]}>
                            {typeof c === "number" && j > 0 && j !== 8
                              ? money(Math.round(c * 100))
                              : c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pageCount > 1 && (
                <div className="finance-pagination flex flex-wrap items-center justify-between gap-3 py-3" role="group" aria-label="Ledger pages">
                  <button className="btn btn-outline" type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
                  <span role="status">Page {currentPage + 1} of {pageCount} · {recordCount} records</span>
                  <button className="btn btn-outline" type="button" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>Next</button>
                </div>
              )}
              </>
            )}
            {report.length === 1 && <p className="panel p-6 text-center" role="status">{error?"Records unavailable.":q||period||status||mine||transactionType?"No records match the selected filters.":`No official ${tab==="Investments"?"investments":isDues?"billing records":"transactions"} recorded.`}</p>}
          </>
        ) : null}
        {tab === "Manage" && !secretary && data.admin && <article><Link href="/admin/roles">Manage Financial Secretary appointment in Roles & Permissions →</Link></article>}
        {(tab === "Manage" || tab==="Investments") && secretary && (
          <div className="manage-workspace">
            <article className="manage-entry lp-workspace" id="ledger-entry">
              {isLedgerOperations ? (
                <header className="ledger-entry-heading">
                  <div><h2>New ledger entry</h2></div>
                  <span className="lp-security"><ShieldCheck size={16} aria-hidden="true" />{editor ? "Verified posting access" : "Verification required"}</span>
                </header>
              ) : (
                <header className="lp-heading">
                  <span className="lp-emblem"><Receipt size={25} aria-hidden="true" /></span>
                  <div><h2>{section==="payments" ? "Record a member payment" : section==="billing" ? "Individual dues & levies" : section==="investments" ? "Investment operations" : "New ledger entry"}</h2><p>Select a transaction type and complete the details below.</p></div>
                  <span className="lp-security"><ShieldCheck size={16} aria-hidden="true" />{editor ? "Verified posting access" : "Verification required"}</span>
                </header>
              )}
              {editor && (isLedgerOperations ? (
                <div className="ledger-operation-picker">
                  <label htmlFor="ledger-operation">Operation</label>
                  <select id="ledger-operation" value={kind} disabled={busy} onChange={event => chooseEntry(event.target.value)}>
                    {ledgerOperationGroups.map(group => (
                      <optgroup key={group.label} label={group.label}>
                        {group.kinds.map(entryKind => <option key={entryKind} value={entryKind}>{entryLabels[entryKind]}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
              ) : (
                <section className="lp-selection">
                  <div className="lp-section-title"><h3>What would you like to record?</h3></div>
                  <div className="manage-entry-actions lp-types" aria-label="Choose entry type">
                    {allowedKinds.map(entryKind => (
                      <button key={entryKind} type="button" aria-pressed={kind===entryKind} onClick={() => chooseEntry(entryKind)}>
                        <span>{entryLabels[entryKind]}</span><small>{entryKind}</small>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            {data.admin && !data.secretary && (
              <p role="status">
                No Financial Secretary is assigned. Verified administrators can post entries; pending submissions still require independent review.
              </p>
            )}

            {!isLedgerOperations && <p className="manage-ledger-note">Closed periods and independent approvals remain protected.</p>}
            <form
              className="lp-form"
              key={
                kind + String(editor) + (data.admin ? data.secretary || "" : "")
              }
              onChange={() => {
                token.current = "";
                say("");
              }}
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
            >
              {(!isLedgerOperations || !editor) && (
                <div className="lp-section-title lp-form-title">
                  <h3>{editor ? kind==="Import" ? "Import ledger entries" : kind+" details" : "Verify posting access"}</h3>
                  <p>{editor ? "Complete the required fields for this transaction." : "Use your authenticator to post ledger entries."}</p>
                </div>
              )}
              {!editor ? (
                <>
                  {factor.secret && (
                    <p>
                      Add this private setup key to your authenticator app:{" "}
                      <code>{factor.secret}</code>
                    </p>
                  )}
                  {factor.id && (
                    <label>
                      Authenticator code
                      <input
                        name="code"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        required
                      />
                    </label>
                  )}
                </>
              ) : (
                <>
                  <input type="hidden" name="kind" value={kind}/>
                  <div className="lp-hint"><ShieldCheck size={18} aria-hidden="true"/><p>{hints[kind]|| (kind==="Income"?"Record club income received outside member dues and levies.":"Import a validated CSV batch. Review every entry before posting.")}</p></div>
                  {kind === "Import" ? (
                    <>
                      <p>
                        Save Excel as UTF-8 CSV. Keep the header. Use YYYY-MM-DD
                        for dates and the first of the billing month for period.
                        Use member IDs from the roster. Enter charges and
                        payments separately. Reimporting a file can duplicate
                        entries.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          download(
                            [
                              [
                                "kind",
                                "day",
                                "note",
                                "amount",
                                "member",
                                "period",
                                "rate",
                                "maturity",
                                "target",
                              ],
                            ],
                            "template",
                          )
                        }
                      >
                        CSV template
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          download(
                            [
                              ["member", "name"],
                              ...postingPeople.map((p) => [p.id, p.name]),
                            ],
                            "roster",
                          )
                        }
                      >
                        Member IDs
                      </button>
                      <label className="lp-description">
                        CSV file
                        <input type="file" name="file" accept=".csv" required />
                      </label>
                    </>
                  ) : (
                    <>
                      {kind !== "Reverse" && (
                        <label>
                          {isLedgerOperations && kind === "Close" ? "Close through" : "Effective date"}
                          <input
                            name="day"
                            type="date"
                            required
                            defaultValue={today()}
                            max={today()}
                          />
                        </label>
                      )}
                      {["Dues", "Levy", "Payment"].includes(kind) && (
                        <>
                          <label>
                            Member
                            <select name="member" required>
                              <option value="">Select member</option>
                              {people}
                            </select>
                          </label>
                          <label>
                            Billing month
                            <input type="month" name="period" required />
                          </label>
                        </>
                      )}
                      {["Reverse", "Interest", "Redemption"].includes(kind) && (
                        <label>
                          {isLedgerOperations && kind === "Reverse" ? "Ledger entry to reverse" : "Related entry"}
                          <select required name="target">
                            <option value="">{kind === "Reverse" && !reversalEntries.length ? "No entries in open periods" : "Select entry"}</option>
                            {(kind === "Reverse" ? reversalEntries : loans).map((e) => (
                              <option key={e.seq} value={e.seq}>
                                #{e.seq} {e.note} · {e.day} · {money(value(e))}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {!["Close", "Reverse"].includes(kind) && (
                        <label>
                          Amount (₦)
                          <input
                            name="amount"
                            type="number"
                            step=".01"
                            min={kind === "Reconcile" ? 0 : 0.01}
                            required
                          />
                        </label>
                      )}
                      {kind === "Investment" && (
                        <>
                          <label>
                            Annual yield (%)
                            <input
                              name="rate"
                              type="number"
                              min="0"
                              step="any"
                              required
                            />
                          </label>
                          <label>
                            Maturity
                            <input type="date" name="maturity" required />
                          </label>
                        </>
                      )}
                      {["Payment", "Income"].includes(kind) && (
                        <label className="lp-fund">
                          <input type="checkbox" name="welfare" /> <span><strong>Allocate to welfare fund</strong><small>Leave unchecked for general club finances.</small></span>
                        </label>
                      )}
                      <label className="lp-description">
                        {isLedgerOperations && ["Reverse", "Close"].includes(kind) ? "Reason · visible to members" : "Description or reason · visible to members"}
                        <textarea
                          name="note"
                          required
                          minLength={2}
                          maxLength={180}
                          placeholder="Enter a clear description or reason for this entry"
                          rows={3}
                        />
                        <small>Maximum 180 characters. Avoid private banking information.</small>
                      </label>
                    </>
                  )}
                </>
              )}
              <div className="lp-footer">
                {!isLedgerOperations && <div><p>{editor ? "Confirm the details before posting." : "Verification is required for financial posting."}</p></div>}
                <button disabled={busy || !!error || (isLedgerOperations && editor && kind === "Reverse" && !reversalEntries.length)} type="submit">
                  {busy ? "Working…" : editor
                    ? isLedgerOperations ? (ledgerReviewLabels[kind] ?? "Review and post") : "Post to ledger"
                    : factor.id ? "Verify code" : "Set up or verify authenticator"}
                </button>
              </div>
            </form>
            <p className={isLedgerOperations ? "ledger-entry-notice" : undefined} role="status" aria-live="polite">{notice}</p>
          </article>
          {isLedgerOperations && (
            <aside className="ledger-context" aria-label="Ledger information">
              <section className="ledger-context-panel" aria-labelledby="ledger-current-position">
                <h2 id="ledger-current-position">Ledger summary</h2>
                <dl>
                  <div className="ledger-cash"><dt>Cash balance</dt><dd>{money(sum(entries,cash))}</dd></div>
                  <div><dt>Outstanding dues</dt><dd>{money(bills.reduce((n,b)=>n+b.due-b.paid,0))}</dd></div>
                  <div><dt>Invested principal</dt><dd>{money(loans.reduce((n,l)=>n+l.balance,0))}</dd></div>
                  <div><dt>Posted records</dt><dd>{entries.length.toLocaleString("en-NG")}</dd></div>
                </dl>
              </section>
              <section className="ledger-context-panel" aria-labelledby="ledger-period-heading">
                <h2 id="ledger-period-heading">Ledger controls</h2>
                <dl>
                  <div><dt>Closed through</dt><dd>{data.closed || "No closing date"}</dd></div>
                  <div><dt>Financial Secretary</dt><dd>{secretaryName}</dd></div>
                </dl>
                <Link className="ledger-audit-link" href="/dashboard/finance/audit">View audit trail <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </section>
              {editor && (
              <details className="manage-publish">
                <summary>Public financial overview</summary>
                <p>
                  Publish a dated snapshot of club cash, invested capital and
                  outstanding dues. Anyone can view it until you withdraw or
                  replace it.
                </p>
                {[true, false].map((show) => (
                  <button
                    type="button"
                    disabled={busy || !!error}
                    key={String(show)}
                    onClick={async () => {
                      if (
                        !confirm(
                          show
                            ? "Publish these club totals on the public website?"
                            : "Remove the public snapshot?",
                        )
                      )
                        return;
                      const { error } = await db.rpc("publish_totals", {
                        show_totals: show,
                      });
                      alert(
                        error
                          ? "Unable to update. Verify your account and ledger."
                          : show
                            ? "Snapshot published"
                            : "Snapshot removed",
                      );
                    }}
                  >
                    {show ? "Publish latest totals" : "Withdraw snapshot"}
                  </button>
                ))}
              </details>
              )}
            </aside>
          )}
          {editor && section==="payments" && <article className="manage-queue"><h2>Member entry review</h2><p>Review pending member entries before they affect the ledger.</p><MemberEntries refresh={refresh}/></article>}
          </div>
        )}
      </div>
    </Container>
  );
}

function Statements({ entries }: { entries: Snapshot["events"] }) {
  const [year, setYear] = useState(today().slice(0, 4)),
    [month, setMonth] = useState("");
  const period = year + (month ? "-" + month : "");
  const rows = entries.filter((e) => e.day.startsWith(period));
  const opening = sum(
    entries.filter((e) => e.day < period),
    cash,
  );
  const amounts: [string, number][] = [
    ["Opening cash", opening],
    ...[
      "Opening",
      "Income",
      "Payment",
      "Interest",
      "Expense",
      "Refund",
      "Investment",
      "Redemption",
    ].map((k): [string, number] => [
      k === "Opening" ? "Opening balance entered" : k,
      sum(
        rows.filter((e) => e.kind === k),
        cash,
      ),
    ]),
    ["Closing cash", opening + sum(rows, cash)],
  ];
  const years = Array.from(
    new Set([today().slice(0, 4), ...entries.map((e) => e.day.slice(0, 4))]),
  )
    .sort()
    .reverse();
  return (
    <article>
      <div className="controls">
        <select
          aria-label="Statement year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label="Statement month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          <option value="">Full year</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={String(i + 1).padStart(2, "0")}>
              {new Date(2020, i, 1).toLocaleString("en", { month: "long" })}
            </option>
          ))}
        </select>
        <button
          onClick={() =>
            download(
              [
                ["Period", "Cash movement", "NGN"],
                ...amounts.map(([k, v]) => [period, k, v / 100]),
              ],
              "official-"+period,
            )
          }
        >
          Excel CSV
        </button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <h3>OFFICIAL · Cash statement · {period}</h3>
      <p>Shared ledger only. Outflows appear as negative amounts.</p>
      {amounts.map(([k, v]) => (
        <div
          key={k}
          className="flex justify-between border-b border-slate-200 py-3"
        >
          <span>{k}</span>
          <b>{money(v)}</b>
        </div>
      ))}
      <p>{rows.length} ledger entries in this period</p>
    </article>
  );
}
