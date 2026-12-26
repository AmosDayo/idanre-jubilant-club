import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  if (["/ijc-offline-worker.js","/ijc-public-guide.html","/manifest.webmanifest"].includes(request.nextUrl.pathname)) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        }
      }
    }
  );
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  const memberOnlyPaths = ["/dashboard", "/members", "/resources", "/updates", "/notifications"];
  const isMemberOnlyPath = memberOnlyPaths.some((path) =>
    request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`)
  );
  if ((!user || authError) && isMemberOnlyPath) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    const loginResponse = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach(({ name, value, ...options }) => loginResponse.cookies.set(name, value, options));
    return loginResponse;
  }
  if (!authError && user) {
    if (isMemberOnlyPath) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,membership_status")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError) {
        console.error("Unable to verify member access.", profileError);
        const failure = NextResponse.json({ error: "Unable to verify member access." }, { status: 503 });
        response.cookies.getAll().forEach(({ name, value, ...options }) => failure.cookies.set(name, value, options));
        return failure;
      }
      if (profile?.role !== "admin" && profile?.membership_status === "Rejected") {
        const statusPage = NextResponse.redirect(new URL("/application-status", request.url));
        response.cookies.getAll().forEach(({ name, value, ...options }) => statusPage.cookies.set(name, value, options));
        return statusPage;
      }
    }
  }
  if (request.nextUrl.pathname === "/dashboard/elections") {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]
};
