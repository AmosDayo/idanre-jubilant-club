export type Entry = {
  seq: number;
  kind: string;
  day: string;
  created_at: string;
  author: string;
  member: string | null;
  person: string | null;
  amount: number;
  note: string;
  period: string | null;
  target: number | null;
  rate: number | null;
  maturity: string | null;
};
export type Snapshot = {
  mode?: "official" | "test" | "personal";
  has_test_records?: boolean;
  me: string;
  secretary: string | null;
  admin: boolean;
  verified: boolean;
  closed: string | null;
  people: { id: string; name: string; status?: string }[];
  events: Entry[];
};
export type ReportingMode = "official" | "test";
export function verifiedSnapshot(raw: unknown, mode: ReportingMode): Snapshot {
  if (!raw || typeof raw !== "object") throw Error("Financial snapshot unavailable.");
  const data = raw as Snapshot;
  if (data.mode !== mode || !Array.isArray(data.events) || !Array.isArray(data.people)) throw Error("Financial dataset could not be verified.");
  return data;
}
export function hasTestFinancialRecords(data: Snapshot): boolean {
  return data.mode==="test"?data.events.some(e=>!["Assign","Close"].includes(e.kind)):data.mode==="official"&&data.has_test_records===true;
}
export function showReportingMode(data: Snapshot): boolean {
  return data.admin&&data.verified&&hasTestFinancialRecords(data);
}
export const money = (k: number) =>
  "₦" + (k / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const today = () =>
  new Date(Date.now() + 3600000).toISOString().slice(0, 10);
export const value = (e: Entry) => Math.round(e.amount * 100);
export const sign: Record<string, number> = {
  Income: 1,
  Payment: 1,
  Interest: 1,
  Expense: -1,
  Refund: -1,
};
export const cash = (e: Entry) =>
  value(e) *
    (
      { ...sign, Opening: 1, Investment: -1, Redemption: 1 } as Record<
        string,
        number
      >
    )[e.kind] || 0;
export const sum = (rows: Entry[], fn = value) =>
  rows.reduce((s, e) => s + fn(e), 0);
export function cashMovement(rows: Entry[]) {
  const inflows = rows.reduce((n,e)=>n+Math.max(0,cash(e)),0);
  const outflows = rows.reduce((n,e)=>n+Math.max(0,-cash(e)),0);
  return {inflows,outflows,net:inflows-outflows};
}
export function ledger(data: Snapshot) {
  const reversed = new Set(
    data.events.filter((e) => e.kind === "Reverse").map((e) => e.target),
  );
  const live = data.events.filter(
    (e) =>
      !reversed.has(e.seq) && !["Reverse", "Assign", "Close"].includes(e.kind),
  );
  const names = new Map(data.people.map((p) => [p.id, p.name]));
  const bills = new Map<
    string,
    { id: string; name: string; month: string; due: number; paid: number }
  >();
  for (const e of live) {
    if (!e.member || !e.period || !["Dues","Levy","Payment","Refund"].includes(e.kind)) continue;
    const key = e.member + e.period;
    const row = bills.get(key) ?? {
      id: e.member,
      name: names.get(e.member) ?? e.person!,
      month: e.period.slice(0, 7),
      due: 0,
      paid: 0,
    };
    if(e.kind==="Refund") row.paid-=value(e);
    else row[e.kind === "Payment" ? "paid" : "due"] += value(e);
    bills.set(key, row);
  }
  const loans = live
    .filter((e) => e.kind === "Investment")
    .map((e) => {
      const linked = live.filter((x) => x.target === e.seq);
      const balance =
        value(e) - sum(linked.filter((x) => x.kind === "Redemption"));
      const days = (Date.parse(e.maturity!) - Date.parse(e.day)) / 86400000;
      return {
        ...e,
        balance,
        received: sum(linked.filter((x) => x.kind === "Interest")),
        projected: value(e) + Math.round((value(e) * e.rate! * days) / 36500),
      };
    });
  const years: Record<string, number> = {};
  for (const b of bills.values()) {
    const y = b.month.slice(0, 4);
    years[y] = (years[y] || 0) + b.due - b.paid;
  }
  return { live, loans, bills: [...bills.values()], years, reversed };
}

export function download(rows: (string | number)[][], name: string) {
  const csv = rows
    .map((row) =>
      row
        .map((v) =>
          typeof v === "number"
            ? v
            : '"' +
              (/^[\s]*[=+@-]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "Idanre-" + name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function parseCSV(raw: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  const s = raw.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      if (quoted && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(cell.trim());
      cell = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  const header = rows.shift();
  if (
    quoted ||
    header?.join(",") !==
      "kind,day,note,amount,member,period,rate,maturity,target" ||
    !rows.length ||
    rows.length > 500
  )
    throw Error("Use the template with 1–500 data rows.");
  return rows.map((r, i) => {
    if (
      r.length !== header.length ||
      ![
        "Opening",
        "Dues",
        "Levy",
        "Payment",
        "Income",
        "Expense",
        "Investment",
        "Interest",
        "Redemption",
      ].includes(r[0]) ||
      !/^\d{4}-\d\d-\d\d$/.test(r[1])
    )
      throw Error("Check CSV row " + (i + 2));
    return Object.fromEntries(header.map((key, j) => [key, r[j]]));
  });
}

// Use the corrected ledger, including reversals, for historical comparisons.
export function position(
  data: Snapshot,
  year: string,
  month: string,
  asOf = today(),
) {
  const prefix = year + (month ? "-" + month : "");
  const end = month
    ? new Date(Date.UTC(+year, +month, 0)).toISOString().slice(0, 10)
    : year + "-12-31";
  const cutoff = end < asOf ? end : asOf;
  const prior = String(+year - 1);
  const priorEnd = prior + cutoff.slice(4);
  const lastDay = new Date(Date.UTC(+prior, +cutoff.slice(5, 7), 0))
    .toISOString()
    .slice(0, 10);
  const comparable = priorEnd > lastDay ? lastDay : priorEnd;
  const { live, loans, bills, years } = ledger({
    ...data,
    events: data.events.filter((e) => e.day <= cutoff || e.kind === "Reverse"),
  });
  const ordered = [...live].sort(
    (a, b) => b.day.localeCompare(a.day) || b.seq - a.seq,
  );
  const rows = ordered.filter((e) => e.day.startsWith(prefix));
  const totals = (list: Entry[]) => {
    const income = sum(list.filter((e) => sign[e.kind] === 1)),
      expense = sum(list.filter((e) => sign[e.kind] === -1));
    return { income, expense, net: income - expense };
  };
  const previous = totals(
    live.filter(
      (e) => e.day.startsWith(prior + prefix.slice(4)) && e.day <= comparable,
    ),
  );
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = year + "-" + String(i + 1).padStart(2, "0");
    return { key, ...totals(live.filter((e) => e.day.startsWith(key))) };
  }).filter((m) => m.key <= cutoff.slice(0, 7));
  const cashBalance = sum(live, cash);
  const active = loans
    .filter((l) => l.balance > 0)
    .sort((a, b) => a.maturity!.localeCompare(b.maturity!));
  const invested = active.reduce((a, b) => a + b.balance, 0);
  const age = [0, 0, 0],
    base = +cutoff.slice(0, 4) * 12 + Number(cutoff.slice(5, 7));
  let due = 0,
    paid = 0;
  for (const b of bills) {
    const diff =
      base - Number(b.month.slice(0, 4)) * 12 - Number(b.month.slice(5, 7));
    age[diff <= 0 ? 0 : diff < 3 ? 1 : 2] += b.due - b.paid;
    due += b.due;
    paid += b.paid;
  }
  const bank = ordered.find((e) => e.kind === "Reconcile");
  const difference = bank
    ? sum(
        live.filter((e) => e.day <= bank.day),
        cash,
      ) - value(bank)
    : null;
  return {
    prefix,
    cutoff,
    comparable,
    rows,
    months,
    previous,
    activity: totals(rows),
    ytd: totals(live.filter((e) => e.day.startsWith(year))),
    welfare: totals(rows.filter((e) => e.note.startsWith("[Welfare] "))),
    bank,
    difference,
    active,
    cashBalance,
    invested,
    capital: cashBalance + invested,
    due,
    paid,
    age,
    years,
    outstanding: due - paid,
  };
}
