import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import HelpCentre from "@/components/HelpCentre";
import {financeOperationsAccess} from "@/lib/finance-operations";
export const metadata={title:"Help & support | Idanre Jubilant Club"};
export default async function HelpPage(){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)redirect("/login");
 const {data:profile}=await db.from("profiles").select("role,membership_status").eq("id",user.id).single();
 if(!profile)redirect("/login");
 const admin=profile.role==="admin";
 const active=["Active","Dues Paid"].includes(profile.membership_status);
 const {data:role}=active||admin?await db.rpc("portal_role"):{data:null};
 const officer=(active||admin)&&financeOperationsAccess(admin,typeof role==="string"?role:"").reviewsPayments;
 return <><RoleNavigation role={profile.role} userId={user.id}/><HelpCentre memberId={user.id} admin={admin} active={active} officer={officer}/></>;
}
