import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const authorization = await requireAdminAal2();
  if (!authorization.ok) return authorization.response;
  const { user, actorName } = authorization;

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
  invitationRedirect.searchParams.set("next", "/reset-password");
  invitationRedirect.searchParams.set("invite", "1");
  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName, phone },
    redirectTo: invitationRedirect.toString()
  });
  if (error) {
    console.error("Member invitation: Supabase could not send the invitation.", error);
    const status = /already|registered|exists/i.test(error.message) ? 409 : 502;
    return NextResponse.json({
      error: status === 409 ? "An account already exists for that email address." : "The invitation could not be sent. Check the invitation settings and try again."
    }, { status });
  }

  const { error: auditError } = await adminClient.from("admin_audit_log").insert({
    actor_id: user.id,
    actor_name: actorName,
    action: "INVITE",
    entity_type: "member",
    entity_id: data.user.id,
    entity_label: fullName,
    changed_fields: ["full_name", "email", "phone", "membership_status"]
  });
  if (auditError) console.error("Member was invited, but the audit entry could not be recorded.", auditError);

  return NextResponse.json({
    member: { id: data.user.id, full_name: fullName, email, phone: phone || null, role: "member", membership_status: "Pending", join_date: new Date().toISOString().slice(0, 10) },
    auditWarning: auditError ? "Invitation sent, but its audit entry could not be recorded." : undefined
  }, { status: 201 });
}
