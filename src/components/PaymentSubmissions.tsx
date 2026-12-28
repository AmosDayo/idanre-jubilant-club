"use client";
import { SiteText } from "./SiteLanguage";
import OnlineCheckout from "./OnlineCheckout";
import PaymentReview, {
  type PaymentReviewItem,
  type ReviewDecision,
} from "./PaymentReview";
import "@/app/dashboard/payments/payment-review.css";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Receipt, Wallet, Clock, CheckCircle2 } from "lucide-react";
import "@/app/dashboard/finance/finance-premium.css";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { startAutoRefresh } from "@/lib/auto-refresh";
import { today, money } from "@/app/dashboard/finance/ledger";
type Obligation = {
  seq: number;
  period: string;
  kind: string;
  note: string;
  amount: number;
  paid: number;
  legacy_unallocated: number;
  available: number;
};
type Allocation = { period: string; amount: string; obligation_seq: string };
type Item = PaymentReviewItem;
type Data = {
  verification_required?: boolean;
  can_approve: boolean;
  can_review: boolean;
  admin: boolean;
  pending_count: number;
  rows: Item[];
};
export default function PaymentSubmissions({
  id,
  member,
  beneficiaries = [],
  personal = false,
}: {
  id: string;
  member: boolean;
  beneficiaries?: { id: string; full_name: string }[];
  personal?: boolean;
}) {
  const [data, setData] = useState<Data | null>(null),
    [rows, setRows] = useState<Allocation[]>([
      { period: "", amount: "", obligation_seq: "" },
    ]),
    [date, setDate] = useState(today()),
    [ref, setRef] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [intakeOpen, setIntakeOpen] = useState(false);
  const db = useMemo(() => createClient(), []);
  const submissionId = useRef("");
  const historyRequest = useRef(0);
  const proofInput = useRef<HTMLInputElement>(null);
  const [loadError, setLoadError] = useState(false);
  const [beneficiary, setBeneficiary] = useState(id);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [obligationError, setObligationError] = useState(false);
  useEffect(() => {
    let active = true;
    setObligations([]);
    setRows([{ period: "", amount: "", obligation_seq: "" }]);
    setObligationError(false);
    db.rpc("club_payment_obligations", { p_member: beneficiary }).then((r) => {
      if (active) {
        setObligationError(!!r.error);
        setObligations(r.error ? [] : r.data || []);
        if (!r.error && beneficiary === id) {
          const requested = new URLSearchParams(window.location.search).get(
            "obligation",
          );
          const match = (r.data || []).find(
            (o: Obligation) => String(o.seq) === requested && o.available > 0,
          );
          if (match)
            setRows([
              {
                period: match.period,
                amount: String(match.available),
                obligation_seq: String(match.seq),
              },
            ]);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [beneficiary, db, id]);
  const load = useCallback(async () => {
    const request = ++historyRequest.current;
    const r = await db.rpc("club_payment_list");
    if (request !== historyRequest.current) return;
    if (r.error) {
      setLoadError(true);
      return;
    }
    setLoadError(false);
    const result: Data = r.data;
    if (!personal || !result) {
      setData(result);
      return;
    }
    const ownRows = result.rows.filter((row) => row.member === id);
    setData({
      rows: ownRows,
      pending_count:
        result.can_review || result.verification_required || result.admin
          ? ownRows.filter((row) => row.status === "Pending").length
          : result.pending_count,
      can_approve: false,
      can_review: false,
      admin: false,
    });
  }, [db, id, personal]);
  useEffect(() => startAutoRefresh(load), [load]);
  const total = rows.reduce(
    (s, r) => s + Math.round(Number(r.amount || 0) * 100),
    0,
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (!member && !data?.can_approve)) return;
    if (!Number.isSafeInteger(total) || total <= 0)
      return setMsg("Enter a valid amount.");
    setBusy(true);
    setMsg("");
    try {
      const key = (submissionId.current ||= crypto.randomUUID());
      let path: string | null = null;
      if (file) {
        const ext: Record<string, string> = {
          "application/pdf": "pdf",
          "image/jpeg": "jpg",
          "image/png": "png",
        };
        if (!ext[file.type] || file.size > 5242880)
          throw Error("Choose a PDF, JPG or PNG up to 5 MB.");
        path = id + "/" + key + "." + ext[file.type];
        const up = await db.storage.from("payment-proofs").upload(path, file);
        if (up.error) throw Error("Proof could not be uploaded.");
      }
      const r = await db.rpc("club_payment_submit_obligations", {
        p_member: beneficiary,
        p_id: key,
        p_amount: total / 100,
        p_day: date,
        p_reference: ref,
        p_allocations: rows.map((x) => ({
          period: x.period,
          amount: Number(x.amount),
          obligation_seq: Number(x.obligation_seq),
        })),
        p_proof: path,
      });
      if (r.error)
        throw Error(
          "Submission not accepted. Check the details and whether this reference was already submitted.",
        );
      setRows([{ period: "", amount: "", obligation_seq: "" }]);
      setRef("");
      setFile(null);
      if (proofInput.current) proofInput.current.value = "";
      submissionId.current = "";
      setMsg(
        "Payment submitted. Your balance updates only after verification.",
      );
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Unable to submit payment.");
    } finally {
      setBusy(false);
    }
  }
  async function decide(
    itemId: string,
    action: ReviewDecision,
    reason: string,
    existing: number | null,
  ) {
    if (
      busy ||
      loadError ||
      !data?.can_approve ||
      !data.rows.some(
        (r) =>
          r.id === itemId &&
          r.status === "Pending" &&
          r.member !== id &&
          r.submitted_by !== id &&
          (action !== "Already recorded" ||
            !r.allocations.some((a) => a.obligation_seq)),
      )
    )
      throw Error("This submission is unavailable for review.");
    setBusy(true);
    setMsg("");
    try {
      const response = await db.rpc("club_payment_decide", {
        p_id: itemId,
        p_action: action,
        p_reason: reason,
        p_existing: existing,
      });
      if (response.error)
        throw Error(
          "Decision not recorded. Check for an existing payment, sufficient outstanding charges, a closed period or account verification.",
        );
      setMsg("Decision recorded successfully.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function loadProof(path: string) {
    const result = await db.storage
      .from("payment-proofs")
      .createSignedUrl(path, 60);
    if (result.error || !result.data?.signedUrl)
      throw Error("Proof unavailable.");
    return result.data.signedUrl;
  }

  const reviewing = Boolean(!personal && data?.can_review);
  useEffect(() => {
    if (!reviewing) return;
    function openLinkedIntake() {
      const params = new URLSearchParams(window.location.search);
      const manual = window.location.hash === "#submit-payment";
      if (
        !manual &&
        !params.has("obligation") &&
        params.get("gateway") !== "return"
      )
        return;
      setIntakeOpen(true);
      if (manual)
        requestAnimationFrame(() =>
          document.getElementById("submit-payment")?.scrollIntoView(),
        );
    }
    openLinkedIntake();
    window.addEventListener("hashchange", openLinkedIntake);
    return () => window.removeEventListener("hashchange", openLinkedIntake);
  }, [reviewing]);

  const status = (
    <div id="payment-status" className="premium-kpis payment-kpis scroll-mt-24">
      <article className="premium-kpi">
        <span>
          <Clock size={19} aria-hidden="true" />
        </span>
        <small>Awaiting verification</small>
        <strong>{loadError || !data ? "—" : data.pending_count}</strong>
      </article>
      <article className="premium-kpi">
        <span>
          <CheckCircle2 size={19} aria-hidden="true" />
        </span>
        <small>My reviewed submissions</small>
        <strong>
          {loadError || !data
            ? "—"
            : data.rows.filter((r) => r.status !== "Pending" && r.member === id)
                .length}
        </strong>
      </article>
    </div>
  );
  const intake = (
    <>
      {member && <OnlineCheckout />}
      {(member || data?.can_approve) && (
        <form
          id="submit-payment"
          className="premium-panel payment-form space-y-4 scroll-mt-24"
          onSubmit={submit}
        >
          <div className="premium-section-heading">
            <span className="premium-section-icon">
              <Wallet size={22} />
            </span>
            <div>
              <h2>Submit Payment</h2>
              <p>
                Enter the bank reference and choose which charges this payment
                covers.
              </p>
            </div>
          </div>
          {data?.can_approve && (
            <label className="block">
              Payment beneficiary
              <select
                className="field"
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
              >
                <option value={id}>My own payment</option>
                {beneficiaries
                  .filter((p) => p.id !== id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="block">
            Payment date
            <input
              className="field mt-2"
              type="date"
              required
              max={today()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="block">
            Bank transaction reference
            <input
              className="field mt-2"
              required
              minLength={3}
              maxLength={100}
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            />
          </label>
          <p className="font-semibold">
            Payment allocation — select the specific dues or levy
          </p>
          {rows.map((r, i) => (
            <div
              key={i}
              className="payment-allocation-row grid gap-3 sm:grid-cols-2"
            >
              <label>
                Obligation
                <select
                  className="field"
                  required
                  value={r.obligation_seq}
                  onChange={(e) => {
                    const o = obligations.find(
                      (x) => String(x.seq) === e.target.value,
                    );
                    setRows((old) =>
                      old.map((x, j) =>
                        i === j
                          ? {
                              obligation_seq: e.target.value,
                              period: o?.period || "",
                              amount: "",
                            }
                          : x,
                      ),
                    );
                  }}
                >
                  <option value="">Select dues or levy</option>
                  {obligations
                    .filter(
                      (o) =>
                        o.available > 0 &&
                        !rows.some(
                          (x, j) =>
                            j !== i && x.obligation_seq === String(o.seq),
                        ),
                    )
                    .map((o) => (
                      <option key={o.seq} value={o.seq}>
                        {o.period.slice(0, 7)} · {o.kind}: {o.note} ·{" "}
                        {money(Math.round(o.available * 100))} available
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Amount (₦)
                <input
                  className="field"
                  type="number"
                  min=".01"
                  max={
                    obligations.find((o) => String(o.seq) === r.obligation_seq)
                      ?.available
                  }
                  step=".01"
                  required
                  value={r.amount}
                  onChange={(e) =>
                    setRows((old) =>
                      old.map((x, j) =>
                        i === j ? { ...x, amount: e.target.value } : x,
                      ),
                    )
                  }
                />
              </label>
              {rows.length > 1 && (
                <button
                  className="btn btn-outline"
                  type="button"
                  onClick={() =>
                    setRows((old) => old.filter((_, j) => i !== j))
                  }
                >
                  Remove allocation
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn btn-outline"
            disabled={rows.length >= 24}
            onClick={() =>
              setRows((old) => [
                ...old,
                { period: "", amount: "", obligation_seq: "" },
              ])
            }
          >
            Add another obligation
          </button>
          {obligationError && (
            <p role="alert">
              Obligations unavailable. Reload before submitting.
            </p>
          )}
          {obligations.some((o) => o.legacy_unallocated > 0) && (
            <p className="finance-info">
              Historical payments are not assigned to individual charges.
              Available amounts are conservatively reduced by unallocated
              historical payments.
            </p>
          )}
          <div className="payment-total">
            <span>Total allocated</span>
            <strong>{money(total)}</strong>
          </div>
          <label className="block">
            Proof of payment (optional)
            <input
              ref={proofInput}
              className="field mt-2"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <p className="text-sm">
            Upload only the receipt for this payment, not your full bank
            statement.
          </p>
          <button
            className="btn btn-primary w-full sm:w-auto"
            disabled={
              busy || obligationError || rows.some((r) => !r.obligation_seq)
            }
          >
            {busy ? "Submitting…" : "Submit payment for approval"}
          </button>
        </form>
      )}
    </>
  );

  if (!data && !loadError && !personal) {
    return (
      <section className="payment-review-hero">
        <h1 className="serif">Payments</h1>
        <p role="status">Connecting to payments…</p>
      </section>
    );
  }

  return (
    <div
      className={
        "finance-premium payment-workspace premium-admin finance-task-workspace" +
        (reviewing ? " payment-review" : "")
      }
    >
      {!personal && (
        <header
          className={
            reviewing ? "payment-review-hero" : "finance-banner premium-hero"
          }
        >
          <div>
            <h1 className="serif">
              {reviewing ? "Payment review" : "Submit & track payments"}
            </h1>
            <p>
              {reviewing
                ? "Check member payments against bank records before posting."
                : "Submit a completed payment and track its verification."}
            </p>
          </div>
          {!reviewing && (
            <div className="premium-hero-emblem">
              <Receipt size={42} aria-hidden="true" />
            </div>
          )}
        </header>
      )}
      {!reviewing && !personal && status}
      {!personal && !reviewing && !(member || data?.can_approve) && (
        <p className="finance-info">
          Payment submission is available to active member accounts.
        </p>
      )}
      {msg && (
        <p role="status" className="panel p-4">
          <SiteText>{msg}</SiteText>
        </p>
      )}
      {!reviewing && (
        <>
          {intake}
          {(member || data?.can_approve) && (
            <p className="finance-info">
              Please submit each bank transaction only once.
            </p>
          )}
        </>
      )}
      {personal && status}
      {loadError && (
        <p role="alert" className="finance-info">
          Payment history is temporarily unavailable. We will retry
          automatically.
        </p>
      )}
      {!data && !loadError && (
        <p role="status">Connecting to payment history…</p>
      )}
      {data?.admin && !data.can_review && (
        <p className="finance-info">
          Verify your administrator access to view payment evidence and record
          decisions.
        </p>
      )}
      {data?.verification_required && (
        <section className="panel p-5" role="status">
          <h2 className="serif text-2xl">Verify your officer access</h2>
          <p className="mt-2">
            There are {data.pending_count} payments awaiting verification.
            Confirm your identity with your authenticator before viewing or
            approving payment details.
          </p>
          <Link className="btn btn-primary mt-3" href="/dashboard/office">
            Verify my office access
          </Link>
        </section>
      )}
      {data && (
        <div id="payment-register" className="scroll-mt-24">
          {reviewing ? (
            <PaymentReview
              items={data.rows}
              pendingCount={data.pending_count}
              viewerId={id}
              canApprove={data.can_approve}
              busy={busy}
              paused={loadError}
              loadProof={loadProof}
              onDecide={decide}
            />
          ) : (
            <section className="premium-panel space-y-4">
              <div className="premium-section-heading">
                <span className="premium-section-icon">
                  <Receipt size={21} aria-hidden="true" />
                </span>
                <h2>My payment submissions</h2>
              </div>
              {!data.rows.length && (
                <p className="py-4">No payment submissions recorded yet.</p>
              )}
              {data.rows.map((item) => (
                <article
                  key={item.id}
                  className="payment-record premium-payment-record space-y-3"
                >
                  <div className="payment-record-heading">
                    <div>
                      <small>{item.member_name}</small>
                      <strong>{money(Math.round(item.amount * 100))}</strong>
                    </div>
                    <span className="finance-status" data-state={item.status}>
                      {item.status}
                    </span>
                  </div>
                  <p className="break-words">
                    Paid {item.paid_on} · Reference: {item.reference}
                  </p>
                  <ul>
                    {item.allocations.map((a, index) => (
                      <li key={a.period + "-" + (a.obligation_seq ?? index)}>
                        {a.period.slice(0, 7)} ·{" "}
                        {a.obligation_label || "Unallocated historical payment"}{" "}
                        · {money(Math.round(Number(a.amount) * 100))}
                      </li>
                    ))}
                  </ul>
                  {item.decision && <p>Decision: {item.decision}</p>}
                  {item.proof_path && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={async () => {
                        if (!item.proof_path) return;
                        try {
                          window.open(
                            await loadProof(item.proof_path),
                            "_blank",
                            "noopener,noreferrer",
                          );
                        } catch {
                          setMsg("Proof unavailable.");
                        }
                      }}
                    >
                      View payment proof
                    </button>
                  )}
                </article>
              ))}
            </section>
          )}
        </div>
      )}
      {reviewing && (member || data?.can_approve) && (
        <details
          className="payment-review-intake"
          open={intakeOpen}
          onToggle={(event) => setIntakeOpen(event.currentTarget.open)}
        >
          <summary>Submit a payment</summary>
          <p>Please submit each bank transaction only once.</p>
          {intake}
        </details>
      )}
    </div>
  );
}
