import type { AuthzUser, CommitteeRole, GlobalRole, PermissionRule } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/auth";

export type AdminProfile = {
  id: string;
  full_name: string;
  email: string;
  global_role: GlobalRole;
  is_active: boolean;
  must_change_password: boolean;
  approval_status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type AdminCommittee = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  sort_order: number;
};

export type AdminData = {
  authz: AuthzUser & { profile: CurrentUser };
  profiles: AdminProfile[];
  committees: AdminCommittee[];
  members: { user_id: string; committee_id: string; role: CommitteeRole }[];
  invites: {
    email: string;
    created_at: string;
    full_name: string;
    committee_id: string | null;
    committee_role: CommitteeRole | null;
    invite_token: string;
  }[];
  actions: { action: string; scope: "global" | "committee"; description: string }[];
  rules: PermissionRule[];
  // Absolute sign-up URL, e.g. https://site/signup (for sharing with invitees).
  signupUrl: string;
};
