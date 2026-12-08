import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { broadcastClubUpdate, type BroadcastKind } from "@/lib/server/broadcast";

const kinds: BroadcastKind[] = ["event", "event_reminder", "announcement"];

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to notify club members." }, { status: 401 });

  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profileError || profile?.role !== "admin") return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });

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
