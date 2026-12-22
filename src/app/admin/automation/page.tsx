import {Clock3,Activity,CalendarClock,Workflow,FileCheck2,ChevronDown} from "lucide-react";
import RetryBilling from "./RetryBilling";
import Link from "next/link";
import { SiteText } from "@/components/SiteLanguage";
import NoticePreferences from "@/components/NoticePreferences";
import AdminWorkspace from "@/components/AdminWorkspace";
import { createClient } from "@/lib/supabase/server";
export const dynamic="force-dynamic";
type Run={id:string;job:string;source:string;started_at:string;finished_at:string|null;status:string;dues_created:number;events_reminded:number;notifications_created:number|null;email_pending:number;email_sent:number;error_detail:string};
const format=(d:string)=>new Date(d).toLocaleString("en-GB",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});

const PAGE_SIZE = 5;
const HISTORY_PATH = "/admin/automation";
const HISTORY_ANCHOR = "#execution-history";
type HistoryParams = { from?: string | string[]; to?: string | string[]; page?: string | string[] };
const param = (value: string | string[] | undefined) => typeof value === "string" ? value : "";
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function historyHref(from: string, to: string, page = 1) {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (page > 1) query.set("page", String(page));
  return HISTORY_PATH + (query.size ? "?" + query.toString() : "") + HISTORY_ANCHOR;
}
async function loadHistory(db: Awaited<ReturnType<typeof createClient>>, params: HistoryParams) {
  const rawFrom = param(params.from), rawTo = param(params.to);
  const from = validDate(rawFrom) ? rawFrom : "";
  const to = validDate(rawTo) ? rawTo : "";
  const invalid = Boolean((rawFrom && !from) || (rawTo && !to) || (from && to && from > to));
  const requested = Number(param(params.page));
  const requestedPage = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 1000000) : 1;
  const base = { from, to, invalid, page: 1, total: 0, rows: [] as Run[], unavailable: false };
  if (invalid) return base;
  const fetchPage = (page: number) => {
    let query = db.from("club_automation_runs").select("*", { count: "exact" });
    // WAT is UTC+01:00; use an exclusive next-midnight bound for inclusive calendar dates.
    if (from) query = query.gte("started_at", from + "T00:00:00+01:00");
    if (to) query = query.lt("started_at", new Date(Date.parse(to + "T00:00:00+01:00") + 86400000).toISOString());
    return query.order("started_at", { ascending: false }).order("id", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  };
  let fetchedPage = requestedPage;
  let result = await fetchPage(fetchedPage);
  // PostgREST may reject a range beyond the last row. Recover using the first page's count.
  if (result.error && requestedPage > 1 && result.error.code === "PGRST103") {
    fetchedPage = 1;
    result = await fetchPage(fetchedPage);
  }
  if (result.error) return { ...base, unavailable: true };
  const total = result.count ?? 0;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  if (page !== fetchedPage) result = await fetchPage(page);
  if (result.error) return { ...base, unavailable: true };
  return { ...base, page, total: result.count ?? total, rows: (result.data || []) as Run[] };
}
function ExecutionHistory({ history }: { history: Awaited<ReturnType<typeof loadHistory>> }) {
  const { from, to, page, total, rows, invalid, unavailable } = history;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const controls = "rounded-lg border border-current/20 px-3 py-2 text-sm font-medium hover:bg-current/5 focus-visible:outline-2 focus-visible:outline-offset-2";
  const columns = "grid gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,.8fr)] sm:items-center";
  return (
    <section id="execution-history" className="premium-panel scroll-mt-6" aria-labelledby="execution-history-title">
      <div className="premium-section-heading">
        <span className="premium-section-icon"><Workflow size={22}/></span>
        <div><h2 id="execution-history-title">Execution history</h2><p>Latest runs first · 5 records per page</p></div>
        <span className="premium-outcome">Automatic updates</span>
      </div>
      <form action={HISTORY_PATH + HISTORY_ANCHOR} method="get" className="my-4 flex flex-wrap items-end gap-3 rounded-xl border border-current/10 bg-current/[0.025] p-3" aria-label="Filter execution history by date">
        <label className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-xs font-semibold">
          From (WAT)
          <input type="date" name="from" defaultValue={from} className="w-full min-w-0 rounded-lg border border-current/20 bg-transparent px-2 py-2 text-sm"/>
        </label>
        <label className="flex min-w-0 flex-1 basis-32 flex-col gap-1 text-xs font-semibold">
          To (WAT)
          <input type="date" name="to" defaultValue={to} className="w-full min-w-0 rounded-lg border border-current/20 bg-transparent px-2 py-2 text-sm"/>
        </label>
        <button type="submit" className={controls + " inline-flex items-center gap-2"}><CalendarClock size={16} aria-hidden="true"/> Apply filter</button>
        <a href={historyHref("", "")} className={controls}>Reset</a>
      </form>
      {invalid ? <p role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm">Choose valid dates. The From date must not be later than the To date.</p> :
        unavailable ? <p role="alert" className="panel p-4">Execution history unavailable. Automatic reconnection is enabled.</p> :
        !rows.length ? <div className="premium-empty"><Workflow size={28}/><strong>{from || to ? "No executions match this date range." : "No monitored executions yet."}</strong>{(from || to) && <Link href={historyHref("", "")} className="underline">Clear date filter</Link>}</div> :
        <div className="overflow-hidden rounded-xl border border-current/10">
          <div className={columns.replace("grid ", "") + " hidden border-b border-current/10 bg-current/[0.04] px-4 py-3 text-xs font-semibold sm:grid"} aria-hidden="true">
            <span>Executed (WAT)</span><span>Workflow / source</span><span>Status</span><span>Duration</span>
          </div>
          <div className="divide-y divide-current/10">
            {rows.map(run => {
              const stale = run.status === "Running" && Date.now() - Date.parse(run.started_at) > 900000;
              const status = stale ? "Incomplete / stale" : run.status;
              const duration = run.finished_at ? Math.max(0, (Date.parse(run.finished_at) - Date.parse(run.started_at)) / 1000).toFixed(1) + " sec" : "Not completed";
              return <details key={run.id} className="group">
                <summary className={columns + " cursor-pointer list-none px-4 py-3 hover:bg-current/[0.025] focus-visible:outline-2 focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden"}>
                  <span className="min-w-0"><strong className="block text-sm tabular-nums">{format(run.started_at)}</strong><span className="text-xs opacity-70 sm:hidden">WAT</span></span>
                  <span className="min-w-0"><span className="block text-sm font-medium">{run.job === "billing-retry" ? <SiteText>Manual billing retry</SiteText> : "Daily club automation"}</span><span className="block text-xs opacity-70">{run.source === "scheduler-reported" ? "Scheduler-reported" : run.source === "manual" ? "Manual" : "Unspecified source"}</span></span>
                  <span className="justify-self-start"><span className="premium-outcome" data-outcome={run.status}>{status}</span></span>
                  <span className="flex items-center justify-between gap-2 text-xs"><span className="tabular-nums">{duration}</span><span className="flex items-center gap-1 opacity-70"><span className="sr-only">Execution details</span><ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden="true"/></span></span>
                </summary>
                <div className="border-t border-current/10 bg-current/[0.025] px-4 py-3">
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {([["Dues created", run.dues_created], ["Events reminded", run.events_reminded], ["New notices", run.notifications_created ?? "Unavailable"], ["Email sent", run.email_sent], ["Email pending", run.email_pending]] as const).map(([label, value]) => <div key={label} className="rounded-lg border border-current/10 p-2"><dt className="text-xs opacity-75">{label}</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{value}</dd></div>)}
                  </dl>
                  {run.error_detail && <p className="mt-3 break-words rounded-lg border border-red-500/30 p-2 text-sm text-red-700 dark:text-red-300"><strong>Error details: </strong>{run.error_detail}</p>}
                </div>
              </details>;
            })}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-current/10 bg-current/[0.025] px-4 py-3">
            <p className="text-xs opacity-80">Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + rows.length} of {total.toLocaleString("en-GB")} executions</p>
            <nav aria-label="Execution history pages" className="flex items-center gap-2">
              {page > 1 ? <Link className={controls} href={historyHref(from, to, page - 1)} scroll={false}>Previous</Link> : <span aria-disabled="true" className={controls + " opacity-40"}>Previous</span>}
              <span className="text-xs tabular-nums">Page {page} of {pages}</span>
              {page < pages ? <Link className={controls} href={historyHref(from, to, page + 1)} scroll={false}>Next</Link> : <span aria-disabled="true" className={controls + " opacity-40"}>Next</span>}
            </nav>
          </footer>
        </div>}
    </section>
  );
}

