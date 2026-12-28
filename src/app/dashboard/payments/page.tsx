import MemberProgressManager from "@/components/MemberProgressManager";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ClipboardList, ShieldCheck, UserRound, Wallet, ReceiptText } from "lucide-react";
import RoleNavigation from "@/components/RoleNavigation";
import PaymentSubmissions from "@/components/PaymentSubmissions";
import { createClient } from "@/lib/supabase/server";
import "@/app/dashboard/finance/finance-premium.css";
import "./contribution-intake.css";

export default async function Page({ searchParams }: { searchParams: Promise<{ member?: string; view?: string }> }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await db.from("profiles").select("role,membership_status").eq("id", user.id).single();
  if (!p) redirect("/dashboard");
  if (p.role === "admin") {
    const a = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (a.data?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (!["Active", "Dues Paid"].includes(p.membership_status)) redirect("/dashboard");

  const { member: target, view } = await searchParams;
  if (view === "manual") redirect("/dashboard/payments#submit-payment");
  const intake = p.role === "admin" && (view === "contributions" || !!target);
  const selected = p.role === "admin" && target && /^[0-9a-f-]{36}$/i.test(target) ? target : undefined;
  const { data: members, error: membersError } = intake
    ? await db.from("member_directory").select("id,full_name").order("full_name")
    : { data: [], error: null };
  const { data: beneficiaries } = !intake
    ? await db.from("member_directory").select("id,full_name").order("full_name")
    : { data: [] };
  const chosen = members?.find(m => m.id === selected);

  return <>
    <RoleNavigation role={p.role} userId={user.id} />
    <main className="mx-auto max-w-6xl p-5 pb-24">
      {!intake && <PaymentSubmissions beneficiaries={beneficiaries || []} id={user.id} member={["Active", "Dues Paid"].includes(p.membership_status) && (p.role === "member" || p.role === "admin")} />}
      {intake && <section className="finance-premium contribution-intake">
        <Link href="/dashboard/payments" className="contribution-back"><ArrowLeft size={16} aria-hidden="true" /> Payment review</Link>
        <header className="finance-banner contribution-hero">
          <div>
            <span className="finance-kicker">FINANCE OPERATIONS · MEMBER ACCOUNTS</span>
            <h1>Contribution intake</h1>
            <p>Record dues, levies and giving for independent financial review.</p>
          </div>
          <span className="contribution-emblem"><Wallet size={32} aria-hidden="true" /></span>
        </header>
        <div className="contribution-layout">
          <div className="contribution-main">
            <section className="contribution-panel" aria-labelledby="contribution-member-heading">
              <div className="contribution-heading">
                <span className="contribution-icon"><UserRound size={22} aria-hidden="true" /></span>
                <div><span className="contribution-eyebrow">STEP 01 · MEMBER</span><h2 id="contribution-member-heading">Select a member</h2><p>Choose the account this contribution belongs to.</p></div>
              </div>
              {membersError ? <p role="alert" className="contribution-notice">Member directory unavailable. Reload this page before recording an entry.</p> :
                <form method="get" className="contribution-member-form">
                  <input type="hidden" name="view" value="contributions" />
                  <label>Member name<select name="member" className="field" defaultValue={chosen?.id || ""} required><option value="">Choose member</option>{members?.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></label>
                  <button type="submit" className="contribution-submit" disabled={!members?.length}>{chosen ? "Open member" : "Continue"} <ArrowRight size={16} aria-hidden="true" /></button>
                </form>}
              {!membersError && !members?.length && <p className="contribution-notice">No members are currently available.</p>}
              {target && !chosen && !membersError && <p role="status" className="contribution-notice">The requested member is not available. Choose a member from the directory.</p>}
            </section>
            {chosen && !membersError ? <>
              <div className="contribution-selected"><UserRound size={20} aria-hidden="true" /><div><span>SELECTED MEMBER</span><strong>{chosen.full_name}</strong></div></div>
              <MemberProgressManager key={chosen.id} memberId={chosen.id} initialEntries={[]} financialOnly />
            </> : <section className="contribution-empty"><span className="contribution-icon"><ClipboardList size={28} aria-hidden="true" /></span><h2>Ready to record a contribution?</h2><p>Select a member above to unlock the entry form and view their contribution history.</p></section>}
          </div>
          <aside className="contribution-aside">
            <section className="contribution-panel contribution-guide">
              <span className="contribution-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
              <h2>Review workflow</h2>
              <p>Every entry follows the existing financial control process.</p>
              <ol>
                <li><span>01</span><div><strong>Select member</strong><p>Confirm the correct member account.</p></div></li>
                <li><span>02</span><div><strong>Record details</strong><p>Choose the type, amount, date and unique reference.</p></div></li>
                <li><span>03</span><div><strong>Independent review</strong><p>The Financial Secretary reviews before posting to the ledger.</p></div></li>
              </ol>
              <div className="contribution-notice"><ShieldCheck size={18} aria-hidden="true" /><span>Balances update only after posting.</span></div>
            </section>
            <section className="contribution-panel contribution-guide">
              <span className="contribution-icon"><ReceiptText size={22} aria-hidden="true" /></span>
              <h2>Entry types</h2>
              <dl><dt>Dues</dt><dd>Membership obligations.</dd><dt>Levy</dt><dd>Event or special charges.</dd><dt>Giving</dt><dd>Voluntary contributions; does not reduce dues.</dd></dl>
            </section>
          </aside>
        </div>
      </section>}
    </main>
  </>;
}
