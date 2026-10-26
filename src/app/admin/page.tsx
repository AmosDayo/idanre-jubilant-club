import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import AdminMembers from "@/components/AdminMembers";
import AdminContentEditor from "@/components/AdminContentEditor";
import AdminGallery from "@/components/AdminGallery";
import AdminEvents from "@/components/AdminEvents";

export default async function AdminPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:profile,error:profileError}=await supabase.from("profiles").select("role,full_name").eq("id",user.id).single();
 if(profileError){console.error("Unable to load administrator profile.",profileError);throw new Error("Unable to load administrator profile.");}
 if(profile?.role!=="admin")redirect("/dashboard");
 const [{data:members,error:membersError},{data:contributions,error:contributionsError},{data:actions,error:actionsError}]=await Promise.all([
  supabase.from("profiles").select("id,full_name,email,phone,role,membership_status,join_date,membership_number").order("full_name"),
  supabase.from("contributions").select("amount,status,date"),
  supabase.from("pending_actions").select("id,status")
 ]);
 if(membersError||contributionsError||actionsError){console.error("Unable to load administrator dashboard data.",{membersError,contributionsError,actionsError});throw new Error("Unable to load administrator dashboard data.");}
 const active=(members||[]).filter(m=>["Active","Dues Paid"].includes(m.membership_status||"")).length;
 const ytd=(contributions||[]).filter(c=>c.status==="Paid"&&c.date&&new Date(c.date).getFullYear()===new Date().getFullYear()).reduce((s,c)=>s+Number(c.amount),0);
 const pending=(actions||[]).filter(a=>a.status==="Pending").length;
 const money=(v:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(v);
 return <main className="min-h-screen bg-slate-50">
 <header className="border-b border-slate-800 bg-slate-950 text-white shadow-lg"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4"><div><Link href="/" className="serif text-xl">Idanre Jubilant Club <span className="ml-2 text-xs font-sans text-amber-400">ADMIN</span></Link><p className="mt-1 hidden text-xs text-slate-400 sm:block">Club management workspace</p></div><div className="flex items-center gap-3"><Link href="/" className="btn border border-white/20 !bg-white/5 !px-3 !py-2 text-xs !text-white hover:!bg-white/10 sm:!px-4 sm:text-sm"><span className="hidden sm:inline">← </span>Back to Main Website</Link><span className="hidden text-sm text-slate-300 lg:block">{profile?.full_name||user.email}</span><SignOutButton/></div></div></header>
 <nav aria-label="Admin sections" className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur"><div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-2.5 text-sm">
  {[["#overview","Overview"],["#member-management","Members & progress"],["#website-content","Website & hero"],["#social-settings","Social & contact"],["#announcements-settings","Announcements"],["#event-management","Events"],["#gallery-management","Gallery"]].map(([href,label])=><a key={href} href={href} className="shrink-0 rounded-xl px-3 py-2 font-medium text-slate-600 transition hover:bg-slate-900 hover:text-white">{label}</a>)}
 </div></nav>
 <div className="mx-auto max-w-7xl px-5 py-8"><section id="overview" className="scroll-mt-24"><div className="eyebrow">Club administration</div><h1 className="serif mt-2 text-4xl text-slate-900">Control panel</h1><p className="mt-2 text-slate-500">Membership oversight, financial visibility and club coordination.</p>
 <div className="mt-8 grid gap-4 sm:grid-cols-3"><Stat title="Active members" value={String(active)} note="Members with active standing"/><Stat title="Dues collected YTD" value={money(ytd)} note={`Paid contributions in ${new Date().getFullYear()}`}/><Stat title="Pending club tasks" value={String(pending)} note="Action items awaiting completion"/></div></section>
 <section id="member-management" className="panel mt-6 scroll-mt-24 border-slate-200 p-5 md:p-7"><div className="mb-5"><div className="eyebrow">Members & progress</div><h2 className="serif mt-2 text-2xl text-slate-900">Membership database</h2><p className="mt-1 text-sm text-slate-500">Review standing, manage access and open individual member ledgers.</p></div><AdminMembers initialMembers={members||[]} currentUserId={user.id}/></section>
 <section id="website-content" className="panel mt-6 scroll-mt-24 border-slate-200 p-5 md:p-7"><div className="mb-5"><div className="eyebrow">Content management</div><h2 className="serif mt-2 text-2xl text-slate-900">Homepage and hero editor</h2><p className="mt-1 text-sm text-slate-500">Edit homepage copy, club objectives, leadership profiles, section imagery and quick links.</p></div><AdminContentEditor/></section>
 <section id="event-management" className="panel mt-6 scroll-mt-24 border-slate-200 p-5 md:p-7"><div className="mb-5"><div className="eyebrow">Events & announcements</div><h2 className="serif mt-2 text-2xl text-slate-900">Club calendar</h2><p className="mt-1 text-sm text-slate-500">Publish events and update the announcement banner from the website editor.</p></div><AdminEvents/></section>
 <section id="gallery-management" className="panel mt-6 scroll-mt-24 border-slate-200 p-5 md:p-7"><div className="mb-5"><div className="eyebrow">Photos and video</div><h2 className="serif mt-2 text-2xl text-slate-900">Community gallery</h2><p className="mt-1 text-sm text-slate-500">Upload photos or short videos for the public homepage gallery. Upload limit: 100 MB per file.</p></div><AdminGallery/></section>
 <p className="mt-5 text-xs leading-5 text-slate-400">Admin access is enforced by Supabase Row Level Security as well as this page guard. Keep administrator role assignment restricted to trusted operators.</p></div></main>
}
function Stat({title,value,note}:{title:string;value:string;note:string}){return <div className="panel border-slate-200 p-6"><div className="text-sm text-slate-500">{title}</div><div className="serif mt-4 text-3xl text-slate-900">{value}</div><p className="mt-2 text-xs text-slate-400">{note}</p></div>}
