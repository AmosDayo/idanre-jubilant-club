import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";
import {sealConfirmationReference} from "@/lib/server/confirmation-reference.mjs";
import {normalizeEmail,emailValidationMessage,signupErrorMessage} from "@/lib/email-validation.mjs";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const authorization = await requireAdminAal2();
  if (!authorization.ok) return authorization.response;
  const { user, actorName } = authorization;

  let body: { email?: unknown; fullName?: unknown; phone?: unknown; accountType?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const accountType = body.accountType === undefined ? "official" : body.accountType;
  if (accountType !== "official" && accountType !== "test") {
    return NextResponse.json({ error: "Choose Official or Test for the account type." }, { status: 400 });
  }
  if (!email) {
    return NextResponse.json({ error: emailValidationMessage }, { status: 400 });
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
  invitationRedirect.searchParams.set("renewal",sealConfirmationReference(email,process.env.CONFIRMATION_RENEWAL_SECRET||serviceRoleKey));
  const metadata: { full_name: string; phone: string; jubilant_test_invitation?: string } = { full_name: fullName, phone };
  if (accountType === "test") {
    const { data: nonce, error: reservationError } = await adminClient.rpc("club_prepare_test_invitation", {
      p_email: email,
      p_actor: user.id,
    });
    if (reservationError || typeof nonce !== "string") {
      console.error("Unable to prepare a test account invitation.", reservationError);
      return NextResponse.json({ error: "Unable to prepare the test account. No invitation was sent." }, { status: 503 });
    }
    metadata.jubilant_test_invitation = nonce;
  }
  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: metadata,
    redirectTo: invitationRedirect.toString()
  });
  if (error) {
    console.error("Member invitation: Supabase could not send the invitation.", {code: error.code, status: error.status});
    const status = /already|registered|exists/i.test(error.message) ? 409 : 502;
    return NextResponse.json({
      error: status === 409 ? "An account already exists for that email address." : ["email_address_invalid","email_address_not_authorized","over_email_send_rate_limit","over_request_rate_limit"].includes(error.code || "") ? signupErrorMessage(error.code) : "The invitation could not be sent. Check the invitation settings and try again."
    }, { status });
  }

  const { error: auditError } = await adminClient.from("admin_audit_log").insert({
    actor_id: user.id,
    actor_name: actorName,
    action: "INVITE",
    entity_type: "member",
    entity_id: data.user.id,
    entity_label: fullName,
    changed_fields: ["full_name", "email", "phone", "membership_status", "account_type"]
  });
  if (auditError) console.error("Member was invited, but the audit entry could not be recorded.", auditError);

  return NextResponse.json({
    member: { id: data.user.id, full_name: fullName, email, phone: phone || null, role: "member", membership_status: "Pending", join_date: new Date().toISOString().slice(0, 10) },
    accountType,
    auditWarning: auditError ? "Invitation sent, but its audit entry could not be recorded." : undefined
  }, { status: 201 });
}
