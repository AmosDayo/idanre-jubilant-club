"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type FormEvent,
} from "react";
import { CalendarDays, ClipboardList, LockKeyhole, RefreshCw, Trophy, Vote } from "lucide-react";
import { electionIsInView, type ElectionView } from "@/lib/election-views";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import { SiteText, useSiteLanguage } from "@/components/SiteLanguage";
import { siteLabel } from "@/lib/site-language";
import { count, seal, unlock } from "./ballot";

type Candidate = { code: string; name: string; statement: string };
type Contest = {
  id: string;
  title: string;
  starts: string;
  ends: string;
  key: string;
  managedKey?: boolean;
  tallyApproved?: boolean;
  tallyReady?: boolean;
  owner: boolean;
  voted: boolean;
  eligible: boolean;
  nominated: boolean;
  cancelled: string | null;
  phase: string;
  eligibleCount: number;
  turnout: number | null;
  office?: string | null;
  termStart?: string | null;
  appointmentStatus?: "scheduled" | "assigned" | "approval_required" | "review_required" | null;
  pending: boolean;
  results: Record<string, number> | null;
  candidates: Candidate[];
};
type State = { admin: boolean; reviewer: boolean; elections: Contest[] };
type ElectionOffice = { name: string; automatic: boolean };
const appointmentLabels = {
  scheduled: "Automatic appointment scheduled",
  assigned: "Office appointment recorded",
  approval_required: "Office appointment requires separate approval",
  review_required: "Office appointment needs review",
};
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
  const high = Math.max(0, ...c.candidates.map((x) => results[x.code] ?? 0));
  const leaders = c.candidates.filter((x) => results[x.code] === high);
  return (
    <section className="election-result">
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
            <strong>{results[x.code] ?? 0}</strong>
          </div>
          <progress
            aria-label={`Votes for ${x.name}`}
            className="w-full accent-teal-700"
            max={c.turnout || 1}
            value={results[x.code] ?? 0}
          />
        </div>
      ))}
      <p>
        Abstentions {results.abstain} · Invalid {results.invalid}
      </p>
    </section>
  );
}
const views = {
  voting: { title: "Vote in elections", label: "Voting", href: "/dashboard/elections", Icon: Vote,
    description: "Review the candidates and submit your secret ballot while voting is open.",
    empty: "No ballots are open", hint: "Check Nominations for upcoming contests or Results for completed elections." },
  nominations: { title: "Election nominations", label: "Nominations", href: "/dashboard/elections?view=nominations", Icon: ClipboardList,
    description: "See the offices open for nomination. Eligible members can stand for office or withdraw before nominations close.",
    empty: "Nominations are closed", hint: "New contests will appear here when nominations open." },
  results: { title: "Election results", label: "Results", href: "/dashboard/elections?view=history", Icon: Trophy,
    description: "View published outcomes and see which closed contests are awaiting verification.",
    empty: "No closed elections yet", hint: "Closed and published contests will appear here." },
} as const;

