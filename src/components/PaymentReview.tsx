"use client";

import { ArrowUpRight, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { money } from "@/app/dashboard/finance/ledger";

export type PaymentReviewItem = {
  id: string;
  submitted_by?: string;
  member: string;
  member_name: string;
  amount: number;
  paid_on: string;
  reference: string;
  allocations: { period: string; amount: number; obligation_seq?: number; obligation_label?: string }[];
  proof_path: string | null;
  status: string;
  decision: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export type ReviewDecision = "Approved" | "Rejected" | "Already recorded";

type Props = {
  items: PaymentReviewItem[];
  pendingCount: number;
  viewerId: string;
  canApprove: boolean;
  busy: boolean;
  paused: boolean;
  loadProof: (path: string) => Promise<string>;
  onDecide: (id: string, action: ReviewDecision, reason: string, receipt: number | null) => Promise<void>;
};

const pageSize = 12;
const decisions: Record<ReviewDecision, string> = {
  Approved: "Approve and post",
  Rejected: "Reject payment",
  "Already recorded": "Link existing receipt",
};
const currency = (amount: number) => money(Math.round(Number(amount) * 100));

export default function PaymentReview({ items, pendingCount, viewerId, canApprove, busy, paused, loadProof, onDecide }: Props) {
  const [filter, setFilter] = useState("Pending");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [action, setAction] = useState<ReviewDecision | "">("");
  const [reason, setReason] = useState("");
  const [receipt, setReceipt] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [proofError, setProofError] = useState("");
  const [proofLoading, setProofLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const proofRequest = useRef(0);

  const filtered = items.filter(item =>
    (filter === "All" || (filter === "Reviewed" ? item.status !== "Pending" : item.status === "Pending"))
    && [item.member_name, item.reference].some(text => text.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const selected = items.find(item => item.id === selectedId);
  const own = selected?.member === viewerId || selected?.submitted_by === viewerId;
  const canDecide = Boolean(selected?.status === "Pending" && canApprove && !own);
  const canLink = selected && !selected.allocations.some(allocation => allocation.obligation_seq);

  useEffect(() => {
    if (selectedId && !dialog.current?.open) dialog.current?.showModal();
    if (!selectedId && dialog.current?.open) dialog.current.close();
  }, [selectedId]);

  function open(item: PaymentReviewItem) {
    proofRequest.current++;
    setSelectedId(item.id);
    setAction("");
    setReason("");
    setReceipt("");
    setProofUrl("");
    setProofError("");
    setProofLoading(false);
    setDecisionError("");
  }

  function close() {
    proofRequest.current++;
    setSelectedId("");
  }

  async function showProof(path: string) {
    const request = ++proofRequest.current;
    setProofLoading(true);
    setProofError("");
    try {
      const url = await loadProof(path);
      if (request === proofRequest.current) setProofUrl(url);
    } catch {
      if (request === proofRequest.current) setProofError("Payment proof could not be loaded. Try again.");
    } finally {
      if (request === proofRequest.current) setProofLoading(false);
    }
  }

  async function confirmDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !canDecide || !action || busy || paused) return;
    if (reason.trim().length < 3) {
      setDecisionError("Enter a reason with at least three characters.");
      return;
    }
    if (action === "Already recorded" && (!canLink || !Number.isSafeInteger(Number(receipt)) || Number(receipt) < 1)) {
      setDecisionError("Enter a valid ledger receipt number.");
      return;
    }
    setDecisionError("");
    try {
      await onDecide(selected.id, action, reason.trim(), action === "Already recorded" ? Number(receipt) : null);
      close();
      requestAnimationFrame(() => heading.current?.focus());
    } catch (error) {
      setDecisionError(error instanceof Error ? error.message : "Decision unavailable.");
    }
  }

  return (
    <section className="payment-review-register" aria-labelledby="payment-review-queue">
      <div className="payment-review-heading">
        <h2 tabIndex={-1} ref={heading} id="payment-review-queue">Payment queue</h2>
        <span>{pendingCount.toLocaleString("en-NG")} awaiting review</span>
      </div>
      <div className="payment-review-filters">
        <label className="payment-review-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search payments</span>
          <input type="search" placeholder="Search member or reference" value={query} onChange={event => {
            setQuery(event.target.value);
            setPage(1);
          }} />
        </label>
        <label>
          <span className="sr-only" id="payment-review-status">Payment status</span>
          <select aria-labelledby="payment-review-status" value={filter} onChange={event => {
            setFilter(event.target.value);
            setPage(1);
          }}>
            <option value="Pending">Awaiting review</option>
            <option value="Reviewed">Reviewed</option>
            <option value="All">All payments</option>
          </select>
        </label>
      </div>
      {pendingCount > items.filter(item => item.status === "Pending").length && (
        <p className="payment-review-empty">The register shows the most recent submissions. Earlier pending payments appear as newer ones are reviewed.</p>
      )}
      {!filtered.length && (
        <p className="payment-review-empty">{query.trim() ? "No payments match your search." : filter === "Pending" ? "No payments awaiting review." : "No payments in this view."}</p>
      )}
      {!!filtered.length && (
        <table className="payment-review-table" role="table" aria-labelledby="payment-review-queue">
          <thead role="rowgroup"><tr role="row">
            {["Member and reference", "Date paid", "Amount", "Status", "Action"].map(label => <th role="columnheader" key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">
            {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(item => {
              const reviewable = item.status === "Pending" && canApprove && item.member !== viewerId && item.submitted_by !== viewerId;
              const label = reviewable ? "Review payment" : "View details";
              return (
                <tr key={item.id} role="row">
                  <td role="cell" className="payment-review-member"><strong>{item.member_name}</strong><small>{item.reference}</small></td>
                  <td role="cell"><span className="payment-review-cell-label">Date paid</span><time dateTime={item.paid_on}>{item.paid_on}</time></td>
                  <td role="cell" className="payment-review-amount"><span className="payment-review-cell-label">Amount</span>{currency(item.amount)}</td>
                  <td role="cell" className="payment-review-status-cell"><span className="finance-status" data-state={item.status}>{item.status}</span></td>
                  <td role="cell" className="payment-review-action">
                    <button className={reviewable ? "payment-review-primary" : "payment-review-secondary"} type="button" onClick={() => open(item)}
                      aria-label={label + " for " + item.member_name + ", " + item.reference}>{label}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {totalPages > 1 && <nav className="payment-review-actions" aria-label="Payment queue pages">
        <button className="payment-review-secondary" type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span>Page {currentPage} of {totalPages}</span>
        <button className="payment-review-secondary" type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav>}

      <dialog className="payment-review-dialog" ref={dialog} aria-labelledby="payment-review-dialog-title"
        onCancel={event => { if (busy) event.preventDefault(); }} onClose={close}>
        <div className="payment-review-dialog-body">
          <div className="payment-review-heading">
            <h2 id="payment-review-dialog-title">{canDecide ? "Review payment" : "Payment details"}</h2>
            <button type="button" className="payment-review-secondary payment-review-close" aria-label="Close" disabled={busy} onClick={close}><X size={20} aria-hidden="true" /></button>
          </div>
          {selected ? (
            <>
              <dl className="payment-review-evidence">
                <div><dt>Member</dt><dd>{selected.member_name}</dd></div>
                <div><dt>Amount</dt><dd>{currency(selected.amount)}</dd></div>
                <div><dt>Date paid</dt><dd><time dateTime={selected.paid_on}>{selected.paid_on}</time></dd></div>
                <div><dt>Bank reference</dt><dd>{selected.reference}</dd></div>
              </dl>
              <section aria-labelledby="payment-review-allocation">
                <h3 id="payment-review-allocation">Payment allocation</h3>
                <ul className="payment-review-allocation">
                  {selected.allocations.map((allocation, index) => (
                    <li key={allocation.period + "-" + (allocation.obligation_seq ?? index)}>
                      <span><strong>{allocation.obligation_label || "Unallocated historical payment"}</strong><small>{allocation.period.slice(0, 7)}</small></span>
                      <span>{currency(allocation.amount)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              {selected.proof_path && (
                <div className="payment-review-proof">
                  {proofUrl ? <a className="payment-review-secondary" href={proofUrl} target="_blank" rel="noopener noreferrer">Open receipt <ArrowUpRight size={16} aria-hidden="true" /></a>
                    : <button type="button" className="payment-review-secondary" disabled={proofLoading} onClick={() => selected.proof_path && void showProof(selected.proof_path)}>{proofLoading ? "Loading receipt…" : "View payment proof"}</button>}
                  {proofError && <p role="alert">{proofError}</p>}
                </div>
              )}
              {selected.decision && <p><strong>Decision</strong> · {selected.decision}</p>}
              {selected.status === "Pending" && !canDecide && (
                <p>{own ? "This payment requires another officer’s independent review." : "A verified administrator or Financial Secretary can record the decision."}</p>
              )}
              {canDecide && (
                <form className="payment-review-decision" onSubmit={confirmDecision}>
                  <label htmlFor="review-payment-decision">Decision</label>
                  <select id="review-payment-decision" required value={action} onChange={event => setAction(event.target.value as ReviewDecision | "")}>
                    <option value="">Choose a decision</option>
                    <option value="Approved">{decisions.Approved}</option>
                    <option value="Rejected">{decisions.Rejected}</option>
                    {canLink && <option value="Already recorded">{decisions["Already recorded"]}</option>}
                  </select>
                  {action === "Approved" && <p>Confirm the amount and reference against the bank statement. Approval posts this payment to the ledger.</p>}
                  {action === "Already recorded" && (
                    <><label htmlFor="review-receipt-number">Existing ledger receipt number</label>
                      <input id="review-receipt-number" type="number" min="1" step="1" inputMode="numeric" required value={receipt} onChange={event => setReceipt(event.target.value)} /></>
                  )}
                  <label htmlFor="review-decision-reason">Reason</label>
                  <textarea id="review-decision-reason" required minLength={3} maxLength={300} rows={3} value={reason} onChange={event => setReason(event.target.value)} />
                  {decisionError && <p role="alert" className="payment-review-error">{decisionError}</p>}
                  {paused && <p role="status">Recording decisions is paused while the queue reconnects.</p>}
                  <div className="payment-review-actions">
                    <button type="button" className="payment-review-secondary" disabled={busy} onClick={close}>Cancel</button>
                    <button type="submit" className="payment-review-primary" disabled={busy || paused || !action}>{busy ? "Recording…" : "Confirm decision"}</button>
                  </div>
                </form>
              )}
            </>
          ) : <p>This submission is no longer in the current register.</p>}
        </div>
      </dialog>
    </section>
  );
}
