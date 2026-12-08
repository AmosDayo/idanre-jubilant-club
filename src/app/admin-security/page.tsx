import { redirect } from "next/navigation";
import AdminMfaSetup from "@/components/AdminMfaSetup";
import { createClient } from "@/lib/supabase/server";

export default async function AdminSecurityPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Unable to verify administrator security access.", profileError);
    throw new Error("Unable to verify administrator security access.");
  }
  if (profile.role !== "admin") redirect("/dashboard");

  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    console.error("Unable to verify administrator MFA.", assuranceError);
    throw new Error("Unable to verify administrator MFA.");
  }
  if (assurance.currentLevel === "aal2") redirect("/admin");

  return <AdminMfaSetup email={user.email || ""}/>;
}
