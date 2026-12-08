import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";

export default async function ApplicationStatusPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,membership_status")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Unable to load membership application status.", profileError);
    throw new Error("Unable to load membership application status.");
  }
  if (profile.role === "admin") redirect("/admin");
  if (profile.membership_status !== "Rejected") redirect("/dashboard");

  return <main className="grid min-h-screen place-items-center bg-[#f7f7f2] px-5 py-12">
    <section className="panel w-full max-w-xl p-7 sm:p-9">
      <Link href="/" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club</Link>
      <h1 className="serif mt-8 text-3xl text-[#102b3f]">Membership application update</h1>
      <p className="mt-4 leading-7 text-slate-600">Your membership application was not approved. Member-only areas and event RSVPs are unavailable for this account.</p>
      <p className="mt-3 text-sm leading-6 text-slate-500">If you believe this is a mistake, contact the club administrator. You can sign out below.</p>
      <div className="mt-6"><SignOutButton/></div>
    </section>
  </main>;
}
