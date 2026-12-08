"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notification = { id: string; title: string; body: string; href: string; created_at: string; read_at: string | null };

export default function NotificationsList({ userId, initial }: { userId: string; initial: Notification[] }) {
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const unread = items.filter((item) => !item.read_at);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    setSaving(true);
    setError("");
    const readAt = new Date().toISOString();
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from("notifications").update({ read_at: readAt }).eq("user_id", userId).in("id", ids).is("read_at", null);
      if (updateError) throw updateError;
      setItems((current) => current.map((item) => ids.includes(item.id) && !item.read_at ? { ...item, read_at: readAt } : item));
    } catch (failure) {
      console.error("Unable to update notification status.", failure);
      setError("Notifications could not be marked as read.");
    } finally {
      setSaving(false);
    }
  }

  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <p className="text-sm text-slate-600">{unread.length ? `${unread.length} unread notification${unread.length === 1 ? "" : "s"}` : "You’re all caught up."}</p>
      {unread.length > 0 && <button type="button" disabled={saving} onClick={() => void markRead(unread.map((item) => item.id))} className="btn btn-outline min-h-10 disabled:opacity-60"><Check size={16}/>Mark all read</button>}
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <ol className="divide-y divide-slate-100">
      {items.map((item) => <li key={item.id} className={`py-5 ${item.read_at ? "" : "bg-[#fbfaf6]"}`}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0"><Link href={item.href} className="font-semibold text-[#102b3f] hover:text-[#075e4b] hover:underline">{item.title}</Link><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p><time dateTime={item.created_at} className="mt-2 block text-xs text-slate-600">{new Date(item.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</time>{!item.read_at && <button type="button" disabled={saving} onClick={() => void markRead([item.id])} className="mt-3 text-xs font-semibold text-[#075e4b] underline underline-offset-2 disabled:opacity-60">Mark as read</button>}</div>
          {!item.read_at && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#075e4b]" aria-label="Unread notification"/>}
        </div>
      </li>)}
      {!items.length && <li className="py-12 text-center text-sm text-slate-600">Club event and announcement updates will appear here.</li>}
    </ol>
  </div>;
}
