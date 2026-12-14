"use client";
import { UserRound, Users, ClipboardList } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { type Snapshot, ledger, money, today, sum } from "./ledger";
export default function Statements({
  data,
  model,
  initial,
}: {
  data: Snapshot;
  model: ReturnType<typeof ledger>;
  initial: string;
}) {
  const [view, change] = useState(initial),
    [year, filter] = useState(""),
    [search, query] = useState(""),
    [selected, pick] = useState(data.me);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("member");
    if (requested) pick(requested);
  }, []);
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
  const register = Array.from(people)
    .sort((a, b) => a[1].localeCompare(b[1]))
    .filter(([, n]) => n.toLowerCase().includes(search.trim().toLowerCase()));
  const items = rows.filter((b) => b.id === id),
    entries = model.live.filter(
      (e) => e.member === id && e.period?.startsWith(year),
    );
  const [due, paid, out] = totals(items);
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
    <section className="space-y-4">
      <nav className="flex flex-wrap gap-4 text-sm">
        <Link href="/dashboard/finance/dues">Dues by month</Link>
        <Link href="/dashboard/finance/outstanding">Outstanding balances</Link>
        <Link href="/dashboard/office/disputes">Payment disputes</Link>
        {!data.admin && (
          <Link href="/dashboard/ledger">My historical contributions</Link>
        )}
      </nav>
      <div className="controls">
        {[
          ["mine", "My statement"],
          ["members", "Member statements"],
          ["register", "Financial register"],
        ].map(([v, t]) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => {
              change(v);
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
        <label>
          Billing year
          <select value={year} onChange={(e) => filter(e.target.value)}>
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        {view !== "mine" && (
          <label>
            Find member
            <input
              type="search"
              value={search}
              placeholder="Name or member number"
              onChange={(e) => {
                query(e.target.value);
                pick("");
              }}
            />
          </label>
        )}
        {view === "members" && (
          <label>
            Member
            <select value={id} onChange={(e) => pick(e.target.value)}>
              <option value="">Choose a member</option>
              {register.map(([key, n]) => (
                <option value={key} key={key}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      <p>
        Shared ledger · {year || "All years"} · As of {today()} WAT. Payments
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
              {register.map(([key, n]) => (
                <tr key={key}>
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
          <h3>
            {people.get(id)} ·{" "}
            {data.people.find((p) => p.id === id)?.status ||
              "Historical record"}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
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
                className="rounded-xl bg-emerald-50 p-4 text-emerald-950"
                key={k}
              >
                {k}
                <strong className="block">{money(Number(v))}</strong>
              </div>
            ))}
          </div>
          {!items.length ? (
            <p>No charges posted for this period.</p>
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
                      ))}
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
                        <td data-label="Amount">{money(sum([e]))}</td>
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
