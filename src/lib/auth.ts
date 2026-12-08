import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isAuthSkipped, PREVIEW_USER } from "@/lib/dev-skip-auth";
import { createClient } from "@/lib/supabase/server";
import type { GlobalRole } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  full_name: string;
  email: string;
  global_role: GlobalRole;
};

type AccessStatus = "ok" | "must_change_password" | "pending" | "no_access";

// The signed-in user and their access status (see access_status() in SQL).
// Redirects to /login without a session and signs out users who are inactive,
// not yet approved or no longer invited. Wrapped in cache() so a request looks it up once.
// The signed-in user's id from the session token. getClaims() verifies the
// token's signature; every database call verifies it again and
// access_status() below checks the account itself (active, approved, invited).
export const getSessionUserId = cache(async (): Promise<string> => {
  if (isAuthSkipped) return PREVIEW_USER.id;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");
  return id;
});

const getSessionUser = cache(async () => {
  if (isAuthSkipped) return { user: PREVIEW_USER as CurrentUser, status: "ok" as AccessStatus };

  const userId = await getSessionUserId();
  const supabase = await createClient();
  const [{ data: profile }, { data: status }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, global_role")
      .eq("id", userId)
      .maybeSingle(),
    supabase.rpc("access_status"),
  ]);

  // Pending: signed up, waiting for the ambassador's approval.
  if (status === "pending") redirect("/auth/signout?reason=pending");
  if (!profile || status === "no_access" || !status) {
    redirect("/auth/signout?reason=no_access");
  }
  return { user: profile as CurrentUser, status: status as AccessStatus };
});

// For every page except /change-password: users with a temporary password
// are sent to pick a new one first.
export async function getCurrentUser(): Promise<CurrentUser> {
  const { user, status } = await getSessionUser();
  if (status === "must_change_password") redirect("/change-password");
  return user;
}

// For /change-password only.
export async function getUserForPasswordChange() {
  return getSessionUser();
}
