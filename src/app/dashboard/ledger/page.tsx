import { Wallet as PageIcon } from "lucide-react";
import { ledger, money as ngn, value } from "../finance/ledger";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleDollarSign } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import PaymentSubmissions from "@/components/PaymentSubmissions";
import StatementDownload from "./StatementDownload";
import { SiteText } from "@/components/SiteLanguage";
import MemberNavigation from "@/components/MemberNavigation";
import "../finance/finance-premium.css";

type Contribution = {
  id: string;
  title: string;
  amount: number;
  status: string;
  date: string | null;
  receipt_ref: string | null;
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amount || 0);

export default async function MemberLedgerPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,full_name,membership_status")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Unable to load member ledger access.", profileError);
    throw new Error("Unable to load the financial ledger.");
  }
  if (profile.role === "admin") redirect("/admin");

  const { data: contributions, error: contributionsError } = await supabase
    .from("contributions")
    .select("id,title,amount,status,date,receipt_ref")
    .eq("user_id", user.id)
    .order("date", { ascending: false });
  if (contributionsError) {
    console.error("Unable to load member contributions.", contributionsError);
    throw new Error("Unable to load the financial ledger.");
  }

  const { data } = await supabase.rpc("finance_read_personal");
  const model = data?.mode === "personal" ? ledger(data) : null;
  const maySubmit = ["Active", "Dues Paid"].includes(profile.membership_status);
  const bills = model?.bills.filter((b) => b.id === user.id) || [];
  const payments =
    model?.live.filter((e) => e.member === user.id && e.kind === "Payment") ||
    [];
  const entries = (contributions || []) as Contribution[];
  const paidTotal = entries
    .filter((entry) => entry.status === "Paid")
    .reduce((total, entry) => total + Number(entry.amount), 0);
  const pendingTotal = entries
    .filter((entry) => entry.status === "Pending")
    .reduce((total, entry) => total + Number(entry.amount), 0);

  return (
    <>
      <a className="skip-link" href="#ledger-title">
        Skip to financial ledger
      </a>
      
      <MemberNavigation userId={user.id} />
      <main
        id="main-content"
        tabIndex={-1}
        className="finance-premium min-h-screen bg-[#f7f7f2]"
      >
        <div className="mx-auto max-w-7xl px-5 py-9">
          <div className="finance-banner">
            <PageIcon size={25} />
            <div className="eyebrow">Member finances</div>
            <h1
              id="ledger-title"
              tabIndex={-1}
              className="serif mt-2 text-4xl"
            >
              My finances
            </h1>
          </div>
          <p className="mt-2 text-slate-500">
            Check your balance, submit payments, and track verification.
          </p>
          <nav aria-label="My finances shortcuts" className="my-4 flex flex-wrap gap-2">
            {maySubmit && <>
              <a href="#submit-payment" className="btn btn-primary">Submit payment</a>
              <a href="#payment-status" className="btn btn-outline">Track a payment</a>
            </>}
            {model && bills.length > 0 && <StatementDownload bills={bills} payments={payments} />}
            {model&&<Link href="/dashboard/ledger/verify" className="btn btn-outline">Verify receipt</Link>}
            <a href="#historical-contributions" className="btn btn-outline">Historical contributions</a>
          </nav>
          {model && (
            <section className="finance-stat-grid" aria-label="Current balance">
              {[
                ["Outstanding", bills.reduce((sum, bill) => sum + Math.max(0, bill.due - bill.paid), 0)],
                ["Total billed", bills.reduce((sum, bill) => sum + bill.due, 0)],
                ["Total paid", bills.reduce((sum, bill) => sum + bill.paid, 0)],
              ].map(([label, amount]) => (
                <article key={label}><span>{label}</span><strong>{ngn(Number(amount))}</strong></article>
              ))}
            </section>
          )}
          {model ? (
            <>
              <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="serif text-2xl">Current charges and receipts</h2>
                <Link className="underline" href="/dashboard/office/disputes">Dispute an entry</Link>
              </div>
              <div className="my-4 grid gap-3 sm:grid-cols-2">
                {bills.map((b) => (
                  <article key={b.month} className="panel p-5">
                    <h3 className="font-semibold">{b.month}</h3>
                    <p>
                      Billed {ngn(b.due)} · Paid {ngn(b.paid)} · Due{" "}
                      {ngn(b.due - b.paid)}
                    </p>
                  </article>
                ))}
              </div>
              {!bills.length && <p>No charges in the shared ledger yet.</p>}
              {payments.length > 0 && <section className="mt-6" aria-labelledby="member-receipts">
                <h3 id="member-receipts" className="serif text-xl"><SiteText>Payment receipts</SiteText></h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[...payments].sort((a, b) => b.day.localeCompare(a.day) || b.seq - a.seq).map(e => (
                    <li key={e.seq} className="min-w-0">
                      <Link className="panel flex h-full flex-col gap-1 p-4 hover:underline" href={"/dashboard/ledger/" + e.seq}>
                        <strong>IJC-{e.seq} · {ngn(value(e))}</strong>
                        <span className="text-sm"><SiteText>Paid on</SiteText> <time dateTime={e.day}>{e.day}</time></span>
                        <span className="text-sm">{e.period ? <><SiteText>Billing month</SiteText> {e.period.slice(0, 7)}</> : <SiteText>Billing month unavailable</SiteText>}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="#payment-status-title" className="mt-3 inline-block underline"><SiteText>Review submitted payments and their verification</SiteText></Link>
              </section>}
            </>
          ) : (
            <p>Shared statement unavailable. Active membership required.</p>
          )}
          {maySubmit && (
            <section className="my-8" aria-labelledby="payment-status-title">
              <h2 id="payment-status-title" className="serif mb-3 text-2xl">Payments and verification</h2>
              <PaymentSubmissions id={user.id} member personal />
            </section>
          )}
          <h2 id="historical-contributions" className="mt-10 scroll-mt-24 text-xl font-semibold">
            Historical contributions
          </h2>
          <p>These archive totals are separate from your current balance. Reconciled payments may appear in both sections.</p>
          <section
            aria-label="Contribution totals"
            className="mt-7 grid gap-4 sm:grid-cols-2"
          >
            <div className="panel p-5">
              <div className="flex items-center justify-between text-sm text-slate-500">
                <span>Archive paid</span>
                <CircleDollarSign className="text-emerald-700" size={20} />
              </div>
              <p className="serif mt-3 text-3xl text-[#102b3f]">
                {money(paidTotal)}
              </p>
            </div>
            <div className="panel p-5">
              <div className="flex items-center justify-between text-sm text-slate-500">
                <span>Archive pending</span>
                <CircleDollarSign className="text-amber-600" size={20} />
              </div>
              <p className="serif mt-3 text-3xl text-[#102b3f]">
                {money(pendingTotal)}
              </p>
            </div>
          </section>
          <section className="panel mt-6 overflow-hidden">
            <div className="border-b border-slate-100 p-6">
              <h2 className="serif text-2xl text-[#102b3f]">
                {profile.full_name || "Your"} contributions
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Contact a club administrator if a payment record needs
                correction.
              </p>
            </div>
            <div className="portal-table-shell overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Your club contribution payments and their status
                </caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-700">
                  <tr>
                    <th scope="col" className="px-6 py-4">
                      Contribution
                    </th>
                    <th scope="col" className="px-4 py-4">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-4">
                      Receipt reference
                    </th>
                    <th scope="col" className="px-4 py-4">
                      Amount
                    </th>
                    <th scope="col" className="px-6 py-4">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-slate-100">
                      <td data-label="Contribution" className="px-6 py-4 font-medium">{entry.title}</td>
                      <td data-label="Date" className="px-4 py-4 text-slate-500">
                        {entry.date || "—"}
                      </td>
                      <td data-label="Receipt reference" className="px-4 py-4 text-slate-500">
                        {entry.receipt_ref || "—"}
                      </td>
                      <td data-label="Amount" className="px-4 py-4">
                        {money(Number(entry.amount))}
                      </td>
                      <td data-label="Status" className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${entry.status === "Paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                        >
                          {entry.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {entries.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-12 text-center text-slate-500"
                      >
                        No contributions have been recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
