import { Receipt } from "lucide-react";
import type { ReactNode } from "react";

export type HistoricalReceipt = {
  id: string;
  title: string;
  amount: number;
  status: string;
  date: string | null;
  receipt_ref: string | null;
};

const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const columns = ["Contribution", "Date", "Receipt", "Amount", "Status"] as const;

export default function HistoricalReceipts({ entries }: { entries: HistoricalReceipt[] }) {
  return (
    <section id="financial-ledger" tabIndex={-1} aria-labelledby="historical-receipts-title" className="panel profile-receipts lg:col-span-2">
      <header className="profile-receipts-heading">
        <span className="profile-receipts-icon" aria-hidden="true"><Receipt size={25} /></span>
        <div>
          <h2 className="serif" id="historical-receipts-title">Historical contribution receipts</h2>
          <p>Archived payments, separate from your current ledger balance. Receipt references are private.</p>
        </div>
      </header>
      {entries.length ? (
        <table role="table" aria-label="Archived contribution receipts" className="profile-receipts-table">
          <thead role="rowgroup"><tr role="row">
            {columns.map(column => <th key={column} scope="col" role="columnheader">{column}</th>)}
          </tr></thead>
          <tbody role="rowgroup">
            {entries.map(entry => (
              <tr key={entry.id} role="row">
                <ReceiptCell label="Contribution">{entry.title}</ReceiptCell>
                <ReceiptCell label="Date">{entry.date ? <time dateTime={entry.date}>{entry.date}</time> : "—"}</ReceiptCell>
                <ReceiptCell label="Receipt">{entry.receipt_ref || "—"}</ReceiptCell>
                <ReceiptCell label="Amount">{money.format(Number(entry.amount))}</ReceiptCell>
                <ReceiptCell label="Status"><span className="profile-receipt-status">{entry.status}</span></ReceiptCell>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="profile-receipts-empty">No historical contribution receipts are available.</p>}
    </section>
  );
}

function ReceiptCell({ label, children }: { label: typeof columns[number]; children: ReactNode }) {
  return (
    <td role="cell">
      <span className="profile-receipt-mobile-label" aria-hidden="true">{label}</span>
      <span className="profile-receipt-value">{children}</span>
    </td>
  );
}
