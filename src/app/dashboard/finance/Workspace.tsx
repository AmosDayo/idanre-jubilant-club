import RoleNavigation from "@/components/RoleNavigation";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Finance from "./Finance";
import {ledgerFiltersFromQuery} from "./suite-model";
import Reconciliation from "./Reconciliation";
import { financeOperationsAccess } from "@/lib/finance-operations";

export default async function FinancePage({
  section = "", reconciliationPeriod, ledgerQuery={},
}: {
  section?: string; reconciliationPeriod?: string; ledgerQuery?: Record<string,string|string[]|undefined>;
}) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="p-8">
        The club finance workspace is temporarily unavailable.
      </main>
    );
  }
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await db
    .from("profiles")
    .select("role,membership_status")
    .eq("id", user.id)
    .single();
  if (data?.role === "admin") {
    const { data: assurance } =
      await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (
    !data ||
    !["Active", "Dues Paid"].includes(data.membership_status)
  ) {
    redirect("/dashboard");
  }
  let reconciliation;
  if (section === "reports") {
    const { data: role, error } = await db.rpc("portal_role");
    if (!error && financeOperationsAccess(data.role === "admin", typeof role === "string" ? role : "").reviewsPayments) {
      const [official, payments] = await Promise.all([db.rpc("finance_read"), db.rpc("club_payment_list")]);
      reconciliation = <Reconciliation
        snapshot={official.data}
        pending={payments.data?.can_review && typeof payments.data.pending_count === "number" ? payments.data.pending_count : null}
        period={reconciliationPeriod}
      />;
    }
  }
  return (
    <>
      {process.env.VERCEL_ENV === "preview" && (
        <p className="bg-amber-100 px-5 py-3 text-center text-sm text-amber-950">
          Preview connected to club records. Any changes you post will be saved
          to the club ledger.
        </p>
      )}
      <RoleNavigation role={data.role} userId={user.id} />
      <Finance key={section+":"+JSON.stringify(ledgerFiltersFromQuery(ledgerQuery))} initialLedgerFilters={ledgerFiltersFromQuery(ledgerQuery)} section={section} reconciliation={reconciliation} initialReport={reconciliationPeriod&&reconciliation?"reconciliation":undefined} />
    </>
  );
}
