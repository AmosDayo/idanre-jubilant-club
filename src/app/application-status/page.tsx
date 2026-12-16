import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import {Check,Clock,ShieldCheck,Info} from "lucide-react";
export default async function ApplicationStatusPage(){
 const db=await createClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)redirect("/login?next=%2Fapplication-status");
 const {data:profile,error:profileError}=await db.from("profiles").select("role,membership_status").eq("id",user.id).single();
 if(profileError||!profile)throw new Error("Unable to verify membership status");
 if(profile.role==="admin")redirect("/admin-security");
 const status=profile.membership_status||"Pending",approved=["Active","Dues Paid"].includes(status),pending=status==="Pending";
 return <main><div className="access-success">{approved?<ShieldCheck size={28}/>:pending?<Clock size={28}/>:<Info size={28}/>}</div><div className="access-kicker">Membership application</div><h1>{approved?"Welcome to the club":pending?"Your application is under review":"Membership status update"}</h1><p>{approved?"Your membership has been approved. Your workspace is ready.":pending?"Your account is confirmed. The club administrators will review your membership request.":status==="Rejected"?"Your application was not approved. Contact the club if you need clarification.":"Your membership access is currently restricted. Contact the club for assistance."}</p><ol className="access-status-track"><li data-done="true"><span><Check size={15}/></span>Account created</li><li data-done="true"><span><Check size={15}/></span>Email verified / signed in</li><li data-done={approved}><span>{approved?<Check size={15}/>:pending?<Clock size={15}/>:<Info size={15}/>}</span>{approved?"Membership approved":pending?"Awaiting club review":status}</li></ol>{approved?<Link href="/dashboard" className="access-primary">Open member dashboard</Link>:<><Link href="/application-status" className="btn btn-outline w-full">Check latest status</Link><Link href="/club/contact" className="btn btn-outline w-full mt-2">Contact the club</Link></>}<div className="mt-4"><SignOutButton/></div></main>;
}
