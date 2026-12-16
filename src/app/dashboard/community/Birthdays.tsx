"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";

import { useState, useEffect } from "react";
import { Cake, CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function Birthdays() {
  const [list, set] = useState<{ day: string; name: string; mine: boolean }[]>(
      [],
    ),
    [msg, say] = useState("Loading…");
  async function load(opt_in: boolean | null) {
    const { data, error } = await createClient().rpc("club_birthdays", {
      opt_in,
    });
    if (error)
      return say(
        opt_in
          ? "Check that your profile includes your birthday and try again."
          : "Birthday list unavailable.",
      );
    set(data);
    say(data.length ? "" : "No shared birthdays yet.");
  }
  useEffect(() => {
    return startAutoRefresh(()=>load(null));
  }, []);
  const shared = list.some((x) => x.mine);
  return (
    <section id="birthdays" className="panel birthday-panel space-y-4 p-6">
      <div className="flex items-center gap-3"><Cake size={24} aria-hidden="true"/><h2 className="text-xl font-bold">Birthdays & celebrations</h2></div>
      <p>Only members who opt in appear here. Your birth year stays private.</p>
      <button
        className="rounded-xl bg-emerald-900 px-4 py-3 text-white"
        onClick={() => load(!shared)}
      >
        {shared ? "Stop sharing" : "Share my birthday with members"}
      </button>
      <p role="status">{msg}</p>
      <div className="birthday-grid">{list.map((b, i) => (<article key={i} className="birthday-card"><span className="birthday-date"><CalendarDays size={16}/>{b.day}</span><strong>{b.name}</strong>{b.mine && <small>Your birthday</small>}</article>))}</div>
    </section>
  );
}
