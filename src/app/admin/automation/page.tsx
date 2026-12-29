import {Clock3,Activity,CalendarClock,Workflow,FileCheck2,ChevronDown,CalendarDays,CheckCircle2,AlertCircle,Mail,Bell,ShieldCheck,ArrowUpRight,ListFilter,Hourglass} from "lucide-react";
import RetryBilling from "./RetryBilling";
import "./automation-dashboard.css";
import Link from "next/link";
import { SiteText } from "@/components/SiteLanguage";
import NoticePreferences from "@/components/NoticePreferences";
import AdminWorkspace from "@/components/AdminWorkspace";
import { createClient } from "@/lib/supabase/server";
export const dynamic="force-dynamic";
type Run={id:string;job:string;source:string;started_at:string;finished_at:string|null;status:string;dues_created:number;events_reminded:number;birthday_notices:number|null;notifications_created:number|null;email_pending:number;email_sent:number;error_detail:string};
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
  const base = { from, to, invalid, page: 1, total: 0, rows: [] as Run[], unavailable: false, successful: null as number | null, failed: null as number | null, unfinished: null as number | null };
  if (invalid) return base;
  const fetchPage = (page: number) => {
    let query = db.from("club_automation_runs").select("*", { count: "exact" });
    // WAT is UTC+01:00; use an exclusive next-midnight bound for inclusive calendar dates.
    if (from) query = query.gte("started_at", from + "T00:00:00+01:00");
    if (to) query = query.lt("started_at", new Date(Date.parse(to + "T00:00:00+01:00") + 86400000).toISOString());
    return query.order("started_at", { ascending: false }).order("id", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  };
  const countStatus = async (status: string) => {
    let query = db.from("club_automation_runs").select("id", { count: "exact", head: true }).eq("status", status);
    if (from) query = query.gte("started_at", from + "T00:00:00+01:00");
    if (to) query = query.lt("started_at", new Date(Date.parse(to + "T00:00:00+01:00") + 86400000).toISOString());
    const result = await query;
    return result.error ? null : result.count;
  };
  const counts = Promise.all([countStatus("Success"), countStatus("Failed"), countStatus("Running")]);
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
  const [successful, failed, unfinished] = await counts;
  return { ...base, page, total: result.count ?? total, rows: (result.data || []) as Run[], successful, failed, unfinished };
}
function ExecutionHistory({ history }: { history: Awaited<ReturnType<typeof loadHistory>> }) {
  const { from, to, page, total, rows, invalid, unavailable } = history;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const controls = "rounded-lg border border-current/20 px-3 py-2 text-sm font-medium hover:bg-current/5 focus-visible:outline-2 focus-visible:outline-offset-2";
  return (
    <section id="execution-history" className="ac-panel scroll-mt-6" aria-labelledby="execution-history-title">
      <div className="ac-section-head">
        <span className="ac-icon"><Workflow size={22}/></span>
        <div><h2 id="execution-history-title">Execution history</h2><p>Latest runs first · 5 records per page · {from || to ? "Selected period" : "All recorded dates"}</p></div>
        <span className="ac-live" title="Automatic updates pause while editing, offline or when the page is hidden.">Auto-refresh<span className="sr-only ac-live-active"> active</span><span className="sr-only ac-live-inactive"> inactive</span></span>
      </div>
      {invalid ? <p role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm">Choose valid dates. The From date must not be later than the To date.</p> :
        unavailable ? <p role="alert" className="panel p-4">Execution history unavailable. Automatic reconnection is enabled.</p> :
        !rows.length ? <div className="premium-empty"><Workflow size={28}/><strong>{from || to ? "No executions match this date range." : "No monitored executions yet."}</strong>{(from || to) && <Link href={historyHref("", "")} className="underline">Clear date filter</Link>}</div> :
        <div className="overflow-hidden rounded-xl border border-current/10">
          <div className="ac-history-columns border-b border-current/10 bg-current/[0.04] px-4 py-3 text-xs font-semibold" aria-hidden="true">
            <span>Executed (WAT)</span><span>Workflow / source</span><span>Status</span><span>Duration</span><span/>
          </div>
          <div className="divide-y divide-current/10">
            {rows.map(run => {
              const stale = run.status === "Running" && Date.now() - Date.parse(run.started_at) > 900000;
              const status = stale ? "Incomplete / stale" : run.status;
              const duration = run.finished_at ? Math.max(0, (Date.parse(run.finished_at) - Date.parse(run.started_at)) / 1000).toFixed(1) + " sec" : "Not completed";
              return <details key={run.id} className="ac-history-run group">
                <summary className="ac-history-summary cursor-pointer px-4 py-3 hover:bg-current/[0.025] focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
                  <span className="ac-history-date"><strong className="block text-sm tabular-nums">{format(run.started_at)}</strong><span className="ac-history-zone text-xs opacity-70">WAT</span></span>
                  <span className="ac-history-workflow"><span className="block text-sm font-medium">{run.job === "billing-retry" ? <SiteText>Manual billing retry</SiteText> : "Daily club automation"}</span><span className="block text-xs opacity-70">{run.source === "scheduler-reported" ? "Scheduler-reported" : run.source === "manual" ? "Manual" : "Unspecified source"}</span></span>
                  <span className="ac-history-status"><span className="premium-outcome" data-outcome={stale ? "Stale" : run.status}>{status}</span></span>
                  <span className="ac-history-duration text-xs tabular-nums">{duration}</span><span className="ac-history-chevron"><span className="sr-only">Execution details</span><ChevronDown size={20} aria-hidden="true"/></span>
                </summary>
                <div className="border-t border-current/10 bg-current/[0.025] px-4 py-3">
                  <dl className="ac-history-metrics">
                    {([["Dues created", run.dues_created], ["Events reminded", run.events_reminded], ["Birthday notices",run.birthday_notices??"Not recorded"], ["New notices", run.notifications_created ?? "Unavailable"], ["Email sent", run.email_sent], ["Email pending", run.email_pending]] as const).map(([label, value]) => <div key={label} className="rounded-lg border border-current/10 p-2"><dt className="text-xs opacity-75">{label}</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{value}</dd></div>)}
                  </dl>
                  {run.error_detail && <p className="mt-3 break-words rounded-lg border border-red-500/30 p-2 text-sm text-red-700 dark:text-red-300"><strong>Error details: </strong>{run.error_detail}</p>}
                </div>
              </details>;
            })}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-current/10 bg-current/[0.025] px-4 py-3">
            <p className="text-xs opacity-80">Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + rows.length} of {total.toLocaleString("en-GB")} executions</p>
            <nav aria-label="Execution history pages" className="ac-history-pagination flex flex-wrap items-center gap-2">
              {page > 1 ? <Link className={controls} href={historyHref(from, to, page - 1)} scroll={false}>Previous</Link> : <span aria-disabled="true" className={controls + " opacity-40"}>Previous</span>}
              <span className="text-xs tabular-nums">Page {page} of {pages}</span>
              {page < pages ? <Link className={controls} href={historyHref(from, to, page + 1)} scroll={false}>Next</Link> : <span aria-disabled="true" className={controls + " opacity-40"}>Next</span>}
            </nav>
          </footer>
        </div>}
    </section>
  );
}

