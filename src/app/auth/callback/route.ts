import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const requestedPath = requestUrl.searchParams.get("next");
  const invite = requestUrl.searchParams.get("invite") === "1" || requestedPath === "/dashboard";
  const nextPath = invite ? "/reset-password?invite=1" : requestedPath === "/reset-password" ? "/reset-password" : "/application-status";
  const errorPath = nextPath.startsWith("/reset-password")
    ? "/forgot-password?error=expired"
    : "/login?error=invitation";

  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  if (tokenHash && (type === "invite" || type === "recovery")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(type === "invite" ? "/reset-password?invite=1" : "/reset-password", requestUrl.origin));
    return NextResponse.redirect(new URL(errorPath, requestUrl.origin));
  }
  // Email invitations may use a browser-only fragment; the browser retains it on redirect.
  if (!code && invite) return NextResponse.redirect(new URL(nextPath, requestUrl.origin));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(nextPath, requestUrl.origin));
    console.error("Unable to exchange the Supabase auth callback code.", error);
  }

  return NextResponse.redirect(new URL(errorPath, requestUrl.origin));
}
