import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdminAal2 } from "@/lib/server/admin-auth";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const access = await requireAdminAal2();
  if (!access.ok) return access.response;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Billing automation is unavailable." }, { status: 503 });

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: run, error: startError } = await db.from("club_automation_runs")
    .insert({ job: "billing-retry", source: "manual" }).select("id").single();
  if (startError || !run) {
    return NextResponse.json({ error: "Unable to start the billing retry." }, { status: 503 });
  }

  const { data, error } = await db.rpc("club_daily_monitored");
  const result = await db.from("club_automation_runs").update({
    status: error ? "Failed" : "Success",
    finished_at: new Date().toISOString(),
    dues_created: Number(data?.dues_created ?? 0),
    notifications_created: data?.notifications_created ?? null,
    error_detail: error ? "Billing could not be completed" : "",
  }).eq("id", run.id);

  if (result.error) {
    return NextResponse.json({ error: "The retry outcome could not be recorded. Check the ledger." }, { status: 500 });
  }
  if (error) return NextResponse.json({ error: "Billing could not be completed." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
