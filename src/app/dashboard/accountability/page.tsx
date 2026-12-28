import RoleNavigation from "@/components/RoleNavigation";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Accountability from "@/components/Accountability";
import "../../member-experience.css";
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
      <main id="main-content" tabIndex={-1} className="mx-page"><div className="mx-shell">
        <header className="mx-hero"><div>
          <p className="mx-kicker">
            Membership
          </p>
          <h1 >Club accountability</h1>
          <p className="mt-3">
            Select a member to review their financial history, attendance and
            service.
          </p>
        </div></header>
        <Accountability />
        </div>
      </main>
    </>
  );
}
