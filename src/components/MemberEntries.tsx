"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
type Row = {
  id: string;
  name: string;
  kind: string;
  mode: string;
  stage: string;
  day: string;
  period: string | null;
  reference: string | null;
  amount: number;
  note: string;
};
export default function MemberEntries({
  member,
  refresh,
}: {
  member?: string;
  refresh?: () => void;
}) {
  const [rows, set] = useState<Row[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("member_intake", {
      op: "list",
      payload: { member },
    });
    if (error) {
      fail("Unable to load contribution entries.");
      return;
    }
    set(data || []);
    fail("");
  }, [member]);
  useEffect(() => {
    return startAutoRefresh(load);
  }, [load]);
  async function review(op: string, id: string) {
    if (
      !confirm(
        op === "post"
          ? "Checked against existing records? Post this entry to the ledger?"
          : "Decline this entry without posting?",
      )
    )
      return;
    wait(true);
    const { error } = await createClient().rpc("member_intake", {
      op,
      payload: { id },
    });
    if (error) fail("The decision could not be recorded. Check your permissions and payment details.");
    else {
      await load();
      refresh?.();
    }
    wait(false);
  }
  if (member && !rows.length && !error) return <p className="mt-3 text-sm">No contribution entries recorded yet.</p>;
  return (
    <section className="my-5 space-y-3">
      <h3 className="text-xl">
        {member
          ? "Dues, levies & giving"
          : "Member entries awaiting review"}{" "}
      </h3>
      {error && <p role="alert">{error}</p>}
      {!member && (
        <p role="status">Automatically updated queue ({rows.length})</p>
      )}
      {rows.map((r) => (
        <div
          key={r.id}
          className="rounded-xl border border-slate-200 p-4 break-words"
        >
          <strong>
            {!member && r.name + " · "}
            {r.kind} · ₦
            {Number(r.amount).toLocaleString("en-NG", {
              minimumFractionDigits: 2,
            })}
          </strong>
          <p>
            {r.note} · {r.mode === "Both" ? "Charge and payment" : r.mode} ·{" "}
            {r.stage}
          </p>
          <small>
            {r.day}
            {r.period && " · Billing month " + r.period.slice(0, 7)}
            {r.reference && " · Ref " + r.reference}
          </small>
          {!member && (
            <div className="flex flex-wrap gap-3">
              <button
                disabled={busy}
                type="button"
                onClick={() => review("post", r.id)}
              >
                Post to ledger
              </button>
              <button
                disabled={busy}
                type="button"
                onClick={() => review("decline", r.id)}
              >
                Decline
              </button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
