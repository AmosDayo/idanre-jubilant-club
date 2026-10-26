import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profileError) {
    console.error("Member invitation: failed to verify the caller's role.", profileError);
    return NextResponse.json({ error: "Unable to verify administrator access." }, { status: 500 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  let body: { email?: unknown; fullName?: unknown; phone?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (fullName.length < 2 || fullName.length > 160) {
    return NextResponse.json({ error: "Enter a member name between 2 and 160 characters." }, { status: 400 });
  }
  if (phone.length > 40) {
    return NextResponse.json({ error: "Phone number must be 40 characters or fewer." }, { status: 400 });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) {
    return NextResponse.json({ error: "Member invitations are not configured on this deployment." }, { status: 503 });
  }

  const adminClient = createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin;
  const invitationRedirect = new URL("/auth/callback", siteUrl);
  invitationRedirect.searchParams.set("next", "/dashboard");
  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName, phone },
    redirectTo: invitationRedirect.toString()
  });
  if (error) {
    console.error("Member invitation: Supabase could not send the invitation.", error);
    const status = /already|registered|exists/i.test(error.message) ? 409 : 502;
    return NextResponse.json({
      error: status === 409 ? "An account already exists for that email address." : "The invitation could not be sent. Check Supabase email settings and try again."
    }, { status });
  }

  return NextResponse.json({
    member: { id: data.user.id, full_name: fullName, email, phone: phone || null, role: "member", membership_status: "Pending", join_date: new Date().toISOString().slice(0, 10) }
  }, { status: 201 });
}
