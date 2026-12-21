import { ArrowDownLeft, ArrowUpRight, Download, HeartHandshake, Printer, Receipt, Search, Wallet } from "lucide-react";
import { SiteText } from "@/components/SiteLanguage";
import { cash, money, value, type Entry } from "./ledger";

type Props = {
  rows: Entry[];
  count: number;
  summary: { inflows: number; outflows: number; net: number };
  search: string;
  period: string;
  type: string;
  types: string[];
  mine: boolean;
  page: number;
  pages: number;
  error: string;
  onSearch: (value: string) => void;
  onPeriod: (value: string) => void;
  onType: (value: string) => void;
  onMine: (value: boolean) => void;
  onReset: () => void;
  onPage: (value: number) => void;
  onExport: () => void;
};

export default function WelfareFund(props: Props) {
  const { rows, count, summary, search, period, type, types, mine, page, pages, error } = props;
  const filtered = Boolean(search || period || type || mine);

  return (
    <main id="main-content" tabIndex={-1} className="welfare-workspace welfare-fund-workspace">
      <header className="welfare-hero">
        <div>
          <h1><SiteText>Welfare fund</SiteText></h1>
          <p><SiteText>Track contributions and expenses posted to the welfare fund.</SiteText></p>
        </div>
        <span className="welfare-hero-symbol"><HeartHandshake aria-hidden="true" /></span>
      </header>
      {error && <p className="welfare-feedback" role="alert">{error}</p>}
      <dl className="welfare-metrics" aria-label="Welfare cash movement">
        {([
          ["Cash received", summary.inflows, ArrowDownLeft],
          ["Cash paid out", summary.outflows, ArrowUpRight],
          ["Net cash movement", summary.net, Wallet],
        ] as const).map(([label, amount, Icon]) => <div className="welfare-metric" key={label}><Icon aria-hidden="true" /><div><dt><SiteText>{label}</SiteText></dt><dd>{money(amount)}</dd></div></div>)}
      </dl>
      <section className="welfare-surface" aria-labelledby="welfare-fund-activity">
        <div className="welfare-surface-top">
          <div className="welfare-section-heading"><span className="welfare-symbol"><Receipt aria-hidden="true" /></span><div><h2 id="welfare-fund-activity"><SiteText>Fund activity</SiteText></h2><p><SiteText>Totals reflect the current filters.</SiteText></p></div></div>
          {count > 0 && <div className="welfare-actions">
            <button type="button" className="btn btn-outline" onClick={props.onExport}><Download size={16} aria-hidden="true" /> CSV</button>
            <button type="button" className="btn btn-outline" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> <SiteText>Print</SiteText></button>
          </div>}
        </div>
        <div className="welfare-filters welfare-fund-filters">
          <label><SiteText>Search records</SiteText><input type="search" className="field" value={search} onChange={event => props.onSearch(event.target.value)} /></label>
          <label><SiteText>Year or month</SiteText><input className="field" inputMode="decimal" placeholder="YYYY or YYYY-MM" value={period} onChange={event => props.onPeriod(event.target.value)} /></label>
          <label><SiteText>Transaction type</SiteText><select className="field" value={type} onChange={event => props.onType(event.target.value)}><option value="">All transaction types</option>{types.map(item => <option key={item}>{item}</option>)}</select></label>
        </div>
        <div className="welfare-filter-controls welfare-actions">
          <label><input type="checkbox" checked={mine} onChange={event => props.onMine(event.target.checked)} /> <SiteText>My records</SiteText></label>
          {filtered && <button type="button" className="btn btn-outline" onClick={props.onReset}><SiteText>Reset filters</SiteText></button>}
        </div>
        {!rows.length ? <div className="welfare-empty"><Search aria-hidden="true" /><p><SiteText>{error ? "Records unavailable." : filtered ? "No records match the selected filters." : "No welfare transactions yet."}</SiteText></p></div> : <ul className="welfare-records">
          {rows.map(entry => (
            <li key={entry.seq} className="welfare-record welfare-fund-record">
              <div><p className="welfare-record-meta"><span>{entry.kind} · IJC-{entry.seq}</span></p><h3>{entry.note.slice("[Welfare] ".length)}</h3><p><time dateTime={entry.day}>{entry.day}</time>{entry.person && <> · {entry.person}</>}</p></div>
              <strong data-direction={Math.sign(cash(entry))}>{cash(entry) > 0 ? "+" : cash(entry) < 0 ? "−" : ""}{money(Math.abs(cash(entry) || value(entry)))}</strong>
            </li>
          ))}
        </ul>}
        {pages > 1 && <div className="welfare-actions welfare-pagination" role="group" aria-label="Fund activity pages">
          <button className="btn btn-outline" type="button" disabled={page === 0} onClick={() => props.onPage(page - 1)}>Previous</button>
          <span role="status">{page + 1} / {pages} · {count} records</span>
          <button className="btn btn-outline" type="button" disabled={page === pages - 1} onClick={() => props.onPage(page + 1)}>Next</button>
        </div>}
      </section>
    </main>
  );
}
