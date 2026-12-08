import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function escapeCalendarText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldLine(line: string) {
  const chunks: string[] = [];
  let chunk = "";
  let byteLength = 0;
  for (const character of line) {
    const size = new TextEncoder().encode(character).length;
    if (byteLength + size > 73 && chunk) {
      chunks.push(chunk);
      chunk = ` ${character}`;
      byteLength = size + 1;
    } else {
      chunk += character;
      byteLength += size;
    }
  }
  chunks.push(chunk);
  return chunks.join("\r\n");
}

function formatCalendarDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid event date.");
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id,title,description,event_date,venue,cancelled_at")
    .eq("id", id)
    .is("cancelled_at", null)
    .maybeSingle();
  if (error) {
    console.error("Unable to load event calendar details.", error);
    return NextResponse.json({ error: "The event calendar file could not be created." }, { status: 500 });
  }
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Idanre Jubilant Club//Member Events//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.id}@idanrejubilantclub`,
    `DTSTAMP:${formatCalendarDate(new Date().toISOString())}`,
    `DTSTART:${formatCalendarDate(event.event_date)}`,
    "DURATION:PT1H",
    `SUMMARY:${escapeCalendarText(event.title)}`,
    `DESCRIPTION:${escapeCalendarText(event.description || "")}`,
    `LOCATION:${escapeCalendarText(event.venue || "")}`,
    `URL:${new URL("/events", process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).toString()}`,
    "END:VEVENT",
    "END:VCALENDAR"
  ].map(foldLine);

  return new NextResponse(`${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="idanre-event-${event.id}.ics"`,
      "Cache-Control": "private, no-store"
    }
  });
}