type History = Awaited<ReturnType<typeof loadHistory>>;
function SectionHead({icon: Icon,title,description}:{icon:typeof Workflow;title:string;description:string}) {
  return <div className="ac-section-head"><span className="ac-icon"><Icon size={21} aria-hidden="true"/></span><div><h2>{title}</h2><p>{description}</p></div></div>;
}
function Metric({icon: Icon,label,value,detail,tone}:{icon:typeof Workflow;label:string;value:string|number;detail?:string;tone?:string}) {
  return <article className="ac-metric" data-tone={tone}><span className="ac-icon"><Icon size={18} aria-hidden="true"/></span><small>{label}</small><strong>{value}</strong>{detail&&<small>{detail}</small>}</article>;
}
function DateScope({history}:{history:History}) {
  const {from,to,invalid}=history;
  const watNow = Date.now()+3600000;
  const dateAt = (offset:number) => new Date(watNow+offset*86400000).toISOString().slice(0,10);
  const today = dateAt(0);
  const presets = [{label:"All dates",from:"",to:""},{label:"Today",from:today,to:today},{label:"Last 7 days",from:dateAt(-6),to:today},{label:"Last 30 days",from:dateAt(-29),to:today},{label:"This month",from:today.slice(0,7)+"-01",to:today}];
  const filterHref=(start:string,end:string)=>historyHref(start,end).replace(HISTORY_ANCHOR,"");
  return <section className="ac-panel" aria-label="Reporting period">
    <SectionHead icon={ListFilter} title="Reporting period" description="Filter historical performance and executions by start date in West Africa Time (WAT)."/>
    <form action={HISTORY_PATH} method="get" className="ac-filter" key={from+"|"+to}>
      <label>From date<input type="date" name="from" defaultValue={from}/></label>
      <label>To date<input type="date" name="to" defaultValue={to}/></label>
      <button type="submit" className="ac-btn ac-btn-primary"><CalendarDays size={16} aria-hidden="true"/> Apply filter</button>
      <a href={HISTORY_PATH} className="ac-btn">Reset</a>
    </form>
    <nav className="ac-presets" aria-label="Quick date ranges">{presets.map(p=><a key={p.label} href={filterHref(p.from,p.to)} aria-current={!invalid&&from===p.from&&to===p.to?"true":undefined}>{p.label}</a>)}</nav>
    {invalid&&<p role="alert" className="ac-alert">Choose valid dates. The From date must not be later than the To date.</p>}
    <p className="ac-muted">Current system health, next scheduled run and notification settings are not affected by these filters.</p>
  </section>;
}
function PeriodOverview({history}:{history:History}) {
  const {from,to,invalid,unavailable,total,successful,failed,unfinished}=history;
  const available = !invalid && !unavailable;
  const n = (v:number|null) => available && v!==null ? v.toLocaleString("en-GB") : "—";
  const completed = successful!==null&&failed!==null ? successful+failed : 0;
  const successRate = available&&successful!==null&&completed>0 ? (100*successful/completed).toFixed(1)+"%" : "—";
  const period = from&&to ? from+" to "+to : from ? "From "+from : to ? "Through "+to : "All recorded dates";
  return <section className="ac-panel" aria-label="Period performance">
    <SectionHead icon={Activity} title="Period performance" description={period+" · Based on recorded automation runs"}/>
    <div className="ac-metrics">
      <Metric icon={Workflow} label="Total executions" value={n(total)} detail="All recorded workflows"/>
      <Metric icon={CheckCircle2} label="Successful" value={n(successful)} tone="success" detail={"Completed success rate: "+successRate}/>
      <Metric icon={AlertCircle} label="Failed" value={n(failed)} tone={failed?"danger":undefined} detail="Recorded failures"/>
      <Metric icon={Hourglass} label="Unfinished" value={n(unfinished)} tone={unfinished?"warning":undefined} detail="Running or stale records"/>
    </div>
    <p className="ac-muted">Success rate excludes unfinished executions. Counts cover the full selected period, not just the five visible records.</p>
  </section>;
}

