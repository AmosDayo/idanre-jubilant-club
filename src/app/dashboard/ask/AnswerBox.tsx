"use client";
import { useState } from "react";
import { Sparkles, ArrowUpRight } from "lucide-react";
type Row = { title: string; text: string; keywords: string; href: string };
type LocalAI = {
  availability: () => Promise<string>;
  create: () => Promise<{
    summarize: (s: string) => Promise<string>;
    destroy: () => void;
  }>;
};
export default function AnswerBox({ records }: { records: Row[] }) {
  const [q, type] = useState(""),
    [question, ask] = useState(""),
    [summary, set] = useState(""),
    [busy, wait] = useState(false);
  const tokens = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        (t) =>
          t.length > 1 &&
          ![
            "the",
            "is",
            "are",
            "and",
            "do",
            "what",
            "how",
            "much",
            "in",
            "for",
            "our",
            "did",
            "this",
            "year",
            "can",
            "of",
            "about",
            "to",
          ].includes(t),
      );
  const words = tokens(question);
  const matches = records
    .map((row) => ({
      row,
      score: words.reduce(
        (n, w) =>
          n +
          (tokens(row.title + " " + row.keywords).includes(w)
            ? 5
            : tokens(row.text).includes(w)
              ? 1
              : 0),
        0,
      ),
    }))
    .filter(
      (r) =>
        r.score > 0 &&
        words
          .filter((w) => /^20\d\d$/.test(w))
          .every((w) => r.row.title.includes(w)),
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  function search(s: string) {
    ask(s.trim());
    type(s);
    set("");
  }
  async function summarize() {
    const ai = (window as Window & { Summarizer?: LocalAI }).Summarizer;
    wait(true);
    try {
      if (!ai || (await ai.availability()) !== "available") {
        set(
          "No on-device summariser is ready. The original records are below.",
        );
        return;
      }
      const engine = await ai.create();
      try {
        set(
          await engine.summarize(
            matches
              .map((m) => m.row.title + " " + m.row.text)
              .join("\n")
              .slice(0, 6000),
          ),
        );
      } finally {
        engine.destroy();
      }
    } catch {
      set("Could not summarise these results. Please use the linked sources.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-5 py-10">
      <section className="rounded-3xl bg-[#102b3f] p-7 text-white">
        <Sparkles className="mb-4 text-amber-200" />
        <h1 className="serif text-4xl">Ask Jubilant</h1>
        <p className="my-4 text-slate-200">
          Search club records and financial summaries. Your questions stay on
          this device.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <input
            disabled={busy}
            aria-label="Ask a question"
            className="min-w-0 flex-1 rounded-xl bg-white px-4 text-slate-900"
            value={q}
            placeholder="What do I owe?"
            onChange={(e) => type(e.target.value)}
          />
          <button
            disabled={busy}
            className="rounded-xl bg-amber-200 px-4 py-3 font-semibold text-slate-900"
          >
            Search
          </button>
        </form>
      </section>
      <div className="flex flex-wrap gap-2">
        {[
          ...records.slice(0, 5).map((r) => r.title),
          "Meeting minutes",
          "Constitution",
          "Welfare",
        ].map((s) => (
          <button
            key={s}
            disabled={busy}
            className="rounded-xl border bg-white p-3 text-sm"
            onClick={() => search(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-600">
        Figures use the shared ledger at page load. Refresh for changes.
        Document searches cover titles and descriptions only.
      </p>
      {question && (
        <section aria-live="polite" className="space-y-4">
          <h2 className="serif text-2xl">Results for “{question}”</h2>
          {!matches.length ? (
            <p>No matching records. Try a member service, a topic or a year.</p>
          ) : (
            <button
              disabled={busy}
              className="btn btn-primary"
              onClick={summarize}
            >
              {busy ? "Summarising…" : "Summarise results with on-device AI"}
            </button>
          )}
          {summary && (
            <div className="whitespace-pre-line rounded-xl bg-amber-50 p-5">
              <strong>Check against the sources below</strong>
              <p>{summary}</p>
            </div>
          )}
          {matches.map(({ row }, i) => (
            <article className="panel p-5" key={i}>
              <h3 className="font-semibold">{row.title}</h3>
              <p className="my-3 whitespace-pre-line break-words">{row.text}</p>
              <a
                className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800"
                href={row.href}
              >
                Open source
                <ArrowUpRight size={16} />
              </a>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
