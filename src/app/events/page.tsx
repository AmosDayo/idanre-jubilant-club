import { CalendarDays as PageIcon } from "lucide-react";
import Link from "next/link";
import ClubMark from "@/components/ClubMark";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import EventRsvpList from "@/components/EventRsvpList";
import {meetingSummaries,type CalendarMeeting} from "@/lib/member-experience.mjs";
import "../member-experience.css";

type ClubEvent = {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  venue: string | null;
};
type EventRsvp = {
  event_id: string;
  response: "Attending" | "Maybe" | "Declined";
};

export default async function EventsPage() {
  const supabase = await createClient();
  const now=new Date().toISOString();
  const [
    {
      data: { user },
    },
    { data: events, error: eventsError, count: upcomingCount },
    { data: pastEvents, error: pastError, count: pastCount },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("events")
      .select("id,title,description,event_date,venue",{count:"exact"})
      .is("cancelled_at", null)
      .gte("event_date", now)
      .order("event_date").order("id").limit(100),
    supabase.from("events").select("id,title,description,event_date,venue",{count:"exact"}).is("cancelled_at",null).lt("event_date",now).order("event_date",{ascending:false}).order("id").limit(100),
  ]);
  if (eventsError) {
    console.error("Unable to load club events.", eventsError);
    throw new Error("Unable to load upcoming events.");
  }

  let rsvps: Record<string, EventRsvp["response"]> = {};
  let canRsvp = false;
  let role = "";
  let meetings:CalendarMeeting[]=[];
  let meetingUnavailable=false;
  if (user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role,membership_status")
      .eq("id", user.id)
      .single();
    if (error) {
      console.error("Unable to verify event RSVP membership status.", error);
      throw new Error("Unable to verify event RSVP access.");
    }
    role = profile.role;
    canRsvp =
      profile.membership_status === "Active" ||
      profile.membership_status === "Dues Paid";
    if(canRsvp||role==="admin"){
      const schedule=await supabase.rpc("club_meeting_schedule_list");
      meetingUnavailable=Boolean(schedule.error)||!Array.isArray(schedule.data);
      if(!meetingUnavailable)meetings=meetingSummaries(schedule.data);
    }
  }
  const allEvents=[...(events||[]),...(pastEvents||[])];
  if (user && allEvents.length) {
    for(let offset=0;offset<allEvents.length;offset+=40){
    const { data, error } = await supabase
      .from("event_rsvps")
      .select("event_id,response")
      .eq("user_id", user.id)
      .in(
        "event_id",
        allEvents.slice(offset,offset+40).map((event) => event.id),
      );
    if (error) {
      console.error("Unable to load member event RSVPs.", error);
      throw new Error("Unable to load your event responses.");
    }
    rsvps = {...rsvps,...Object.fromEntries(
      ((data || []) as EventRsvp[]).map((rsvp) => [
        rsvp.event_id,
        rsvp.response,
      ]),
    )};
    }
  }

  return (
    <>
      {!user && <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3"><Link href="/" className="serif flex min-w-0 items-center gap-2 text-xl text-[#102b3f]"><ClubMark size={40}/><span>Idanre Jubilant Club</span></Link><Link href="/login" className="btn btn-outline text-sm">Member sign in</Link></div></header>}
      {user && <RoleNavigation userId={user.id} role={role} />}
      <main id="main-content" tabIndex={-1} className="mx-page">
        <div className="mx-shell">
          <header className="mx-hero"><div><span className="mx-kicker">IDANRE JUBILANT CLUB · CLUB LIFE</span><h1>Events &amp; calendar</h1><p>Plan your participation, review upcoming dates and manage event responses.</p></div><span className="mx-emblem"><PageIcon size={32}/></span></header>
          <section className="mx-panel">
            <EventRsvpList
              events={allEvents as ClubEvent[]}
              meetings={meetings}
              initialNow={now}
              historyLimited={Boolean(pastError)||Number(upcomingCount??0)>(events||[]).length||Number(pastCount??0)>(pastEvents||[]).length}
              meetingUnavailable={meetingUnavailable}
              responses={rsvps}
              signedIn={Boolean(user)}
              canRsvp={canRsvp}
            />
          </section>
        </div>
      </main>
    </>
  );
}
