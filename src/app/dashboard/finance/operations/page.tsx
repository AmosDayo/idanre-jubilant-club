import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardCheck, FileBarChart2, Receipt, RotateCcw, Wallet } from "lucide-react";
import RoleNavigation from "@/components/RoleNavigation";
import { SiteText } from "@/components/SiteLanguage";
import { financeOperationsAccess } from "@/lib/finance-operations";
import { createClient } from "@/lib/supabase/server";
import "../finance-premium.css";
import Reconciliation from "./Reconciliation";

export default async function FinanceOperationsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile, error: profileError }, { data: role, error: roleError }] = await Promise.all([
    db.from("profiles").select("role,membership_status").eq("id", user.id).single(),
    db.rpc("portal_role"),
  ]);
  if (profileError || !profile || roleError) throw new Error("Unable to verify finance workspace access.");

  const admin = profile.role === "admin";
  if (admin) {
    const { data: assurance } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (!["Active", "Dues Paid"].includes(profile.membership_status)) {
    redirect("/dashboard");
  }

  const access = financeOperationsAccess(admin, typeof role === "string" ? role : "");
  if (!access.seesExpenseApprovals) redirect("/dashboard/ledger");

  const [official, payments, filters] = access.reviewsPayments
    ? await Promise.all([db.rpc("finance_read"), db.rpc("club_payment_list"), searchParams])
    : [null, null, null];

  const tasks = [
    ...(access.reviewsPayments ? [{
      href: "/dashboard/payments", title: "Payment review", Icon: ClipboardCheck,
      detail: "Check submitted payments and their evidence. Authorised reviewers can record decisions.",
    }] : []),
    ...(access.postsLedger ? [
      { href: "/dashboard/finance/manage", title: "Ledger operations", Icon: Receipt, detail: "Record dues, payments, and other ledger entries." },
      { href: "/dashboard/finance/refunds", title: "Refunds", Icon: RotateCcw, detail: "Review or post refunds according to your role." },
    ] : []),
    { href: "/dashboard/office/approvals", title: "Expense approvals", Icon: Wallet, detail: "Open expense requests and review their approval status." },
    { href: "/dashboard/finance/reports", title: "Reports", Icon: FileBarChart2, detail: "Review club totals and export financial reports." },
  ];

  return (
    <>
      <RoleNavigation role={profile.role} userId={user.id} />
      <main id="main-content" tabIndex={-1} className="finance-premium mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        <header className="finance-banner">
          <h1 className="serif text-3xl sm:text-4xl"><SiteText>Finance operations</SiteText></h1>
          <p className="mt-2">Open the finance work available to your club role.</p>
        </header>
        {access.reviewsPayments && <Reconciliation
          snapshot={official?.data}
          pending={payments?.data?.can_review && typeof payments.data.pending_count === "number" ? payments.data.pending_count : null}
          period={filters?.period}
          canPost={access.postsLedger}
        />}
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {tasks.map(({ href, title, detail, Icon }) => (
            <li key={href} className="min-w-0">
              <Link href={href} className="panel flex h-full min-h-24 items-start gap-3 p-4 hover:underline sm:p-5">
                <Icon className="mt-1 shrink-0 text-emerald-700" size={22} aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-semibold"><SiteText>{title}</SiteText></h2>
                  <p className="mt-1 text-sm">{detail}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
