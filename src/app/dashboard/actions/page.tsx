import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowLeft,ClipboardList,CheckCircle2} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {today} from "../finance/ledger";
import MemberNavigation from "@/components/MemberNavigation";
import MeetingActions from "@/components/MeetingActions";
import MyResponsibilities from "@/components/MyResponsibilities";
import "../member-dashboard.css";

export default async function MemberActionsPage(){
 const db=await createClient(),{data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect("/login");
 const profile=await db.from("profiles").select("role,membership_status").eq("id",user.id).single();
 if(profile.error||!profile.data)throw Error("Unable to verify member access.");
 if(profile.data.role==="admin")redirect("/admin");
 if(!["Active","Dues Paid"].includes(profile.data.membership_status))redirect("/application-status");
 const [tasks,office]=await Promise.all([
   db.from("pending_actions").select("id,task_description,due_date,status",{count:"exact"}).eq("user_id",user.id).eq("status","Pending").order("due_date",{ascending:true,nullsFirst:false}).limit(100),
   db.rpc("club_overview")
 ]);
 const date=today();
 return <><a className="skip-link" href="#actions-title">Skip to responsibilities</a><MemberNavigation userId={user.id}/><main id="main-content" tabIndex={-1} className="md-page"><div className="md-shell">
 <header className="md-hero"><div><span className="md-kicker">IDANRE JUBILANT CLUB · RESPONSIBILITIES</span><h1 id="actions-title" tabIndex={-1}>My responsibilities</h1><p>Review assigned personal tasks, meeting actions and your club role.</p></div><Link className="md-button md-hero-link" href="/dashboard"><ArrowLeft size={17}/>Dashboard</Link></header>
 <section className="md-panel" aria-label="Pending personal actions"><div className="md-section-head"><div><span className="md-overline">ASSIGNED TASKS</span><h2>Personal actions</h2></div><span className="md-icon"><ClipboardList size={21}/></span></div>{tasks.error?<p role="alert">Personal actions are temporarily unavailable.</p>:<><p>{tasks.count??0} pending · showing up to 100</p>{tasks.data?.length?<ul className="md-action-list">{tasks.data.map(task=><li key={task.id}><div className="md-task"><span className="md-icon"><ClipboardList size={19}/></span><div><strong>{task.task_description}</strong><p>{task.due_date?"Due "+task.due_date:"No deadline recorded"}</p></div><span className="md-task-state" data-overdue={Boolean(task.due_date&&task.due_date<date)}>{task.due_date&&task.due_date<date?"Overdue":"Pending"}</span></div></li>)}</ul>:<div className="md-empty"><CheckCircle2 size={23}/>No pending personal actions.</div>}</>}</section>
 <section className="md-panel" aria-label="Assigned meeting responsibilities"><div className="md-section-head"><div><span className="md-overline">MEETING FOLLOW-UP</span><h2>Meeting actions</h2></div><span className="md-icon"><ClipboardList size={21}/></span></div><MeetingActions memberId={user.id} showEmpty/></section>
 {office.error?<p role="status">Club role details temporarily unavailable.</p>:<MyResponsibilities role={office.data?.role||"Member"} pending={tasks.error?null:tasks.count}/>}
 <nav className="md-support-links"><Link href="/dashboard/office">Club office</Link><Link href="/dashboard/notifications">Notifications</Link></nav>
 </div></main></>;
}
