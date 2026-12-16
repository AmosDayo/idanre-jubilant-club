"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";


import { FormEvent, useEffect, useState } from "react";
import { BellRing, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Announcement = { id: string; title: string; body: string; published_at: string };
type Draft = { title: string; body: string };
const emptyDraft: Draft = { title: "", body: "" };

export default function AdminAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: loadError } = await supabase.from("announcements").select("id,title,body,published_at").order("published_at", { ascending: false });
        if (loadError) throw loadError;
        if (active) setItems(data as Announcement[]);
      } catch (failure) {
        console.error("Unable to load club announcements.", failure);
        if (active) setError("Announcements could not be loaded.");
      }
    }
    const stop=startAutoRefresh(load);
    return () => { active = false; stop(); };
  }, []);

  async function notifyMembers(id: string) {
    setNotifyingId(id);
    setError("");
    try {
      const response = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "announcement", id })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Notifications could not be prepared.");
      const emailMessage = result.emailStatus === "not-configured"
        ? " Email delivery is currently unavailable."
        : result.emailStatus === "failed"
          ? ` ${result.emailPending} email${result.emailPending === 1 ? "" : "s"} still need delivery.`
          : result.emailSent
            ? ` ${result.emailSent} email${result.emailSent === 1 ? "" : "s"} sent.`
            : "";
      setNotice(`${result.notified} member${result.notified === 1 ? "" : "s"} notified in the portal.${emailMessage}`);
    } catch (failure) {
      console.error("Unable to notify members about the announcement.", failure);
      setError(failure instanceof Error ? failure.message : "The announcement was saved, but notifications could not be prepared.");
    } finally {
      setNotifyingId(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in again to publish an update.");
      const values = { title: draft.title.trim(), body: draft.body.trim() };
      let saved: Announcement;
      const isNew = !editingId;
      if (editingId) {
        const { data, error: saveError } = await supabase.from("announcements").update(values).eq("id", editingId).select("id,title,body,published_at").single();
        if (saveError) throw saveError;
        saved = data as Announcement;
      } else {
        const { data, error: saveError } = await supabase.from("announcements").insert({ ...values, created_by: user.id }).select("id,title,body,published_at").single();
        if (saveError) throw saveError;
        saved = data as Announcement;
      }
      setItems((current) => isNew ? [saved, ...current] : current.map((item) => item.id === saved.id ? saved : item));
      setDraft(emptyDraft);
      setEditingId(null);
      setNotice(isNew ? "Announcement published. Preparing member notifications…" : "Announcement updated.");
      if (isNew) await notifyMembers(saved.id);
    } catch (failure) {
      console.error("Unable to save club announcement.", failure);
      setError("The announcement could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: Announcement) {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    setError("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.from("announcements").delete().eq("id", item.id);
      if (deleteError) throw deleteError;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) { setEditingId(null); setDraft(emptyDraft); }
    } catch (failure) {
      console.error("Unable to delete club announcement.", failure);
      setError("The announcement could not be deleted.");
    }
  }

  return <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-slate-50 p-5">
      <h2 className="serif text-2xl text-[#102b3f]">{editingId ? "Edit announcement" : "Publish an announcement"}</h2>
      <label className="block text-sm font-medium">Title<input required maxLength={160} className="field mt-2" value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}/></label>
      <label className="block text-sm font-medium">Message<textarea required maxLength={4000} className="field mt-2 min-h-36" value={draft.body} onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}/></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      <div className="flex flex-wrap gap-2"><button disabled={saving} className="btn btn-primary disabled:opacity-60"><BellRing size={16}/>{saving ? "Saving…" : editingId ? "Save changes" : "Publish update"}</button>{editingId && <button type="button" className="btn btn-outline" onClick={() => { setEditingId(null); setDraft(emptyDraft); }}>Cancel</button>}</div>
      <p className="text-xs leading-5 text-slate-600">Publishing creates an in-app notification for active members. Email is sent to members who have enabled club updates.</p>
    </form>
    <div className="space-y-3">
      {!items.length && <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">No member announcements yet.</p>}
      {items.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h3 className="font-semibold text-[#102b3f]">{item.title}</h3><time dateTime={item.published_at} className="mt-1 block text-xs text-slate-600">{new Date(item.published_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</time></div><div className="flex flex-wrap gap-2"><button type="button" disabled={notifyingId === item.id} className="btn btn-outline !px-3 !py-2 text-sm disabled:opacity-60" onClick={() => void notifyMembers(item.id)}>{notifyingId === item.id ? "Notifying…" : "Notify members"}</button><button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => { setEditingId(item.id); setDraft({ title: item.title, body: item.body }); }}>Edit</button><button type="button" aria-label={`Delete ${item.title}`} className="rounded-xl p-2 text-red-700 hover:bg-red-50" onClick={() => void remove(item)}><Trash2 size={16}/></button></div></div>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.body}</p>
      </article>)}
    </div>
  </div>;
}
