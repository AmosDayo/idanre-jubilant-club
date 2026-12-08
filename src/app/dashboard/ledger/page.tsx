import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CircleDollarSign } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import MemberNavigation from "@/components/MemberNavigation";

type Contribution = {
  id: string;
  title: string;
  amount: number;
  status: string;
  date: string | null;
  receipt_ref: string | null;
};

const money = (amount: number) => new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0
}).format(amount || 0);

export default async function MemberLedgerPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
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

  const entries = (contributions || []) as Contribution[];
  const paidTotal = entries.filter((entry) => entry.status === "Paid").reduce((total, entry) => total + Number(entry.amount), 0);
  const pendingTotal = entries.filter((entry) => entry.status === "Pending").reduce((total, entry) => total + Number(entry.amount), 0);

  return <>
    <a className="skip-link" href="#ledger-title">Skip to financial ledger</a>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
        <Link href="/dashboard" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club</Link>
        <SignOutButton/>
      </div>
    </header>
    <MemberNavigation userId={user.id}/>
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#f7f7f2]">
    <div className="mx-auto max-w-7xl px-5 py-9">
      <Link href="/dashboard" className="mb-6 inline-flex items-center gap-2 text-sm text-[#075e4b]"><ArrowLeft size={16}/>Back to dashboard</Link>
      <div className="eyebrow">Member finances</div>
      <h1 id="ledger-title" tabIndex={-1} className="serif mt-2 text-4xl text-[#102b3f]">Financial ledger</h1>
      <p className="mt-2 text-slate-500">A private record of contributions linked to your membership.</p>
      <section aria-label="Contribution totals" className="mt-7 grid gap-4 sm:grid-cols-2">
        <div className="panel p-5"><div className="flex items-center justify-between text-sm text-slate-500"><span>Total paid</span><CircleDollarSign className="text-emerald-700" size={20}/></div><p className="serif mt-3 text-3xl text-[#102b3f]">{money(paidTotal)}</p></div>
        <div className="panel p-5"><div className="flex items-center justify-between text-sm text-slate-500"><span>Pending amount</span><CircleDollarSign className="text-amber-600" size={20}/></div><p className="serif mt-3 text-3xl text-[#102b3f]">{money(pendingTotal)}</p></div>
      </section>
      <section className="panel mt-6 overflow-hidden">
        <div className="border-b border-slate-100 p-6"><h2 className="serif text-2xl text-[#102b3f]">{profile.full_name || "Your"} contributions</h2><p className="mt-1 text-sm text-slate-500">Contact a club administrator if a payment record needs correction.</p></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <caption className="sr-only">Your club contribution payments and their status</caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-700"><tr><th scope="col" className="px-6 py-4">Contribution</th><th scope="col" className="px-4 py-4">Date</th><th scope="col" className="px-4 py-4">Receipt reference</th><th scope="col" className="px-4 py-4">Amount</th><th scope="col" className="px-6 py-4">Status</th></tr></thead>
          <tbody>{entries.map((entry) => <tr key={entry.id} className="border-t border-slate-100"><td className="px-6 py-4 font-medium">{entry.title}</td><td className="px-4 py-4 text-slate-500">{entry.date || "—"}</td><td className="px-4 py-4 text-slate-500">{entry.receipt_ref || "—"}</td><td className="px-4 py-4">{money(Number(entry.amount))}</td><td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${entry.status === "Paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{entry.status}</span></td></tr>)}
          {entries.length === 0 && <tr><td colSpan={5} className="px-6 py-12 text-center text-slate-500">No contributions have been recorded yet.</td></tr>}</tbody>
        </table></div>
      </section>
    </div>
    </main>
  </>;
}
