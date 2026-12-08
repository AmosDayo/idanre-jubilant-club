import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const requestedPath = requestUrl.searchParams.get("next");
  const nextPath = requestedPath?.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.includes("\\") ? requestedPath : "/dashboard";
  const errorPath = nextPath === "/reset-password"
    ? "/forgot-password?error=expired"
    : "/login?error=invitation";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(nextPath, requestUrl.origin));
    console.error("Unable to exchange the Supabase auth callback code.", error);
  }

  return NextResponse.redirect(new URL(errorPath, requestUrl.origin));
}
