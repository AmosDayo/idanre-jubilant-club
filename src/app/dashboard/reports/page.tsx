import Link from "next/link";
import {redirect} from "next/navigation";
import {ChartColumn,Wallet,ClipboardList,ShieldCheck,FileText,ArrowRight,UsersRound,Workflow} from "lucide-react";
import RoleNavigation from "@/components/RoleNavigation";
import {createClient} from "@/lib/supabase/server";
import "../../member-experience.css";
export default async function ReportsPage(){
 const db=await createClient(),{data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect("/login");
 const [profile,allowed]=await Promise.all([db.from("profiles").select("role").eq("id",user.id).single(),db.rpc("finance_allowed")]);
 if(profile.error||!profile.data||allowed.error||allowed.data!==true)redirect(profile.data?.role==="admin"?"/admin-security":"/dashboard");
 const admin=profile.data.role==="admin";
 const items=[{title:"Financial reports",desc:"Official financial position, budgets and reconciliation where authorised.",href:"/dashboard/finance/reports",Icon:ChartColumn},{title:"Member statements",desc:"Open the authorised club member statement workspace.",href:"/dashboard/finance/members",Icon:Wallet},{title:"Club accountability",desc:"Recorded contributions, attendance and participation.",href:"/dashboard/accountability",Icon:ClipboardList},{title:"Ledger audit",desc:"Review official ledger history and recorded entries.",href:"/dashboard/finance/audit",Icon:ShieldCheck},{title:"Document library",desc:"Published policies, forms and governing documents.",href:"/resources",Icon:FileText},...(admin?[{title:"Executive overview",desc:"Official operational and financial indicators.",href:"/admin",Icon:UsersRound},{title:"Automation monitoring",desc:"Recorded executions and workflow exceptions.",href:"/admin/automation",Icon:Workflow}]:[])];
 return <><RoleNavigation role={profile.data.role} userId={user.id}/><main id="main-content" tabIndex={-1} className="mx-page"><div className="mx-shell"><header className="mx-hero"><div><span className="mx-kicker">IDANRE JUBILANT CLUB · REPORTING</span><h1>Reporting centre</h1><p>Find authoritative reports and existing export tools in one place. Access rules apply in each workspace.</p></div><span className="mx-emblem"><ChartColumn size={32}/></span></header><div className="mx-report-grid">{items.map(({title,desc,href,Icon})=><Link key={href} href={href} className="mx-panel mx-report-link"><span className="mx-emblem"><Icon size={23}/></span><h2>{title}</h2><p>{desc}</p><span>Open workspace <ArrowRight size={17}/></span></Link>)}</div></div></main></>;
}
