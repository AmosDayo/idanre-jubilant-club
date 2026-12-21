import Link from "next/link";
import { SiteText } from "@/components/SiteLanguage";
import { ledger, money, position, today, value, verifiedSnapshot } from "../ledger";

export default function Reconciliation({
  snapshot, pending, period, canPost,
}: { snapshot: unknown; pending: number | null; period?: string; canPost: boolean }) {
  const current = today().slice(0, 7);
  const month = typeof period === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(period) && period <= current ? period : current;

  let data;
  try {
    data = verifiedSnapshot(snapshot, "official");
  } catch {
    return <p role="status" className="panel mt-5 p-4"><SiteText>Official balances are temporarily unavailable.</SiteText></p>;
  }
  const summary = position(data, month.slice(0, 4), month.slice(5));
  const bills = ledger({ ...data, events: data.events.filter(entry => entry.day <= summary.cutoff || entry.kind === "Reverse") }).bills;
  const overdue = bills.filter(bill => bill.month.slice(0, 7) < month && bill.due > bill.paid);
  const figures = [
    ["Ledger cash balance", money(summary.cashBalance)],
    ["Last recorded bank balance", summary.bank ? money(value(summary.bank)) : "Unavailable"],
    ["Difference on bank record date", summary.difference === null ? "Unavailable" : money(summary.difference)],
    ["Overdue dues and levies", money(overdue.reduce((amount, bill) => amount + bill.due - bill.paid, 0))],
  ];

  return (
    <section className="panel mt-5 space-y-4 p-4 sm:p-6" aria-labelledby="reconciliation-title">
      <h2 id="reconciliation-title" className="serif text-2xl"><SiteText>Finance reconciliation</SiteText></h2>
      <form className="flex flex-wrap items-end gap-3">
        <label className="min-w-0">
          <SiteText>Statement month</SiteText>
          <input className="field mt-1 min-h-11" name="period" type="month" defaultValue={month} max={current} required />
        </label>
        <button className="btn btn-outline min-h-11"><SiteText>View month</SiteText></button>
      </form>
      <p className="text-sm"><SiteText>Ledger balances through</SiteText> <time dateTime={summary.cutoff}>{summary.cutoff}</time>. {summary.bank && <><SiteText>Last bank record</SiteText> <time dateTime={summary.bank.day}>{summary.bank.day}</time>.</>}</p>
      <dl className="finance-stat-grid">
        {figures.map(([label, amount]) => <div key={label} className="min-w-0 rounded-xl border border-slate-200 p-3"><dt><SiteText>{label}</SiteText></dt><dd className="break-words font-semibold">{amount === "Unavailable" ? <SiteText>Unavailable</SiteText> : amount}</dd></div>)}
      </dl>
      <div className="flex flex-wrap gap-2">
        {pending !== null && <Link href="/dashboard/payments#payment-register" className="btn btn-outline min-h-11"><SiteText>Payments awaiting verification</SiteText> ({pending})</Link>}
        <Link href="/dashboard/finance/outstanding" className="btn btn-outline min-h-11"><SiteText>Outstanding balances</SiteText></Link>
        {canPost && <Link href="/dashboard/finance/manage#ledger-entry" className="btn btn-outline min-h-11"><SiteText>Ledger operations</SiteText></Link>}
      </div>
    </section>
  );
}
