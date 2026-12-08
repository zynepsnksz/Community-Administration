import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const reason = request.nextUrl.searchParams.get("reason");
  const target = reason === "no_access" || reason === "pending" ? `/login?error=${reason}` : "/login";
  // 303 so a POST from the sign-out form becomes a GET to /login.
  return NextResponse.redirect(new URL(target, request.url), 303);
}

// POST: the sign-out button. GET: getCurrentUser() redirects here when a
// signed-in user has lost access (Server Components cannot clear cookies).
export const POST = signOut;
export const GET = signOut;
