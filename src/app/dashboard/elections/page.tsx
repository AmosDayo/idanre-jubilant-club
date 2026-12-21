import { redirect } from "next/navigation";
import RoleNavigation from "@/components/RoleNavigation";
import { createClient } from "@/lib/supabase/server";
import { electionView } from "@/lib/election-views";
import { managedElectionSetupEnabled } from "@/lib/server/election-key-custody";
import Elections from "./Elections";
export const metadata = { title: "Secret ballots | Idanre Jubilant Club" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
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
    const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (
    !data ||
    !["Active", "Dues Paid"].includes(data?.membership_status)
  )
    redirect("/dashboard");
  const view = electionView((await searchParams).view);
  return (
    <>
      <RoleNavigation userId={user.id} role={data.role} />
      <Elections key={view} view={view} managedSetupEnabled={managedElectionSetupEnabled()} />
    </>
  );
}
