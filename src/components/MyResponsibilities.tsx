import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
const links:Record<string,string[][]>={
 "Financial Secretary":[["Review payments","/dashboard/payments"],["Record payment","/dashboard/finance/manage"],["Billing","/dashboard/office/billing"],["Expense approvals","/dashboard/office/approvals"]],
 President:[["Meetings","/dashboard/office/meetings"],["Projects","/dashboard/office/projects"],["Expense approvals","/dashboard/office/approvals"]],
 Treasurer:[["Expense approvals","/dashboard/office/approvals"],["Financial overview","/dashboard/finance"]],
 Auditor:[["Officer activity","/dashboard/office/audit"],["Expense approvals","/dashboard/office/approvals"]],
 Secretary:[["Meetings","/dashboard/office/meetings"],["Projects","/dashboard/office/projects"],["Polls","/dashboard/office/polls"]],
 "General Secretary":[["Meetings","/dashboard/office/meetings"],["Projects","/dashboard/office/projects"],["Polls","/dashboard/office/polls"]],
 "Welfare Officer":[["Welfare requests","/dashboard/office/welfare"]],
 "Social/ Welfare Director":[["Welfare requests","/dashboard/office/welfare"],["Events","/events"]],
};
export default async function MyResponsibilities({role,pending}:{role:string;pending?:number|null}){
 const db=await createClient();const name=role==="Members*"?"Member":role;
 const {data,error}=await db.from("club_role_duties").select("description,duties,reports_to").eq("role_name",name).maybeSingle();
 if(!data||error)return null;
 return <section className="panel p-4 mt-5 sm:col-span-2"><div className="eyebrow">My responsibilities</div><h2 className="serif text-2xl mt-2">{name}</h2><p className="text-sm mt-2">{data.description}</p><ul className="list-disc pl-5 mt-3 text-sm space-y-1">{String(data.duties).split(/[;\n]+/).filter(Boolean).map((d,i)=><li key={i}>{d.trim()}</li>)}</ul><p className="text-sm mt-3">Reports to: {data.reports_to||"Not specified"}{pending!=null&&" · "+pending+" pending personal action(s)"}</p><div className="flex flex-wrap gap-2 mt-3">{(links[name]||[["Club office","/dashboard/office"],["Club updates","/updates"],["Events","/events"]]).map(([label,href])=><Link key={href} className="btn btn-outline text-sm" href={href}>{label} →</Link>)}</div></section>;
}
