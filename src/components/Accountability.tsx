"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import { money, today } from "@/app/dashboard/finance/ledger";
import "../app/member-experience.css";
type Person = {
  id: string;
  name: string;
  number: string;
  status: string;
  joined: string;
  office: string;
  due: number;
  paid: number;
  archive: number;
  attended: string[];
  projects: number;
  records: { category: string; title: string; day: string }[];
};
type Data = {
  admin: boolean;
  events: { id: string; title: string; day: string }[];
  members: Person[];
};
const k = (v: number) => Math.round(v * 100);
export default function Accountability({ id }: { id?: string }) {
  const [year, choose] = useState(""),
    [q, search] = useState(""),
    [standing, set] = useState(""),
    [paid, payment] = useState(""),
    [attendance, attend] = useState(""),
    [data, show] = useState<Data | null>(null),
    [error, say] = useState(""),
    [revision, reload] = useState(0);
  useEffect(() => {
    let alive = true, request=0;
    const db = createClient();
    async function load() {
      const seq=++request;
      const r = await db.rpc("accountability", {
        report_year: year ? Number(year) : null,
      });
      if (alive && seq===request) {
        if (!r.error || !isTransientRefresh(r.error,r.status)) show(r.data);
        say(
          r.error
            ? "Official records are unavailable. Access will be checked automatically."
            : "",
        );
      }
    }
    const stop=startAutoRefresh(load);
    return () => {
      alive = false;
      stop();
    };
  }, [year, revision]);
  const rows = (data?.members || []).map((m) => {
    const count = data!.events.filter(
      (e) => !m.joined || e.day >= m.joined,
    ).length;
    const balance = k(m.due) - k(m.paid);
    return {
      ...m,
      count,
      balance,
      rate: count ? Math.round((100 * m.attended.length) / count) : null,
      state: !m.due
        ? "Unbilled"
        : !balance
          ? "Paid"
          : m.paid
            ? "Partial"
            : "Unpaid",
    };
  });
  const member = rows.find((m) => m.id === id);
  const list = rows.filter(
    (m) =>
      (m.name + " " + (m.number || ""))
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (!standing || m.status === standing) &&
      (!paid || m.state === paid) &&
      (!attendance ||
        (attendance === "None"
          ? m.rate === null
          : m.rate !== null &&
            (attendance === "High" ? m.rate >= 75 : m.rate < 75))),
  );
  const field =
    "rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900";
  const label =
    "rounded-xl bg-emerald-900 px-4 py-3 text-sm font-semibold text-white";
  const [tab, open] = useState("Overview");
  return (
    <section
      id="official"
      className="mx-accountability mx-panel my-6 space-y-5"
    >
      <div className="portal-filterbar accountability-filterbar">
        {id && (
          <Link
            className="mr-auto font-semibold underline"
            href="/dashboard/accountability"
          >
            All members
          </Link>
        )}
        <select
          className={field}
          aria-label="Year"
          value={year}
          onChange={(e) => {
            show(null);
            choose(e.target.value);
          }}
        >
          <option value="">All years</option>
          {Array.from(
            { length: Number(today().slice(0, 4)) - 1899 },
            (_, i) => (
              <option key={i}>{Number(today().slice(0, 4)) - i}</option>
            ),
          )}
        </select>
        {!id && (
          <>
            <input
              className={field + " portal-search-input"}
              type="search"
              aria-label="Find member"
              placeholder="Name or number"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select
              className={field}
              aria-label="Membership status"
              value={standing}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">All active members</option>
              <option>Active</option>
              <option>Dues Paid</option>
            </select>
            <select
              className={field}
              aria-label="Payment status"
              value={paid}
              onChange={(e) => payment(e.target.value)}
            >
              <option value="">All payment statuses</option>
              {["Paid", "Partial", "Unpaid", "Unbilled"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              className={field}
              aria-label="Attendance"
              value={attendance}
              onChange={(e) => attend(e.target.value)}
            >
              <option value="">All attendance</option>
              <option value="High">75% or more</option>
              <option value="Low">Below 75%</option>
              <option value="None">No events</option>
            </select>
            <button className="mx-control" type="button" onClick={()=>{search("");set("");payment("");attend("");}}>Clear filters</button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading official records…</p>}
      {data && !id && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Matching members", list.length],
              [
                "Ledger payments",
                money(list.reduce((s, m) => s + k(m.paid), 0)),
              ],
              ["Outstanding", money(list.reduce((s, m) => s + m.balance, 0))],
            ].map(([a, b]) => (
              <article key={a} className="rounded-2xl bg-slate-50 p-4">
                {a}
                <strong className="block text-xl">{b}</strong>
              </article>
            ))}
          </div>
          {!list.length&&<p role="status" className="mx-note">No members match these filters.</p>}
          <div className="mx-table overflow-x-auto" tabIndex={0} role="region" aria-label="Member accountability table">
            <table className="w-full text-left text-sm whitespace-nowrap"><caption className="sr-only">Official member accountability records for the selected year and filters</caption>
              <thead>
                <tr>
                  {[
                    "Member",
                    "Expected",
                    "Paid",
                    "Outstanding",
                    "Status",
                    "Attendance",
                    "Projects",
                  ].map((h) => (
                    <th scope="col" className="p-3" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="border-t border-slate-200">
                    <td className="p-3">
                      <Link
                        className="font-semibold underline"
                        href={"/members/" + m.id}
                      >
                        {m.name}
                      </Link>
                      <small className="block">
                        {m.number} · {m.status}
                      </small>
                    </td>
                    {[
                      money(k(m.due)),
                      money(k(m.paid)),
                      money(m.balance),
                      m.state,
                      m.rate === null ? "—" : m.rate + "%",
                      m.projects +
                        m.records.filter((r) => r.category === "Project")
                          .length,
                    ].map((v, i) => (
                      <td key={i} className="p-3">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {data && id && !member && <p role="status">No official record is available for this member.</p>}
      {member && (
        <>
          <div className="eyebrow">Official membership record</div>
          <h2 className="text-xl font-bold">
            {member.number || "Member"} · {member.status}
          </h2>
          <nav aria-label="Official member record sections" className="flex flex-wrap gap-2">
            {[
              "Overview",
              "Financial history",
              "Participation",
              "Leadership",
              "Achievements",
            ].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                className={tab === t ? label : field}
                onClick={() => open(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          {tab === "Overview" && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["Contributions", money(k(member.paid) + k(member.archive))],
                ["Outstanding", money(member.balance)],
                ["Attendance", member.rate === null ? "—" : member.rate + "%"],
                ["Events attended", member.attended.length],
                [
                  "Project records",
                  member.projects +
                    member.records.filter((r) => r.category === "Project")
                      .length,
                ],
                ["Current office", member.office || "No office"],
              ].map(([a, b]) => (
                <article className="rounded-xl bg-slate-50 p-4" key={a}>
                  {a}
                  <strong className="block text-xl">{b}</strong>
                </article>
              ))}
            </div>
          )}
          {tab === "Financial history" && (
            <>
              <p>
                Charges {money(k(member.due))} · Ledger payments{" "}
                {money(k(member.paid))} · Other paid archive entries{" "}
                {money(k(member.archive))}
              </p>
              <p>
                Contributions include payments and historical receipts. Archive
                entries imported as ledger payments count once. Archive receipts
                do not reduce current balances until reconciled.
              </p>
              <Link
                className="inline-block underline"
                href={"/dashboard/finance/members?member=" + member.id}
              >
                Open detailed statement →
              </Link>
            </>
          )}
          {tab === "Participation" && (
            <>
              <p>
                {member.attended.length} of {member.count} past events with a
                recorded check-in.
              </p>
              {data?.events
                .filter((e) => member.attended.includes(e.id))
                .map((e) => (
                  <p key={e.id}>
                    {e.day} · {e.title}
                  </p>
                ))}
              <a href="#member-progress" className="underline">
                All activity milestones
              </a>
            </>
          )}
          {tab === "Leadership" && (
            <div className="rounded-xl border border-emerald-800/20 p-4">
              <p>
                Current office ·{" "}
                <strong>{member.office || "No active appointment"}</strong>
              </p>
              <p className="mt-2 text-sm">
                Leadership history records service. Only a formal appointment
                changes the current office and permissions.
              </p>
              {data?.admin && (
                <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold underline">
                  <Link href="/admin/roles">Appoint officers</Link>
                  <Link href="/dashboard/finance/manage">
                    Assign Financial Secretary
                  </Link>
                </div>
              )}
            </div>
          )}
          {["Leadership", "Achievements", "Participation"].includes(tab) && (
            <>
              {member.records
                .filter((r) =>
                  tab === "Leadership"
                    ? ["Leadership", "Committee"].includes(r.category)
                    : tab === "Participation"
                      ? r.category === "Project"
                      : ["Award", "Recognition"].includes(r.category),
                )
                .map((r, i) => (
                  <p key={i}>
                    {r.day} · {r.category} · {r.title}
                  </p>
                ))}
              <p className="text-sm">
                Only officer-recorded entries appear here.
              </p>
            </>
          )}
          {data?.admin && (
            <details>
              <summary>Record service or recognition</summary>
              <p className="mt-2 text-sm">
                This adds a history entry only. It does not grant officer
                access.
              </p>
              <form
                className="mt-4 flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    f = new FormData(form);
                  const { error } = await createClient().rpc(
                    "record_distinction",
                    {
                      person: id,
                      category_name: f.get("category"),
                      heading: f.get("title"),
                      record_day: f.get("day"),
                    },
                  );
                  if (error)
                    return say(
                      "Could not save. Check for a duplicate and verify administrator access.",
                    );
                  form.reset();
                  reload((r) => r + 1);
                }}
              >
                <select className={field} name="category">
                  {[
                    "Leadership",
                    "Committee",
                    "Project",
                    "Award",
                    "Recognition",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <input
                  className={field}
                  placeholder="Title visible to all members"
                  required
                  maxLength={140}
                  name="title"
                />
                <input
                  className={field}
                  type="date"
                  required
                  name="day"
                  defaultValue={today()}
                />
                <button className={label}>Record</button>
              </form>
            </details>
          )}
        </>
      )}
      <p className="text-sm text-slate-600">
        Ledger figures use billing year. Attendance counts check-ins against
        past, non-cancelled club events since joining. A missing check-in does
        not establish absence.
      </p>
    </section>
  );
}
