import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import AnswerBox from "./AnswerBox";
export const metadata = { title: "Ask Jubilant | Idanre Jubilant Club" };
export default async function Ask() {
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
  if (!data) redirect("/dashboard");
  if (data.role === "admin") {
    const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level?.currentLevel !== "aal2") redirect("/admin-security");
  } else if (!["Active", "Dues Paid"].includes(data.membership_status))
    redirect("/dashboard");
  const {data:portalRole}=await db.rpc("portal_role");
  return (
    <>
      <RoleNavigation role={data.role} userId={user.id} />
      <main id="main-content" className="jai-page" tabIndex={-1}>
        <AnswerBox key={user.id} roleName={typeof portalRole==="string"?portalRole:data.role==="admin"?"Admin":"Member"} />
      </main>
    </>
  );
}
