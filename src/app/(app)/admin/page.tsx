import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { pickTab, TabNav } from "@/components/tab-nav";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { CommitteesTab } from "./committees-tab";
import { InvitesTab } from "./invites-tab";
import { PendingTab } from "./pending-tab";
import { PermissionsTab } from "./permissions-tab";
import { UsersTab } from "./users-tab";
import type { AdminData, AdminProfile } from "./types";

const BASE_TABS = [
  { id: "users", label: "Kullanıcılar" },
  { id: "invites", label: "Üye ekle / Davetler" },
  { id: "committees", label: "Komiteler" },
  { id: "permissions", label: "Yetkiler" },
] as const;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const authz = await getAuthzUser();
  if (!can(authz, "admin.view")) redirect("/");

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");

  // Row-level security decides what each query returns.
  const supabase = await createClient();
  const [profiles, committees, members, invites, actions, rules] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, global_role, is_active, must_change_password, approval_status, created_at")
      .order("full_name"),
    supabase.from("committees").select("id, slug, name, is_active, sort_order").order("sort_order"),
    supabase.from("committee_members").select("user_id, committee_id, role"),
    supabase
      .from("allowed_emails")
      .select("email, created_at, full_name, committee_id, committee_role, invite_token")
      .order("created_at", { ascending: false }),
    supabase.from("permission_actions").select("action, scope, description").order("action"),
    supabase.from("permission_rules").select("action, role, needs_approval"),
  ]);

  // Sign-ups waiting for approval get their own first tab; the other tabs
  // only show approved accounts.
  const allProfiles = (profiles.data ?? []) as AdminProfile[];
  const pending = allProfiles.filter((p) => p.approval_status === "pending");
  const canApprove = can(authz, "user.approve");
  const tabs = [
    ...(canApprove ? [{ id: "pending", label: `Onay bekleyenler (${pending.length})` }] : []),
    ...BASE_TABS,
  ];
  const tab = pickTab(tabs, (await searchParams).tab);

  const data = {
    authz,
    profiles: allProfiles.filter((p) => p.approval_status === "approved"),
    committees: committeesOrFallback(committees.data),
    members: members.data ?? [],
    invites: invites.data ?? [],
    actions: actions.data ?? [],
    rules: rules.data ?? [],
    signupUrl: `${proto}://${host}/signup`,
  } as AdminData;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Yönetim</h1>

      <TabNav basePath="/admin" tabs={tabs} current={tab} />

      {tab === "pending" && <PendingTab data={data} pending={pending} />}
      {tab === "users" && <UsersTab data={data} />}
      {tab === "invites" && <InvitesTab data={data} />}
      {tab === "committees" && <CommitteesTab data={data} />}
      {tab === "permissions" && <PermissionsTab data={data} />}
    </div>
  );
}
