"use client";

import { useState,useEffect } from "react";
import Link from "next/link";
import { CalendarDays, MapPin, ChevronLeft, ChevronRight, Search, List, Calendar, ArrowRight } from "lucide-react";
import {watDay,moveMonth,calendarDays,visibleSchedule,type CalendarMeeting} from "@/lib/member-experience.mjs";
import { createClient } from "@/lib/supabase/client";
import { formatClubEventDateTime } from "@/lib/club-event-datetime";

type ClubEvent = { id: string; title: string; description: string | null; event_date: string; venue: string | null };
type Response = "Attending" | "Maybe" | "Declined";

export default function EventRsvpList({ events, responses, signedIn, canRsvp,meetings=[],initialNow,historyLimited=false,meetingUnavailable=false }: { events: ClubEvent[]; responses: Record<string, Response>; signedIn: boolean; canRsvp: boolean;meetings?:CalendarMeeting[];initialNow:string;historyLimited?:boolean;meetingUnavailable?:boolean }) {
  const [rsvps, setRsvps] = useState(responses);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [view,setView]=useState("agenda"),[period,setPeriod]=useState("upcoming"),[query,setQuery]=useState(""),[month,setMonth]=useState(watDay(initialNow).slice(0,7)),[day,setDay]=useState(""),[now,setNow]=useState(Date.parse(initialNow));
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    const openEvent=()=>{
      const hash=window.location.hash;
      if(!hash.startsWith("#event-"))return;
      const target=events.find(e=>"event-"+e.id===hash.slice(1));
      if(!target)return;
      setView("agenda");setQuery("");setDay("");setNow(Date.now());setPeriod(Date.parse(target.event_date)<Date.now()?"past":"upcoming");
      requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById("event-"+target.id)?.scrollIntoView({block:"start"})));
    };
    openEvent();window.addEventListener("hashchange",openEvent);return()=>window.removeEventListener("hashchange",openEvent);
  },[events]);
  const items=visibleSchedule(events,meetings,{past:period==="past",query,month:view==="calendar"?month:"",day:view==="calendar"?day:"",now});
  const monthItems=visibleSchedule(events,meetings,{past:period==="past",query,month,now});
  useEffect(()=>{if(!savingId)setRsvps(responses);},[responses]);

  async function respond(eventId: string, response: Response) {
    if(!signedIn||!canRsvp||savingId||!events.some(e=>e.id===eventId&&Date.parse(e.event_date)>Date.now()))return;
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

  return <div className="mx-stack">
    <div className="mx-toolbar"><div><h2>Plan your participation</h2><p>Dates and times shown in WAT. RSVP is not attendance evidence.</p></div><div className="mx-segments" role="group" aria-label="Calendar view"><button type="button" aria-pressed={view==="agenda"} onClick={()=>{setView("agenda");setDay("");}}><List size={17}/>Agenda</button><button type="button" aria-pressed={view==="calendar"} onClick={()=>{setView("calendar");setDay("");}}><Calendar size={17}/>Calendar</button></div></div>
    <div className="mx-toolbar"><div className="mx-segments" role="group" aria-label="Event period">{[["upcoming","Upcoming"],["past","Past"]].map(([value,label])=><button key={value} type="button" aria-pressed={period===value} onClick={()=>{setPeriod(value);setDay("");}}>{label}</button>)}</div><label className="mx-search"><Search size={17}/><input type="search" aria-label="Search events and meetings" placeholder="Search events and meetings" value={query} onChange={e=>{setQuery(e.target.value);setDay("");}}/></label></div>
    {historyLimited&&<p role="status" className="mx-note">Event history is limited to the nearest 100 upcoming and latest 100 past visible events, or a source is temporarily unavailable.</p>}{meetingUnavailable&&<p role="status" className="mx-note">Meeting summaries are temporarily unavailable. Open the meeting centre for current information.</p>}
    {view==="calendar"&&<section className="mx-calendar" aria-label="Monthly calendar"><div className="mx-toolbar"><button type="button" className="mx-control" aria-label="Previous month" onClick={()=>{setMonth(moveMonth(month,-1));setDay("");}}><ChevronLeft size={19}/></button><h3>{new Date(month+"-01T12:00:00Z").toLocaleDateString("en-NG",{month:"long",year:"numeric",timeZone:"UTC"})}</h3><button type="button" className="mx-control" aria-label="Next month" onClick={()=>{setMonth(moveMonth(month,1));setDay("");}}><ChevronRight size={19}/></button></div><div className="mx-days">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(label=><span key={label}>{label}</span>)}{calendarDays(month).map((date,i)=>{const count=date?monthItems.filter(item=>watDay(item.when)===date).length:0;return date?<button type="button" key={date} aria-label={date+", "+count+" scheduled items"} aria-pressed={day===date} aria-current={date===watDay(now)?"date":undefined} onClick={()=>setDay(day===date?"":date)}><strong>{Number(date.slice(-2))}</strong>{count>0&&<small>{count}</small>}</button>:<span key={"blank"+i}/>})}</div>{day&&<button className="mx-control" type="button" onClick={()=>setDay("")}>Show whole month</button>}</section>}
    <p role="status" className="mx-muted">{items.length} matching {items.length===1?"item":"items"}{day?" · "+day:""}</p>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {items.map((item) => {
      if(item.kind==="meeting")return <article className="mx-meeting" key={"meeting-"+item.id}><span className="mx-emblem"><CalendarDays size={23}/></span><div><span className="mx-kicker">CLUB MEETING{item.live?" · IN PROGRESS":""}</span><h2>{item.title}</h2><time dateTime={item.when}>{formatClubEventDateTime(item.when)}</time>{item.venue&&<p>{item.venue}</p>}</div><Link href={"/dashboard/office/meetings/"+item.id} className="mx-control">Meeting details<ArrowRight size={16}/></Link></article>;
      const event=events.find(e=>e.id===item.id)!;
      const response = rsvps[event.id];
      const past=Date.parse(event.event_date)<now;
      return <article key={event.id} id={"event-" + event.id} className="mx-event scroll-mt-24 grid min-w-0 gap-5 sm:grid-cols-[5.5rem_1fr_auto] sm:items-start">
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
          {past?<p className="mx-muted">Past event · RSVP closed</p>:signedIn && canRsvp ? <label className="block text-sm font-medium text-[#102b3f]">Your RSVP<select disabled={savingId !== null} className="field mt-2 min-h-11 disabled:opacity-60" value={response || ""} onChange={(change) => void respond(event.id, change.target.value as Response)}><option value="" disabled>Choose a response</option><option value="Attending">I’ll attend</option><option value="Maybe">Maybe</option><option value="Declined">Can’t attend</option></select></label>
            : signedIn
              ? <p className="max-w-52 text-sm leading-6 text-slate-600">RSVPs are available after your membership is approved.</p>
              : <Link href="/login?next=%2Fevents" className="btn btn-outline min-h-11">Sign in to RSVP</Link>}
          {response && <p className="mt-2 text-xs text-[#075e4b]" role="status">Your response: {response}</p>}
        </div>
        {!past&&<a href={`/api/events/${event.id}/calendar`} download className="mx-control sm:col-start-2">Add to calendar</a>}
      </article>;
    })}
    {!items.length && <div className="mx-empty"><CalendarDays size={30}/><h3>No matching dates</h3><p>Choose a different month, period or search term.</p></div>}
    {signedIn&&<Link className="mx-control" href="/dashboard/office/meetings">Open meeting centre<ArrowRight size={16}/></Link>}
  </div>;
}

