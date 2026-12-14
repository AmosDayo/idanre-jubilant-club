"use client";
import MemberEntries from "@/components/MemberEntries";
import MemberStatements from "./Statements";
import {
  ChartColumn,
  Users,
  Receipt,
  Landmark as Bank,
  FileText,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Landmark, RefreshCw, Download, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ledger,
  money,
  today,
  sign,
  value,
  sum,
  cash,
  download,
  parseCSV,
  type Snapshot,
} from "./ledger";
import "./finance.css";

const kinds = [
  "Payment",
  "Dues",
  "Levy",
  "Income",
  "Investment",
  "Interest",
  "Redemption",
  "Opening",
  "Reconcile",
  "Reverse",
  "Close",
];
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
  Reverse: "Cancel an entry in its original period. State the reason below.",
};
const dateTime = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
export default function Finance({ section }: { section: string }) {
  const db = useMemo(() => createClient(), []);
  const [officers, setOfficers] = useState<Record<string, string>>({});
  const [budgets, setBudgets] = useState<
    { day: string; amount: number; kind: string }[]
  >([]);
  const [data, set] = useState<Snapshot | null>(null),
    [error, fail] = useState(""),
    [live, online] = useState(false),
    [busy, wait] = useState(false);
  const [q, search] = useState(""),
    [period, filter] = useState(""),
    [status, choose] = useState(""),
    [mine, personal] = useState(false);
  const [kind, pick] = useState("Payment"),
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
    set(error ? null : { ...data, people: roster.data ?? data.people });
    setOfficers(office.data?.officers || {});
    setBudgets(
      office.data?.cases?.filter(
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
    refresh();
    const channel = db
      .channel("club-finance")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "finance_control" },
        refresh,
      )
      .subscribe((s) => online(s === "SUBSCRIBED"));
    const timer = setInterval(refresh, 30000);
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        version.current++;
        set(null);
        location.replace("/login");
      }
    });
    window.addEventListener("focus", refresh);
    return () => {
      subscription.unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      void db.removeChannel(channel);
    };
  }, [db, refresh]);
  const model = useMemo(() => data && ledger(data), [data]);
  if (!data || !model)
    return (
      <main className="p-8">
        <Link href="/dashboard">← Dashboard</Link>
        <p role="status">{error || "Loading club finances…"}</p>
        {error && <button onClick={refresh}>Retry</button>}
      </main>
    );
  const { loans, bills, years, reversed } = model,
    entries = model.live;
  const secretary = data.me === data.secretary,
    editor = secretary && data.verified;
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
    ...(secretary || data.admin ? ["Manage"] : []),
  ];
  const tab = ["mine", "register"].includes(section)
    ? "Members"
    : tabs.find((t) => t.toLowerCase() === section) || "Overview";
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
  const list = (tab === "Audit" ? data.events : entries)
    .filter(
      (e) =>
        e.day.startsWith(period) &&
        (tab !== "Welfare" || e.note.startsWith("[Welfare] ")) &&
        matches([e.seq, e.person, e.kind, e.note, e.author].join(" ")) &&
        (!mine || e.member === data.me),
    )
    .sort((a, b) => b.day.localeCompare(a.day) || b.seq - a.seq);
  const portfolio = loans.filter(
    (e) => e.day.startsWith(period) && matches(e.note),
  );
  const total = Object.values(years).reduce((a, b) => a + b, 0);
  const charged = bills.reduce((a, b) => a + b.due, 0);
  const bank = entries
    .filter((e) => e.kind === "Reconcile")
    .sort((a, b) => b.day.localeCompare(a.day))[0];
  const flow = (rows: typeof entries, dir: number) =>
    sum(rows.filter((e) => sign[e.kind] === dir));
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today());
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 5 + i);
    const month = d.toISOString().slice(0, 7);
    const rows = entries.filter((e) => e.day.startsWith(month));
    return { month, income: flow(rows, 1), expense: flow(rows, -1) };
  });
  const year = Number(today().slice(0, 4));
  const budget = budgets
    .filter((b) => b.day.startsWith(String(year)))
    .reduce((s, b) => s + Math.round(b.amount * 100), 0);
  const start = period.length === 4 ? period + "-01-01" : period + "-01";
  const opening = sum(
    entries.filter((e) => e.day < start),
    cash,
  );
  const peak = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const welfare = entries.filter((e) => e.note.startsWith("[Welfare] "));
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
  async function submit(form: HTMLFormElement) {
    if (busy) return;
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
        if (items.some((item) => item.kind === "Expense"))
          throw Error("Submit expenses in Club office for review.");
      } else {
        const row = Object.fromEntries(fields);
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
            : items[0].kind === "Assign"
              ? items[0].member
                ? "Assign Financial Secretary access to " +
                  data?.people.find((p) => p.id === items[0].member)?.name +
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
  const people = data.people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  return (
    <main className="fin" id="main-content">
      <div className="wrap">
        <header>
          <small>Financial workspace</small>

          <button onClick={refresh}>
            <RefreshCw size={15} />
            {live ? "Live" : "Updates every 30s"}
          </button>
        </header>
        <section className="hero">
          <Landmark size={34} />
          <small>JUBILANT CLUB OF IDANRE</small>
          <h1>Club finances</h1>
          <p>
            {data.events.length
              ? "Last entry · " + dateTime(data.events[0].created_at)
              : "No records posted yet"}
          </p>
        </section>
        <nav aria-label="Finance sections">
          {[
            "Overview",
            "Members",
            "Transactions",
            "Investments",
            "Reports",

            ...tabs.filter((t) => t === "Manage"),
          ].map((t, i) => {
            const Icon = [
              ChartColumn,
              Users,
              Receipt,
              Bank,
              FileText,

              Settings,
            ][i];
            return (
              <Link
                key={t}
                className="finance-tab"
                aria-current={tab === t ? "page" : undefined}
                href={
                  "/dashboard/finance" +
                  (t === "Overview" ? "" : "/" + t.toLowerCase())
                }
              >
                <Icon size={16} />{" "}
                {t === "Manage"
                  ? data.admin
                    ? "Secretary access"
                    : "Post entry"
                  : t === "Transactions"
                    ? "Income & expenses"
                    : t === "Audit"
                      ? "Audit trail"
                      : t}
              </Link>
            );
          })}
        </nav>
        <h2>{tab === "Members" ? "Member statements" : tab}</h2>
        {tab === "Reports" && (
          <Link className="underline" href="/dashboard/finance/audit">
            Open audit trail →
          </Link>
        )}
        {tab === "Members" ? (
          <MemberStatements data={data} model={model} initial={section} />
        ) : tab === "Overview" ? (
          <>
            <div className="metrics">
              {[
                [
                  "Invested capital",
                  money(loans.reduce((s, e) => s + e.balance, 0)),
                ],
                ["Cash balance", money(sum(entries, cash))],
                ["Outstanding dues & levies", money(total)],
                [
                  "Collected",
                  charged
                    ? (((charged - total) * 100) / charged).toFixed(1) + "%"
                    : "—",
                ],
                ...Object.entries(years).map(([y, v]) => [
                  y + " outstanding",
                  money(v),
                ]),
              ].map(([label, v]) => (
                <article key={label}>
                  <small>{label}</small>
                  <strong>{v}</strong>
                </article>
              ))}
            </div>
            <Trend entries={entries} />
            <article>
              <h3>Annual income and expenses</h3>
              {[year, year - 1].map((y) => {
                const rows = entries.filter((e) => e.day.startsWith(String(y)));
                return (
                  <p key={y}>
                    {y} · Income {money(flow(rows, 1))} · Expenses{" "}
                    {money(flow(rows, -1))}
                    {y === year && budget > 0
                      ? " · Budget remaining " + money(budget - flow(rows, -1))
                      : ""}
                  </p>
                );
              })}
            </article>
            <article>
              <h3>Outstanding by billing month</h3>
              {["Current and future", "1–2 months ago", "3+ months ago"].map(
                (label, i) => (
                  <p key={label}>
                    {label} ·{" "}
                    {money(
                      bills.reduce((s, b) => {
                        const age =
                          (year - Number(b.month.slice(0, 4))) * 12 +
                          Number(today().slice(5, 7)) -
                          Number(b.month.slice(5, 7));
                        return (
                          s +
                          ((age <= 0 ? 0 : age <= 2 ? 1 : 2) === i
                            ? b.due - b.paid
                            : 0)
                        );
                      }, 0),
                    )}
                  </p>
                ),
              )}
            </article>
            <article>
              <h3>Welfare fund</h3>
              <p>
                Received {money(flow(welfare, 1))} · Spent{" "}
                {money(flow(welfare, -1))} · Net{" "}
                {money(flow(welfare, 1) - flow(welfare, -1))}
              </p>
              <Link className="underline" href="/dashboard/finance/welfare">
                See welfare transactions →
              </Link>
            </article>
            <article>
              <h3>Bank reconciliation</h3>
              {bank ? (
                <p>
                  {bank.day} · Statement {money(value(bank))} · Ledger less
                  statement{" "}
                  {money(
                    sum(
                      entries.filter((e) => e.day <= bank.day),
                      cash,
                    ) - value(bank),
                  )}
                </p>
              ) : (
                "No bank balance recorded"
              )}
            </article>
            <article>
              <h3>Income and expenses</h3>
              <p>Last six months · Excludes investment principal</p>
              {months.map((m) => (
                <div className="bars" key={m.month}>
                  <span>{m.month}</span>
                  <div>
                    {[m.income, m.expense].map((v, i) => (
                      <div key={i}>
                        <small>
                          {i ? "Out" : "In"} {money(v)}
                        </small>
                        <div
                          style={{
                            width: (v * 100) / peak + "%",
                            background: i ? "#ecad69" : "#42c59c",
                            height: 7,
                            borderRadius: 7,
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </article>
            <article>
              <h3>Recent entries</h3>
              {entries.slice(0, 5).map((e) => (
                <p key={e.seq}>
                  {e.day} · {e.kind} · {e.note} · {money(value(e))}
                </p>
              ))}
            </article>
          </>
        ) : tab === "Reports" ? (
          <Statements entries={entries} />
        ) : tab !== "Manage" ? (
          <>
            <div id="contributions" className="controls">
              <input
                placeholder="Search records"
                aria-label="Search records"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <input
                placeholder="YYYY or YYYY-MM"
                aria-label="Year or month"
                value={period}
                onChange={(e) => filter(e.target.value)}
              />
              {tab === "Dues" && (
                <select
                  aria-label="Payment status"
                  value={status}
                  onChange={(e) => choose(e.target.value)}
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
                    onChange={(e) => personal(e.target.checked)}
                  />{" "}
                  My records
                </label>
              )}
              <button onClick={() => download(report, tab)}>
                <Download size={16} />
                Excel CSV
              </button>
              <button onClick={() => window.print()}>
                <Printer size={16} />
                Print / PDF
              </button>
            </div>
            {(tab === "Transactions" || tab === "Welfare") && (
              <article>
                {tab === "Transactions" &&
                  !mine &&
                  !q &&
                  /^\d{4}(-(?:0[1-9]|1[0-2]))?$/.test(period) && (
                    <p>
                      {period} · Opening cash {money(opening)} · Closing cash{" "}
                      {money(opening + sum(list, cash))}
                    </p>
                  )}
                Income {money(flow(list, 1))} · Expenses {money(flow(list, -1))}{" "}
                · Net cash movement {money(sum(list, cash))}
              </article>
            )}
            {tab === "Investments" ? (
              <>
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
              </>
            ) : (
              <div className="scroll">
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
                      <tr key={i}>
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
            )}
            {report.length === 1 && <p>No matching entries.</p>}
          </>
        ) : null}
        {tab === "Manage" && (data.admin || secretary) && (
          <article>
            {data.admin && !data.secretary && (
              <p role="status">
                Assign a Financial Secretary below to review and post member
                entries. Pending entries do not affect balances.
              </p>
            )}
            {editor && <MemberEntries refresh={refresh} />}
            {editor && (
              <details>
                <summary>Public financial overview</summary>
                <p>
                  Publish a dated snapshot of club cash, invested capital and
                  outstanding dues. Anyone can view it until you withdraw or
                  replace it.
                </p>
                {[true, false].map((show) => (
                  <button
                    type="button"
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
            <p>
              Closed through {data.closed || "—"} · Financial Secretary:{" "}
              {data.people.find((p) => p.id === data.secretary)?.name ||
                "Unassigned or inactive"}
            </p>
            <form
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
              {data.admin ? (
                <>
                  <input type="hidden" name="kind" value="Assign" />
                  <label>
                    Assign Financial Secretary
                    <select name="member" defaultValue={data.secretary || ""}>
                      <option value="">
                        {data.secretary
                          ? "Remove access"
                          : "Select an active member"}
                      </option>
                      {data.people.map((p) => {
                        const office = Object.keys(officers).find(
                          (k) => officers[k] === p.id,
                        );
                        return (
                          <option
                            key={p.id}
                            value={p.id}
                            disabled={
                              !!office ||
                              (!!p.status &&
                                !["Active", "Dues Paid"].includes(p.status))
                            }
                          >
                            {p.name}
                            {office ? " · " + office : ""}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <label>
                    Reason
                    <input name="note" required minLength={2} />
                  </label>
                </>
              ) : !editor ? (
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
                  <label>
                    Entry type
                    <select
                      name="kind"
                      value={kind}
                      onChange={(e) => pick(e.target.value)}
                    >
                      {kinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                      <option>Import</option>
                    </select>
                  </label>
                  <p>{hints[kind]}</p>
                  <Link href="/dashboard/office" className="underline">
                    Submit an expense, review older payments or bill all members
                  </Link>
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
                              ...data.people.map((p) => [p.id, p.name]),
                            ],
                            "roster",
                          )
                        }
                      >
                        Member IDs
                      </button>
                      <input type="file" name="file" accept=".csv" required />
                    </>
                  ) : (
                    <>
                      {kind !== "Reverse" && (
                        <label>
                          Effective date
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
                          Related entry
                          <select required name="target">
                            <option value="">Select entry</option>
                            {(kind === "Reverse" ? entries : loans).map((e) => (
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
                        <label>
                          <input type="checkbox" name="welfare" /> Allocate to
                          welfare fund
                        </label>
                      )}
                      <label>
                        Description or reason · visible to members
                        <input
                          name="note"
                          required
                          minLength={2}
                          maxLength={180}
                        />
                      </label>
                    </>
                  )}
                </>
              )}
              <button disabled={busy} type="submit">
                {busy
                  ? "Working…"
                  : data.admin
                    ? "Update access"
                    : editor
                      ? "Post to ledger"
                      : factor.id
                        ? "Verify code"
                        : "Set up or verify authenticator"}
              </button>
            </form>
            <p role="status">{notice}</p>
          </article>
        )}
      </div>
    </main>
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
              period,
            )
          }
        >
          Excel CSV
        </button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <h3>Cash statement · {period}</h3>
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

function Trend({ entries }: { entries: Snapshot["events"] }) {
  const months = [
    ...new Set(
      entries.filter((e) => sign[e.kind]).map((e) => e.day.slice(0, 7)),
    ),
  ]
    .sort()
    .slice(-12);
  const values = months.map((m) => {
    const r = entries.filter((e) => e.day.startsWith(m));
    return [
      sum(r.filter((e) => sign[e.kind] === 1)),
      sum(r.filter((e) => e.kind === "Expense")),
      sum(r.filter((e) => e.kind === "Payment")),
    ];
  });
  if (months.length < 2) return null;
  const max = Math.max(...values.flat(), 1);
  return (
    <article>
      <h3>Monthly cash flow</h3>
      <p>Income · Expenses · Member payments included in income</p>
      <div className="cash-chart">
        {months.map((m, i) => (
          <div key={m}>
            <small>{m}</small>
            <div>
              {values[i].map((v, j) => (
                <div key={j} style={{ width: (v * 100) / max + "%" }} />
              ))}
            </div>
            <small>{values[i].map(money).join(" / ")}</small>
          </div>
        ))}
      </div>
    </article>
  );
}
