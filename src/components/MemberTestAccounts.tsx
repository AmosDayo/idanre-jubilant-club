"use client";

import { useEffect, useState } from "react";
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
  const [open, setOpen] = useState(false);
  return (
    <details className="border-t border-amber-200 pt-2" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Test expiry and linked records</summary>
      {open && <TestAccountDetails key={memberId} memberId={memberId} disabled={disabled} />}
    </details>
  );
}

function TestAccountDetails({ memberId, disabled }: { memberId: string; disabled: boolean }) {
  const [settings, setSettings] = useState<Register | null>(null);
  const [operations, setOperations] = useState<OperationalCandidate[] | null>(null);
  const [candidates, setCandidates] = useState<LedgerCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [duration, setDuration] = useState("");
  const [unit, setUnit] = useState<ExpiryUnit>("days");
  const [saved, setSaved] = useState("");
  const minutes = Number(duration) * minutesPerUnit[unit];
  const validDuration = Number.isInteger(Number(duration)) && Number(duration) > 0 && minutes <= 525600;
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
  }, []);

  async function run(action: () => Promise<void>) {
    if (blocked) return;
    setBusy(true);
    setError("");
    setSaved("");
    try { await action(); }
    catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }

  async function changeExpiry(op: "schedule" | "extend" | "pause" | "resume", hours: number | null = null) {
    await run(async () => setSettings(await testSettings(op, memberId, hours)));
  }

  async function reschedule(account: Account) {
    if (!validDuration || blocked) return;
    const paused = account.paused_seconds !== null;
    const confirmation = paused
      ? "Set a new remaining lifespan of " + duration + " " + unit + "? Expiry will stay paused."
      : "Set expiry to " + duration + " " + unit + " from now? Eligible test data and the sign-in will be removed after expiry.";
    if (!window.confirm(confirmation)) return;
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
      setDuration("");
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
  return (
    <div className="space-y-3 text-sm">
      <p><strong>{expiry.label}</strong> · {account.expires_at ? "Expires " + formatDate(account.expires_at) : account.paused_seconds !== null ? "Expiry paused" : "No expiry scheduled"}</p>
      {expiry.remaining !== null && <p role="timer" aria-label="Time remaining">{expiry.parts.map((part, index) => part + ["d", "h", "m", "s"][index]).join(" ")}</p>}
      {account.last_error && <p className="premium-alert" role="alert">{account.last_error}</p>}
      {error && <p className="premium-alert" role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
      <details className="rounded-lg border border-slate-200 p-3">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Change expiry</summary>
        <p className="mb-3 text-slate-600">{account.paused_seconds !== null
          ? "Set the remaining lifespan. The countdown starts when you resume expiry."
          : "Set a new lifespan starting now. This replaces the current deadline."}</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-0 flex-1 font-medium">
            New lifespan
            <input className="field mt-1 w-full" type="number" min={1} max={525600 / minutesPerUnit[unit]} step={1}
              value={duration} onChange={event => setDuration(event.target.value)} disabled={blocked} />
          </label>
          <label className="block font-medium">
            Unit
            <select className="field mt-1 w-full" value={unit} onChange={event => setUnit(event.target.value as ExpiryUnit)} disabled={blocked}>
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
              <option value="days">Days</option>
            </select>
          </label>
          <button type="button" className="btn btn-primary" disabled={blocked || !validDuration} onClick={() => void reschedule(account)}>Save expiry</button>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        {!account.expires_at && account.paused_seconds === null ? (
          <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => void changeExpiry("schedule", settings.default_hours)}>Set default lifespan</button>
        ) : (
          <>
            <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => {
              const hours = Number(window.prompt("Hours to extend", String(settings.default_hours)));
              if (Number.isInteger(hours) && hours > 0 && hours <= 8760) void changeExpiry("extend", hours);
            }}>Extend lifespan</button>
            <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => void changeExpiry(account.paused_seconds === null ? "pause" : "resume")}>
              {account.paused_seconds === null ? "Pause expiry" : "Resume expiry"}
            </button>
          </>
        )}
        <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => void classify()}>Review standalone transactions</button>
        <button type="button" className="btn btn-outline" disabled={blocked} onClick={() => void classifyOperation()}>Review operational records</button>
      </div>
      {operations&&<div className="tm-review"><h4>Operational records</h4><p className="text-sm">Only confirm entirely dummy records. Shared or reviewed cases are protected.</p>{operations.length===0&&<p>No eligible records.</p>}{operations.map(e=><div key={e.category+e.id} className="tm-review-row"><div><strong>{e.title}</strong><p>{e.category}</p></div><button type="button" className="btn btn-outline" disabled={blocked || e.labelled} onClick={()=>void classifyOperation(e)}>{e.labelled?'Confirmed test data':'Classify as dummy'}</button></div>)}</div>}{candidates&&<div className="mt-3 rounded-xl border p-3"><h4>Standalone transactions</h4><p className="text-sm">Classify only confirmed dummy data. Unclassified transactions remain protected.</p>{candidates.length===0&&<p>No eligible candidates.</p>}{candidates.map(e=><div key={e.seq} className="tm-review-row"><div><strong>IJC-{e.seq} · {e.kind} · ₦{Number(e.amount).toLocaleString('en-NG')}</strong><p>{e.day} · {e.note}</p></div><button type="button" className="btn btn-outline" disabled={blocked || e.labelled} onClick={()=>void classify(e.seq)}>{e.labelled?'Confirmed test data':'Classify as dummy'}</button></div>)}</div>}
    </div>
  );
}
