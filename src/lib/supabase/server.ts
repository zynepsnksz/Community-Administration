import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { isAuthSkipped } from "@/lib/dev-skip-auth";
import { supabaseAnonKey, supabaseUrl } from "./config";

// Create a new client per request; never share one across requests.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    // In the no-login preview the database is usually unreachable: fail fast
    // instead of retrying every query for seconds.
    db: { retry: !isAuthSkipped },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
