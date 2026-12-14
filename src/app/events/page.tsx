import { CalendarDays as PageIcon } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import EventRsvpList from "@/components/EventRsvpList";
import SignOutButton from "@/components/SignOutButton";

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
  const [
    {
      data: { user },
    },
    { data: events, error: eventsError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("events")
      .select("id,title,description,event_date,venue")
      .is("cancelled_at", null)
      .gte("event_date", new Date().toISOString())
      .order("event_date"),
  ]);
  if (eventsError) {
    console.error("Unable to load club events.", eventsError);
    throw new Error("Unable to load upcoming events.");
  }

  let rsvps: Record<string, EventRsvp["response"]> = {};
  let canRsvp = false;
  let role = "";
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
  }
  if (user && events?.length) {
    const { data, error } = await supabase
      .from("event_rsvps")
      .select("event_id,response")
      .eq("user_id", user.id)
      .in(
        "event_id",
        events.map((event) => event.id),
      );
    if (error) {
      console.error("Unable to load member event RSVPs.", error);
      throw new Error("Unable to load your event responses.");
    }
    rsvps = Object.fromEntries(
      ((data || []) as EventRsvp[]).map((rsvp) => [
        rsvp.event_id,
        rsvp.response,
      ]),
    );
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/" className="serif text-xl text-[#102b3f]">
            Idanre Jubilant Club
          </Link>
          {user ? (
            <SignOutButton />
          ) : (
            <Link
              href="/login"
              className="text-sm font-semibold text-[#075e4b]"
            >
              Member sign in
            </Link>
          )}
        </div>
      </header>
      {user && <RoleNavigation userId={user.id} role={role} />}
      <main className="min-h-screen bg-[#f7f7f2]">
        <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
          <div className="portal-hero">
            <PageIcon size={25} />
            <h1 className="serif text-4xl text-[#102b3f] sm:text-5xl">
              Club events
            </h1>
          </div>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
            See what’s coming up and let the club know whether you’ll be there.
          </p>
          <section className="panel mt-8 p-5 sm:p-8">
            <EventRsvpList
              events={(events || []) as ClubEvent[]}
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
