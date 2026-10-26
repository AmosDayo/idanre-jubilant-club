import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import AdminMembers from "@/components/AdminMembers";

export default async function AdminPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:profile,error:profileError}=await supabase.from("profiles").select("role,full_name").eq("id",user.id).single();
 if(profileError){console.error("Unable to load administrator profile.",profileError);throw new Error("Unable to load administrator profile.");}
 if(profile?.role!=="admin")redirect("/dashboard");
 const [{data:members,error:membersError},{data:contributions,error:contributionsError},{data:actions,error:actionsError}]=await Promise.all([
  supabase.from("profiles").select("id,full_name,email,phone,role,membership_status,join_date").order("full_name"),
  supabase.from("contributions").select("amount,status,date"),
  supabase.from("pending_actions").select("id,status")
 ]);
 if(membersError||contributionsError||actionsError){console.error("Unable to load administrator dashboard data.",{membersError,contributionsError,actionsError});throw new Error("Unable to load administrator dashboard data.");}
 const active=(members||[]).filter(m=>m.membership_status==="Active").length;
 const ytd=(contributions||[]).filter(c=>c.status==="Paid"&&c.date&&new Date(c.date).getFullYear()===new Date().getFullYear()).reduce((s,c)=>s+Number(c.amount),0);
 const pending=(actions||[]).filter(a=>a.status==="Pending").length;
 const money=(v:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(v);
 return <main className="min-h-screen"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link href="/" className="serif text-xl text-[#102b3f]">Idanre Jubilant Club <span className="ml-2 text-xs font-sans text-slate-400">ADMIN</span></Link><div className="flex items-center gap-4"><span className="hidden text-sm text-slate-500 sm:block">{profile?.full_name||user.email}</span><SignOutButton/></div></div></header>
 <div className="mx-auto max-w-7xl px-5 py-9"><div className="eyebrow">Club administration</div><h1 className="serif mt-2 text-4xl text-[#102b3f]">Control panel</h1><p className="mt-2 text-slate-500">Membership oversight, financial visibility and club coordination.</p>
 <div className="mt-8 grid gap-4 sm:grid-cols-3"><Stat title="Active members" value={String(active)} note="Members with active standing"/><Stat title="Dues collected YTD" value={money(ytd)} note={`Paid contributions in ${new Date().getFullYear()}`}/><Stat title="Pending club tasks" value={String(pending)} note="Action items awaiting completion"/></div>
 <section className="panel mt-6 p-5 md:p-7"><div className="mb-5"><h2 className="serif text-2xl text-[#102b3f]">Membership database</h2><p className="mt-1 text-sm text-slate-500">Search members and review membership standing.</p></div><AdminMembers initialMembers={members||[]}/></section>
 <p className="mt-5 text-xs leading-5 text-slate-400">Admin access is enforced by Supabase Row Level Security as well as this page guard. Keep administrator role assignment restricted to trusted operators.</p></div></main>
}
function Stat({title,value,note}:{title:string;value:string;note:string}){return <div className="panel p-6"><div className="text-sm text-slate-500">{title}</div><div className="serif mt-4 text-3xl text-[#102b3f]">{value}</div><p className="mt-2 text-xs text-slate-400">{note}</p></div>}
