"use client";

import { SiteText } from "@/components/SiteLanguage";
import { download, value, type Entry } from "../finance/ledger";

type Bill = { month: string; due: number; paid: number };

export default function StatementDownload({ bills, payments }: { bills: Bill[]; payments: Entry[] }) {
  function save() {
    download([
      ["Record", "Billing month", "Payment date", "Receipt", "Charged (NGN)", "Paid (NGN)", "Balance (NGN)"],
      ...bills.map(bill => ["Billing summary", bill.month.slice(0, 7), "", "", bill.due / 100, bill.paid / 100, (bill.due - bill.paid) / 100]),
      ...payments.map(payment => ["Posted receipt", payment.period?.slice(0, 7) ?? "", payment.day, "IJC-" + payment.seq, "", value(payment) / 100, ""]),
    ], "My-statement");
  }

  return <button type="button" className="btn btn-outline min-h-11" onClick={save}><SiteText>Download statement</SiteText></button>;
}
