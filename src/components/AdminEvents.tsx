"use client";

import { FormEvent, useEffect, useState } from "react";
import { CalendarPlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ClubEvent = { id: string; title: string; description: string | null; event_date: string; venue: string | null };
type EventDraft = { title: string; description: string; event_date: string; venue: string };
const emptyDraft: EventDraft = { title: "", description: "", event_date: "", venue: "" };

export default function AdminEvents() {
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [draft, setDraft] = useState<EventDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function loadEvents() {
      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase.from("events").select("id,title,description,event_date,venue").order("event_date");
        if (queryError) throw queryError;
        if (active) setEvents(data as ClubEvent[]);
      } catch (failure) {
        console.error("Unable to load club events.", failure);
        if (active) setError("Events could not be loaded.");
      }
    }
    void loadEvents();
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    const values = { ...draft, title: draft.title.trim(), event_date: new Date(draft.event_date).toISOString(), description: draft.description.trim() || null, venue: draft.venue.trim() || null };
    try {
      let saved: ClubEvent;
      if (editingId) {
        const { data, error: saveError } = await supabase.from("events").update(values).eq("id", editingId).select("id,title,description,event_date,venue").single();
        if (saveError) throw saveError;
        saved = data as ClubEvent;
      } else {
        const { data, error: saveError } = await supabase.from("events").insert(values).select("id,title,description,event_date,venue").single();
        if (saveError) throw saveError;
        saved = data as ClubEvent;
      }
      setEvents((current) => editingId ? current.map((item) => item.id === editingId ? saved : item).sort((a, b) => a.event_date.localeCompare(b.event_date)) : [...current, saved].sort((a, b) => a.event_date.localeCompare(b.event_date)));
      setDraft(emptyDraft);
      setEditingId(null);
      setNotice("Event saved and published.");
    } catch (failure) {
      console.error("Unable to save club event.", failure);
      setError("The event could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function edit(event: ClubEvent) {
    setEditingId(event.id);
    setDraft({
      title: event.title,
      description: event.description || "",
      event_date: new Date(event.event_date).toISOString().slice(0, 16),
      venue: event.venue || ""
    });
    setNotice("");
  }

  async function remove(event: ClubEvent) {
    if (!window.confirm(`Delete “${event.title}” and its RSVP records?`)) return;
    setError("");
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.from("events").delete().eq("id", event.id);
      if (deleteError) throw deleteError;
      setEvents((current) => current.filter((item) => item.id !== event.id));
      if (editingId === event.id) { setEditingId(null); setDraft(emptyDraft); }
    } catch (failure) {
      console.error("Unable to delete club event.", failure);
      setError("The event could not be deleted.");
    }
  }

  return <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-slate-50 p-5">
      <h3 className="serif text-xl text-[#102b3f]">{editingId ? "Edit event" : "Publish an event"}</h3>
      <label className="block text-sm font-medium">Event title<input required maxLength={160} className="field mt-2" value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}/></label>
      <label className="block text-sm font-medium">Date and time<input required type="datetime-local" className="field mt-2" value={draft.event_date} onChange={(event) => setDraft((current) => ({ ...current, event_date: event.target.value }))}/></label>
      <label className="block text-sm font-medium">Venue<input maxLength={200} className="field mt-2" value={draft.venue} onChange={(event) => setDraft((current) => ({ ...current, venue: event.target.value }))}/></label>
      <label className="block text-sm font-medium">Event details<textarea maxLength={2000} className="field mt-2 min-h-24" value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}/></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      <div className="flex gap-2"><button disabled={saving} className="btn btn-primary disabled:opacity-60"><CalendarPlus size={16}/>{saving ? "Saving…" : editingId ? "Save event" : "Publish event"}</button>{editingId && <button type="button" className="btn btn-outline" onClick={() => { setEditingId(null); setDraft(emptyDraft); }}>Cancel</button>}</div>
    </form>
    <div className="space-y-3">
      {events.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No events yet. Publish an event to show it on the homepage.</p>}
      {events.map((event) => <article key={event.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4">
        <div><p className="font-semibold text-[#102b3f]">{event.title}</p><p className="mt-1 text-xs text-slate-500">{new Date(event.event_date).toLocaleString()} · {event.venue || "Venue to be announced"}</p></div>
        <div className="flex items-center gap-2"><button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => edit(event)}>Edit</button><button type="button" aria-label={`Delete ${event.title}`} className="rounded-xl p-2 text-red-700 hover:bg-red-50" onClick={() => void remove(event)}><Trash2 size={16}/></button></div>
      </article>)}
    </div>
  </div>;
}
