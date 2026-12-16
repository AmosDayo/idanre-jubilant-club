import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminNavigation from "@/components/AdminNavigation";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,full_name")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Unable to verify administrator access.", profileError);
    throw new Error("Unable to verify administrator access.");
  }
  if (profile.role !== "admin") redirect("/dashboard");

  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    console.error("Unable to verify administrator MFA.", assuranceError);
    throw new Error("Unable to verify administrator MFA.");
  }
  if (assurance.currentLevel !== "aal2") redirect("/admin-security");

  return <>
    <a className="skip-link" href="#admin-page-content">Skip to admin page content</a>
    
    <AdminNavigation/>
    <main id="admin-page-content" tabIndex={-1} className="min-h-screen bg-slate-50">{children}</main>
  </>;
}
