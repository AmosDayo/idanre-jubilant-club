"use client";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type FormEvent,
} from "react";
import { LockKeyhole } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import { count, prepare, seal, unlock } from "./ballot";

type Candidate = { code: string; name: string; statement: string };
type Contest = {
  id: string;
  title: string;
  starts: string;
  ends: string;
  key: string;
  owner: boolean;
  voted: boolean;
  eligible: boolean;
  nominated: boolean;
  cancelled: string | null;
  phase: string;
  eligibleCount: number;
  turnout: number | null;
  pending: boolean;
  results: Record<string, number> | null;
  candidates: Candidate[];
};
type State = { admin: boolean; reviewer: boolean; elections: Contest[] };
const format = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
function KeyFields() {
  return (
    <>
      <label>
        Encrypted election key
        <input name="file" required type="file" accept=".json" />
      </label>
      <label>
        Key passphrase
        <input
          name="password"
          required
          type="password"
          minLength={16}
          autoComplete="off"
        />
      </label>
    </>
  );
}
function Result({
  contest: c,
  results,
}: {
  contest: Contest;
  results: Record<string, number>;
}) {
  const high = Math.max(0, ...c.candidates.map((x) => results[x.code]));
  const leaders = c.candidates.filter((x) => results[x.code] === high);
  return (
    <section className="my-4 rounded-xl bg-slate-50 p-4">
      <h3 className="font-semibold">
        {!high
          ? "No valid candidate votes"
          : leaders.length === 1
            ? "Most votes · " + leaders[0].name
            : "Tie · no sole leader"}
      </h3>
      {c.candidates.map((x) => (
        <div key={x.code} className="my-3">
          <div className="flex justify-between gap-2">
            <span>{x.name}</span>
            <strong>{results[x.code]}</strong>
          </div>
          <progress
            className="w-full accent-teal-700"
            max={c.turnout || 1}
            value={results[x.code]}
          />
        </div>
      ))}
      <p>
        Abstentions {results.abstain} · Invalid {results.invalid}
      </p>
    </section>
  );
}
export default function Elections() {
  const db = useMemo(() => createClient(), []);
  const [state, set] = useState<State | null>(null),
    [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [filter, archive] = useState("");
  const past = filter === "history" || filter === "Published";
  useEffect(() => {
    archive(new URLSearchParams(window.location.search).get("view") || "");
  }, []);
  const [preview, review] = useState<{
    id: string;
    counts: Record<string, number>;
  } | null>(null);
  const revision=useRef(0);
  const [refreshError,setRefreshError]=useState("");
  const load = useCallback(async () => {
    const request=++revision.current;
    const { data, error } = await db.rpc("election_list");
    if (request!==revision.current) return;
    if (error || !data) {
      if (!isTransientRefresh(error)) set(null);
      setRefreshError("Election records could not be refreshed. Retry before taking action.");
      say(
        "Elections are unavailable. Check membership, connection and election setup.",
      );
      return;
    }
    setRefreshError("");
    set(data);
  }, [db]);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => {revision.current++;clearInterval(t);};
  }, [load]);
  async function post(payload: Record<string, unknown>) {
    const { error } = await db.rpc("election_action", { payload });
    if (error) throw error;
    await load();
  }
  const submit =
    (action: string, c?: Contest) => async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy || refreshError) return;
      const form = e.currentTarget,
        fields = new FormData(form),
        get = (s: string) => String(fields.get(s) || "");
      wait(true);
      say("");
      try {
        if (action === "prepare") {
          if (get("password") !== get("repeat"))
            throw Error("Passphrases differ.");
          const file = await prepare(get("password"));
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([file], { type: "application/json" }),
          );
          a.download = "ijc-election-" + crypto.randomUUID() + ".json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          say(
            "Save the key securely. Select it again below to confirm you can unlock it.",
          );
        } else if (action === "create" || action === "tally") {
          const file = fields.get("file") as File;
          if (!file || file.size > 15000)
            throw Error("Choose the original election key.");
          const { key, publicKey } = await unlock(
            await file.text(),
            get("password"),
            c?.key,
          );
          if (action === "create") {
            const starts = get("starts") + ":00+01:00",
              ends = get("ends") + ":00+01:00";
            if (
              !confirm(
                "Freeze the eligible member list now and open nominations for " +
                  get("text") +
                  "?",
              )
            )
              return;
            await post({
              action,
              key: publicKey,
              text: get("text"),
              starts,
              ends,
            });
            say(
              "Nominations opened. Keep the key until verification is complete.",
            );
          } else if (c) {
            const r = await db.rpc("election_envelopes", { contest_id: c.id });
            if (r.error) throw r.error;
            const counts = await count(
              key,
              c.id,
              c.candidates.map((x) => x.code),
              r.data,
            );
            review({ id: c.id, counts });
            say("Counted locally. Review the totals before submitting.");
          }
        } else if (c) {
          if (action === "vote") {
            if (
              !confirm(
                "Submit one final encrypted ballot? You cannot change it.",
              )
            )
              return;
            const sealed = await seal(c.key, c.id, get("choice"));
            await post({ action, id: c.id, sealed });
            say(
              "Your ballot was recorded. Your choice is not shown in your voting history.",
            );
          } else if (action === "count" && preview?.id === c.id) {
            if (
              !confirm(
                c.owner
                  ? "Submit your tally for independent verification?"
                  : "Publish if the independent counts match?",
              )
            )
              return;
            await post({ action, id: c.id, counts: preview.counts });
            review(null);
            say(
              c.owner
                ? "Awaiting independent verification."
                : "Counts match. The result is in Past elections.",
            );
          } else {
            if (!confirm("Confirm " + action + " for " + c.title + "?")) return;
            await post({ action, id: c.id, text: get("text") });
            say("Election updated.");
          }
        }
        form.reset();
      } catch (err) {
        say(
          (err as Error).message ||
            "Unable to complete the action. Refresh before retrying.",
        );
      } finally {
        wait(false);
      }
    };
  const contests =
    state?.elections.filter((c) =>
      ["Voting", "Published", "Nominations"].includes(filter)
        ? c.phase === filter
        : past ===
          (["Cancelled", "Published", "Insufficient candidates"].includes(
            c.phase,
          ) ||
            (c.phase === "Closed" && (c.turnout ?? 0) < 3)),
    ) || [];
  return (
    <main className="office elections-page mx-auto max-w-5xl space-y-5 px-5 py-8 pb-28">
      <header className="rounded-3xl bg-[#102b3f] p-7 text-white">
        <LockKeyhole className="mb-4 text-amber-200" />
        <h1 className="serif text-4xl">Secret ballots</h1>
        <p>
          One vote per eligible account. Ballots are encrypted on this device.
          Participation is recorded separately.
        </p>
      </header>
      <nav className="election-links">
        <Link href="/dashboard/office/polls">Advisory polls</Link>
        <Link href="/dashboard/office">Club office & verification</Link>
      </nav>
      <p>
        Active non-admin members at creation form the electoral roll. Members
        must still be active to participate. A minimum of two candidates and
        three submitted ballots is required for results.
      </p>
      {refreshError && <div role="alert" className="rounded-xl bg-amber-100 p-3 text-slate-950">{refreshError} <button type="button" onClick={load}>Retry</button></div>}
      {notice && (
        <div
          className="sticky top-2 z-20 rounded-xl bg-amber-100 p-4 text-slate-900"
          role="status"
        >
          {notice}
        </div>
      )}
      {state?.admin && (
        <details>
          <summary>Set up an election</summary>
          <p>
            Create one contest per office. The creator counts first. A different
            verified administrator or the verified Auditor must repeat the
            count. Arrange independent oversight before starting. Key holders
            can decrypt individual encrypted ballots after closing. Losing the
            key or passphrase prevents counting.
          </p>
          <form onSubmit={submit("prepare")}>
            <h2>1. Protect a new key</h2>
            <label>
              Unique passphrase · at least 16 characters
              <input
                name="password"
                type="password"
                minLength={16}
                autoComplete="new-password"
                required
              />
            </label>
            <label>
              Repeat passphrase
              <input
                name="repeat"
                type="password"
                required
                autoComplete="new-password"
              />
            </label>
            <button disabled={busy || !!refreshError}>Download encrypted key</button>
          </form>
          <form onSubmit={submit("create")}>
            <h2>2. Verify key & open nominations</h2>
            <KeyFields />
            <label>
              Office and term
              <input name="text" minLength={3} maxLength={100} required />
            </label>
            <label>
              Nominations close and voting starts (WAT)
              <input name="starts" type="datetime-local" required />
            </label>
            <label>
              Voting ends (WAT)
              <input name="ends" type="datetime-local" required />
            </label>
            <button disabled={busy || !!refreshError}>Create election</button>
          </form>
        </details>
      )}
      <div className="portal-filterbar election-switch">
        <button aria-pressed={!past} onClick={() => archive("")}>
          Current elections
        </button>
        <button aria-pressed={past} onClick={() => archive("history")}>
          Past elections
        </button>
        <button
          onClick={() => {
            say("");
            void load();
          }}
        >
          Refresh
        </button>
      </div>
      {filter && filter !== "history" && (
        <h2>
          {filter} · <button onClick={() => archive("")}>Clear filter</button>
        </h2>
      )}
      {!state && !notice && <p>Checking election eligibility…</p>}
      {state && !contests.length && <div className="portal-empty"><LockKeyhole size={28}/><h3>No elections in this section</h3><p>Switch between current and past elections to see other contests.</p></div>}
      {contests.map((c) => (
        <article key={c.id} className="office-record-card election-card">
          <div className="record-meta"><span>{c.eligibleCount} eligible{c.turnout !== null ? " · " + c.turnout + " ballots" : ""}</span><span className="record-status" data-stage={c.phase}>{c.phase}</span></div>
          <h2>{c.title}</h2>
          <p>
            {format(c.starts)} — {format(c.ends)}
          </p>
          {c.cancelled && <p>Cancelled · {c.cancelled}</p>}
          <p>
            {c.voted
              ? "You voted"
              : c.eligible
                ? "On the electoral roll"
                : "Observer"}
          </p>
          {c.candidates.map((x) => (
            <div className="election-candidate" key={x.code}>
              <strong>{x.name}</strong>
              <p>{x.statement}</p>
            </div>
          ))}
          {!c.candidates.length && <p>No candidates yet.</p>}
          {c.eligible &&
            c.phase === "Nominations" &&
            (c.nominated ? (
              <form onSubmit={submit("withdraw", c)}>
                <button disabled={busy || !!refreshError}>Withdraw nomination</button>
              </form>
            ) : (
              <form onSubmit={submit("stand", c)}>
                <label>
                  Stand for this office · public candidate statement
                  <textarea
                    name="text"
                    minLength={3}
                    maxLength={500}
                    required
                  />
                </label>
                <button disabled={busy || !!refreshError}>Submit nomination</button>
              </form>
            ))}
          {c.phase === "Voting" && c.eligible && !c.voted && (
            <form onSubmit={submit("vote", c)}>
              <fieldset>
                <legend>Choose one option</legend>
                {[...c.candidates, { code: "abstain", name: "Abstain" }].map(
                  (x) => (
                    <label className="election-choice rounded-xl border p-3" key={x.code}>
                      <input
                        style={{
                          width: "auto",
                          display: "inline",
                          marginRight: 12,
                        }}
                        type="radio"
                        name="choice"
                        value={x.code}
                        required
                      />
                      {x.name}
                    </label>
                  ),
                )}
              </fieldset>
              <button disabled={busy || !!refreshError}>Cast secret ballot</button>
            </form>
          )}
          {state?.admin &&
            !c.cancelled &&
            !c.results &&
            ["Nominations", "Insufficient candidates"].includes(c.phase) && (
              <details>
                <summary>Cancel contest</summary>
                <form onSubmit={submit("cancel", c)}>
                  <label>
                    Public reason
                    <input name="text" required minLength={5} maxLength={250} />
                  </label>
                  <button disabled={busy || !!refreshError}>Cancel election</button>
                </form>
              </details>
            )}
          {c.phase === "Closed" &&
            ((c.turnout || 0) < 3 ? (
              <p>Results withheld because turnout was below three.</p>
            ) : (
              <>
                <p>
                  {c.pending
                    ? "Awaiting independent verification."
                    : "Awaiting the first count."}
                </p>
                {state?.reviewer && c.owner !== c.pending && (
                  <>
                    <form onSubmit={submit("tally", c)}>
                      <KeyFields />
                      <button disabled={busy || !!refreshError}>Count locally</button>
                    </form>
                    {preview?.id === c.id && (
                      <form onSubmit={submit("count", c)}>
                        <Result contest={c} results={preview.counts} />
                        <button disabled={busy || !!refreshError}>
                          {c.owner ? "Submit first count" : "Verify & publish"}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </>
            ))}
          {c.results && <Result contest={c} results={c.results} />}
        </article>
      ))}
    </main>
  );
}
