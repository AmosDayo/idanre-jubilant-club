"use client";
import { useState, useEffect } from "react";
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
    void load(null);
  }, []);
  const shared = list.some((x) => x.mine);
  return (
    <section id="birthdays" className="space-y-4 rounded-2xl bg-white p-6">
      <h2 className="text-xl font-bold">Birthdays & celebrations</h2>
      <p>Only members who opt in appear here. Your birth year stays private.</p>
      <button
        className="rounded-xl bg-emerald-900 px-4 py-3 text-white"
        onClick={() => load(!shared)}
      >
        {shared ? "Stop sharing" : "Share my birthday with members"}
      </button>
      <p role="status">{msg}</p>
      {list.map((b, i) => (
        <p key={i}>
          {b.day} · {b.name}
        </p>
      ))}
    </section>
  );
}
