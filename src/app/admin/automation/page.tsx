import NoticePreferences from "@/components/NoticePreferences";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
export const dynamic="force-dynamic";
type Run={id:string;source:string;started_at:string;finished_at:string|null;status:string;dues_created:number;events_reminded:number;notifications_created:number|null;email_pending:number;email_sent:number;error_detail:string};
const format=(d:string)=>new Date(d).toLocaleString("en-GB",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
export default async function AutomationPage(){
 const db=await createClient();const r=await db.from("club_automation_runs").select("*").order("started_at",{ascending:false}).limit(100);
 const prefs=await db.from("club_notice_preferences").select("dues_reminders,action_reminders,weekly_briefings").eq("id",true).maybeSingle();
 const rows=(r.data||[]) as Run[],latest=rows[0],scheduled=rows.find(x=>x.source==="scheduler-reported");
 const now=new Date(),next=new Date(now);next.setUTCHours(8,0,0,0);if(next<=now)next.setUTCDate(next.getUTCDate()+1);
 return <div className="mx-auto max-w-7xl px-4 py-6 space-y-5"><div className="portal-hero"><div className="eyebrow">System operations</div><h1 className="serif text-4xl">Automation Centre</h1><p>Daily billing, balance and maturity notices, and event reminders.</p></div>
 {r.error?<p role="alert" className="panel p-4">Execution history unavailable. Please retry or contact the club administrator.</p>:<><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Latest execution",latest?format(latest.started_at):"Not recorded"],["Latest result",latest?.status||"No runs"],["Scheduler-reported invocation",scheduled?format(scheduled.started_at):"Not recorded"],["Next configured window",format(next.toISOString())+" WAT"]].map(([label,value])=><article className="panel p-4" key={label}><p className="text-sm">{label}</p><strong className="block mt-2 text-lg">{value}</strong></article>)}</div>
 <p className="text-sm">Schedule: daily at 09:00 WAT. Execution may occur during the scheduled hour. The recorded source is reported by the request and is not independently verified. Manual database executions before monitoring are not included.</p>
 {prefs.data&&<NoticePreferences initial={prefs.data}/>}
 <section className="panel p-4"><div className="flex items-center justify-between gap-3"><h2 className="serif text-2xl">Execution history</h2><Link href="/admin/automation" className="btn btn-outline">Refresh</Link></div>{!rows.length?<p className="py-6 text-sm">No monitored executions yet.</p>:<div className="divide-y">{rows.map(run=><article key={run.id} className="py-4 space-y-2"><div className="flex flex-wrap justify-between gap-2"><strong>{format(run.started_at)} WAT</strong><span className="text-sm font-semibold">{run.status==="Running"&&Date.now()-Date.parse(run.started_at)>900000?"Incomplete / stale":run.status}</span></div><p className="text-sm">{run.source} · {run.finished_at?Math.max(0,(Date.parse(run.finished_at)-Date.parse(run.started_at))/1000).toFixed(1)+" sec":"No completion recorded"}</p><div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm"><div>Dues: <b>{run.dues_created}</b></div><div>Events: <b>{run.events_reminded}</b></div><div>New notices: <b>{run.notifications_created??"Unavailable"}</b></div><div>Email pending: <b>{run.email_pending}</b></div></div>{run.error_detail&&<p className="text-sm text-red-700">{run.error_detail}</p>}</article>)}</div>}</section></>}
 </div>;
}