export default function Elections({ view, managedSetupEnabled }: { view: ElectionView; managedSetupEnabled: boolean }) {
  const page = views[view];
  const language = useSiteLanguage();
  const translate = (message: string) => siteLabel(message, language);
  const pageRef = useRef<HTMLElement>(null);
  const formSession = useRef(0);
  const [offices, setOffices] = useState<ElectionOffice[] | null>(null);
  const [officeError, setOfficeError] = useState(false);
  const [selectedOffice, chooseOffice] = useState("");
  const currentOffice = offices?.find(office => office.name === selectedOffice);
  const linkedContest = useRef("");
  const db = useMemo(() => createClient(), []);
  const [state, set] = useState<State | null>(null),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const [preview, review] = useState<{
    id: string;
    counts: Record<string, number>;
  } | null>(null);
  useEffect(() => {
    function clearForms() {
      formSession.current++;
      pageRef.current?.querySelectorAll("form").forEach(form => form.reset());
      review(null);
      say("");
    }
    function restorePage(event: PageTransitionEvent) {
      if (event.persisted) clearForms();
    }
    window.addEventListener("pagehide", clearForms);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("pagehide", clearForms);
      window.removeEventListener("pageshow", restorePage);
    };
  }, []);
  const revision=useRef(0);
  const [refreshError,setRefreshError]=useState("");
  const load = useCallback(async () => {
    const request=++revision.current;
    const { data, error } = await db.rpc("election_list");
    if (request!==revision.current) return;
    if (error || !data) {
      if (!isTransientRefresh(error)) set(null);
      setRefreshError("Election records could not be refreshed. Reconnecting automatically; voting is paused.");
      say(
        "Elections are unavailable. Check membership, connection and election setup.",
      );
      return;
    }
    setRefreshError("");
    set(data);
  }, [db]);
  useEffect(() => {
    const stop=startAutoRefresh(load);
    return () => {revision.current++;stop();};
  }, [load]);
  const canLoadOffices = view === "nominations" && state?.admin === true;
  useEffect(() => {
    if (!canLoadOffices) return;
    let active = true;
    void db.rpc("election_offices").then(({ data, error }) => {
      if (!active) return;
      setOfficeError(Boolean(error) || !Array.isArray(data));
      setOffices(Array.isArray(data) ? data : null);
    });
    return () => { active = false; };
  }, [canLoadOffices, db]);

  useEffect(() => {
    if (!state) return;
    const target = window.location.hash.slice(1);
    if (!target.startsWith("contest-") || linkedContest.current === target) return;
    const record = document.getElementById(target);
    if (record) {
      linkedContest.current = target;
      record.focus({ preventScroll: true });
      record.scrollIntoView({ block: "start" });
    }
  }, [state, view]);

  async function post(payload: Record<string, unknown>) {
    const { error } = await db.rpc("election_action", { payload });
    if (error) throw error;
    await load();
  }
  async function managedRequest(payload: Record<string, unknown>) {
    const response = await fetch("/api/elections/managed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Automatic election processing is unavailable.");
    return result;
  }

  const submit =
    (action: string, c?: Contest) => async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy || refreshError) return;
      const form = e.currentTarget,
        fields = new FormData(form),
        currentSession = formSession.current,
        get = (s: string) => String(fields.get(s) || "");
      wait(true);
      say("");
      try {
        if (action === "create") {
          if (!confirm(translate("Open nominations and lock the eligible member list for {title}?").replace("{title}", get("text")))) return;
          await managedRequest({
            operation: "create",
            text: get("text"),
            office: get("office"),
            termStart: get("termStart"),
            starts: get("starts") + ":00+01:00",
            ends: get("ends") + ":00+01:00",
          });
          await load();
          chooseOffice("");
          say("Nominations are open. The election key was set up automatically.");
        } else if (c) {
          if (action === "approveTally") {
            const { error } = await db.rpc("election_approve_managed_tally", {
              p_contest: c.id,
              p_approve: true,
            });
            if (error) throw error;
            await load();
            say("Your approval was recorded.");
          } else if (action === "tally") {
            let counts: Record<string, number>;
            if (c.managedKey) {
              counts = (await managedRequest({ operation: "count", id: c.id })).counts;
            } else {
              const file = fields.get("file");
              if (!(file instanceof File) || file.size > 15000)
                throw Error("Choose the original election key.");
              const { key } = await unlock(await file.text(), get("password"), c.key);
              const ballots = await db.rpc("election_envelopes", { contest_id: c.id });
              if (ballots.error) throw ballots.error;
              counts = await count(key, c.id, c.candidates.map((candidate) => candidate.code), ballots.data);
            }
            if (currentSession !== formSession.current) return;
            review({ id: c.id, counts });
            say("Ballots counted. Review the totals before submitting.");
          } else if (action === "vote") {
            if (
              !confirm(
                translate("Submit one final encrypted ballot? You cannot change it."),
              )
            )
              return;
            const sealed = await seal(c.key, c.id, get("choice"));
            await post({ action, id: c.id, sealed });
            say("Your ballot was recorded.");
          } else if (action === "count" && preview?.id === c.id) {
            if (
              !confirm(
                translate(c.owner
                  ? "Submit your tally for independent verification?"
                  : "Publish if the independent counts match?"),
              )
            )
              return;
            await post({ action, id: c.id, counts: preview.counts });
            review(null);
            say(
              c.owner
                ? "Awaiting independent verification."
                : "Counts match. The result is published.",
            );
          } else {
            const confirmation = ({
              stand: "Submit your nomination for {title}?",
              withdraw: "Withdraw your nomination for {title}?",
              cancel: "Cancel {title}?",
            } as Record<string, string>)[action];
            if (!confirmation || !confirm(translate(confirmation).replace("{title}", c.title))) return;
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
        if (["tally", "vote"].includes(action)) form.reset();
        wait(false);
      }
    };
  const contests = state?.elections.filter(contest =>
    electionIsInView(contest.phase, view, state.admin),
  ) ?? [];

  return (
    <main ref={pageRef} id="main-content" tabIndex={-1} className="office elections-page club-workspace mx-auto max-w-6xl px-4 py-7 pb-28 sm:px-6 sm:py-10">
      <header className="club-workspace-hero">
        <div>
          <h1><SiteText>{page.title}</SiteText></h1>
          <p><SiteText>{page.description}</SiteText></p>
          {view === "voting" && <p className="club-workspace-note"><LockKeyhole size={16} aria-hidden="true" /> One secret ballot per eligible member.</p>}
        </div>
        <span className="club-workspace-emblem"><page.Icon size={34} aria-hidden="true" /></span>
      </header>
      <nav aria-label="Election sections" className="club-workspace-tabs">
        {Object.entries(views).map(([id, item]) => (
          <Link key={id} href={item.href} prefetch={false} aria-current={id === view ? "page" : undefined}>
            <item.Icon size={18} aria-hidden="true" /> <SiteText>{item.label}</SiteText>
          </Link>
        ))}
        <Link href="/dashboard/office/polls" prefetch={false}>Advisory polls</Link>
      </nav>
      {refreshError && <div role="alert" className="rounded-xl bg-amber-100 p-3 text-slate-950">{refreshError}</div>}
      {notice && (
        <div
          className="sticky top-2 z-20 rounded-xl bg-amber-100 p-4 text-slate-900"
          role="status"
        >
          <SiteText>{notice}</SiteText>
        </div>
      )}
      {view === "nominations" && state?.admin && (
        <details className="club-workspace-card election-setup">
          <summary>Set up an election</summary>
          {managedSetupEnabled ? (
            <form autoComplete="off" onSubmit={submit("create")}>
              <p>Set the office and schedule. The election key is created automatically. Arrange for another verified administrator or the Auditor to review the tally.</p>
              <label>
                <SiteText>Election title</SiteText>
                <input name="text" minLength={3} maxLength={100} required />
              </label>
              <label>
                <SiteText>Club office</SiteText>
                <select name="office" required value={selectedOffice} onChange={event => chooseOffice(event.target.value)} disabled={!offices?.length}>
                  <option value="">{translate("Select an office")}</option>
                  {offices?.map(office => <option key={office.name} value={office.name}>{office.name}</option>)}
                </select>
              </label>
              {officeError && <p role="status">The office list could not be loaded. Reload the page to try again.</p>}
              {currentOffice && <p className="club-workspace-message">
                {currentOffice.automatic
                  ? "An eligible winner is appointed automatically on the term start date after verification."
                  : "This office requires separate approval in Roles & Permissions after results are published."}
              </p>}
              <label>
                <SiteText>Term start date (WAT)</SiteText>
                <input name="termStart" type="date" required />
              </label>
              <label>
                <SiteText>Nominations close and voting starts (WAT)</SiteText>
                <input name="starts" type="datetime-local" required />
              </label>
              <label>
                <SiteText>Voting ends (WAT)</SiteText>
                <input name="ends" type="datetime-local" required />
              </label>
              <button disabled={busy || !!refreshError || !currentOffice}><SiteText>Create election</SiteText></button>
            </form>
          ) : (
            <p className="club-workspace-message">New elections can be created once the club connects secure key storage.</p>
          )}
        </details>
      )}
      <div className="club-workspace-heading">
        <h2>{view === "voting" ? "Open ballots" : view === "nominations" ? "Nomination register" : "Results register"}</h2>
        <button type="button" className="btn btn-outline" onClick={() => { say(""); void load(); }}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </div>
      {!state && !refreshError && <p role="status">Checking election access…</p>}
      {state && !contests.length && (
        <section className="club-workspace-empty">
          <page.Icon size={26} aria-hidden="true" /><h3><SiteText>{page.empty}</SiteText></h3><p><SiteText>{page.hint}</SiteText></p>
        </section>
      )}
      {contests.map((c) => (
        <article key={c.id} id={"contest-" + c.id} tabIndex={-1} className="office-record-card election-card club-workspace-card scroll-mt-24">
          <div className="record-meta"><span>{c.eligibleCount} eligible{c.turnout !== null ? " · " + c.turnout + " ballots" : ""}</span><span className="record-status" data-stage={c.phase}>{c.phase}</span></div>
          <h3 className="club-workspace-record-title">{c.title}</h3>
          {c.office && <p>{c.office}{c.termStart ? " · Term starts " + c.termStart + " (WAT)" : ""}</p>}
          {view === "results" && c.appointmentStatus && <p className="club-workspace-message">{appointmentLabels[c.appointmentStatus]}</p>}
          <dl className="election-schedule">
            <div><dt><CalendarDays size={16} aria-hidden="true" /> {view === "nominations" ? "Nominations close" : "Voting opens"}</dt><dd>{format(c.starts)}</dd></div>
            <div><dt>Voting closes</dt><dd>{format(c.ends)}</dd></div>
          </dl>
          {c.cancelled && <p>Cancelled · {c.cancelled}</p>}
          {view === "nominations" && <p className="club-workspace-message">
            {c.nominated ? "Your nomination is registered." : c.eligible ? "You’re eligible to stand." : "You are viewing this contest as an observer."}
          </p>}
          {view === "voting" && (c.voted || !c.eligible) && (
            <p className="club-workspace-message">{c.voted ? "Your ballot is recorded." : "You are viewing this contest as an observer."}</p>
          )}
          {view !== "results" && (view !== "voting" || c.voted || !c.eligible) && (
            <div className="election-candidates">
              {c.candidates.map(candidate => (
                <article className="election-candidate" key={candidate.code}>
                  <strong>{candidate.code === "abstain" ? <SiteText>Abstain</SiteText> : candidate.name}</strong>
                  {candidate.statement && <p>{candidate.statement}</p>}
                </article>
              ))}
              {!c.candidates.length && <p>No candidates yet.</p>}
            </div>
          )}
          {view === "nominations" && c.eligible &&
            c.phase === "Nominations" &&
            (c.nominated ? (
              <form autoComplete="off" onSubmit={submit("withdraw", c)}>
                <button disabled={busy || !!refreshError}><SiteText>Withdraw nomination</SiteText></button>
              </form>
            ) : (
              <form autoComplete="off" onSubmit={submit("stand", c)}>
                <label>
                  Stand for this office · public candidate statement
                  <textarea
                    name="text"
                    minLength={3}
                    maxLength={500}
                    required
                  />
                </label>
                <button disabled={busy || !!refreshError}><SiteText>Submit nomination</SiteText></button>
              </form>
            ))}
          {c.phase === "Voting" && c.eligible && !c.voted && (
            <form autoComplete="off" onSubmit={submit("vote", c)}>
              <fieldset>
                <legend><SiteText>Choose one option</SiteText></legend>
                {[...c.candidates, { code: "abstain", name: "Abstain", statement: "" }].map(candidate => (
                  <label className="election-choice" key={candidate.code}>
                    <input type="radio" name="choice" value={candidate.code} required />
                    <span><strong>{candidate.code === "abstain" ? <SiteText>Abstain</SiteText> : candidate.name}</strong>{candidate.statement && <small>{candidate.statement}</small>}</span>
                  </label>
                ))}
              </fieldset>
              <button disabled={busy || !!refreshError}><SiteText>Cast secret ballot</SiteText></button>
            </form>
          )}
          {view === "nominations" && state?.admin &&
            !c.cancelled &&
            !c.results &&
            ["Nominations", "Insufficient candidates"].includes(c.phase) && (
              <details>
                <summary>Cancel contest</summary>
                <form autoComplete="off" onSubmit={submit("cancel", c)}>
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
                {state?.reviewer && c.managedKey && !c.tallyApproved && (
                  <form onSubmit={submit("approveTally", c)}>
                    <button disabled={busy || !!refreshError}><SiteText>Approve counting</SiteText></button>
                  </form>
                )}
                {state?.reviewer && c.managedKey && c.tallyApproved && !c.tallyReady && (
                  <p className="club-workspace-message">
                    {c.owner && !c.pending
                      ? "Waiting for approval from a second verified reviewer."
                      : c.pending && !c.owner
                        ? "Waiting for the count to become available."
                        : c.pending
                          ? "Your first count is ready for independent verification."
                          : "Your approval is recorded. The election creator submits the first count."}
                  </p>
                )}
                {state?.reviewer && c.owner !== c.pending && (!c.managedKey || c.tallyReady) && (
                  <>
                    <form autoComplete="off" onSubmit={submit("tally", c)}>
                      {!c.managedKey && <KeyFields />}
                      <button disabled={busy || !!refreshError}>{c.managedKey ? "Count ballots" : "Count locally"}</button>
                    </form>
                    {preview?.id === c.id && (
                      <form autoComplete="off" onSubmit={submit("count", c)}>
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
          {view === "results" && c.phase === "Insufficient candidates" && <p className="club-workspace-message">Voting did not open because fewer than two candidates stood.</p>}
          {view === "results" && c.results && <Result contest={c} results={c.results} />}
        </article>
      ))}
    </main>
  );
}
