"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { expiryState } from "@/lib/test-expiry";

type Account = {
  id: string;
  expires_at: string | null;
  paused_seconds: number | null;
  last_error: string | null;
};
type Register = { default_hours: number; accounts: Account[] };
const minutesPerUnit = { minutes: 1, hours: 60, days: 1440 };
type ExpiryUnit = keyof typeof minutesPerUnit;
const expiryPresets = [
  { value: "15", label: "15 minutes" },
  { value: "60", label: "1 hour" },
  { value: "1440", label: "1 day" },
  { value: "custom", label: "Custom" },
];

function durationLabel(totalMinutes: number) {
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = Math.ceil(totalMinutes % 60);
  return [[days, "d"], [hours, "h"], [minutes, "m"]]
    .filter(([amount]) => Number(amount) > 0)
    .map(([amount, unit]) => String(amount) + unit)
    .join(" ") || "0m";
}
type CleanupEntry = {
  id: number;
  member: string;
  outcome: string;
  details: Record<string, unknown>;
  happened_at: string;
};
type LedgerCandidate = { seq: number; kind: string; amount: number; note: string; day: string; labelled: boolean };
type OperationalCandidate = { category: string; id: string; title: string; labelled: boolean };

const formatDate = (value: string) => new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) + " WAT";
const message = (error: unknown) => (error as { message?: string } | null)?.message || "The test account tools are temporarily unavailable.";

async function testSettings(op = "list", memberId: string | null = null, hours: number | null = null): Promise<Register> {
  const { data, error } = await createClient().rpc("club_test_mode", { op, target_id: memberId, hours });
  if (error) throw error;
  return data;
}

export default function MemberTestAccounts({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details id="test-account-tools" className="premium-panel mt-6" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Test expiry settings and cleanup history</summary>
      {open && <ExpirySettings />}
    </details>
  );
}

