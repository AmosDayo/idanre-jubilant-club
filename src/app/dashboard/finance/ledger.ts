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
  me: string;
  secretary: string | null;
  admin: boolean;
  verified: boolean;
  closed: string | null;
  people: { id: string; name: string; status?: string }[];
  events: Entry[];
};
export const money = (k: number) =>
  "₦" + (k / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
export const today = () =>
  new Date(Date.now() + 3600000).toISOString().slice(0, 10);
export const value = (e: Entry) => Math.round(e.amount * 100);
export const sign: Record<string, number> = {
  Income: 1,
  Payment: 1,
  Interest: 1,
  Expense: -1,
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
    if (!e.member || !e.period) continue;
    const key = e.member + e.period;
    const row = bills.get(key) ?? {
      id: e.member,
      name: names.get(e.member) ?? e.person!,
      month: e.period.slice(0, 7),
      due: 0,
      paid: 0,
    };
    row[e.kind === "Payment" ? "paid" : "due"] += value(e);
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