export default async function AutomationPage({searchParams}:{searchParams:Promise<HistoryParams>}){
 const db=await createClient();
 const params = await searchParams;
 const recent = () => db.from("club_automation_runs").select("*");
 const newest = (query: ReturnType<typeof recent>) => query.order("started_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
 const [r,scheduledResult,successfulResult,billingResult,history,prefs,health,cleanup]=await Promise.all([
   newest(recent().eq("job","daily-club")),
   newest(recent().eq("source","scheduler-reported")),
   newest(recent().eq("source","scheduler-reported").eq("status","Success")),
   newest(recent().neq("status","Running").in("job",["billing-retry","daily-club"])),
   loadHistory(db, params),
   db.from("club_notice_preferences").select("dues_reminders,action_reminders,weekly_briefings").eq("id",true).maybeSingle(),
   db.from("club_processing_health").select("failures,blocked_until,successes,failed_attempts").eq("id",true).maybeSingle(),
   db.rpc("club_test_history"),
 ]);
 const latest=r.data as Run | null;
 const scheduled=scheduledResult.data as Run | null;
 const successful=successfulResult.data as Run | null;
 const latestBillingResult=billingResult.data as Run | null;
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
 </>}
 <ExecutionHistory history={history}/>
 </AdminWorkspace>;
}
