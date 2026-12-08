import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAuthSkipped } from "@/lib/dev-skip-auth";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./config";

// Paths reachable without a session.
const PUBLIC_PATHS = ["/login", "/signup", "/auth"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

// Refreshes the Supabase session cookie on every request and sends
// signed-out visitors to /login. This is only an optimistic check:
// pages and actions still verify the user (see lib/auth.ts) and RLS
// enforces the rules in the database.
export async function updateSession(request: NextRequest) {
  if (isAuthSkipped) return NextResponse.next();

  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured) {
    if (isPublic(pathname)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Do not put code between createServerClient and getClaims(). getClaims()
  // refreshes an expired session and verifies the token's signature (with the
  // project's public key when it uses signing keys, so without a round trip).
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
