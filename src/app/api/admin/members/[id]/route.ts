import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid member ID." }, { status: 400 });
  }

  const authorization = await requireAdminAal2();
  if (!authorization.ok) return authorization.response;
  const { supabase, user, actorName } = authorization;
  if (user.id === id) {
    return NextResponse.json({ error: "You cannot delete your own account here." }, { status: 400 });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) {
    return NextResponse.json({ error: "Account deletion is not configured on this deployment." }, { status: 503 });
  }

  const adminClient = createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: member, error: memberError } = await adminClient
    .from("profiles")
    .select("role,full_name")
    .eq("id", id)
    .maybeSingle();
  if (memberError) {
    console.error("Admin member deletion: failed to verify the target member.", memberError);
    return NextResponse.json({ error: "Unable to verify the selected member." }, { status: 500 });
  }
  if (!member) {
    return NextResponse.json({ error: "Member not found." }, { status: 404 });
  }
  if (member.role !== "member") {
    return NextResponse.json({ error: "Administrator accounts cannot be deleted from this screen." }, { status: 403 });
  }

  const operation = request.nextUrl.searchParams.get("operation") ?? "remove";
  if (operation !== "remove" && operation !== "erase-test") {
    return NextResponse.json({ error: "Invalid deletion option." }, { status: 400 });
  }
  const { data: preview, error: previewError } = await supabase.rpc("club_test_account", {
    target_id: id,
    operation: "preview",
    confirmation: null,
  });
  if (previewError || typeof preview?.marked !== "boolean") {
    console.error("Unable to verify account type before deletion.", previewError);
    return NextResponse.json({ error: "Unable to verify account type. The account was kept." }, { status: 409 });
  }
  if (operation === "remove" && preview.marked) {
    return NextResponse.json({ error: "Use the test erase option to keep dummy records out of official reports." }, { status: 409 });
  }
  if (operation === "erase-test") {
    const body = await request.json().catch(() => null);
    if (!preview.marked || preview.blocked || body?.confirmation !== "DELETE TEST DATA") {
      return NextResponse.json({ error: "Only a confirmed, unblocked test account can be erased." }, { status: 409 });
    }
    const { error: cleanupError } = await supabase.rpc("club_test_account", {
      target_id: id,
      operation: "cleanup",
      confirmation: body.confirmation,
    });
    if (cleanupError) {
      console.error("Test account cleanup was not completed.", cleanupError);
      return NextResponse.json({ error: "The test data could not be erased. Reload the cleanup preview and review any protected records." }, { status: 409 });
    }
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error("Admin member deletion: the Auth account could not be deleted.", deleteError);
    return NextResponse.json({
      error: operation === "erase-test"
        ? "Test data was cleared and the account suspended, but sign-in removal failed. Review remaining records and retry the test erase."
        : "Account removal was not completed. Related records or stored files may require review.",
    }, { status: 409 });
  }

  const { error: auditError } = await adminClient.from("admin_audit_log").insert({
    actor_id: user.id,
    actor_name: actorName,
    action: "DELETE",
    entity_type: "member",
    entity_id: id,
    entity_label: member.full_name || id,
    changed_fields: operation === "erase-test" ? ["auth_account", "profile", "test_data"] : ["auth_account", "profile", "related_records"]
  });
  if (auditError) console.error("Member account was deleted, but the audit entry could not be recorded.", auditError);

  return NextResponse.json({ auditWarning: auditError ? "Account deleted, but its audit entry could not be recorded." : undefined });
}
