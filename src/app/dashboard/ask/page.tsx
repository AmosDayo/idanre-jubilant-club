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
  const [{data:portalRole},meetingTasks,notices]=await Promise.all([db.rpc("portal_role"),db.from("club_meeting_actions").select("id",{count:"exact",head:true}).eq("assignee",user.id).eq("status","Pending"),db.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null)]);
  const briefing=[{label:"Your pending meeting actions",count:meetingTasks.error?null:meetingTasks.count,href:"/dashboard#meeting-actions"},{label:"Unread club notices",count:notices.error?null:notices.count,href:"/dashboard/notifications"}];
  return (
    <>
      <RoleNavigation role={data.role} userId={user.id} />
      <main id="main-content" className="jai-page" tabIndex={-1}>
        <AnswerBox key={user.id} roleName={typeof portalRole==="string"?portalRole:data.role==="admin"?"Admin":"Member"} briefing={briefing} />
      </main>
    </>
  );
}
