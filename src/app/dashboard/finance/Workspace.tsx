import RoleNavigation from "@/components/RoleNavigation";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Finance from "./Finance";

export default async function FinancePage({
  section = "",
}: {
  section?: string;
}) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="p-8">
        This environment needs the club Supabase configuration.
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
  return (
    <>
      {process.env.VERCEL_ENV === "preview" && (
        <p className="bg-amber-100 px-5 py-3 text-center text-sm text-amber-950">
          Preview connected to club records. Any changes you post will be saved
          to the club ledger.
        </p>
      )}
      <RoleNavigation role={data.role} userId={user.id} />
      <Finance key={section} section={section} />
    </>
  );
}
