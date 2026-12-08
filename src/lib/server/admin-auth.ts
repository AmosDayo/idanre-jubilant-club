import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type AdminAuthResult =
  | { ok: true; supabase: SupabaseClient; user: User; actorName: string }
  | { ok: false; response: NextResponse };

export async function requireAdminAal2(): Promise<AdminAuthResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { ok: false, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,full_name,email")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Unable to verify administrator access.", profileError);
    return { ok: false, response: NextResponse.json({ error: "Unable to verify administrator access." }, { status: 500 }) };
  }
  if (profile?.role !== "admin") {
    return { ok: false, response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  }

  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    console.error("Unable to verify administrator MFA.", assuranceError);
    return { ok: false, response: NextResponse.json({ error: "Unable to verify administrator MFA." }, { status: 500 }) };
  }
  if (assurance.currentLevel !== "aal2") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Complete authenticator verification to use administrator features.", code: "mfa_required" }, { status: 403 })
    };
  }

  return { ok: true, supabase, user, actorName: profile.full_name || profile.email || user.email || "Administrator" };
}
