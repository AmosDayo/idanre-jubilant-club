import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminNavigation from "@/components/AdminNavigation";
import SignOutButton from "@/components/SignOutButton";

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
    <header className="border-b border-slate-800 bg-slate-950 text-white shadow-lg">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
        <div><Link href="/admin" className="serif text-xl">Idanre Jubilant Club <span className="ml-2 font-sans text-xs text-amber-400">ADMIN</span></Link><p className="mt-1 hidden text-xs text-slate-400 sm:block">Club management workspace</p></div>
        <div className="flex items-center gap-3"><Link href="/" className="btn border border-white/20 !bg-white/5 !px-3 !py-2 text-xs !text-white hover:!bg-white/10 sm:!px-4 sm:text-sm">Back to Main Website</Link><span className="hidden text-sm text-slate-300 lg:block">{profile.full_name || user.email}</span><SignOutButton/></div>
      </div>
    </header>
    <AdminNavigation/>
    <main id="admin-page-content" tabIndex={-1} className="min-h-screen bg-slate-50">{children}</main>
  </>;
}
