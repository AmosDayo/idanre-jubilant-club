import RoleNavigation from "@/components/RoleNavigation";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Accountability from "@/components/Accountability";
export default async function Page() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (!p || !(await db.rpc("finance_allowed")).data)
    redirect(p?.role === "admin" ? "/admin-security" : "/dashboard");
  return (
    <>
      <RoleNavigation role={p.role} userId={user.id} />
      <main className="mx-auto max-w-6xl p-5 pb-28">
        <header className="rounded-3xl bg-[#102b3f] p-8 text-white">
          <p className="text-sm uppercase tracking-widest text-amber-200">
            Membership
          </p>
          <h1 className="serif mt-2 text-4xl">Club accountability</h1>
          <p className="mt-3">
            Select a member to review their financial history, attendance and
            service.
          </p>
        </header>
        <Accountability />
      </main>
    </>
  );
}
