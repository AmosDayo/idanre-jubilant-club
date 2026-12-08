import { NextResponse } from "next/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";
import { broadcastClubUpdate, type BroadcastKind } from "@/lib/server/broadcast";

const kinds: BroadcastKind[] = ["event", "event_update", "event_reminder", "event_cancelled", "announcement"];

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const authorization = await requireAdminAal2();
  if (!authorization.ok) return authorization.response;
  const { supabase } = authorization;

  let payload: { kind?: BroadcastKind; id?: string };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The notification request is invalid." }, { status: 400 });
  }
  if (!payload.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.id) || !kinds.includes(payload.kind as BroadcastKind)) {
    return NextResponse.json({ error: "Choose a valid event or announcement." }, { status: 400 });
  }

  try {
    const result = await broadcastClubUpdate(supabase, payload.kind as BroadcastKind, payload.id, true);
    return NextResponse.json(result);
  } catch (failure) {
    console.error("Unable to notify members about a club update.", failure);
    return NextResponse.json({ error: "The update was saved, but member notifications could not be prepared." }, { status: 500 });
  }
}
