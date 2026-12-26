"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Wallet,
  Landmark,
  Receipt,
  ChartPie,
  RefreshCw,
  Printer,
  Sheet,
} from "lucide-react";
import { position, money, today, value, cash, type Snapshot } from "./ledger";
import { workbook } from "./workbook";
import CashScenario from "@/components/CashScenario";
import "./overview.css";

const root = "/dashboard/finance/";
const labels = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const ages = ["Current & future", "1–2 months", "3+ months"];
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const percent = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "—";
export default function Overview({
  data,
  budgets,
  live,
}: {
  data: Snapshot;
  budgets: { day: string; amount: number }[] | null;
  live: boolean;
}) {
  const mode=data.mode==="test"?"test":"official";
  const reportLink=(section:string)=>root+section+(mode==="test"?"?mode=test":"");
  const now = today(),
    current = now.slice(0, 4);
  const [year, setYear] = useState(current),
    [month, setMonth] = useState(""),
    [search, find] = useState(""),
    [page, paginate] = useState(0);
  const r = useMemo(
    () => position(data, year, month, now),
    [data, year, month, now],
  );
  const years = [
    ...new Set([
      current,
      String(+current - 1),
      ...data.events.map((e) => e.day.slice(0, 4)),
      ...(budgets || []).map((b) => b.day.slice(0, 4)),
    ]),
  ]
    .filter((y) => y <= current)
    .sort()
    .reverse();
  const budget = budgets
    ?.filter((b) => b.day.startsWith(year))
    .reduce((s, b) => s + Math.round(b.amount * 100), 0);
  const peak = Math.max(1, ...r.months.flatMap((m) => [m.income, m.expense]));
  const matches = r.rows.filter((e) =>
    [e.day, e.kind, e.note, e.person, e.amount, e.seq]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  const pages = Math.max(1, Math.ceil(matches.length / 6)),
    index = Math.min(page, pages - 1);
  function period(y: string, m: string) {
    setYear(y);
    setMonth(m);
    paginate(0);
    find("");
  }
  function save() {
    const file = workbook({
      Summary: [
        ["Club finances · NGN", r.prefix],
        ["Dataset",mode==="test"?"TEST ONLY":"OFFICIAL"],
        ["As of", r.cutoff],
        ["Cash", r.cashBalance / 100],
        ["Invested principal", r.invested / 100],
        ["Cash + principal", r.capital / 100],
        ["Billed", r.due / 100],
        ["Paid", r.paid / 100],
        ["Outstanding", r.outstanding / 100],
        ...ages.map((a, i) => [a, r.age[i] / 100]),
        ["Period income", r.activity.income / 100],
        ["Period expenses", r.activity.expense / 100],
        ["Welfare net", r.welfare.net / 100],
        ["Annual budget", budget ? budget / 100 : "Unavailable"],
        ["Year spending", r.ytd.expense / 100],
        ["Bank reconciliation", r.bank?.day || "None"],
        ["Ledger less bank", r.difference === null ? "" : r.difference / 100],
      ],
      Monthly: [
        ["Month", "Income", "Expenses", "Net"],
        ...r.months.map((m) => [
          m.key,
          m.income / 100,
          m.expense / 100,
          m.net / 100,
        ]),
      ],
      Investments: [
        [
          "Investment",
          "Maturity",
          "Principal remaining",
          "Projected interest at inception",
          "Interest received",
        ],
        ...r.active.map((e) => [
          e.note,
          e.maturity!,
          e.balance / 100,
          (e.projected - value(e)) / 100,
          e.received / 100,
        ]),
      ],
      Transactions: [
        ["Date", "Type", "Description", "Member", "Amount", "Cash change"],
        ...matches.map((e) => [
          e.day,
          e.kind,
          e.note,
          e.person || "",
          e.amount,
          cash(e) / 100,
        ]),
      ],
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "Idanre-" + mode + "-" + r.prefix + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const cards = [
    {
      name: "Cash balance",
      amount: money(r.cashBalance),
      icon: Wallet,
      to: "transactions",
    },
    {
      name: "Invested capital",
      amount: money(r.invested),
      icon: Landmark,
      to: "investments",
    },
    {
      name: "Outstanding dues & levies",
      amount: money(r.outstanding),
      icon: Receipt,
      to: "outstanding",
    },
    {
      name: "Collection rate",
      amount: percent(r.paid, r.due),
      icon: ChartPie,
      to: "members",
    },
  ];
  return (
    <div className="fo">
      <section className="fo-banner">
        <div>
          <div className="fo-tag">Idanre Jubilant Club</div>
          <h1>Club finances</h1>
          <div>As of {date(r.cutoff)} · WAT</div>
        </div>
        <div>
          <div className="fo-tag">Cash + invested principal</div>
          <div className="fo-total" key={r.capital}>
            {money(r.capital)}
          </div>
          <div>Excludes unpaid bills and projected returns</div>
        </div>
      </section>
      <div className="fo-tools">
        {mode === "official" && (
          <Link className="fo-action" href="/dashboard/payments">Submit & track payments ↗</Link>
        )}
        <label>
          Year
          <select value={year} onChange={(e) => period(e.target.value, "")}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          Period
          <select value={month} onChange={(e) => period(year, e.target.value)}>
            <option value="">
              {year === current ? "Year to date" : "Full year"}
            </option>
            {labels
              .slice(0, year === current ? Number(now.slice(5, 7)) : 12)
              .map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, "0")}>
                  {m}
                </option>
              ))}
          </select>
        </label>
        <span role="status" className="inline-flex items-center gap-2"><RefreshCw size={15}/>{live?"Live updates":"Automatic updates · 30s"}</span>
        <button onClick={() => window.print()}>
          <Printer size={16} />
          Print / PDF
        </button>
        <button onClick={save}>
          <Sheet size={16} />
          Excel
        </button>
        {mode==="official"&&(data.admin || data.me === data.secretary) && (
          <Link className="fo-action" href={reportLink("manage")}>
            {data.admin
              ? "Secretary access"
              : data.verified
                ? "Post entry"
                : "Verify access"}{" "}
            ↗
          </Link>
        )}
      </div>
      {!data.events.some(
        (e) =>
          !["Assign", "Close", "Reverse"].includes(e.kind) && e.day <= r.cutoff,
      ) && (
        <div className="fo-box" role="status">
          No financial entries posted through {date(r.cutoff)}. Balances reflect
          posted records only.
        </div>
      )}
      <div className="fo-grid fo-four">
        {cards.map(({ name, amount, icon: Icon, to }) => (
          <Link className="fo-box fo-kpi" key={name} href={reportLink(to)}>
            <div className="fo-row">
              <Icon size={19} />
              <ArrowUpRight size={16} />
            </div>
            <span>{name}</span>
            <div className="fo-num" key={amount}>
              {amount}
            </div>
          </Link>
        ))}
      </div>
      <CashScenario data={data}/>
      <div className="fo-sub">
        Balances include entries through {date(r.cutoff)}. Open a card to view
        the full ledger section.
      </div>
      <div className="fo-grid fo-wide">
        <section className="fo-box">
          <div className="fo-row">
            <h3>Income & expenses</h3>
            <span>{year} · NGN</span>
          </div>
          <div className="fo-sub">
            Select a month to filter activity. Select it again to clear.
            Investment principal is excluded.
          </div>
          <div className="fo-plot">
            {r.months.map((m, i) => (
              <button
                key={m.key}
                aria-pressed={month === m.key.slice(5)}
                aria-label={
                  labels[i] +
                  " income " +
                  money(m.income) +
                  ", expenses " +
                  money(m.expense)
                }
                title={money(m.income) + " in / " + money(m.expense) + " out"}
                onClick={() =>
                  period(year, month === m.key.slice(5) ? "" : m.key.slice(5))
                }
              >
                <span>
                  <i style={{ height: (100 * m.income) / peak + "%" }} />
                  <i style={{ height: (100 * m.expense) / peak + "%" }} />
                </span>
                {labels[i]}
              </button>
            ))}
          </div>
          <div className="fo-flow">
            {(["income", "expense", "net"] as const).map((k, i) => (
              <div key={k}>
                <span>{["Income", "Expenses", "Net flow"][i]}</span>
                <div>{money(r.activity[k])}</div>
                <small>Previous {money(r.previous[k])}</small>
              </div>
            ))}
          </div>
          <div className="fo-sub">
            {month ? "Through " : "Jan – "}
            {date(r.cutoff)} · Compared with the same period through{" "}
            {date(r.comparable)}
          </div>
        </section>
        <section className="fo-box">
          <h3>Dues & levies</h3>
          <div
            className="fo-ring"
            style={{
              background:
                "conic-gradient(var(--accent-fo) " +
                (r.due ? (r.paid * 100) / r.due : 0) +
                "%,var(--track) 0)",
            }}
          >
            <span>{percent(r.paid, r.due)}</span>
          </div>
          <div className="fo-row">
            Billed <b>{money(r.due)}</b>
          </div>
          <div className="fo-row">
            Collected <b>{money(r.paid)}</b>
          </div>
          <Link href={reportLink("members")}>Member statements →</Link>
        </section>
      </div>
      <div className="fo-grid fo-three">
        <section className="fo-box">
          <h3>Outstanding by age</h3>
          {ages.map((a, i) => (
            <div key={a}>
              <div className="fo-row">
                {a}
                <b>{money(r.age[i])}</b>
              </div>
              <div className="fo-track">
                <i
                  style={{
                    width:
                      (r.outstanding ? (r.age[i] * 100) / r.outstanding : 0) +
                      "%",
                    background: ["var(--accent-fo)", "#d99937", "#cf6158"][i],
                  }}
                />
              </div>
            </div>
          ))}
          {Object.entries(r.years)
            .filter(([, v]) => v > 0)
            .map(([y, v]) => (
              <div className="fo-row" key={y}>
                {y}
                <b>{money(v)}</b>
              </div>
            ))}
        </section>
        <section className="fo-box">
          <h3>Annual budget · {year}</h3>
          <div className="fo-num">
            {budget ? percent(r.ytd.expense, budget) : "—"}
          </div>
          <div className="fo-sub">
            {budget
              ? "Spent through " + date(r.cutoff)
              : budget === undefined
                ? "Budget unavailable"
                : "No budget recorded"}
          </div>
          {!!budget && (
            <div className="fo-track">
              <i
                style={{
                  width: Math.min(100, (r.ytd.expense * 100) / budget) + "%",
                  background: r.ytd.expense > budget ? "#cf6158" : undefined,
                }}
              />
            </div>
          )}
          <div className="fo-row">
            Spent <b>{money(r.ytd.expense)}</b>
          </div>
          {!!budget && (
            <>
              <div className="fo-row">
                Budget <b>{money(budget)}</b>
              </div>
              <div className="fo-row">
                {budget >= r.ytd.expense ? "Remaining" : "Over budget"}
                <b>{money(Math.abs(budget - r.ytd.expense))}</b>
              </div>
            </>
          )}
        </section>
        <section className="fo-box">
          <h3>Welfare fund</h3>
          <div className="fo-num">{money(r.welfare.net)}</div>
          <div className="fo-sub">Net movement · {r.prefix}</div>
          <div className="fo-row">
            Received <b>{money(r.welfare.income)}</b>
          </div>
          <div className="fo-row">
            Spent <b>{money(r.welfare.expense)}</b>
          </div>
          <Link href={reportLink("welfare")}>Welfare transactions →</Link>
        </section>
      </div>
      <div className="fo-grid fo-wide">
        <section className="fo-box">
          <div className="fo-row">
            <h3>Investment maturities</h3>
            <Link href={reportLink("investments")}>Portfolio →</Link>
          </div>
          {!r.active.length && <p>No open investments at this date.</p>}
          {r.active.map((e) => (
            <div key={e.seq} className="fo-loan">
              <div className="fo-row">
                <b>{e.note}</b>
                {e.maturity! <= r.cutoff ? "Matured · " : "Due "}
                {date(e.maturity!)}
              </div>
              <div>
                {money(e.balance)} remaining · {e.rate}% annual rate
              </div>
              <div className="fo-sub">
                Original projected interest {money(e.projected - value(e))} ·
                Received {money(e.received)}
              </div>
            </div>
          ))}
        </section>
        <section className="fo-box">
          <h3>Bank reconciliation</h3>
          {r.bank ? (
            <>
              <div className="fo-num">
                {r.difference === 0 ? "Matched" : "Review difference"}
              </div>
              <div className="fo-sub">{date(r.bank.day)}</div>
              <div className="fo-row">
                Statement<b>{money(value(r.bank))}</b>
              </div>
              <div className="fo-row">
                Ledger less bank<b>{money(r.difference!)}</b>
              </div>
            </>
          ) : (
            <p>No bank balance recorded by this date.</p>
          )}
          <Link href={reportLink("reports")}>View reports →</Link>
        </section>
      </div>
      <section className="fo-box">
        <div className="fo-row">
          <h3>Recent transactions · {r.prefix}</h3>
          <input
            type="search"
            aria-label="Search transactions"
            placeholder="Search transactions"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              paginate(0);
            }}
          />
        </div>
        <div className="fo-sub">
          Showing {matches.length ? index * 6 + 1 : 0}–
          {Math.min(index * 6 + 6, matches.length)} of {matches.length}. Excel
          includes every matching row.
        </div>
        {matches.slice(index * 6, index * 6 + 6).map((e) => (
          <div className="fo-entry" key={e.seq}>
            <span>{date(e.day)}</span>
            <b>{e.kind}</b>
            <span>
              {e.note}
              {e.person && " · " + e.person}
            </span>
            <b>{money(value(e))}</b>
          </div>
        ))}
        {!matches.length && (
          <p>
            {search
              ? "No matches. Try a different name or description."
              : "No entries posted for this period."}
          </p>
        )}
        {pages > 1 && (
          <div className="fo-row">
            <button disabled={!index} onClick={() => paginate(index - 1)}>
              Previous
            </button>
            {index + 1} / {pages}
            <button
              disabled={index === pages - 1}
              onClick={() => paginate(index + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
