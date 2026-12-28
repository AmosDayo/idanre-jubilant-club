"use client";

import { ArrowDownRight, CalendarDays, CreditCard, Plus, Search, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { startAutoRefresh } from "@/lib/auto-refresh";
import { createClient } from "@/lib/supabase/client";
import { money, today } from "../finance/ledger";
import "./billing.css";

type Member = { id: string; name: string; in_batch: boolean };
type Charge = {
  seq: number;
  member: string;
  name: string | null;
  kind: "Dues" | "Levy";
  note: string;
  day: string;
  amount: number;
  paid: number;
  legacy_unallocated: number;
  month_remaining: number;
  member_charges: number;
  pending: boolean;
  payment_recorded: boolean;
  closed: boolean | null;
  active: boolean;
};
type Billing = {
  charges: Charge[];
  members: Member[];
  closed: string | null;
  billed: number;
  collected: number;
  outstanding: number;
};
type Assignment = {
  p_period: string;
  p_day: string;
  p_kind: string;
  p_amount: string;
  p_note: string;
  p_members: string[];
  p_all: boolean;
  p_token: string;
};
type Review = { assignment: Assignment; recipients: Member[]; skipped: { member: Member; reason: string }[] };
type Status = "Unpaid" | "Partly paid" | "Paid" | "Awaiting review" | "Needs allocation";
const statuses: Status[] = ["Unpaid", "Partly paid", "Paid", "Awaiting review", "Needs allocation"];
const pageSize = 20;
const currency = (amount: number | string) => money(Math.round(Number(amount) * 100));
const monthName = (month: string) => new Date(month + "-01T12:00:00Z").toLocaleDateString("en-NG", {
  month: "long", year: "numeric", timeZone: "UTC",
});
function monthEnd(month: string) {
  const date = new Date(month + "-01T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.toISOString().slice(0, 10);
}

function balanceOf(charge: Charge) {
  // A legacy payment can be attributed exactly when it covers the whole
  // month or there is only one charge. Otherwise keep the amount unallocated.
  if (Number(charge.month_remaining) <= 0) return 0;
  if (Number(charge.legacy_unallocated) > 0) {
    if (Number(charge.member_charges) === 1) return Number(charge.month_remaining);
    if (Number(charge.paid) < Number(charge.amount)) return null;
  }
  return Math.max(0, Math.round((Number(charge.amount) - Number(charge.paid)) * 100) / 100);
}

function statusOf(charge: Charge, balance: number | null): Status {
  if (charge.pending) return "Awaiting review";
  if (balance === null) return "Needs allocation";
  if (balance === 0) return "Paid";
  return balance < Number(charge.amount) ? "Partly paid" : "Unpaid";
}

export default function BillingWorkspace({ settings, paused, workspaceError }: { settings: ReactNode; paused: boolean; workspaceError: string }) {
  const db = useMemo(() => createClient(), []);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [result, setResult] = useState<{ month: string; data: Billing } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"assign" | "charge" | null>(null);
  const [selected, setSelected] = useState<Charge | null>(null);
  const [kind, setKind] = useState("Dues");
  const [audience, setAudience] = useState("selected");
  const [members, setMembers] = useState<string[]>([]);
  const [memberQuery, setMemberQuery] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(today);
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef({ id: 0 }).current;
  const submitting = useRef(false);
  const editToken = useRef("");
  const data = result?.month === month ? result.data : null;
  const disabled = paused || busy || Boolean(loadError) || !data;

  const load = useCallback(async () => {
    const id = ++request.id;
    if (!/^\d{4}-\d{2}$/.test(month) || month < "1900-01" || month > "9999-12") {
      setLoadError("Choose a valid billing month.");
      return;
    }
    const response = await db.rpc("club_billing_read", { p_period: month + "-01" });
    if (id !== request.id) return;
    if (response.error || !response.data) {
      setLoadError("Billing records are temporarily unavailable. Try refreshing the list.");
      return;
    }
    setResult({ month, data: response.data as Billing });
    setLoadError("");
  }, [db, month, request]);

  useEffect(() => {
    void load();
    const stop = startAutoRefresh(load, 30000, false);
    return () => { request.id++; stop(); };
  }, [load, request]);

  useEffect(() => {
    if (mode && !dialog.current?.open) dialog.current?.showModal();
    if (!mode && dialog.current?.open) dialog.current.close();
  }, [mode]);

  const rows = (data?.charges ?? []).map(charge => {
    const balance = balanceOf(charge);
    return { charge, balance, status: statusOf(charge, balance) };
  });
  const visible = rows.filter(({ charge, status }) =>
    (filter === "all" || status === filter) &&
    [charge.name, charge.note, charge.kind, "IJC-" + charge.seq].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const activeCharge = data?.charges.find(charge => charge.seq === selected?.seq);
  const selectedCharge = activeCharge ?? selected;
  const canEdit = Boolean(activeCharge?.active && !activeCharge.closed && !activeCharge.pending && !activeCharge.payment_recorded);
  const duesMembers = new Set(rows.filter(({ charge }) => charge.kind === "Dues").map(({ charge }) => charge.member));
  const activeMembers = data?.members ?? [];
  const recipients = activeMembers.filter(member => audience === "all" ? member.in_batch : members.includes(member.id));
  const billable = recipients.filter(member => kind !== "Dues" || !duesMembers.has(member.id));
  const matching = activeMembers.filter(member => member.name.toLowerCase().includes(memberQuery.trim().toLowerCase()));
  const skipped = audience === "all" ? activeMembers.length - billable.length : recipients.length - billable.length;
  const monthClosed = Boolean(data?.closed && monthEnd(month) <= data.closed);

  function openAssign() {
    setKind("Dues");
    setAudience("selected");
    setMembers([]);
    setMemberQuery("");
    setAmount("");
    setNote("Membership dues " + month);
    setDay(today());
    setReview(null);
    setDialogError("");
    setMode("assign");
  }

  function openCharge(charge: Charge) {
    setSelected(charge);
    setAmount(String(charge.amount));
    setNote(charge.note);
    setReason("");
    setDialogError("");
    editToken.current = crypto.randomUUID();
    setMode("charge");
  }

  function prepareAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (billable.length < 1 || billable.length > 500) {
      setDialogError("Select between 1 and 500 eligible members.");
      return;
    }
    setDialogError("");
    setReview({
      assignment: {
        p_period: month + "-01", p_day: day, p_kind: kind, p_amount: amount,
        p_note: note.trim(), p_members: billable.map(member => member.id), p_all: audience === "all",
        p_token: crypto.randomUUID(),
      },
      recipients: billable,
      skipped: (audience === "all" ? activeMembers : recipients)
        .filter(member => !billable.includes(member))
        .map(member => ({
          member,
          reason: kind === "Dues" && duesMembers.has(member.id) ? "Dues already assigned" : "Outside batch eligibility",
        })),
    });
  }

  async function save(name: string, values: Assignment | Record<string, string | number>) {
    if (disabled || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setDialogError("");
    setNotice("");
    try {
      const response = await db.rpc(name, values);
      if (response.error) throw response.error;
      setMode(null);
      setNotice(name === "club_billing_assign" ? "Charges assigned." : "Charge updated. The original entry remains in the audit trail.");
      await load();
    } catch (error) {
      const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Billing change could not be saved.";
      setDialogError(message);
      await load();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCharge || !canEdit) return;
    void save("club_billing_correct", {
      p_seq: selectedCharge.seq, p_amount: amount, p_note: note.trim(), p_reason: reason.trim(), p_token: editToken.current,
    });
  }

  return (
    <main id="main-content" className="billing-workspace">
      <header className="billing-hero">
        <div>
          <h1 className="serif">Billing</h1>
          <p>Assign dues and levies, track collections and correct charges.</p>
        </div>
        <button type="button" className="billing-primary" disabled={disabled || monthClosed} onClick={openAssign}>
          <Plus size={19} aria-hidden="true" /> Assign charge
        </button>
      </header>

      <section className="billing-summary" aria-labelledby="billing-period">
        <div className="billing-section-heading">
          <h2 id="billing-period">{month ? monthName(month) : "Billing month"}</h2>
          <label className="billing-month">
            <CalendarDays size={17} aria-hidden="true" />
            <span className="sr-only">Billing month</span>
            <input type="month" min="1900-01" max="9999-12" value={month} onChange={event => {
              setMonth(event.target.value);
              setPage(1);
              setNotice("");
              setLoadError("");
            }} />
          </label>
        </div>
        <dl className="billing-metrics">
          {[
            { label: "Billed", total: data?.billed, Icon: Wallet },
            { label: "Collected", total: data?.collected, Icon: CreditCard },
            { label: "Outstanding", total: data?.outstanding, Icon: ArrowDownRight },
          ].map(({ label, total, Icon }) => (
            <div key={label}>
              <dt><Icon size={17} aria-hidden="true" />{label}</dt>
              <dd>{total === undefined ? "—" : currency(total)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {workspaceError && <p className="billing-error" role="alert">{workspaceError}</p>}
      {notice && <p className="billing-notice" role="status">{notice}</p>}
      {loadError && <div className="billing-error" role="alert">{loadError} <button type="button" className="billing-secondary" onClick={() => void load()}>Refresh list</button></div>}
      {monthClosed && <p className="billing-notice">This billing month is closed.</p>}

      <section className="billing-register" aria-labelledby="assigned-charges">
        <div className="billing-section-heading"><h2 id="assigned-charges">Assigned charges</h2></div>
        <div className="billing-filters">
          <label className="billing-search">
            <Search size={18} aria-hidden="true" /><span className="sr-only">Search charges</span>
            <input type="search" placeholder="Search member or charge" value={query} onChange={event => {
              setQuery(event.target.value);
              setPage(1);
            }} />
          </label>
          <label><span className="sr-only">Payment status</span>
            <select value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
              <option value="all">All payment statuses</option>
              {statuses.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        {!data && !loadError && <p className="billing-empty" role="status">Loading charges…</p>}
        {data && !visible.length && <p className="billing-empty">{rows.length ? "No charges match your filters." : "No charges assigned this month."}</p>}
        {!!visible.length && (
          <table className="billing-table" role="table" aria-labelledby="assigned-charges">
            <thead role="rowgroup"><tr role="row">
              {["Member and charge", "Amount", "Balance", "Payment status", "Action"].map(label => <th key={label} role="columnheader" scope="col">{label}</th>)}
            </tr></thead>
            <tbody role="rowgroup">
              {visible.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(({ charge, balance, status }) => {
                const action = charge.pending ? "Review payment" : charge.payment_recorded || charge.closed ? "Review correction" : charge.active ? "Edit charge" : "View details";
                return (
                  <tr key={charge.seq} role="row">
                    <td role="cell" className="billing-member"><strong>{charge.name || "Former member"}</strong><small>{charge.kind} · {charge.note}</small></td>
                    <td role="cell" className="billing-amount"><span className="billing-cell-label">Amount</span>{currency(charge.amount)}</td>
                    <td role="cell" className="billing-amount"><span className="billing-cell-label">Balance</span>{balance === null ? "—" : currency(balance)}</td>
                    <td role="cell" className="billing-status-cell"><span className="billing-status" data-status={status}>{status}</span></td>
                    <td role="cell" className="billing-action">
                      <button type="button" className="billing-secondary" onClick={() => openCharge(charge)} aria-label={action + " for " + (charge.name || "former member") + ", IJC-" + charge.seq}>
                        {action}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {totalPages > 1 && <nav className="billing-pagination" aria-label="Charge list pages">
          <button type="button" className="billing-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage} of {totalPages}</span>
          <button type="button" className="billing-secondary" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</button>
        </nav>}
      </section>

      {settings}

      <dialog ref={dialog} className="billing-dialog" aria-labelledby="billing-dialog-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => setMode(null)}>
        {mode && <div className="billing-dialog-inner">
          <div className="billing-section-heading">
            <h2 id="billing-dialog-title">{mode === "assign" ? review ? "Review charges" : "Assign charge" : canEdit ? "Edit charge" : "Charge details"}</h2>
            <button type="button" className="billing-close" aria-label="Close" disabled={busy} onClick={() => setMode(null)}><X size={21} aria-hidden="true" /></button>
          </div>
          {dialogError && <p className="billing-error" role="alert">{dialogError}</p>}
          {mode === "assign" && (review ? (
            <>
              <p>{monthName(month)} · {review.assignment.p_kind} · {review.assignment.p_note}</p>
              <p><strong>{review.assignment.p_members.length} {review.assignment.p_members.length === 1 ? "member" : "members"}</strong> · {currency(review.assignment.p_amount)} each</p>
              <p><strong>Total {currency(Number(review.assignment.p_amount) * review.assignment.p_members.length)}</strong></p>
              <details className="billing-review-members" open>
                <summary>Recipients</summary>
                <ul>{review.recipients.map(member => <li key={member.id}>{member.name}</li>)}</ul>
              </details>
              {review.skipped.length > 0 && <details className="billing-review-members">
                <summary>Skipped members ({review.skipped.length})</summary>
                <ul>{review.skipped.map(({ member, reason }) => <li key={member.id}>{member.name} · {reason}</li>)}</ul>
              </details>}
              <div className="billing-form-actions">
                <button type="button" className="billing-secondary" disabled={busy} onClick={() => { setReview(null); setDialogError(""); }}>Back</button>
                <button type="button" className="billing-primary" disabled={disabled} onClick={() => void save("club_billing_assign", review.assignment)}>{busy ? "Assigning…" : "Confirm assignment"}</button>
              </div>
            </>
          ) : (
            <form onSubmit={prepareAssignment}>
              <p>Billing month <strong>{monthName(month)}</strong></p>
              <div className="billing-field-grid">
                <label><span id="billing-charge-type">Charge type</span><select aria-labelledby="billing-charge-type" value={kind} onChange={event => {
                  setKind(event.target.value);
                  if (!note || note === "Membership dues " + month) setNote(event.target.value === "Dues" ? "Membership dues " + month : "");
                }}><option>Dues</option><option>Levy</option></select></label>
                <label>Effective date<input type="date" required max={today()} min="1900-01-01" value={day} onChange={event => setDay(event.target.value)} /></label>
                <label>Amount per member (₦)<input type="number" required min=".01" max="9999999999.99" step=".01" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /></label>
                <label>Charge description<input required minLength={2} maxLength={180} value={note} onChange={event => setNote(event.target.value)} /></label>
              </div>
              <label><span id="billing-recipients">Recipients</span><select aria-labelledby="billing-recipients" value={audience} onChange={event => setAudience(event.target.value)}>
                <option value="selected">Choose members</option><option value="all">All eligible members</option>
              </select></label>
              {audience === "all" ? <p className="billing-help">Includes active club members who joined by the first day of the billing month.</p> : <fieldset className="billing-member-picker">
                <legend>Members</legend>
                <label><span className="sr-only">Find a member</span><input type="search" placeholder="Find a member" value={memberQuery} onChange={event => setMemberQuery(event.target.value)} /></label>
                <div className="billing-member-options">
                  {matching.map(member => {
                    const alreadyBilled = kind === "Dues" && duesMembers.has(member.id);
                    return <label key={member.id}><input type="checkbox" checked={members.includes(member.id)} disabled={alreadyBilled} onChange={event => {
                      setMembers(event.target.checked ? [...members, member.id] : members.filter(id => id !== member.id));
                    }} /><span>{member.name}{alreadyBilled && <small>Dues already assigned</small>}</span></label>;
                  })}
                  {!matching.length && <p>No matching members.</p>}
                </div>
              </fieldset>}
              <p className="billing-help">{billable.length} to charge{skipped > 0 ? " · " + skipped + " skipped" : ""}</p>
              <div className="billing-form-actions"><button type="submit" className="billing-primary" disabled={disabled || !billable.length}>Review charges</button></div>
            </form>
          ))}
          {mode === "charge" && selectedCharge && (
            <>
              <p><strong>{selectedCharge.name || "Former member"}</strong> · IJC-{selectedCharge.seq}</p>
              <p>{selectedCharge.kind} · {selectedCharge.note} · {currency(selectedCharge.amount)}</p>
              {canEdit ? (
                <form onSubmit={correct} onChange={() => { editToken.current = crypto.randomUUID(); }}>
                  <div className="billing-field-grid">
                    <label>Revised amount (₦)<input type="number" required min=".01" max="9999999999.99" step=".01" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /></label>
                    <label>Charge description<input required minLength={2} maxLength={180} value={note} onChange={event => setNote(event.target.value)} /></label>
                  </div>
                  <label>Reason for correction<textarea required minLength={3} maxLength={180} rows={2} value={reason} onChange={event => setReason(event.target.value)} /></label>
                  <p className="billing-help">Amount changes from {currency(selectedCharge.amount)} to {amount ? currency(amount) : "—"}. The membership and billing month stay the same.</p>
                  <div className="billing-form-actions"><button type="submit" className="billing-primary" disabled={disabled}>{busy ? "Saving…" : "Save correction"}</button></div>
                </form>
              ) : selectedCharge.pending ? (
                <p>Review the payment submission or online checkout before editing this charge. <Link href="/dashboard/payments">Open payment review</Link></p>
              ) : selectedCharge.closed ? (
                <p>This charge is in a closed period. <Link href="/dashboard/finance/audit">Open the audit trail</Link> to review the original entry.</p>
              ) : selectedCharge.payment_recorded ? (
                <p>Review the receipt and payment allocation before making a correction. <Link href="/dashboard/finance/transactions">View transactions</Link> or <Link href="/dashboard/finance/refunds">open refunds</Link> if money must be returned.</p>
              ) : <p>{activeCharge ? "This member is no longer active." : "This charge is no longer available for editing. Refresh the list to see the latest entry."}</p>}
            </>
          )}
        </div>}
      </dialog>
    </main>
  );
}
