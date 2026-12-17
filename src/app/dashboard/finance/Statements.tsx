"use client";
import { UserRound, Users, ClipboardList } from "lucide-react";
import Link from "next/link";

import { useEffect, useState } from "react";
import { type Snapshot, ledger, money, today, sum, download } from "./ledger";
export default function Statements({
  data,
  model,
  initial,
  onChanged,
}: {
  data: Snapshot;
  model: ReturnType<typeof ledger>;
  initial: string;
  onChanged:()=>Promise<void>;
}) {
  const [view, change] = useState(["mine","register","members"].includes(initial)?initial:"members"),
    [year, filter] = useState(""),
    [search, query] = useState(""),
    [selected, pick] = useState(data.me);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("member");
    if (requested) pick(requested);
  }, []);
  const [finding, find] = useState(false);
  const [sort, order] = useState("name"),
    [page, go] = useState(0);
  const id = view === "mine" ? data.me : selected;
  const people = new Map<string, string>();
  for (const b of model.bills) people.set(b.id, b.name);
  for (const p of data.people) people.set(p.id, p.name);
  const rows = model.bills
    .filter((b) => b.month.startsWith(year))
    .sort((a, b) => a.month.localeCompare(b.month));
  const totals = (items: typeof rows) => {
    const due = items.reduce((s, b) => s + b.due, 0),
      paid = items.reduce((s, b) => s + b.paid, 0);
    return [due, paid, due - paid];
  };
  const register = Array.from(people).filter(([id])=>rows.some(b=>b.id===id))
    .sort((a, b) => a[1].localeCompare(b[1]))
    .filter(([, n]) => n.toLowerCase().includes(search.trim().toLowerCase()));
  const balance = (k: string) => totals(rows.filter((b) => b.id === k))[2];
  if (sort === "balance") register.sort(([a], [b]) => balance(b) - balance(a));
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(register.length / 20) - 1),
  );
  const items = rows.filter((b) => b.id === id),
    entries = model.live.filter(
      (e) => e.member === id && e.period?.startsWith(year),
    );
  const [due, paid, out] = totals(items);
  const canRefund=data.mode!=="test"&&(data.me===data.secretary||data.admin)&&data.verified;
  const years = [
    ...new Set([
      today().slice(0, 4),
      ...model.bills.map((b) => b.month.slice(0, 4)),
    ]),
  ]
    .sort()
    .reverse();
  const previous = totals(
    model.bills.filter((b) => b.id === id && b.month.slice(0, 4) < year),
  )[2];
  const cells = (values: number[]) =>
    values.map((v, i) => (
      <td data-label={["Expected", "Paid", "Outstanding"][i]} key={i}>
        {money(v)}
      </td>
    ));
  return (
    <section className="statements pd-page space-y-4"><header className="pd-intro"><div><h2>Contribution statements</h2><p>Review charges, receipts and outstanding balances by member and billing year.</p></div><ClipboardList size={32}/></header>
      <div className="controls">
        <div className="view-switch">
          {[
            ["mine", "My statement"],
            ["members", "Member statements"],
            ["register", "Financial register"],
          ].map(([v, t]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                if(v==="mine"){location.href="/dashboard/ledger";return;}
                change(v);
                go(0);
                find(false);
                query("");
              }}
            >
              {v === "mine" ? (
                <UserRound size={16} />
              ) : v === "members" ? (
                <Users size={16} />
              ) : (
                <ClipboardList size={16} />
              )}{" "}
              {t}
            </button>
          ))}
        </div>
        <details>
          <summary>More options</summary>{" "}
          <nav className="flex flex-wrap gap-4 text-sm">
            <Link href={"/dashboard/finance/dues"+(data.mode==="test"?"?mode=test":"")}>Dues by month</Link>
            <Link href={"/dashboard/finance/outstanding"+(data.mode==="test"?"?mode=test":"")}>
              Outstanding balances
            </Link>
            <Link href="/dashboard/office/disputes">Payment disputes</Link>
            {!data.admin && (
              <Link href="/dashboard/ledger">My historical contributions</Link>
            )}
          </nav>
        </details>
      </div>
      <div className="statement-tools controls portal-filterbar statement-filterbar">
        {view !== "mine" && (
          <label className="member-picker">
            {" "}
            {view === "register" ? "Search register" : "Member"}
            <input
              type="search"
              role="combobox"
              aria-label="Find member"
              aria-controls="member-options"
              aria-expanded={finding && view === "members"}
              autoComplete="off"
              placeholder="Search by name or number"
              value={
                finding || view === "register" ? search : people.get(id) || ""
              }
              onFocus={() => {
                find(true);
                query("");
              }}
              onBlur={() => {
                if (view !== "register") find(false);
              }}
              onChange={(e) => {
                query(e.target.value);
                go(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") find(false);
                if (e.key === "Enter" && register[0]) {
                  pick(register[0][0]);
                  find(false);
                  query("");
                  e.currentTarget.blur();
                }
              }}
            />
            {finding && view === "members" && (
              <div id="member-options" role="listbox">
                {register.map(([k, n]) => (
                  <button
                    key={k}
                    role="option"
                    aria-selected={id === k}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      pick(k);
                      query("");
                      find(false);
                    }}
                  >
                    {n}
                  </button>
                ))}
                {!register.length && <p>No matching member</p>}
              </div>
            )}
          </label>
        )}
        <label>
          Billing year
          <select
            value={year}
            onChange={(e) => {
              filter(e.target.value);
              go(0);
            }}
          >
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>

        {view === "register" && (
          <label>
            Sort by
            <select
              value={sort}
              onChange={(e) => {
                order(e.target.value);
                go(0);
              }}
            >
              <option value="name">Name</option>
              <option value="balance">Highest balance</option>
            </select>
          </label>
        )}
        <button
          onClick={() =>
            download(
              view === "register"
                ? [
                    ["Member", "Expected", "Paid", "Outstanding"],
                    ...register.map(([k, n]) => [
                      n,
                      ...totals(rows.filter((b) => b.id === k)).map(
                        (x) => x / 100,
                      ),
                    ]),
                  ]
                : [
                    ["Member", "Month", "Expected", "Paid", "Outstanding"],
                    ...items.map((x) => [
                      people.get(id) || "",
                      x.month,
                      x.due / 100,
                      x.paid / 100,
                      (x.due - x.paid) / 100,
                    ]),
                  ],
              (data.mode==="test"?"test":"official")+"-statement",
            )
          }
        >
          CSV
        </button>
        <button type="button" className="portal-clear-filter" onClick={()=>{filter("");query("");order("name");go(0);}}>Reset filters</button>
        <button className="pdf" onClick={() => window.print()}>
          Print / Save PDF
        </button>
      </div>
      {view === "register" && <section className="pd-kpis" aria-label="Financial register summary">{[["Members",String(register.length)],["Expected",money(totals(rows)[0])],["Paid",money(totals(rows)[1])],["Outstanding",money(totals(rows)[2])]].map(([label,v])=><div className="pd-kpi" key={label}><small>{label}</small><strong>{v}</strong></div>)}</section>}
      {view === "register" && register.length > 20 && (
        <div className="controls">
          <button disabled={!current} onClick={() => go(current - 1)}>
            Previous
          </button>
          Page {current + 1} of {Math.ceil(register.length / 20)}
          <button
            disabled={(current + 1) * 20 >= register.length}
            onClick={() => go(current + 1)}
          >
            Next
          </button>
        </div>
      )}
      <p>
        {data.mode==="test"?"TEST ONLY":"OFFICIAL"} · {year || "All years"} · As of {today()} WAT. Payments
        are grouped by billing period. Historical contributions appear
        separately on each member profile.
      </p>
      {view === "register" ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Expected</th>
                <th>Paid</th>
                <th>Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {register.map(([key, n], index) => (
                <tr
                  className={
                    Math.floor(index / 20) === current ? "" : "other-page"
                  }
                  key={key}
                >
                  <td data-label="Member">
                    <button
                      onClick={() => {
                        pick(key);
                        change("members");
                        query("");
                      }}
                    >
                      {n}
                    </button>
                  </td>
                  {cells(totals(rows.filter((b) => b.id === key)))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Displayed total ({register.length})</th>
                {cells(
                  totals(
                    rows.filter((b) => register.some(([k]) => b.id === k)),
                  ),
                )}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : !people.has(id) ? (
        <p>
          {view === "mine"
            ? "No member statement for this account."
            : "Select a member to see their statement."}
        </p>
      ) : (
        <>
          <div className="identity">
            <h3>
              {people.get(id)} ·{" "}
              {data.people.find((p) => p.id === id)?.status ||
                "Historical record"}
            </h3>
            <b
              data-payment={
                !due ? "none" : !out ? "ok" : paid ? "partial" : "owed"
              }
            >
              {!due
                ? "Not yet billed"
                : !out
                  ? "Fully paid"
                  : paid
                    ? "Partially paid"
                    : "Outstanding"}
            </b>
          </div>
          {due > 0 && (
            <div className="collection">
              Payment progress · {((paid / due) * 100).toFixed(1)}%
              <progress value={paid} max={due} />
            </div>
          )}
          <div className="money-grid">
            {[
              ["Expected", due],
              ["Paid", paid],
              ["Outstanding", out],
              [
                "Levies included",
                sum(entries.filter((e) => e.kind === "Levy")),
              ],
              ["Dues included", sum(entries.filter((e) => e.kind === "Dues"))],
              ...(year ? [["Earlier years outstanding", previous]] : []),
            ].map(([k, v]) => (
              <div
                className="finance-statement-metric"
                key={k}
              >
                {k}
                <strong className="block">
                  {money(Number(v))}
                </strong>
              </div>
            ))}
          </div>
          {!items.length ? (
            <article className="empty-ledger">
              <ClipboardList size={26} />
              <h3>No charges posted</h3>
              <p>
                This period has no bills. Select another year or review
                historical contributions.
              </p>
              <Link href={"/members/" + id + "#official"}>
                View member history →
              </Link>
            </article>
          ) : (
            <>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Expected</th>
                      <th>Paid</th>
                      <th>Outstanding</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((b) => (
                      <tr key={b.month}>
                        <td data-label="Month">{b.month}</td>
                        {cells(totals([b]))}
                        <td data-label="Status">
                          {b.paid === b.due
                            ? "Paid"
                            : b.paid
                              ? "Partial"
                              : "Unpaid"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <a className="underline" href={"/members/" + id + "#official"}>
                View member profile and historical contributions →
              </a>
              <h3>Transaction history</h3>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Reference",
                        "Date",
                        "Period",
                        "Type",
                        "Description",
                        "Amount",
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}{canRefund&&<th>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.seq}>
                        <td data-label="Reference">#{e.seq}</td>
                        <td data-label="Date">{e.day}</td>
                        <td data-label="Period">{e.period?.slice(0, 7)}</td>
                        <td data-label="Type">{e.kind}</td>
                        <td data-label="Description">{e.note}</td>
                        <td data-label="Amount">{money(sum([e]))}</td>{canRefund&&<td data-label="Action">{e.kind==="Payment"&&<Link href={"/dashboard/finance/refunds?receipt="+e.seq}>Open refunds</Link>}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