export default async function AutomationPage({searchParams}:{searchParams:Promise<HistoryParams>}){
 const db=await createClient();
 const params = await searchParams;
 const recent = () => db.from("club_automation_runs").select("*");
 const newest = (query: ReturnType<typeof recent>) => query.order("started_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
 const [r,scheduledResult,successfulResult,billingResult,history,prefs,health,cleanup,failedRecent,staleRecent]=await Promise.all([
   newest(recent().eq("job","daily-club")),
   newest(recent().eq("source","scheduler-reported")),
   newest(recent().eq("source","scheduler-reported").eq("status","Success")),
   newest(recent().neq("status","Running").in("job",["billing-retry","daily-club"])),
   loadHistory(db, params),
   db.from("club_notice_preferences").select("dues_reminders,action_reminders,weekly_briefings").eq("id",true).maybeSingle(),
   db.from("club_processing_health").select("failures,blocked_until,successes,failed_attempts").eq("id",true).maybeSingle(),
   db.rpc("club_test_history"),
   db.from("club_automation_runs").select("id",{count:"exact",head:true}).eq("status","Failed").gte("started_at",new Date(Date.now()-7*86400000).toISOString()),
   db.from("club_automation_runs").select("id",{count:"exact",head:true}).eq("status","Running").lt("started_at",new Date(Date.now()-900000).toISOString()),
 ]);
 const latest=r.data as Run | null;
 const scheduled=scheduledResult.data as Run | null;
 const successful=successfulResult.data as Run | null;
 const latestBillingResult=billingResult.data as Run | null;
 const cleanupHistory=(cleanup.data||[]) as {member:string;outcome:string;happened_at:string}[];
 const newestCleanup=cleanupHistory[0];
 const blocked=cleanupHistory.filter((entry,index)=>entry.outcome==="Blocked" && cleanupHistory.findIndex(item=>item.member===entry.member)===index).length;
 const now=new Date(),next=new Date(now);next.setUTCHours(8,0,0,0);if(next<=now)next.setUTCDate(next.getUTCDate()+1);
 const stale=latest?.status==="Running"&&now.getTime()-Date.parse(latest.started_at)>900000;
 const latestStatus=r.error?"Unavailable":stale?"Incomplete / stale":latest?.status||"Not recorded";
 const paused=Boolean(health.data?.blocked_until&&Date.parse(health.data.blocked_until)>now.getTime());
 const billingNeedsRetry=latestBillingResult?.error_detail.includes("Billing could not be completed");
 return <AdminWorkspace kind="automation" title="Automation Centre" description="Operational oversight for scheduled billing, reminders and document processing.">
  <div className="automation-dashboard">
    <section className="ac-panel" aria-label="Current operational status">
      <div className="ac-section-head"><span className="ac-icon"><ShieldCheck size={22} aria-hidden="true"/></span><div><h2>Operational overview</h2><p>Current system status · independent of reporting period</p></div><span className="ac-live" title="Automatic updates pause while editing, offline or when the page is hidden.">Auto-refresh<span className="sr-only ac-live-active"> active</span><span className="sr-only ac-live-inactive"> inactive</span></span></div>
      <div className="ac-metrics">
        <Metric icon={Clock3} label="Latest daily execution" value={r.error?"Unavailable":latest?format(latest.started_at):"Not recorded"} detail="West Africa Time"/>
        <Metric icon={Activity} label="Latest daily result" value={latestStatus} tone={latestStatus==="Success"?"success":latestStatus==="Failed"?"danger":latestStatus==="Running"||stale?"warning":undefined} detail="Most recent daily workflow"/>
        <Metric icon={CalendarClock} label="Next configured window" value={format(next.toISOString())} detail="Daily at 09:00 WAT"/>
        <Metric icon={Mail} label="Email pending" value={r.error?"Unavailable":latest?.email_pending??"Not recorded"} detail="Latest daily execution" tone={latest&&latest.email_pending>0?"warning":undefined}/>
      </div>
      {r.error&&<p role="alert" className="ac-alert">Latest execution status unavailable. Automatic reconnection is enabled.</p>}
      <p className="ac-note mt-3">Schedule: daily at 09:00 WAT. Execution may occur during the scheduled hour. The recorded source is reported by the request and is not independently verified. Manual database executions before monitoring are not included.</p>
    </section>
    <section className="ac-panel" aria-label="Recorded operational exceptions"><SectionHead icon={AlertCircle} title="Exception watch" description="Recorded failures in the rolling seven-day window and unfinished runs older than 15 minutes."/><div className="ac-metrics"><Metric icon={AlertCircle} label="Failed runs · last 7 days" value={failedRecent.error?"Unavailable":failedRecent.count??"Unavailable"} tone={failedRecent.count?"danger":undefined}/><Metric icon={Hourglass} label="Stale unfinished runs" value={staleRecent.error?"Unavailable":staleRecent.count??"Unavailable"} tone={staleRecent.count?"warning":undefined}/></div><Link className="ac-btn mt-3" href={historyHref(new Date(Date.now()+3600000-7*86400000).toISOString().slice(0,10),"")}>Review recent executions<ArrowUpRight size={15}/></Link><p className="ac-muted">Recorded workflow status is not evidence that messages arrived in recipients’ inboxes. No automatic retry is triggered by these indicators.</p></section>
    <DateScope history={history}/>
    <PeriodOverview history={history}/>
    <ExecutionHistory history={history}/>
    <div className="ac-split">
      <section className="ac-panel" aria-label="Automation follow-up">
        <SectionHead icon={ShieldCheck} title="Automation follow-up" description="Latest scheduler activity and administrative actions."/>
        <dl className="ac-facts">
          <div><dt>Scheduler-reported invocation</dt><dd>{scheduledResult.error?"Unavailable":scheduled?format(scheduled.started_at)+" WAT":"Not recorded"}</dd></div>
          <div><dt><SiteText>Last successful scheduled workflow</SiteText></dt><dd>{successfulResult.error?"Unavailable":successful?.finished_at?format(successful.finished_at)+" WAT":<SiteText>Not recorded</SiteText>}</dd></div>
          <div><dt><SiteText>Latest test account cleanup</SiteText></dt><dd>{cleanup.error?<SiteText>Unavailable</SiteText>:newestCleanup?format(newestCleanup.happened_at)+" WAT":<SiteText>Not recorded</SiteText>}</dd></div>
          <div><dt><SiteText>Accounts whose last cleanup was blocked</SiteText></dt><dd>{cleanup.error?<SiteText>Unavailable</SiteText>:blocked}</dd></div>
        </dl>
        <Link className="ac-btn mt-3" href="/admin/members?tab=test-accounts"><SiteText>Test accounts</SiteText><ArrowUpRight size={15} aria-hidden="true"/></Link>
        {billingResult.error?<p className="ac-alert" role="alert">Billing follow-up status unavailable.</p>:billingNeedsRetry&&<div className="ac-alert"><strong>Billing requires attention</strong><p className="ac-muted">The last recorded billing attempt could not be completed.</p><RetryBilling/></div>}
      </section>
      <section className="ac-panel" aria-label="Document processing">
        <SectionHead icon={FileCheck2} title="Document processing" description="Processing health and request availability."/>
        {health.data?<><p className="mb-3"><span className="premium-outcome" data-outcome={paused?"Failed":"Success"}>{paused?"Temporarily paused":"Available for requests"}</span></p>
          <dl className="ac-facts"><div><dt>Completed</dt><dd>{health.data.successes}</dd></div><div><dt>Unsuccessful attempts</dt><dd>{health.data.failed_attempts}</dd></div></dl>
          {paused&&health.data.blocked_until&&<p className="ac-muted">Paused until {format(health.data.blocked_until)} WAT.</p>}
        </>:<p className="ac-note">{health.error?"Document processing health unavailable.":"Document processing health not recorded."}</p>}
        <p className="ac-note mt-3">Essential member notifications continue independently. Pending document requests are reviewed during the daily scheduled run.</p>
      </section>
    </div>
    <section className="ac-panel" aria-label="Notification rules">
      <SectionHead icon={Bell} title="Notification rules" description="Manage optional automated member communications."/>
      {prefs.data?<div className="ac-rules"><NoticePreferences initial={prefs.data}/></div>:<p className="ac-note">{prefs.error?"Notification preferences unavailable.":"Notification preferences not recorded."}</p>}
    </section>
  </div>
 </AdminWorkspace>;
}