function ExpirySettings() {
  const [hours, setHours] = useState<number | null>(null);
  const [history, setHistory] = useState<CleanupEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void testSettings().then(data => {
      if (active) setHours(data.default_hours);
    }).catch(error => {
      if (active) setError(message(error));
    });
    void createClient().rpc("club_test_history").then(({ data, error }) => {
      if (!active) return;
      if (error) setError(message(error));
      else setHistory(data || []);
    });
    return () => { active = false; };
  }, []);

  async function save() {
    if (hours === null || !Number.isInteger(hours) || hours < 1 || hours > 8760) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await testSettings("default", null, hours);
      setHours(data.default_hours);
      setNotice("Default test lifespan saved.");
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-5">
      <div>
        <p className="text-sm text-slate-600">The default applies to newly designated Test accounts. Expiry checks run every 15 minutes.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block text-sm font-medium">
            Default lifespan (hours)
            <input className="field mt-1 w-full" type="number" min={1} max={8760} step={1} value={hours ?? ""} onChange={event => setHours(event.target.value === "" ? null : Number(event.target.value))} />
          </label>
          <button type="button" className="btn btn-primary" disabled={busy || hours === null || !Number.isInteger(hours) || hours < 1 || hours > 8760} onClick={() => void save()}>Save default</button>
        </div>
      </div>
      {error && <p className="premium-alert" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <div>
        <h3 className="font-semibold">Cleanup history</h3>
        {!history.length ? <p className="mt-1 text-sm text-slate-600">Recent cleanup outcomes appear here.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="premium-table">
              <thead><tr><th scope="col">Time</th><th scope="col">Account ID</th><th scope="col">Outcome</th><th scope="col">Details</th></tr></thead>
              <tbody>{history.map(entry => (
                <tr className="border-t" key={entry.id}>
                  <td>{formatDate(entry.happened_at)}</td>
                  <td>{entry.member}</td>
                  <td>{entry.outcome}</td>
                  <td>{entry.outcome === "Blocked"
                    ? String(entry.details.error || "Review required")
                    : "Ledger entries: " + Number(entry.details.ledger_entries || 0) + "; cash removed: ₦" + Number(entry.details.cash_removed || 0).toLocaleString("en-NG")}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function TestAccountControls({ memberId, disabled }: { memberId: string; disabled: boolean }) {
  const [settings, setSettings] = useState<Register | null>(null);
  const [operations, setOperations] = useState<OperationalCandidate[] | null>(null);
  const [candidates, setCandidates] = useState<LedgerCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState("");
  const [duration, setDuration] = useState("");
  const [unit, setUnit] = useState<ExpiryUnit>("minutes");
  const [saved, setSaved] = useState("");
  const editorId = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const minutes = choice === "custom" ? Number(duration) * minutesPerUnit[unit] : Number(choice);
  const validDuration = Number.isInteger(minutes) && minutes >= 1 && minutes <= 525600 &&
    (choice !== "custom" || Number.isInteger(Number(duration)));
  const blocked = disabled || busy;

  useEffect(() => {
    let active = true;
    void testSettings().then(data => {
      if (active) setSettings(data);
    }).catch(error => {
      if (active) setError(message(error));
    });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [memberId]);

  async function run(action: () => Promise<void>) {
    if (blocked) return;
    setBusy(true);
    setError("");
    setSaved("");
    try { await action(); }
    catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }

  async function changeExpiry(op: "pause" | "resume") {
    await run(async () => setSettings(await testSettings(op, memberId)));
  }

  function closeEditor() {
    setEditing(false);
    setChoice("");
    setDuration("");
    setUnit("minutes");
    window.requestAnimationFrame(() => editButton.current?.focus());
  }

  async function reschedule() {
    if (!validDuration || blocked) return;
    await run(async () => {
      const { data, error } = await createClient().rpc("club_reschedule_test_expiry", {
        target_id: memberId,
        duration_minutes: minutes,
      });
      if (error) throw error;
      if (!data || data.id !== memberId) throw new Error("The new expiry could not be verified.");
      setSettings(current => current && {
        ...current,
        accounts: current.accounts.map(member => member.id === memberId ? { ...member, ...data } : member),
      });
      setNow(Date.now());
      closeEditor();
      setSaved(data.paused_seconds !== null ? "New lifespan saved. Expiry is paused." : "New expiry saved.");
    });
  }

  async function classifyOperation(record?: OperationalCandidate) {
    if (record && !window.confirm("Confirm this entire operational record is dummy data and may be permanently deleted at expiry.")) return;
    await run(async () => {
      const { data, error } = await createClient().rpc("club_test_operations", {
        op: record ? "label" : "list", target_id: memberId,
        category: record?.category ?? null, record_id: record?.id ?? null,
        confirmation: record ? "CONFIRM DUMMY RECORD" : null,
      });
      if (error) throw error;
      setOperations(data || []);
    });
  }

  async function classify(receipt?: number) {
    if (receipt !== undefined && !window.confirm("Confirm this transaction is entirely dummy data. It will be excluded from official reporting and deleted at expiry.")) return;
    await run(async () => {
      const { data, error } = await createClient().rpc("club_test_ledger", {
        op: receipt === undefined ? "list" : "label", target_id: memberId, receipt: receipt ?? null,
        confirmation: receipt === undefined ? null : "CONFIRM DUMMY TRANSACTION",
      });
      if (error) throw error;
      setCandidates(data || []);
    });
  }

  const account = settings?.accounts.find(account => account.id === memberId);
  if (!settings || !account) {
    return <p className="text-sm" role={error ? "alert" : "status"}>{error || (settings ? "This member's test designation is no longer active. Close and reopen the member record to refresh it." : "Loading test expiry…")}</p>;
  }
  const expiry = expiryState(account, now);
  const paused = account.paused_seconds !== null;
  const currentDeadline = account.expires_at ? formatDate(account.expires_at) : null;
  const nextDeadline = validDuration && !paused ? formatDate(new Date(now + minutes * 60_000).toISOString()) : null;
  const currentMinutes = expiry.remaining === null ? null : Math.ceil(expiry.remaining / 60);
  const defaultMinutes = String(settings.default_hours * 60);
  const choices = !currentDeadline && !paused && !expiryPresets.some(preset => preset.value === defaultMinutes)
    ? [...expiryPresets, { value: defaultMinutes, label: "Default (" + durationLabel(Number(defaultMinutes)) + ")" }]
    : expiryPresets;
  const comparison = currentMinutes === null ? null : minutes === currentMinutes
    ? "About the same remaining time." : minutes < currentMinutes
      ? "Shorter than the current lifespan." : "Longer than the current lifespan.";

  return (
    <div className="min-w-0 space-y-3 border-t border-amber-200 pt-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">Test account expiry</p>
          <p className="mt-1 break-words text-slate-700">{currentDeadline || (paused ? "Paused · " + durationLabel(currentMinutes ?? 0) + " remaining" : "No expiry scheduled")}</p>
          {currentDeadline && <p className="mt-1 text-xs text-slate-600">{expiry.label}{currentMinutes !== null && " · " + durationLabel(currentMinutes) + " remaining"}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" ref={editButton} className="btn btn-outline min-h-11" aria-expanded={editing} aria-controls={editing ? editorId : undefined}
            disabled={blocked} onClick={() => editing ? closeEditor() : setEditing(true)}>Edit expiry</button>
          {(account.expires_at || paused) && (
            <button type="button" className="btn btn-outline min-h-11" disabled={blocked || editing}
              onClick={() => void changeExpiry(paused ? "resume" : "pause")}>{paused ? "Resume expiry" : "Pause expiry"}</button>
          )}
        </div>
      </div>
      {account.last_error && <p className="premium-alert break-words" role="alert">{account.last_error}</p>}
      {error && <p className="premium-alert break-words" role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}

      {editing && <section id={editorId} aria-label="Edit test expiry" className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <fieldset disabled={blocked} className="min-w-0">
          <legend className="font-semibold">{paused ? "New remaining time" : "Expire after"}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {choices.map(preset => (
              <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-2 py-2 has-[:checked]:border-emerald-700 has-[:checked]:bg-emerald-50 sm:px-3" key={preset.value}>
                <input className="shrink-0 accent-emerald-700" type="radio" name={editorId} value={preset.value}
                  checked={choice === preset.value} onChange={event => setChoice(event.target.value)} />
                <span className="min-w-0">{preset.label}</span>
              </label>
            ))}
          </div>
          {choice === "custom" && <div className="mt-3 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
            <label className="block min-w-0 font-medium">
              Duration
              <input className="field mt-1 w-full min-w-0" type="number" inputMode="numeric" min={1} max={525600 / minutesPerUnit[unit]}
                step={1} value={duration} onChange={event => setDuration(event.target.value)} />
            </label>
            <label className="block min-w-0 font-medium">
              Unit
              <select aria-label="Duration unit" className="field mt-1 w-full min-w-0" value={unit} onChange={event => setUnit(event.target.value as ExpiryUnit)}>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
                <option value="days">Days</option>
              </select>
            </label>
          </div>}
        </fieldset>
        {validDuration && (
          <dl className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
            <div className="min-w-0"><dt className="text-slate-600">Current</dt><dd className="mt-0.5 break-words font-medium">{currentDeadline || (paused ? durationLabel(currentMinutes ?? 0) + " remaining" : "No deadline")}</dd></div>
            <div className="min-w-0"><dt className="text-slate-600">{paused ? "New remaining time" : "Estimated new deadline"}</dt><dd className="mt-0.5 break-words font-medium">{nextDeadline || durationLabel(minutes)}</dd></div>
            {comparison && <div className="text-xs text-slate-600 sm:col-span-2"><dt className="sr-only">Change</dt><dd>{comparison}</dd></div>}
          </dl>
        )}
        <p className="text-xs leading-relaxed text-slate-600">{paused
          ? "Expiry stays paused until you resume it."
          : "The new countdown starts when you save. Automatic cleanup checks every 15 minutes and can remove the sign-in and eligible test records after expiry."}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-outline min-h-11" disabled={busy} onClick={closeEditor}>Cancel</button>
          <button type="button" className="btn btn-primary min-h-11" disabled={blocked || !validDuration} onClick={() => void reschedule()}>{busy ? "Saving…" : "Save expiry"}</button>
        </div>
      </section>}

      <details className="border-t border-amber-200 pt-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Review linked records</summary>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline min-h-11" disabled={blocked} onClick={() => void classify()}>Review standalone transactions</button>
          <button type="button" className="btn btn-outline min-h-11" disabled={blocked} onClick={() => void classifyOperation()}>Review operational records</button>
        </div>
      {operations&&<div className="tm-review"><h4>Operational records</h4><p className="text-sm">Only confirm entirely dummy records. Shared or reviewed cases are protected.</p>{operations.length===0&&<p>No eligible records.</p>}{operations.map(e=><div key={e.category+e.id} className="tm-review-row"><div><strong>{e.title}</strong><p>{e.category}</p></div><button type="button" className="btn btn-outline" disabled={blocked || e.labelled} onClick={()=>void classifyOperation(e)}>{e.labelled?'Confirmed test data':'Classify as dummy'}</button></div>)}</div>}{candidates&&<div className="mt-3 rounded-xl border p-3"><h4>Standalone transactions</h4><p className="text-sm">Classify only confirmed dummy data. Unclassified transactions remain protected.</p>{candidates.length===0&&<p>No eligible candidates.</p>}{candidates.map(e=><div key={e.seq} className="tm-review-row"><div><strong>IJC-{e.seq} · {e.kind} · ₦{Number(e.amount).toLocaleString('en-NG')}</strong><p>{e.day} · {e.note}</p></div><button type="button" className="btn btn-outline" disabled={blocked || e.labelled} onClick={()=>void classify(e.seq)}>{e.labelled?'Confirmed test data':'Classify as dummy'}</button></div>)}</div>}
      </details>
    </div>
  );
}
