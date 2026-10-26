import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
    console.error("Admin member deletion: failed to verify the caller's role.", profileError);
    return NextResponse.json({ error: "Unable to verify administrator access." }, { status: 500 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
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
    .select("role")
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

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error("Admin member deletion: the Auth account could not be deleted.", deleteError);
    return NextResponse.json({ error: "The member account could not be deleted." }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
}
