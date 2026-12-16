import { Wallet as PageIcon } from "lucide-react";
import { ledger, money as ngn, value } from "../finance/ledger";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleDollarSign } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MemberNavigation from "@/components/MemberNavigation";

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
    .select("role,full_name")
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

  const { data } = await supabase.rpc("finance_read");
  const model = data ? ledger(data) : null;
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
        className="min-h-screen bg-[#f7f7f2]"
      >
        <div className="mx-auto max-w-7xl px-5 py-9">
          <div className="portal-hero">
            <PageIcon size={25} />
            <div className="eyebrow">Member finances</div>
            <h1
              id="ledger-title"
              tabIndex={-1}
              className="serif mt-2 text-4xl text-[#102b3f]"
            >
              My finances
            </h1>
          </div>
          <p className="mt-2 text-slate-500">
            Current charges and payments come from Club finances.{" "}
            <Link className="underline" href="/dashboard/office/disputes">
              Dispute an entry
            </Link>
          </p>
          {model && <Link href="/dashboard/payments" className="btn btn-primary mt-4">Submit & track a payment</Link>}
          {model&&<section className="mt-5 grid gap-3 sm:grid-cols-3">{[["Total charged",bills.reduce((s,b)=>s+b.due,0)],["Total paid",bills.reduce((s,b)=>s+b.paid,0)],["Outstanding balance",bills.reduce((s,b)=>s+b.due-b.paid,0)]].map(([label,n])=><article key={label} className="panel p-5"><p className="text-sm">{label}</p><strong className="serif text-3xl block mt-2">{ngn(Number(n))}</strong></article>)}</section>}
          {model ? (
            <>
              <div className="my-5 grid gap-3 sm:grid-cols-2">
                {bills.map((b) => (
                  <article key={b.month} className="panel p-5">
                    <h2 className="font-semibold">{b.month}</h2>
                    <p>
                      Billed {ngn(b.due)} · Paid {ngn(b.paid)} · Due{" "}
                      {ngn(b.due - b.paid)}
                    </p>
                  </article>
                ))}
              </div>
              {!bills.length && <p>No charges in the shared ledger yet.</p>}
              {payments.map((e) => (
                <Link
                  key={e.seq}
                  className="my-2 block rounded-xl bg-[#102b3f] p-4 text-white"
                  href={"/dashboard/ledger/" + e.seq}
                >
                  Receipt IJC-{e.seq} · {e.day} · {ngn(value(e))} →
                </Link>
              ))}
            </>
          ) : (
            <p>Shared statement unavailable. Active membership required.</p>
          )}
          <h2 className="mt-10 text-xl font-semibold">
            Historical contributions
          </h2>
          <p>
            Historical records only. Do not add these totals to the current
            ledger. Reconciled payments may also appear above.
          </p>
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
            <div className="overflow-x-auto">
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
                      <td className="px-6 py-4 font-medium">{entry.title}</td>
                      <td className="px-4 py-4 text-slate-500">
                        {entry.date || "—"}
                      </td>
                      <td className="px-4 py-4 text-slate-500">
                        {entry.receipt_ref || "—"}
                      </td>
                      <td className="px-4 py-4">
                        {money(Number(entry.amount))}
                      </td>
                      <td className="px-6 py-4">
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
