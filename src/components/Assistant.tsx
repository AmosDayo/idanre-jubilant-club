"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Maximize2,
  Minimize2,
  Minus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AnswerBox from "@/app/dashboard/ask/AnswerBox";
import ClubMark from "@/components/ClubMark";
import Link from "next/link";
export default function Assistant() {
  const path = usePathname();
  const [scope, change] = useState(""),
    [open, toggle] = useState(false),
    [large, resize] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    )
      return;
    const db = createClient();
    let seq = 0,
      identity = "";
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      const token = ++seq;
      if (!session) {
        identity = "";
        change("guest");
        if (event === "SIGNED_OUT") toggle(false);
        return;
      }
      if (identity !== session.user.id) change("");
      identity = session.user.id;
      setTimeout(async () => {
        if (seq !== token) return;
        const result = await db.rpc("portal_role");
        if (token === seq)
          change(result.data ? session.user.id + "|" + result.data : "guest");
      }, 0);
    });
    return () => {
      seq++;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (open) panel.current?.querySelector("textarea")?.focus();
  }, [open, scope]);
  function close() {
    toggle(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }
  if (!scope || path === "/dashboard/ask") return null;
  return (
    <>
      <button
        ref={launcher}
        aria-label="Ask Jubilant"
        title="Ask Jubilant"
        aria-expanded={open}
        onClick={() => toggle(!open)}
        className="chat-launch"
        hidden={open}
      >
        <Sparkles size={24} />
      </button>
      <div
        className={"chat-window " + (large ? "chat-full" : "")}
        hidden={!open}
        ref={panel}
        role="dialog"
        aria-label="Ask Jubilant"
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
      >
        <div className="chat-title">
          <ClubMark size={30}/>
          <strong>Ask Jubilant</strong>
          {scope!=="guest"&&<Link href="/dashboard/ask" title="Open full Ask Jubilant workspace" aria-label="Open full Ask Jubilant workspace" onClick={()=>toggle(false)}><Maximize2 size={17}/></Link>}
          <button
            aria-label={large ? "Restore size" : "Maximise"}
            onClick={() => resize(!large)}
          >
            {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
          <button aria-label="Minimise" onClick={close}>
            <Minus size={18} />
          </button>
        </div>
        <AnswerBox
          key={scope}
          embedded
          guest={scope === "guest"}
          roleName={scope.split("|")[1]}
        />
      </div>
    </>
  );
}
