import "server-only";
import { cache } from "react";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import type { AuthzUser, CommitteeRole, PermissionRule } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

// The signed-in user plus what can() needs: their roles in active committees
// and the permission rules. Loaded once per request.
export const getAuthzUser = cache(async (): Promise<AuthzUser & { profile: CurrentUser }> => {
  const profile = await getCurrentUser();
  const supabase = await createClient();

  const [{ data: memberships }, { data: rules }] = await Promise.all([
    supabase
      .from("committee_members")
      .select("committee_id, role, committees!inner(is_active)")
      .eq("user_id", profile.id)
      .eq("committees.is_active", true),
    supabase.from("permission_rules").select("action, role, needs_approval"),
  ]);

  return {
    id: profile.id,
    globalRole: profile.global_role,
    committeeRoles: Object.fromEntries(
      (memberships ?? []).map((m) => [m.committee_id, m.role as CommitteeRole]),
    ),
    rules: (rules ?? []) as PermissionRule[],
    profile,
  };
});
