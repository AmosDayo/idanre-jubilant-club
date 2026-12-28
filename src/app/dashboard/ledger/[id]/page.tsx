import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ledger, money, value } from "../../finance/ledger";
import Print from "./Print";
export default async function Receipt({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const db = await createClient(),
    { id } = await params;
  const { data } = await db.rpc("finance_read_personal");
  if (!data || data.mode!=="personal" || !Array.isArray(data.events) || !Array.isArray(data.people)) notFound();
  const e = ledger(data).live.find(
    (x) => x.seq === Number(id) && x.kind === "Payment" && x.member === data.me,
  );
  if (!e) notFound();
  return (
    <main className="mx-auto my-12 max-w-lg rounded-2xl border border-slate-200 bg-white p-8">
      <p>Idanre Jubilant Club</p>
      <h1 className="serif my-6 text-3xl">Payment receipt · IJC-{e.seq}</h1>
      <strong className="text-3xl">{money(value(e))}</strong>
      <p className="mt-5">{e.person}</p>
      <p>
        {e.day} · Billing month {e.period?.slice(0, 7)}
      </p>
      <p>{e.note}</p>
      <p>Recorded by {e.author}</p>
      <div className="receipt-hide mt-8 flex items-center gap-5">
        <Link href="/dashboard/ledger">← Statement</Link>
        <Link href={"/dashboard/ledger/verify?receipt=IJC-"+e.seq}>Verify receipt</Link>
        <Print />
      </div>
    </main>
  );
}
