"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminWorkspace from "@/components/AdminWorkspace";
import {startAutoRefresh} from "@/lib/auto-refresh";
import { Search, Library } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Source = {
  id: string;
  title: string;
  kind: string;
  audience: string;
  total: number;
  embedded: number;
  approved: string;
  archived: string;
};
type Usage = { topic: string; metric: string; n: number };
const base = {
  title: "",
  kind: "FAQ",
  audience: "Members",
  body: "",
  file_path: null as string | null,
  replaces: null as string | null,
};
export default function Knowledge() {
  const db = useMemo(() => createClient(), []);
  const [sourceQuery, setSourceQuery] = useState("");
  const [sourceStatus, setSourceStatus] = useState("all");
  const [sources, list] = useState<Source[]>([]),
    [usage, stats] = useState<Usage[]>([]),
    [edit, set] = useState(base),
    [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [review, view] = useState<Source | null>(null);
  const manage = useCallback(
    async (action: string, payload: object = {}) => {
      const { data, error } = await db.rpc("jubilant_manage", {
        action,
        payload,
      });
      if (error)
        throw Error(
          "Access will be checked automatically.",
        );
      return data;
    },
    [db],
  );
  const load = useCallback(async () => {
    const r = await manage("list");
    list(r.sources);
    stats(r.usage);
  }, [manage]);
  useEffect(() => {
    return startAutoRefresh(()=>load().catch((e) => say(e.message)));
  }, [load]);
  async function run(fn: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
      await load().catch(() => say("Unable to refresh"));
    }
  }
  async function index(id: string) {
    for (let i = 0; i < 40; i++) {
      say("Building search index · batch " + (i + 1));
      const { data, error } = await db.functions.invoke("jubilant-index", {
        body: { id },
      });
      if (error)
        throw Error(
          "Saved. Keyword search is available after approval. Retry semantic indexing below.",
        );
      if (data.done) {
        say("Search index ready.");
        return;
      }
    }
  }
  const sum = (key: string) =>
    usage.filter((x) => x.metric === key).reduce((n, x) => n + Number(x.n), 0);
  const filteredSources = sources.filter(s => (s.title + " " + s.kind + " " + s.audience).toLowerCase().includes(sourceQuery.trim().toLowerCase()) && (sourceStatus === "all" || (s.archived ? "withdrawn" : s.approved ? "published" : "draft") === sourceStatus));
  const btn =
    "rounded-xl bg-emerald-900 px-4 py-3 text-white disabled:opacity-50";
  return (
    <AdminWorkspace kind="knowledge" title="Knowledge Centre" description="Review source text and audience before publishing. Never include bank details, medical records or ballots.">
      <details className="premium-panel knowledge-activity">
        <summary>Assistant activity · past 30 days</summary>
        <div className="my-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            "conversation",
            "question",
            "helpful",
            "unhelpful",
            "gap",
            "model",
            "limit",
            "unavailable",
          ].map((m) => (
            <div key={m} className="knowledge-metric capitalize">
              {m}
              <strong className="block text-2xl">{sum(m)}</strong>
            </div>
          ))}
        </div>
        {usage
          .filter((x) => ["question", "gap"].includes(x.metric))
          .sort((a, b) => b.n - a.n)
          .map((x) => (
            <p key={x.topic + x.metric}>
              {x.topic} · {x.metric} · {x.n}
            </p>
          ))}
        <small>
          Anonymous activity counts, including retries. No chat transcripts.
          Service limits and interruptions reflect responses observed here.
        </small>
      </details>
      <p role="status">{notice}</p>
      <fieldset disabled={busy} className="knowledge-workbench grid min-w-0 gap-6 lg:grid-cols-2">
        <section className="premium-panel space-y-4 knowledge-panel">
          <h2 className="text-2xl">
            {review
              ? "Review source"
              : edit.replaces
                ? "Replacement draft"
                : "New source"}
          </h2>
          <label>
            Title
            <input
              className="field"
              maxLength={150}
              value={edit.title}
              disabled={!!review}
              onChange={(e) => set({ ...edit, title: e.target.value })}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["kind", "audience"] as const).map((k) => (
              <label key={k}>
                {k === "kind" ? "Category" : "Who can read it"}
                <select
                  disabled={!!review}
                  className="field"
                  value={edit[k]}
                  onChange={(e) => set({ ...edit, [k]: e.target.value })}
                >
                  {(k === "kind"
                    ? [
                        "FAQ",
                        "Terminology",
                        "Constitution",
                        "Minutes",
                        "Policy",
                        "History",
                        "Financial report",
                        "Website",
                        "Project",
                        "Welfare",
                        "Election",
                      ]
                    : [
                        "Members",
                        "Public",
                        "Admin",
                        "President",
                        "Financial Secretary",
                        "Treasurer",
                        "Auditor",
                        "Welfare Officer",
                      ]
                  ).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!review && (
            <label className="block">
              Extract text · PDF, DOCX, TXT or MD · up to 5 MB
              <input
                className="field"
                type="file"
                accept=".pdf,.txt,.docx,.md"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  void run(async () => {
                    if (f.size > 5242880)
                      throw Error("Choose a file smaller than 5 MB.");
                    const path =
                      crypto.randomUUID() +
                      "." +
                      f.name.split(".").pop()?.toLowerCase();
                    const u = await db.storage
                      .from("ijc-knowledge")
                      .upload(path, f);
                    if (u.error) throw Error("Could not upload source.");
                    const r = await db.functions.invoke("jubilant-index", {
                      body: { path },
                    });
                    if (!r.data?.text)
                      throw Error(
                        "No readable text. Paste reviewed text for scanned material.",
                      );
                    set({
                      ...edit,
                      file_path: path,
                      body: r.data.text,
                      title: edit.title || f.name,
                    });
                    say(
                      "Check extracted text and correct any errors before saving.",
                    );
                  });
                }}
              />
            </label>
          )}
          <textarea
            aria-label="Source text"
            rows={12}
            className="field"
            readOnly={!!review}
            placeholder="Paste a rule or a question and its approved answer…"
            value={edit.body}
            onChange={(e) => set({ ...edit, body: e.target.value })}
          />
          <p>{edit.body.length.toLocaleString()} / 120,000 characters</p>
          <div className="flex flex-wrap gap-3">
            {!review ? (
              <button
                className={btn}
                disabled={
                  edit.body.trim().length < 10 ||
                  edit.body.length > 120000 ||
                  edit.title.trim().length < 3
                }
                onClick={() =>
                  run(async () => {
                    const id = await manage("draft", edit);
                    set(base);
                    await index(id);
                  })
                }
              >
                Save draft & index
              </button>
            ) : (
              <>
                {!review.approved && !review.archived && (
                  <button
                    className={btn}
                    onClick={() => {
                      if (
                        confirm(
                          "Publish this text to " +
                            review.audience +
                            "? Any previous version will be withdrawn.",
                        )
                      )
                        void run(async () => {
                          await manage("approve", { id: review.id });
                          view(null);
                          set(base);
                          say("Published.");
                        });
                    }}
                  >
                    Approve for {review.audience}
                  </button>
                )}
                {!review.archived && (
                  <>
                    <button
                      onClick={() => {
                        set({ ...edit, replaces: review.id });
                        view(null);
                      }}
                    >
                      Correct / replace
                    </button>
                    <button onClick={() => run(() => index(review.id))}>
                      Retry indexing
                    </button>
                    <button
                      onClick={() => {
                        if (confirm("Withdraw this source?"))
                          void run(async () => {
                            await manage("archive", { id: review.id });
                            view(null);
                            set(base);
                          });
                      }}
                    >
                      Withdraw
                    </button>
                  </>
                )}
              </>
            )}
            <button
              onClick={() => {
                set(base);
                view(null);
              }}
            >
              Reset
            </button>
          </div>
        </section>
        <section className="panel space-y-3 p-5">
          <h2 className="text-2xl flex items-center gap-2"><Library size={22}/>Source library</h2><div className="portal-filterbar"><div className="portal-search-field"><Search size={18}/><input type="search" aria-label="Search sources" placeholder="Find a source" value={sourceQuery} onChange={e=>setSourceQuery(e.target.value)}/></div><select aria-label="Publication status" value={sourceStatus} onChange={e=>setSourceStatus(e.target.value)}><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="withdrawn">Withdrawn</option></select><span className="portal-result-count">{filteredSources.length} sources</span></div>
          {!sources.length && (
            <p>No sources yet. Start with the current constitution.</p>
          )}
          {!filteredSources.length && sources.length > 0 && <div className="portal-empty">No matching sources.</div>}
          {filteredSources.map((s) => (
            <button
              key={s.id}
              className="knowledge-source-card block w-full rounded-xl border border-slate-200 p-4 text-left"
              onClick={() =>
                run(async () => {
                  const d = await manage("read", { id: s.id });
                  view(s);
                  set({
                    title: d.title,
                    kind: d.kind,
                    audience: d.audience,
                    body: d.body,
                    file_path: d.file_path,
                    replaces: d.replaces,
                  });
                })
              }
            >
              <strong>{s.title}</strong>
              <p>
                {s.kind} · {s.audience} ·{" "}
                {s.archived ? "Withdrawn" : s.approved ? "Published" : "Draft"}
              </p>
              <small>
                {s.embedded}/{s.total} passages indexed ·{" "}
                {s.approved?.slice(0, 10)}
              </small>
            </button>
          ))}
        </section>
      </fieldset>
    </AdminWorkspace>
  );
}
