"use client";

import { useState,useRef,useEffect } from "react";

type Application = { id: string; full_name: string | null; email: string | null; created_at: string };

export default function AdminApplications({ initialApplications }: { initialApplications: Application[] }) {
  const [applications, setApplications] = useState(initialApplications);
  const [query,setQuery]=useState(""),[sort,setSort]=useState("oldest");
  const matching=applications.filter(a=>[a.full_name,a.email].join(" ").toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>(sort==="newest"?-1:1)*(Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id)));
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const inFlight=useRef(false);
  useEffect(()=>{if(!inFlight.current)setApplications(initialApplications);},[initialApplications]);

  async function decide(application: Application, decision: "approve" | "decline") {
    if(inFlight.current)return;
    if (decision === "decline" && !window.confirm(`Decline ${application.full_name || application.email || "this application"}? Member-only access will be disabled.`)) return;
    inFlight.current=true;setWorkingId(application.id);
    setNotice("");
    setError("");
    try {
      const response = await fetch(`/api/admin/applications/${encodeURIComponent(application.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The application decision could not be saved.");
      setApplications((current) => current.filter((entry) => entry.id !== application.id));
      const outcome = decision === "approve" ? "approved" : "declined";
      const emailMessage = result.emailStatus === "sent"
        ? " The applicant was emailed."
        : result.emailStatus === "not-configured"
          ? " Email delivery is currently unavailable."
          : " The decision was saved, but the email could not be sent.";
      setNotice(`Application ${outcome}.${emailMessage}`);
    } catch (failure) {
      console.error("Unable to process membership application.", failure);
      setError(failure instanceof Error ? failure.message : "The application decision could not be saved.");
    } finally {
      inFlight.current=false;setWorkingId(null);
    }
  }

  return <div className="pd-page"><section className="premium-kpis application-kpis" aria-label="Application summary"><div className="premium-kpi"><small>Awaiting review</small><strong>{applications.length}</strong></div></section><div className="pd-section-head"><h2>Application queue</h2><span role="status">{matching.length} matching · {applications.length} awaiting review</span></div><div className="portal-filterbar mb-4"><input type="search" className="field" aria-label="Search applications" placeholder="Name or email" value={query} onChange={e=>setQuery(e.target.value)}/><select className="field" aria-label="Sort applications" value={sort} onChange={e=>setSort(e.target.value)}><option value="oldest">Oldest first</option><option value="newest">Newest first</option></select><button className="btn btn-outline" type="button" onClick={()=>{setQuery("");setSort("oldest");}}>Reset</button></div>
    {notice && <p role="status" className="mb-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {!matching.length
      ? <p className="premium-empty">{applications.length?"No applications match the search.":"There are no applications awaiting review."}</p>
      : <div className="pd-application-list">
        {matching.map((application) => <article key={application.id} className="pd-record application-record flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="pd-status" data-status="Pending">Pending review</span><h2 className="font-semibold">{application.full_name || "Name not provided"}</h2>
            <p className="mt-1 break-all text-sm text-slate-600">{application.email}</p>
            <p className="mt-1 text-xs text-slate-500">Applied {new Date(application.created_at).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" disabled={workingId !== null} onClick={() => void decide(application, "decline")} className="btn border border-slate-300 !px-3 !py-2 text-sm text-slate-700 disabled:opacity-60">{workingId === application.id ? "Saving…" : "Decline"}</button>
            <button type="button" disabled={workingId !== null} onClick={() => void decide(application, "approve")} className="btn btn-primary !px-3 !py-2 text-sm disabled:opacity-60">{workingId === application.id ? "Saving…" : "Approve"}</button>
          </div>
        </article>)}
      </div>}
  </div>;
}
