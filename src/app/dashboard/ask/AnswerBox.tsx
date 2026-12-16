"use client";
import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  Copy,
  Sparkles,
  ArrowUp,
  ArrowUpRight,
  ShieldCheck,
  History,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Trash2,
  ChevronRight,
  Bookmark,
  Globe2,
  Wallet, Users, CalendarDays, BookOpen, ChartColumn, Briefcase, Download,
  Library,
  MessageSquarePlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./jubilant-ai.css";
type Turn = {
  question: string;
  answer: string;
  topic?: string;
  href?: string;
  title?: string;
  retry?: boolean;
  context?: Record<string, string>;
  refs?: { title: string; href: string; excerpt: string }[];
  gap?: boolean;
  category?: string;
  chart?: {year:string;rows:{quarter:string;income:number;expenses:number}[]};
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
    [busy, wait] = useState(false),
    [lang, language] = useState("auto"),
    [saved, history] = useState<
      { thread: string; turns: Turn[]; changed: string }[]
    >([]),
    [drawer, toggle] = useState(false),
    [name, identify] = useState(""),
    [ratings, rate] = useState<Record<string, string>>({}),
    [notice, say] = useState("");
  const turns = threads[mode],
    club = mode === "club";
  const input = useRef<HTMLTextAreaElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (guest) return;
    const db = createClient();
    let live = true;
    void db.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const p = await db
        .from("profiles")
        .select("full_name")
        .eq("id", data.user.id)
        .single();
      if (live) identify(p.data?.full_name?.split(" ")[0] || "");
    });
    return () => {
      live = false;
    };
  }, [guest]);
  useEffect(() => {
    const n = scroll.current;
    if (n) n.scrollTop = n.scrollHeight;
  }, [turns, busy]);
  function metric(subject: string, event_name: string) {
    void createClient()
      .rpc("jubilant_metric", { subject, event_name })
      .then(() => {});
  }
  async function recall() {
    const r = await createClient()
      .from("jubilant_history")
      .select("thread,turns,changed")
      .eq("mode", mode)
      .order("changed", { ascending: false })
      .limit(40);
    if (r.error) return say("Saved conversations unavailable.");
    history(r.data);
    toggle(true);
  }
  async function save() {
    const clean = turns
      .filter((t) => !t.retry)
      .map((t) =>
        club
          ? { question: t.question, topic: t.topic, context: t.context }
          : { question: t.question, answer: t.answer },
      );
    if (!clean.length) return;
    const r = await createClient()
      .from("jubilant_history")
      .insert({ thread: crypto.randomUUID(), mode, turns: clean });
    say(
      r.error
        ? "Could not save this conversation."
        : club
          ? "Questions saved privately. Reopen for current answers."
          : "Private conversation saved.",
    );
  }
  async function send(raw: string, replace = false, prior?: Turn) {
    const question = raw.trim();
    if (!question || busy) return;
    const before = replace ? turns.slice(0, -1) : turns;
    const last = prior || before.at(-1);
    wait(true);
    say("");
    type("");
    toggle(false);
    const body = club
      ? {
          version: 2,
          mode,
          question,
          topic: last?.topic,
          context: last?.context,
          language: lang,
        }
      : {
          mode,
          question,
          language: lang,
          history: before
            .filter((t) => !t.retry)
            .slice(-4)
            .flatMap((t) => [
              { role: "user", content: t.question },
              { role: "assistant", content: t.answer.slice(0, 1000) },
            ]),
        };
    const update = (t: Turn) =>
      set((prev) => ({ ...prev, [mode]: [...before.slice(-29), t] }));
    const pending = { question, answer: "" };
    update(pending);
    try {
      const { data, error } = await createClient().functions.invoke(
        guest ? "jubilant-public" : "jubilant-chat",
        { body: { ...body, guest } },
      );
      if (error || typeof data?.answer !== "string") throw Error();
      const category = !club
        ? "General"
        : guest
          ? "Public"
          : /cash|register|report|investment|personal|outstanding|maturity/.test(
                data.topic,
              )
            ? "Finance"
            : (
                {
                  meetings: "Meetings",
                  accountability: "Membership",
                  welfare: "Welfare",
                  projects: "Projects",
                  elections: "Elections",
                  documents: "Documents",
                } as Record<string, string>
              )[data.topic] || "Other";
      metric(category, "question");
      if (!before.length && !replace) metric(category, "conversation");
      if (data.gap || /^no matching|couldn.t find/i.test(data.answer))
        metric(category, "gap");
      if (data.retry)
        metric(
          category,
          /limit|wait/i.test(data.answer) ? "limit" : "unavailable",
        );
      else if (!club) metric(category, "model");
      update({ ...data, question, category });
    } catch {
      metric(club ? "Other" : "General", "unavailable");
      update({
        ...pending,
        answer:
          "I couldn’t verify a response. Check your connection and try again.",
        retry: true,
      });
    } finally {
      wait(false);
    }
  }
  const suggestions = club
    ? prompts
    : [
        "Help me draft a meeting agenda",
        "Explain compound interest",
        "Suggest community projects",
      ];
  return (
    <div className={"j-chat " + (embedded ? "" : "j-standalone jai-premium")}>
      {!embedded && <header className="jai-header"><span className="jai-logo"><Sparkles size={25}/></span><div><h1 className="serif text-3xl">Jubilant Assistant</h1><p>Your private club knowledge workspace</p></div></header>}
      <div className="j-tools">
        <div className="j-switch">
          {(["club", "general"] as const).map((v) => (
            <button
              key={v}
              disabled={busy}
              aria-pressed={mode === v}
              onClick={() => {
                select(v);
                type("");
                say("");
                toggle(false);
              }}
            >
              {v === "club" ? <Library size={15} /> : <Globe2 size={15} />}
              {v === "club"
                ? guest
                  ? "Club guide"
                  : "Club records"
                : "General assistance"}
            </button>
          ))}
        </div>
        {!guest && (
          <button
            aria-label="Saved conversations"
            title="Saved conversations"
            disabled={busy}
            onClick={() => (drawer ? toggle(false) : recall())}
          >
            <History size={18} />
          </button>
        )}
        {!embedded && (
          <button
            title="New conversation" aria-label="New conversation"
            onClick={() => {if(turns.length&&!window.confirm("Start a new conversation? Save your current conversation first if you wish to keep it."))return;set(p=>({...p,[mode]:[]}));type("");say("");toggle(false);}}
            disabled={busy}
          >
            <MessageSquarePlus size={18} />
          </button>
        )}
      </div>
      <div ref={scroll} className="j-stream" role="log">
        {drawer ? (
          <div className="j-history">
            <h3>Saved {club ? "questions" : "conversations"}</h3>
            {!saved.length && (
              <p>You haven’t saved anything in this mode yet.</p>
            )}
            {saved.map((row) => (
              <div key={row.thread}>
                <button
                  onClick={() => {
                    toggle(false);
                    if (club) {
                      set({ ...threads, club: [] });
                      const last = row.turns.at(-1);
                      if (last) {
                        type(last.question);
                        say("Send again to check current records.");
                        set({
                          ...threads,
                          club: row.turns
                            .slice(0, -1)
                            .map((t) => ({
                              ...t,
                              answer:
                                "Saved question · Use retry for a fresh answer.",
                            })),
                        });
                      }
                    } else set({ ...threads, general: row.turns });
                  }}
                >
                  {row.turns[0]?.question} · {row.changed.slice(0, 10)}
                </button>
                <button
                  title="Delete saved chat"
                  onClick={async () => {
                    const r = await createClient()
                      .from("jubilant_history")
                      .delete()
                      .eq("thread", row.thread);
                    if (!r.error) await recall();
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        ) : !turns.length ? (
          <div className="j-welcome">
            <span>
              <Sparkles size={26} />
            </span>
            <h2>
              {lang === "yo"
                ? "Ẹ káàbọ̀"
                : lang === "pcm"
                  ? "How far"
                  : "Welcome"}
              {name ? ", " + name : ""}.
            </h2>
            <p>
              {club
                ? guest
                  ? "Explore Idanre Jubilant Club."
                  : "What would you like to know about the club?"
                : "How can I help today?"}
            </p>
            {!guest && club && !embedded ? <div className="jai-topics">{[{label:"My finances",desc:"Dues, payments and balances",q:"How much do I owe?",Icon:Wallet},{label:"Membership",desc:"Current club officers",q:"Show current club officers",Icon:Users},{label:"Club constitution",desc:"Approved rules and policies",q:"What does the constitution say?",Icon:BookOpen},{label:"Club activities",desc:"Meetings and events",q:"Next event",Icon:CalendarDays},{label:"Financial analysis",desc:"Quarterly ledger performance",q:"Show quarterly financial performance",Icon:ChartColumn},{label:"Projects",desc:"Recorded status and milestones",q:"Show project progress",Icon:Briefcase}].map(({label,desc,q,Icon})=><button key={q} onClick={()=>send(q)}><Icon size={20}/><strong>{label}</strong><small>{desc}</small></button>)}</div>:<div>
              {suggestions.map((t) => (
                <button key={t} onClick={() => send(t)}>
                  {t}
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>}
          </div>
        ) : (
          turns.map((t, i) => {
            const key = mode + i + t.question;
            return (
              <div key={key} className="j-turn">
                <div className="j-prompt">{t.question}</div>
                {!t.answer ? (
                  <span className="thinking">Checking…</span>
                ) : (
                  <>
                    <div className="j-response">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
                        components={{ a: ({ children, href }) => <a href={href} rel="noreferrer noopener">{children}</a> }}>
                        {t.answer.replace(/^([ \t]*)[•●▪] +/gm, "$1- ")}
                      </ReactMarkdown>
                    </div>
                    {t.chart && <div className="jai-chart"><strong>Quarterly ledger performance · {t.chart.year}</strong>{t.chart.rows.map(r=>{const max=Math.max(1,...t.chart!.rows.flatMap(x=>[x.income,x.expenses]));return <div key={r.quarter} className="jai-quarter"><span>{r.quarter}</span><div><div className="jai-income" style={{width:100*r.income/max+"%"}}/><div className="jai-expense" style={{width:100*r.expenses/max+"%"}}/></div><small>₦{(r.income/100).toLocaleString("en-NG")} / ₦{(r.expenses/100).toLocaleString("en-NG")}</small></div>;})}<small>Green: income · Gold: expenses</small></div>}
                    {t.refs?.map((r, k) => (
                      <blockquote key={k}>
                        {r.excerpt}
                        <a href={r.href} target="_blank" rel="noreferrer">
                          {r.title} ↗
                        </a>
                      </blockquote>
                    ))}
                    {t.href?.startsWith("/") && !t.href.startsWith("//") && (
                      <a href={t.href} target="_blank" rel="noreferrer">
                        {t.title}
                        <ArrowUpRight size={14} />
                      </a>
                    )}
                    {club && !t.retry && !guest && i===turns.length-1 && <div className="jai-followups">{(t.topic==="report"?["Compare this year and last year","Show quarterly financial performance"]:t.topic==="register"||t.topic==="personal"?["When did I last pay?","How much do I owe this year?"]:t.topic==="projects"?["Show project status"]:["Next event","Show current club officers"]).map(q=><button key={q} disabled={busy} onClick={()=>send(q)}>{q} <ChevronRight size={12}/></button>)}</div>}
                    <div className="j-actions">
                      <button title="Download response as text" onClick={()=>{const url=URL.createObjectURL(new Blob([t.question+"\n\n"+t.answer+"\n\n"+(t.refs||[]).map(r=>r.title+" — "+r.excerpt).join("\n")],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="jubilant-response.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}><Download size={15}/></button>
                      <button
                        title="Copy answer"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              [
                                t.answer,
                                ...(t.refs || []).map(
                                  (r) => r.excerpt + " — " + r.title,
                                ),
                              ].join("\n"),
                            );
                            copy(key);
                            setTimeout(() => copy(""), 1200);
                          } catch {
                            say("Select the answer to copy it.");
                          }
                        }}
                      >
                        {copied === key ? "Copied" : <Copy size={15} />}
                      </button>
                      {i === turns.length - 1 && (
                        <button
                          title="Regenerate"
                          disabled={busy}
                          onClick={() => send(t.question, true)}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                      {(["helpful", "unhelpful"] as const).map((v) => (
                        <button
                          key={v}
                          disabled={!!ratings[key]}
                          aria-pressed={ratings[key] === v}
                          title={v}
                          onClick={() => {
                            rate({ ...ratings, [key]: v });
                            metric(t.category || "Other", v);
                          }}
                        >
                          {v === "helpful" ? (
                            <ThumbsUp size={15} />
                          ) : (
                            <ThumbsDown size={15} />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
      <div className="j-bottom">
        {notice && <div role="status">{notice}</div>}
        <div className="j-meta">
          <select
            aria-label="Reply language"
            value={lang}
            onChange={(e) => language(e.target.value)}
          >
            <option value="auto">Auto</option>
            <option value="en">English</option>
            <option value="yo">Yorùbá</option>
            <option value="pcm">Pidgin</option>
          </select>
          <span>
            <ShieldCheck size={14} />
            {club ? (guest ? "Public only" : "Verified records · Read only") : "General assistance"}
          </span>
          {!!turns.length && !guest && (
            <button title="Save privately" disabled={busy} onClick={save}>
              <Bookmark size={15} />
            </button>
          )}
          {!!turns.length && (
            <button
              title="Clear chat"
              disabled={busy}
              onClick={() => {
                set({ ...threads, [mode]: [] });
                type("");
                say("");
              }}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        {!club && (
          <small>
            An external assistance service receives your message and four recent exchanges. Keep private
            records out of this chat.
          </small>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <textarea
            ref={input}
            rows={1}
            aria-label="Ask a question"
            maxLength={1500}
            placeholder={club ? "Ask about the club…" : "Message Jubilant…"}
            value={draft}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send(draft);
              }
            }}
            onChange={(e) => {
              type(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height =
                Math.min(115, e.target.scrollHeight) + "px";
            }}
          />
          <button disabled={busy || !draft.trim()} aria-label="Send message">
            <ArrowUp size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}
