import {Clock3,Activity,CalendarClock,Workflow,FileCheck2} from "lucide-react";
import RetryBilling from "./RetryBilling";
import Link from "next/link";
import { SiteText } from "@/components/SiteLanguage";
import NoticePreferences from "@/components/NoticePreferences";
import AdminWorkspace from "@/components/AdminWorkspace";
import { createClient } from "@/lib/supabase/server";
export const dynamic="force-dynamic";
type Run={id:string;job:string;source:string;started_at:string;finished_at:string|null;status:string;dues_created:number;events_reminded:number;notifications_created:number|null;email_pending:number;email_sent:number;error_detail:string};
const format=(d:string)=>new Date(d).toLocaleString("en-GB",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
export default async function AutomationPage(){
 const db=await createClient();
 const [r,prefs,health,cleanup]=await Promise.all([
   db.from("club_automation_runs").select("*").order("started_at",{ascending:false}).limit(100),
   db.from("club_notice_preferences").select("dues_reminders,action_reminders,weekly_briefings").eq("id",true).maybeSingle(),
   db.from("club_processing_health").select("failures,blocked_until,successes,failed_attempts").eq("id",true).maybeSingle(),
   db.rpc("club_test_history"),
 ]);
 const rows=(r.data||[]) as Run[];
 const latest=rows.find(run=>run.job==="daily-club");
 const scheduled=rows.find(run=>run.source==="scheduler-reported");
 const successful=rows.find(run=>run.source==="scheduler-reported"&&run.status==="Success");
 const latestBillingResult=rows.find(run=>run.status!=="Running" && (run.job==="billing-retry" || run.job==="daily-club"));
 const cleanupHistory=(cleanup.data||[]) as {member:string;outcome:string;happened_at:string}[];
 const newestCleanup=cleanupHistory[0];
 const blocked=cleanupHistory.filter((entry,index)=>entry.outcome==="Blocked" && cleanupHistory.findIndex(item=>item.member===entry.member)===index).length;
 const now=new Date(),next=new Date(now);next.setUTCHours(8,0,0,0);if(next<=now)next.setUTCDate(next.getUTCDate()+1);
 return <AdminWorkspace kind="automation" title="Automation Centre" description="Monitor scheduled billing, reminders and document processing.">
 {r.error?<p role="alert" className="panel p-4">Execution history unavailable. Automatic reconnection is enabled.</p>:<><div className="premium-kpis">{[["Latest execution",latest?format(latest.started_at):"Not recorded"],["Latest result",latest?.status||"No runs"],["Scheduler-reported invocation",scheduled?format(scheduled.started_at):"Not recorded"],["Next configured window",format(next.toISOString())+" WAT"]].map(([label,value],i)=>{const Icon=[Clock3,Activity,Workflow,CalendarClock][i];return <article className="premium-kpi" key={label}><span><Icon size={19}/></span><small>{label}</small><strong className="automation-metric-value">{value}</strong></article>})}</div>
 <p className="premium-note">Schedule: daily at 09:00 WAT. Execution may occur during the scheduled hour. The recorded source is reported by the request and is not independently verified. Manual database executions before monitoring are not included.</p>
 <section className="premium-panel" aria-labelledby="automation-follow-up">
   <h2 id="automation-follow-up"><SiteText>Automation follow-up</SiteText></h2>
   <dl className="mt-3 grid gap-3 sm:grid-cols-2">
     <div><dt><SiteText>Last successful scheduled workflow</SiteText></dt><dd>{successful?.finished_at ? format(successful.finished_at)+" WAT" : <SiteText>Not recorded</SiteText>}</dd></div>
     <div><dt><SiteText>Email pending in latest run</SiteText></dt><dd>{latest?.email_pending ?? <SiteText>Not recorded</SiteText>}</dd></div>
     <div><dt><SiteText>Latest test account cleanup</SiteText></dt><dd>{newestCleanup ? format(newestCleanup.happened_at)+" WAT" : <SiteText>{cleanup.error ? "Unavailable" : "Not recorded"}</SiteText>}</dd></div>
     <div><dt><SiteText>Accounts whose last cleanup was blocked</SiteText></dt><dd>{cleanup.error ? <SiteText>Unavailable</SiteText> : blocked} · <Link className="underline" href="/admin/members?tab=test-accounts"><SiteText>Test accounts</SiteText></Link></dd></div>
   </dl>
   {latestBillingResult?.error_detail.includes("Billing could not be completed") && <RetryBilling />}
 </section>
 {health.data&&<section className="premium-panel"><div className="premium-section-heading"><span className="premium-section-icon"><FileCheck2 size={22}/></span><div><h2>Document processing</h2><p>Processing health and request availability</p></div></div><p>{health.data.blocked_until&&Date.parse(health.data.blocked_until)>Date.now()?"Temporarily paused after repeated interruptions":"Available for requests"}</p><p>Completed: {health.data.successes} · Unsuccessful attempts: {health.data.failed_attempts}</p><p className="text-sm">Essential member notifications continue independently. Pending document requests are reviewed during the daily scheduled run.</p></section>}
 {prefs.data&&<NoticePreferences initial={prefs.data}/>}
 <section className="premium-panel"><div className="premium-section-heading"><span className="premium-section-icon"><Workflow size={22}/></span><div><h2>Execution history</h2><p>Scheduled and recorded automation runs</p></div><span className="premium-outcome" role="status">Automatic updates</span></div>{!rows.length?<div className="premium-empty"><Workflow size={28}/><strong>No monitored executions yet.</strong></div>:<div className="automation-register">{rows.map(run=><article key={run.id} className="automation-run"><div className="flex flex-wrap justify-between gap-2"><strong>{format(run.started_at)} WAT</strong><span className="premium-outcome" data-outcome={run.status}>{run.status==="Running"&&Date.now()-Date.parse(run.started_at)>900000?"Incomplete / stale":run.status}</span></div><p className="text-sm">{run.job==="billing-retry"?<SiteText>Manual billing retry</SiteText>:run.source} · {run.finished_at?Math.max(0,(Date.parse(run.finished_at)-Date.parse(run.started_at))/1000).toFixed(1)+" sec":"No completion recorded"}</p><div className="automation-run-metrics"><div>Dues: <b>{run.dues_created}</b></div><div>Events: <b>{run.events_reminded}</b></div><div>New notices: <b>{run.notifications_created??"Unavailable"}</b></div><div>Email pending: <b>{run.email_pending}</b></div></div>{run.error_detail&&<p className="text-sm text-red-700">{run.error_detail}</p>}</article>)}</div>}</section></>}
 </AdminWorkspace>;
}
