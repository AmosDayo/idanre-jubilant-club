"use client";
import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Copy, Sparkles, Send, ArrowUpRight, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Turn = {
  question: string;
  answer: string;
  topic?: string;
  href?: string;
  title?: string;
  retry?: boolean;
};
type Mode = "general" | "club";
export default function AnswerBox({
  embedded = false,
  guest = false,
  roleName = "",
}: {
  embedded?: boolean;
  guest?: boolean;
  roleName?: string;
}) {
  const path = usePathname();
  const [copied, copy] = useState("");
  const Container = embedded ? "div" : "main";
  const prompts = guest
    ? [
        "How can I join?",
        "Club history",
        "Leadership",
        "Public events",
        "Published financial summary",
      ]
    : path.includes("finance")
      ? ["How much do I owe?", "Club cash balance", "Investments"]
      : path.includes("election")
        ? ["Elections", "Next event"]
        : path.includes("members") || path.includes("accountability")
          ? [
              "My contributions",
              "Average attendance",
              "Who has outstanding dues?",
            ]
          : [
              "Next event",
              "Meeting minutes",
              "How much do I owe?",
              ...(roleName === "Admin"
                ? ["Pending applications", "Audit log"]
                : roleName === "Financial Secretary"
                  ? ["Reconciliation"]
                  : []),
            ];

  const [mode, select] = useState<Mode>("club"),
    [threads, set] = useState<Record<Mode, Turn[]>>({ club: [], general: [] }),
    [draft, type] = useState(""),
    [busy, wait] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const club = mode === "club",
    turns = threads[mode];
  useEffect(() => {
    if (turns.length) bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);
  async function send(input: string) {
    const question = input.trim();
    if (!question || busy) return;
    wait(true);
    type("");
    const body = club
      ? { mode, question, topic: turns.filter((t) => t.topic).at(-1)?.topic }
      : {
          mode,
          question,
          history: threads.general
            .filter((t) => !t.retry)
            .slice(-4)
            .flatMap((t) => [
              { role: "user", content: t.question },
              { role: "assistant", content: t.answer.slice(0, 1000) },
            ]),
        };
    const append = (t: Turn) =>
      set((prev) => ({ ...prev, [mode]: [...turns.slice(-29), t] }));
    append({ question, answer: "Thinking…" });
    try {
      const { data, error } = await createClient().functions.invoke(
        guest ? "jubilant-public" : "jubilant-chat",
        { body: { ...body, guest } },
      );
      if (error || typeof data?.answer !== "string") throw Error();
      append({
        question,
        answer: data.answer,
        retry: data.retry,
        topic: club ? data.topic : undefined,
        href: club && data.href?.startsWith("/") ? data.href : undefined,
        title: data.title,
      });
    } catch {
      append({
        question,
        answer:
          "Could not reach the assistant. Check your connection and sign-in, then retry.",
        retry: true,
      });
    } finally {
      wait(false);
    }
  }
  return (
    <Container
      className={
        embedded
          ? "chat-content"
          : "mx-auto max-w-4xl space-y-5 px-4 py-8 pb-28"
      }
    >
      <section className="rounded-3xl bg-[#102b3f] p-6 text-white">
        {!embedded && (
          <>
            <Sparkles className="text-amber-200" />
            <h1 className="serif mt-3 text-4xl">Ask Jubilant</h1>
          </>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          {(["club", "general"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={m === mode}
              disabled={busy}
              className="rounded-xl border px-4 py-3 aria-pressed:bg-amber-200 aria-pressed:text-slate-950"
              onClick={() => {
                select(m);
                type("");
              }}
            >
              {m === "club"
                ? guest
                  ? "Public club info"
                  : "Club records"
                : "General chat"}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-200">
          {club
            ? guest
              ? "Public information only. Sign in for authorised member records."
              : "Club records stay in Supabase. Access follows your current permissions."
            : "Groq receives what you type here and up to four recent exchanges in General chat. Keep names, financial details and other private information out of this conversation. The model can make mistakes."}
        </p>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2">
          <ShieldCheck size={18} />
          Read-only · No payments or votes
        </span>
        <button
          disabled={busy}
          className="underline"
          onClick={() => {
            set({ ...threads, [mode]: [] });
            type("");
          }}
        >
          Clear this conversation
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(club
          ? prompts
          : [
              "Help me draft a meeting agenda",
              "Explain compound interest",
              "Suggest community projects",
            ]
        )
          .slice(0, turns.length ? 0 : 5)
          .map((s) => (
            <button
              key={s}
              disabled={busy}
              className="rounded-xl border bg-white p-3 text-sm"
              onClick={() => send(s)}
            >
              {s}
            </button>
          ))}
      </div>
      <div role="log" className="space-y-4">
        {turns.map((t, i) => (
          <section className="space-y-3 break-words" key={i}>
            <p className="ml-auto w-fit max-w-[88%] rounded-2xl bg-[#102b3f] p-4 text-white">
              {t.question}
            </p>
            <article className="panel p-5">
              <p className="whitespace-pre-line">{t.answer}</p>
              {busy && i === turns.length - 1 ? (
                <span className="thinking" aria-label="Writing a response">
                  •••
                </span>
              ) : (
                <button
                  className="mt-2 flex items-center gap-2 text-xs"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(t.answer);
                      copy("Copied");
                    } catch {
                      copy("Select the answer to copy it");
                    }
                    setTimeout(() => copy(""), 1500);
                  }}
                >
                  <Copy size={14} />
                  {copied || "Copy"}
                </button>
              )}
              {t.href && (
                <a
                  className="mt-3 inline-flex items-center text-teal-800"
                  href={t.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.title}
                  <ArrowUpRight size={16} />
                </a>
              )}
              {t.retry && (
                <button
                  className="mt-2 underline"
                  disabled={busy}
                  onClick={() => send(t.question)}
                >
                  Retry
                </button>
              )}
            </article>
          </section>
        ))}
      </div>
      <div ref={bottom} />
      <form
        className="sticky bottom-20 flex gap-2 rounded-2xl border bg-white p-3 shadow-lg min-[1050px]:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <input
          aria-label="Ask a question"
          className="min-w-0 flex-1 px-3"
          maxLength={1500}
          value={draft}
          placeholder={
            guest && club
              ? "Ask about the club…"
              : club
                ? "Ask about club records…"
                : "Message Jubilant…"
          }
          onChange={(e) => type(e.target.value)}
        />
        <button
          disabled={busy || !draft.trim()}
          className="btn btn-primary disabled:opacity-50"
        >
          <Send size={16} />
          Send
        </button>
      </form>
    </Container>
  );
}
