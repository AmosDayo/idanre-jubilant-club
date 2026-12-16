"use client";
import {startAutoRefresh} from "@/lib/auto-refresh";


import { FormEvent, useEffect, useState } from "react";
import { CalendarPlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ClubEvent = { id: string; title: string; description: string | null; event_date: string; venue: string | null; cancelled_at: string | null };
type Rsvp = { event_id: string; response: "Attending" | "Maybe" | "Declined" };
type AttendanceEntry = { user_id: string; full_name: string; response: Rsvp["response"]; checked_in_at: string | null };
type EventDraft = { title: string; description: string; event_date: string; venue: string };
const emptyDraft: EventDraft = { title: "", description: "", event_date: "", venue: "" };

export default function AdminEvents() {
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [rsvpCounts, setRsvpCounts] = useState<Record<string, { attending: number; maybe: number }>>({});
  const [draft, setDraft] = useState<EventDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [attendanceEventId, setAttendanceEventId] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceSavingId, setAttendanceSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function loadEvents() {
      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase.from("events").select("id,title,description,event_date,venue,cancelled_at").order("event_date");
        if (queryError) throw queryError;
        const eventRows = data as ClubEvent[];
        const { data: rsvpRows, error: rsvpError } = eventRows.length
          ? await supabase.from("event_rsvps").select("event_id,response").in("event_id", eventRows.map((event) => event.id))
          : { data: [], error: null };
        if (rsvpError) throw rsvpError;
        const counts: Record<string, { attending: number; maybe: number }> = {};
        for (const rsvp of (rsvpRows || []) as Rsvp[]) {
          const current = counts[rsvp.event_id] || { attending: 0, maybe: 0 };
          if (rsvp.response === "Attending") current.attending += 1;
          if (rsvp.response === "Maybe") current.maybe += 1;
          counts[rsvp.event_id] = current;
        }
        if (active) { setEvents(eventRows); setRsvpCounts(counts); }
      } catch (failure) {
        console.error("Unable to load club events.", failure);
        if (active) setError("Events could not be loaded.");
      }
    }
    const stop=startAutoRefresh(loadEvents);
    return () => { active = false; stop(); };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    const isNewEvent = !editingId;
    const values = { ...draft, title: draft.title.trim(), event_date: new Date(draft.event_date).toISOString(), description: draft.description.trim() || null, venue: draft.venue.trim() || null, ...(editingId ? { reminder_sent_at: null } : {}) };
    try {
      let saved: ClubEvent;
      if (editingId) {
        const { data, error: saveError } = await supabase.from("events").update(values).eq("id", editingId).select("id,title,description,event_date,venue,cancelled_at").single();
        if (saveError) throw saveError;
        saved = data as ClubEvent;
      } else {
        const { data, error: saveError } = await supabase.from("events").insert(values).select("id,title,description,event_date,venue,cancelled_at").single();
        if (saveError) throw saveError;
        saved = data as ClubEvent;
      }
      setEvents((current) => editingId ? current.map((item) => item.id === editingId ? saved : item).sort((a, b) => a.event_date.localeCompare(b.event_date)) : [...current, saved].sort((a, b) => a.event_date.localeCompare(b.event_date)));
      setDraft(emptyDraft);
      setEditingId(null);
      setNotice(isNewEvent ? "Event published. Preparing member notifications…" : "Event updated. Preparing member notifications…");
      await notifyMembers(saved.id, isNewEvent ? "event" : saved.cancelled_at ? "event_cancelled" : "event_update");
    } catch (failure) {
      console.error("Unable to save club event.", failure);
      setError("The event could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function notifyMembers(eventId: string, kind: "event" | "event_update" | "event_reminder" | "event_cancelled" = "event") {
    setNotifyingId(eventId);
    try {
      const response = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id: eventId })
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
      console.error("Unable to notify members about the event.", failure);
      setError(failure instanceof Error ? failure.message : "The event was published, but member notifications could not be prepared.");
    } finally {
      setNotifyingId(null);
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

  async function cancelEvent(event: ClubEvent) {
    if (!window.confirm(`Cancel “${event.title}” and notify active members?`)) return;
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { data, error: updateError } = await supabase.from("events")
        .update({ cancelled_at: new Date().toISOString(), reminder_sent_at: null })
        .eq("id", event.id)
        .select("id,title,description,event_date,venue,cancelled_at")
        .single();
      if (updateError) throw updateError;
      setEvents((current) => current.map((item) => item.id === event.id ? data as ClubEvent : item));
      setNotice("Event cancelled. Preparing cancellation notices…");
      await notifyMembers(event.id, "event_cancelled");
    } catch (failure) {
      console.error("Unable to cancel club event.", failure);
      setError("The event could not be cancelled.");
    }
  }

  async function restoreEvent(event: ClubEvent) {
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { data, error: updateError } = await supabase.from("events")
        .update({ cancelled_at: null, reminder_sent_at: null })
        .eq("id", event.id)
        .select("id,title,description,event_date,venue,cancelled_at")
        .single();
      if (updateError) throw updateError;
      setEvents((current) => current.map((item) => item.id === event.id ? data as ClubEvent : item));
      setNotice("Event restored. Preparing an update notice…");
      await notifyMembers(event.id, "event_update");
    } catch (failure) {
      console.error("Unable to restore club event.", failure);
      setError("The event could not be restored.");
    }
  }

  async function showAttendance(eventId: string) {
    if (attendanceEventId === eventId) {
      setAttendanceEventId(null);
      return;
    }
    setAttendanceEventId(eventId);
    setAttendanceLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: rsvps, error: rsvpError } = await supabase
        .from("event_rsvps")
        .select("user_id,response")
        .eq("event_id", eventId)
        .order("created_at");
      if (rsvpError) throw rsvpError;
      const userIds = (rsvps || []).map((rsvp) => rsvp.user_id);
      if (!userIds.length) {
        setAttendance([]);
        return;
      }
      const [{ data: profiles, error: profilesError }, { data: checkins, error: checkinsError }] = await Promise.all([
        supabase.from("profiles").select("id,full_name").in("id", userIds),
        supabase.from("event_attendance").select("member_id,checked_in_at").eq("event_id", eventId)
      ]);
      if (profilesError) throw profilesError;
      if (checkinsError) throw checkinsError;
      const names = new Map((profiles || []).map((profile) => [profile.id, profile.full_name]));
      const checkinTimes = new Map((checkins || []).map((checkin) => [checkin.member_id, checkin.checked_in_at]));
      setAttendance((rsvps || []).map((rsvp) => ({
        user_id: rsvp.user_id,
        full_name: names.get(rsvp.user_id) || "Club member",
        response: rsvp.response as Rsvp["response"],
        checked_in_at: checkinTimes.get(rsvp.user_id) || null
      })));
    } catch (failure) {
      console.error("Unable to load event attendance.", failure);
      setError("RSVP and attendance details could not be loaded.");
      setAttendanceEventId(null);
    } finally {
      setAttendanceLoading(false);
    }
  }

  async function toggleCheckIn(eventId: string, entry: AttendanceEntry) {
    setAttendanceSavingId(entry.user_id);
    setError("");
    try {
      const supabase = createClient();
      if (entry.checked_in_at) {
        const { error: deleteError } = await supabase.from("event_attendance")
          .delete().eq("event_id", eventId).eq("member_id", entry.user_id);
        if (deleteError) throw deleteError;
        setAttendance((current) => current.map((item) => item.user_id === entry.user_id ? { ...item, checked_in_at: null } : item));
      } else {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) throw authError || new Error("Sign in again to check in members.");
        const { data, error: insertError } = await supabase.from("event_attendance")
          .insert({ event_id: eventId, member_id: entry.user_id, checked_in_by: user.id })
          .select("checked_in_at")
          .single();
        if (insertError) throw insertError;
        setAttendance((current) => current.map((item) => item.user_id === entry.user_id ? { ...item, checked_in_at: data.checked_in_at } : item));
      }
    } catch (failure) {
      console.error("Unable to update event check-in.", failure);
      setError("The check-in could not be updated.");
    } finally {
      setAttendanceSavingId(null);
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
        <div>
          <p className="font-semibold text-[#102b3f]">{event.title}
            {event.cancelled_at && <span className="ml-2 rounded-full bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800">Cancelled</span>}
          </p>
          <p className="mt-1 text-xs text-slate-600">{new Date(event.event_date).toLocaleString()} · {event.venue || "Venue to be announced"}</p>
          <p className="mt-1 text-xs text-[#075e4b]">{rsvpCounts[event.id]?.attending || 0} attending · {rsvpCounts[event.id]?.maybe || 0} maybe</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!event.cancelled_at && <button type="button" disabled={notifyingId === event.id} className="btn btn-outline !px-3 !py-2 text-sm disabled:opacity-60" onClick={() => void notifyMembers(event.id)}>{notifyingId === event.id ? "Notifying…" : "Notify members"}</button>}
          {!event.cancelled_at && <button type="button" disabled={notifyingId === event.id} className="btn btn-outline !px-3 !py-2 text-sm disabled:opacity-60" onClick={() => void notifyMembers(event.id, "event_reminder")}>Send reminder</button>}
          {!event.cancelled_at && <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => void showAttendance(event.id)}>{attendanceEventId === event.id ? "Hide attendance" : "Attendance"}</button>}
          {event.cancelled_at
            ? <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => void restoreEvent(event)}>Restore event</button>
            : <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => void cancelEvent(event)}>Cancel event</button>}
          <button type="button" className="btn btn-outline !px-3 !py-2 text-sm" onClick={() => edit(event)}>Edit</button>
          <button type="button" aria-label={`Delete ${event.title}`} className="rounded-xl p-2 text-red-700 hover:bg-red-50" onClick={() => void remove(event)}><Trash2 size={16}/></button>
        </div>
        {attendanceEventId === event.id && <div className="w-full border-t border-slate-200 pt-4">
          <h4 className="font-semibold text-[#102b3f]">Event attendance</h4>
          {attendanceLoading ? <p className="mt-3 text-sm text-slate-500">Loading RSVPs…</p>
            : attendance.length === 0 ? <p className="mt-3 text-sm text-slate-500">No members have RSVP’d to this event yet.</p>
              : <ul className="mt-3 divide-y divide-slate-100">{attendance.map((entry) => <li key={entry.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="text-sm font-medium text-slate-800">{entry.full_name}</p><p className="text-xs text-slate-500">RSVP: {entry.response}{entry.checked_in_at ? ` · Checked in ${new Date(entry.checked_in_at).toLocaleTimeString()}` : ""}</p></div>
                <button type="button" disabled={attendanceSavingId === entry.user_id || entry.response === "Declined"} onClick={() => void toggleCheckIn(event.id, entry)} className={`btn !px-3 !py-2 text-xs ${entry.checked_in_at ? "btn-outline" : "btn-primary"} disabled:opacity-50`}>{attendanceSavingId === entry.user_id ? "Saving…" : entry.checked_in_at ? "Undo check-in" : "Check in"}</button>
              </li>)}</ul>}
        </div>}
      </article>)}
    </div>
  </div>;
}
