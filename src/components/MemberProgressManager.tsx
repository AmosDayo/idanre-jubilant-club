"use client";

import { FormEvent, useState,useEffect } from "react";
import MemberEntries from "./MemberEntries";
import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type ProgressEntry = {
  id: string;
  entry_type: string;
  title: string;
  description: string | null;
  amount: number | null;
  status: string;
  occurred_on: string;
};

const entryTypes = [
  ["annual_dues", "Dues"],
  ["event_levy", "Levy"],
  ["donation", "Contribution / Giving"],
  ["attendance", "Attendance"],
  ["meeting", "Meeting"],
  ["project", "Project"],
  ["community_service", "Community service"],
];
const financialEntryTypes = new Set(["annual_dues", "event_levy", "donation"]);

export default function MemberProgressManager({
  memberId,
  initialEntries,
  readOnly = false,
  financialOnly = false,
}: {
  memberId: string;
  initialEntries: ProgressEntry[];
  readOnly?: boolean;
  financialOnly?: boolean;
}) {
  const [entries, setEntries] = useState(initialEntries);
  const [type, setType] = useState(financialOnly?"annual_dues":"attendance");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("Recorded");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  useEffect(()=>{if(!saving)setEntries(initialEntries);},[initialEntries]);
  const [error, setError] = useState("");

  const money = financialEntryTypes.has(type);
  const [revision, bump] = useState(0);
  const [message, notify] = useState("");
  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    notify("");
    setSaving(true);
    setError("");
    const supabase = createClient();
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again.");
      if (money) {
        const { error } = await supabase.rpc("member_intake", {
          op: "submit",
          payload: {
            member: memberId,
            kind:
              type === "annual_dues"
                ? "Dues"
                : type === "event_levy"
                  ? "Levy"
                  : "Giving",
            mode: type === "donation" ? "Gift" : fields.get("mode"),
            period: type === "donation" ? null : fields.get("month") + "-01",
            day: date,
            amount,
            note: title.trim(),
            reference: fields.get("reference"),
          },
        });
        if (error) {
          setError(
            error.code === "23505"
              ? "This member already has an entry with this reference."
              : error.message,
          );
          return;
        }
        bump((n) => n + 1);
        setTitle("");
        setAmount("");
        notify(
          "Saved for Financial Secretary review. Balances change after posting.",
        );
        return;
      }
      const { data, error: insertError } = await supabase.rpc(
        "record_member_progress",
        {
          p_member_id: memberId,
          p_entry_type: type,
          p_title: title.trim(),
          p_description: description.trim() || null,
          p_amount: amount ? Number(amount) : null,
          p_status: status,
          p_occurred_on: date,
        },
      );
      if (insertError) throw insertError;
      const savedEntry = data?.[0] as ProgressEntry | undefined;
      if (!savedEntry)
        throw new Error("The progress entry was not returned after saving.");
      setEntries((current) => [savedEntry, ...current]);
      setTitle("");
      setDescription("");
      setAmount("");
    } catch (failure) {
      console.error("Unable to add member progress.", failure);
      setError("The entry could not be recorded.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(entry: ProgressEntry, nextStatus: string) {
    const supabase = createClient();
    try {
      const { data, error: updateError } = await supabase.rpc(
        "update_member_progress_status",
        {
          p_progress_id: entry.id,
          p_status: nextStatus,
        },
      );
      if (updateError) throw updateError;
      if (!data) throw new Error("The progress entry no longer exists.");
      setEntries((current) =>
        current.map((item) =>
          item.id === entry.id ? { ...item, status: nextStatus } : item,
        ),
      );
    } catch (failure) {
      console.error("Unable to update member progress.", failure);
      setError("The entry status could not be updated.");
    }
  }

  return (
    <div className="space-y-6">
      {!readOnly && !financialOnly && <div className="flex flex-wrap gap-2"><Link className="btn btn-outline" href={"/dashboard/payments?member="+encodeURIComponent(memberId)}>Record member contribution</Link></div>}
      {!readOnly && (
        <form
          onSubmit={addEntry}
          className={financialOnly ? "contribution-form" : "grid gap-4 rounded-2xl bg-slate-50 p-5 md:grid-cols-2"}
        >
          {financialOnly && <div className="contribution-form-heading"><span className="contribution-eyebrow">STEP 02 · ENTRY DETAILS</span><h2>Record a contribution</h2><p>Enter the transaction information exactly as recorded.</p></div>}
          <label className="text-sm font-medium">
            {financialOnly ? "Contribution type" : "Progress type"}
            <select
              className="field mt-2"
              value={type}
              onChange={(event) => {
                const nextType = event.target.value;
                setType(nextType);
                setError("");
                notify("");
                setAmount("");
                setTitle("");
                setStatus(
                  financialEntryTypes.has(nextType) ? "Paid" : "Recorded",
                );
              }}
            >
              {entryTypes.filter(([value])=>financialEntryTypes.has(value)===financialOnly).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Description
            <input
              placeholder={financialOnly ? "e.g. December dues" : undefined}
              className="field mt-2"
              required
              maxLength={money ? 130 : 180}
              minLength={money ? 2 : 1}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Amount (₦)
            {financialEntryTypes.has(type) ? " (required)" : " (optional)"}
            <input
              className="field mt-2"
              type="number"
              min={money ? "0.01" : "0"}
              step="0.01"
              required={financialEntryTypes.has(type)}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            {financialOnly ? "Transaction date" : "Date"}
            <input
              className="field mt-2"
              required
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          {money ? (
            <div
              key={type + revision}
              className={financialOnly ? "contribution-billing-fields" : "grid gap-4 md:col-span-2 md:grid-cols-2"}
            >
              {type !== "donation" && (
                <>
                  <label>
                    Billing month
                    <input
                      name="month"
                      className="field mt-2"
                      type="month"
                      required
                      defaultValue={date.slice(0, 7)}
                    />
                  </label>
                  <label>
                    Entry action
                    <select
                      name="mode"
                      className="field mt-2"
                      required
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Choose entry
                      </option>
                      <option value="Payment">
                        Payment against existing bill
                      </option>
                      <option value="Charge">New charge only</option>
                      <option value="Both">New charge and full payment</option>
                    </select>
                  </label>
                </>
              )}
              <label>
                Unique reference
                <input
                  className="field mt-2"
                  name="reference"
                  required
                  minLength={2}
                  maxLength={40}
                  placeholder="Receipt or entry number"
                />
              </label>
              <p className={financialOnly ? "contribution-guidance" : "text-sm"}>
                Use a public description. The Financial Secretary reviews
                entries before posting. Giving counts as income and does not
                reduce dues.
              </p>
            </div>
          ) : (
            <>
              {" "}
              <label className="text-sm font-medium">
                Status
                <select
                  className="field mt-2"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  {financialEntryTypes.has(type) ? (
                    <>
                      <option>Paid</option>
                      <option>Pending</option>
                      <option>Overdue</option>
                    </>
                  ) : (
                    <>
                      <option>Completed</option>
                      <option>Recorded</option>
                    </>
                  )}
                </select>
              </label>
              <label className="text-sm font-medium">
                Notes
                <input
                  className="field mt-2"
                  maxLength={500}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
            </>
          )}
          {message && <p role="status" className={financialOnly ? "contribution-success" : undefined}>{message}</p>}
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700 md:col-span-2"
            >
              {error}
            </p>
          )}
          <button
            disabled={saving}
            className={financialOnly ? "contribution-submit" : "btn btn-primary w-fit disabled:opacity-60"}
          >
            <Plus size={16} />
            {saving
              ? "Recording…"
              : money
                ? "Submit for review"
                : "Add progress entry"}
          </button>
        </form>
      )}
      {financialOnly ? <section className="contribution-history" aria-label="Contribution history"><span className="contribution-eyebrow">MEMBER REGISTER</span><h2>Contribution history</h2><p>Recorded entries and their review status.</p><MemberEntries member={memberId} key={revision} /></section> : <MemberEntries member={memberId} key={revision} />}
      {!financialOnly&&<ol aria-label="Member activity timeline" className="space-y-4">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[8rem_1fr_auto] sm:items-center"
          >
            <time
              dateTime={entry.occurred_on}
              className="text-sm font-medium text-slate-500"
            >
              {new Date(`${entry.occurred_on}T00:00:00`).toLocaleDateString(
                "en",
                { year: "numeric", month: "short", day: "numeric" },
              )}
            </time>
            <div className="min-w-0">
              <p className="font-semibold text-[#102b3f]">{entry.title}</p>
              <p className="mt-1 text-xs capitalize text-slate-500">
                {entry.entry_type.replaceAll("_", " ")}
                {entry.description ? ` · ${entry.description}` : ""}
              </p>
              {entry.amount !== null && (
                <p className="mt-2 text-sm font-medium text-slate-700">
                  {new Intl.NumberFormat("en-NG", {
                    style: "currency",
                    currency: "NGN",
                  }).format(entry.amount)}
                </p>
              )}
            </div>
            <div>
              {readOnly || financialEntryTypes.has(entry.entry_type) ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">
                  {entry.status}
                </span>
              ) : (
                <select
                  aria-label={`Change ${entry.title} status`}
                  className="field !w-auto !py-2"
                  value={entry.status}
                  onChange={(event) =>
                    void updateStatus(entry, event.target.value)
                  }
                >
                  {["Paid", "Pending", "Overdue", "Completed", "Recorded"].map(
                    (value) => (
                      <option key={value}>{value}</option>
                    ),
                  )}
                </select>
              )}
            </div>
          </li>
        ))}
        {entries.length === 0 && (
          <li className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
            There are no recorded progress entries yet.
          </li>
        )}
      </ol>}
    </div>
  );
}
