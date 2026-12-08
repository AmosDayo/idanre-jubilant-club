import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";
import { sendMembershipDecisionEmail } from "@/lib/server/member-status-email";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid application ID." }, { status: 400 });
  }

  const authorization = await requireAdminAal2();
  if (!authorization.ok) return authorization.response;
  const { supabase } = authorization;

  let payload: { decision?: unknown };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON decision is required." }, { status: 400 });
  }
  if (payload.decision !== "approve" && payload.decision !== "decline") {
    return NextResponse.json({ error: "Choose approve or decline." }, { status: 400 });
  }

  const { data: applicant, error: applicantError } = await supabase
    .from("profiles")
    .select("id,full_name,email,membership_status")
    .eq("id", id)
    .maybeSingle();
  if (applicantError) {
    console.error("Unable to load membership application.", applicantError);
    return NextResponse.json({ error: "Unable to load the membership application." }, { status: 500 });
  }
  if (!applicant) return NextResponse.json({ error: "Membership application not found." }, { status: 404 });
  if (applicant.membership_status !== "Pending") {
    return NextResponse.json({ error: "This application has already been reviewed." }, { status: 409 });
  }

  const membershipStatus = payload.decision === "approve" ? "Active" : "Rejected";
  const { data: updatedApplication, error: updateError } = await supabase
    .from("profiles")
    .update({ membership_status: membershipStatus })
    .eq("id", id)
    .eq("membership_status", "Pending")
    .select("id")
    .maybeSingle();
  if (updateError) {
    console.error("Unable to save membership application decision.", updateError);
    return NextResponse.json({ error: "The membership decision could not be saved." }, { status: 500 });
  }
  if (!updatedApplication) {
    return NextResponse.json({ error: "This application has already been reviewed." }, { status: 409 });
  }

  const emailStatus = await sendMembershipDecisionEmail({
    email: applicant.email,
    name: applicant.full_name || "",
    decision: payload.decision === "approve" ? "approved" : "declined",
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
  });
  return NextResponse.json({ membershipStatus, emailStatus });
}
