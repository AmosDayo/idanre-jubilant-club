"use client";

import { useState,useEffect } from "react";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatClubEventDateTime } from "@/lib/club-event-datetime";

type ClubEvent = { id: string; title: string; description: string | null; event_date: string; venue: string | null };
type Response = "Attending" | "Maybe" | "Declined";

export default function EventRsvpList({ events, responses, signedIn, canRsvp }: { events: ClubEvent[]; responses: Record<string, Response>; signedIn: boolean; canRsvp: boolean }) {
  const [rsvps, setRsvps] = useState(responses);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(()=>{if(!savingId)setRsvps(responses);},[responses]);

  async function respond(eventId: string, response: Response) {
    setSavingId(eventId);
    setError("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Sign in to RSVP.");
      const { error: saveError } = await supabase.from("event_rsvps").upsert(
        { event_id: eventId, user_id: user.id, response },
        { onConflict: "event_id,user_id" }
      );
      if (saveError) throw saveError;
      setRsvps((current) => ({ ...current, [eventId]: response }));
    } catch (failure) {
      console.error("Unable to save event RSVP.", failure);
      setError("Your RSVP could not be saved. Please try again.");
    } finally {
      setSavingId(null);
    }
  }

  return <div className="space-y-4">
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {events.map((event) => {
      const response = rsvps[event.id];
      return <article key={event.id} id={"event-" + event.id} className="scroll-mt-24 grid min-w-0 gap-5 border-b border-slate-200 py-5 first:pt-0 last:border-0 sm:grid-cols-[5.5rem_1fr_auto] sm:items-start">
        <div className="rounded-xl bg-[#e8f1ec] p-3 text-center text-[#075e4b]">
          <div className="text-xs font-semibold uppercase">{new Date(event.event_date).toLocaleString("en", { month: "short", timeZone: "Africa/Lagos" })}</div>
          <div className="serif text-3xl">{new Date(event.event_date).toLocaleString("en", { day: "numeric", timeZone: "Africa/Lagos" })}</div>
        </div>
        <div className="min-w-0">
          <h2 className="serif break-words text-2xl text-[#102b3f]">{event.title}</h2>
          <p className="mt-2 flex items-center gap-2 text-sm text-slate-600"><CalendarDays size={16} aria-hidden="true"/><time dateTime={event.event_date}>{formatClubEventDateTime(event.event_date)}</time></p>
          {event.venue && <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><MapPin size={16} aria-hidden="true"/>{event.venue}</p>}
          {event.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{event.description}</p>}
        </div>
        <div className="min-w-0 sm:min-w-32">
          {signedIn && canRsvp ? <label className="block text-sm font-medium text-[#102b3f]">Your RSVP<select disabled={savingId === event.id} className="field mt-2 min-h-11 disabled:opacity-60" value={response || ""} onChange={(change) => void respond(event.id, change.target.value as Response)}><option value="" disabled>Choose a response</option><option value="Attending">I’ll attend</option><option value="Maybe">Maybe</option><option value="Declined">Can’t attend</option></select></label>
            : signedIn
              ? <p className="max-w-52 text-sm leading-6 text-slate-600">RSVPs are available after your membership is approved.</p>
              : <Link href="/login?next=%2Fevents" className="btn btn-outline min-h-11">Sign in to RSVP</Link>}
          {response && <p className="mt-2 text-xs text-[#075e4b]" role="status">Your response: {response}</p>}
        </div>
        <a href={`/api/events/${event.id}/calendar`} download className="text-sm font-semibold text-[#075e4b] underline-offset-2 hover:underline sm:col-start-2">Add to calendar</a>
      </article>;
    })}
    {!events.length && <p className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center text-sm text-slate-600">There are no upcoming events right now.</p>}
  </div>;
}

