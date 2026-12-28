import { CalendarDays, ClipboardList, HeartHandshake, LockKeyhole, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SiteText } from "@/components/SiteLanguage";
import { money, today } from "../finance/ledger";
import OperationalRegister from "@/components/OperationalRegister";

type Request = { id: string; author: string; label: string; detail: string; day: string; stage: string; response: string; amount?: number | null };
type Submit = (event: FormEvent<HTMLFormElement>) => void;

export default function WelfareRequests({ records, member, review, busy, error, notice, submit, resolve }: {
  records: Request[];
  member: string;
  review: boolean;
  busy: boolean;
  error: string;
  notice: string;
  submit: Submit;
  resolve: (id: string) => Submit;
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const statuses = Array.from(new Set(records.map(record => record.stage)));
  const rows = records.filter(record =>
    (filter === "all" || record.stage === filter)
    && [record.detail, record.label, record.day, record.response].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  const disabled = busy || Boolean(error);

  return (
    <main id="main-content" tabIndex={-1} className="welfare-workspace welfare-request-workspace">
      <header className="welfare-hero">
        <div>
          <h1><SiteText>Welfare requests & history</SiteText></h1>
          <p><SiteText>Request support privately and follow the outcome here.</SiteText></p>
        </div>
        <span className="welfare-hero-symbol"><HeartHandshake aria-hidden="true" /></span>
      </header>
      {error && <p className="welfare-feedback" role="alert">{error}</p>}
      {notice && <p className="welfare-feedback" role="status"><SiteText>{notice}</SiteText></p>}
      <div className="welfare-request-layout">
        <section id="welfare-request" className="welfare-surface" aria-labelledby="welfare-request-heading">
          <div className="welfare-section-heading">
            <span className="welfare-symbol"><LockKeyhole aria-hidden="true" /></span>
            <div><h2 id="welfare-request-heading"><SiteText>Request welfare support</SiteText></h2><p><SiteText>Share only what the reviewing officer needs.</SiteText></p></div>
          </div>
          <form className="welfare-form" onSubmit={submit} autoComplete="off">
            <label><SiteText>Date</SiteText><input className="field" name="day" type="date" defaultValue={today()} required /></label>
            <label><SiteText>What support do you need?</SiteText><textarea className="field" name="detail" minLength={3} maxLength={1200} rows={5} required aria-describedby="welfare-privacy" /></label>
            <small id="welfare-privacy"><SiteText>Please leave out medical and banking details.</SiteText></small>
            <button type="submit" className="btn btn-primary" disabled={disabled}><SiteText>{busy ? "Submitting…" : "Submit welfare request"}</SiteText></button>
          </form>
        </section>
        <section id="welfare-history" className="welfare-surface" aria-labelledby="welfare-history-heading">
          <div className="welfare-section-heading">
            <span className="welfare-symbol"><ClipboardList aria-hidden="true" /></span>
            <div><h2 id="welfare-history-heading"><SiteText>Request history</SiteText></h2><p><SiteText>{review ? "Requests available to you for review." : "Track your requests and read the officer’s response."}</SiteText></p></div>
          </div>
          {records.length > 0 && <div className="welfare-filters">
            <label><SiteText>Search requests</SiteText><input className="field" type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
            <div className="welfare-filter-field"><label htmlFor="welfare-request-status"><SiteText>Status</SiteText></label><select id="welfare-request-status" className="field" value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {statuses.map(status => <option key={status} value={status}>{status === "Open" ? "Awaiting review" : status}</option>)}
            </select></div>
          </div>}
          {!rows.length ? <div className="welfare-empty"><Search aria-hidden="true" /><p><SiteText>{records.length ? "No requests match your filters." : "No welfare requests yet."}</SiteText></p></div> : <ul className="welfare-records">
            {rows.map(record => (
              <li key={record.id} className="welfare-record">
                <div className="welfare-record-meta">
                  <span><CalendarDays aria-hidden="true" size={15} /><time dateTime={record.day}>{record.day}</time></span>
                  <span className="welfare-status" data-status={record.stage}><SiteText>{record.stage === "Open" ? "Awaiting review" : record.stage}</SiteText></span>
                </div>
                {record.author !== member && <strong>{record.label}</strong>}
                <p className="welfare-record-copy">{record.detail}</p>
                {record.amount != null && <p><SiteText>Amount</SiteText> <strong>{money(Math.round(Number(record.amount) * 100))}</strong></p>}
                {record.response && <div className="welfare-outcome"><h3><SiteText>Request outcome</SiteText></h3><p className="welfare-record-copy">{record.response}</p></div>}
                <OperationalRegister scope="welfare" caseId={record.id} canWrite={record.stage==="Open"&&(record.author===member||review)} blocked={disabled}/>
                {review && record.stage === "Open" && <details className="welfare-resolve">
                  <summary><SiteText>Record outcome</SiteText></summary>
                  <form className="welfare-form" onSubmit={resolve(record.id)}>
                    <label><SiteText>Outcome</SiteText><textarea className="field" name="detail" required minLength={3} maxLength={1200} rows={3} /></label>
                    <button type="submit" className="btn btn-primary" disabled={disabled}><SiteText>Close request</SiteText></button>
                  </form>
                </details>}
              </li>
            ))}
          </ul>}
        </section>
      </div>
    </main>
  );
}
