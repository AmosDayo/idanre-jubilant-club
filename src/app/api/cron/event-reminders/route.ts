import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { broadcastClubUpdate } from "@/lib/server/broadcast";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "The event reminder schedule is not configured." }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Supabase server credentials are not configured." }, { status: 500 });
  const supabase = createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const {error:billingError}=await supabase.rpc("club_daily");
 if(billingError)console.error("Scheduled dues unavailable",billingError.code);
 const now = new Date();
  const reminderWindowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id")
    .is("cancelled_at", null)
    .gt("event_date", now.toISOString())
    .lte("event_date", reminderWindowEnd.toISOString())
    .is("reminder_sent_at", null);
  if (eventsError) {
    console.error("Unable to find events due for reminders.", eventsError);
    return NextResponse.json({ error: "Upcoming events could not be checked." }, { status: 500 });
  }

  let reminded = 0;
  for (const event of events || []) {
    try {
      await broadcastClubUpdate(supabase, "event_reminder", event.id);
      const { error: updateError } = await supabase.from("events").update({ reminder_sent_at: new Date().toISOString() }).eq("id", event.id);
      if (updateError) throw updateError;
      reminded += 1;
    } catch (failure) {
      console.error("Unable to deliver an event reminder.", { eventId: event.id, failure });
      return NextResponse.json({ error: "An event reminder could not be completed." }, { status: 500 });
    }
  }
  return NextResponse.json({ reminded, billing:billingError?"failed":"ok" },{status:billingError?500:200});
}

