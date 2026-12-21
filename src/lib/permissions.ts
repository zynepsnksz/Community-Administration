// can() and requiresApproval(): the one place the app checks permissions.
//
// The rules live in the database (permission_rules, see migration 0002), so
// a new permission is a new row, not a code change here. This file mirrors
// permission_mode() in SQL; tests/permissions.test.mjs checks they agree.
// Kept free of imports so Node can load it directly in tests.

export type GlobalRole = "ambassador" | "ambassador_assistant" | "member";
export type CommitteeRole = "head" | "vice_head" | "core";

export type PermissionRule = {
  action: string;
  role: string;
  needs_approval: boolean;
};

// Everything needed to decide, loaded once per request (see lib/authz.ts).
export type AuthzUser = {
  id: string;
  globalRole: GlobalRole;
  // Roles in active committees only, keyed by committee id.
  committeeRoles: Record<string, CommitteeRole>;
  rules: PermissionRule[];
};

// Known actions, for autocompletion. The database is the source of truth:
// add the action there (permission_actions) and its name here.
export type Action =
  | "admin.view"
  | "invite.add"
  | "invite.remove"
  | "user.set_global_role"
  | "user.set_committee_role"
  | "user.deactivate"
  | "user.reactivate"
  | "user.set_temp_password"
  | "user.approve"
  | "ambassador.transfer"
  | "committee.create"
  | "committee.update"
  | "committee.archive"
  | "link.add"
  | "link.update"
  | "link.delete"
  | "yt.suggest"
  | "yt.status.hsd"
  | "yt.status.contact"
  | "yt.notes"
  | "yt.suggestion.delete"
  | "yt.questions.approve"
  | "yt.broadcast.schedule"
  | "yt.broadcast.update"
  | "yt.broadcast.social";

export type PermissionMode = "direct" | "approval" | null;

// The strongest matching role wins: any rule without approval makes it direct.
export function permissionMode(
  user: AuthzUser,
  action: string,
  committeeId?: string | null,
): PermissionMode {
  if (user.globalRole === "ambassador") return "direct";

  const roles = new Set<string>([user.globalRole, "member"]);
  const committeeRole = committeeId ? user.committeeRoles[committeeId] : undefined;
  if (committeeRole) roles.add(committeeRole);

  const matches = user.rules.filter((r) => r.action === action && roles.has(r.role));
  if (matches.some((r) => !r.needs_approval)) return "direct";
  if (matches.length > 0) return "approval";
  return null;
}

export function can(user: AuthzUser, action: Action, committeeId?: string | null) {
  return permissionMode(user, action, committeeId) !== null;
}

export function requiresApproval(user: AuthzUser, action: Action, committeeId?: string | null) {
  return permissionMode(user, action, committeeId) === "approval";
}

// Rules that are fixed rather than in the permission table (migration 0005;
// the SQL functions enforce the same).

// Reports are added only by the head of the report's committee.
export function canAddReport(user: AuthzUser, committeeId: string) {
  return user.globalRole === "ambassador" || user.committeeRoles[committeeId] === "head";
}

const MANAGEMENT: GlobalRole[] = ["ambassador", "ambassador_assistant"];

// "Genel rapor" (no committee; migration 0029): the ambassador and the assistant.
export function canManageGeneralReport(user: AuthzUser) {
  return MANAGEMENT.includes(user.globalRole);
}

// Medium editor page: management and anyone in the Medium committee.
export function canUseMediumEditor(user: AuthzUser, mediumId: string | null | undefined) {
  return MANAGEMENT.includes(user.globalRole) || (!!mediumId && !!user.committeeRoles[mediumId]);
}

// Revision notes and deleting posts: management and the Medium head.
export function isMediumLead(user: AuthzUser, mediumId: string | null | undefined) {
  return MANAGEMENT.includes(user.globalRole) || (!!mediumId && user.committeeRoles[mediumId] === "head");
}

// "Yayına alındı" and taking a post back: the ambassador and the Medium head (0013).
export function canPublishMedium(user: AuthzUser, mediumId: string | null | undefined) {
  return user.globalRole === "ambassador" || (!!mediumId && user.committeeRoles[mediumId] === "head");
}

// Taking an unassigned post as its editor: Medium committee members (0013).
export function inMediumCommittee(user: AuthzUser, mediumId: string | null | undefined) {
  return !!mediumId && !!user.committeeRoles[mediumId];
}

// Dashboard (migration 0006; the SQL functions enforce the same).

// Assistant or head of any committee.
export function isLeader(user: AuthzUser) {
  return user.globalRole === "ambassador_assistant" || Object.values(user.committeeRoles).includes("head");
}

// Core team (anyone in a committee) and the assistant suggest calendar events.
export function canSuggestEvent(user: AuthzUser) {
  return user.globalRole === "ambassador_assistant" || Object.keys(user.committeeRoles).length > 0;
}

export type NoteAudience = "everyone" | "committee_head" | "leaders" | "committee" | "ambassador";

// The audiences a user may pick for a note: value "audience" or "audience:committeeId".
export function noteAudiences(
  user: AuthzUser,
  committees: { id: string; name: string }[],
): { value: string; label: string }[] {
  if (user.globalRole === "ambassador") {
    return [
      { value: "everyone", label: "Herkes" },
      { value: "leaders", label: "Elçi yardımcısı ve komite başkanları" },
      ...committees.map((c) => ({ value: `committee:${c.id}`, label: `${c.name} komitesi` })),
    ];
  }
  const own = committees.filter((c) => {
    const role = user.committeeRoles[c.id];
    return role === "vice_head" || role === "core";
  });
  const heads = own.map((c) => ({ value: `committee_head:${c.id}`, label: `${c.name} başkanı ve elçi` }));
  return isLeader(user)
    ? [{ value: "leaders", label: "Elçi yardımcısı ve komite başkanları" }, ...heads, { value: "ambassador", label: "Sadece elçi" }]
    : [{ value: "everyone", label: "Herkes" }, ...heads, { value: "ambassador", label: "Sadece elçi" }];
}

// Notes to many members on Bildirimler (migration 0022; the SQL function
// enforces the same): the ambassador and the assistant write to everyone or
// to any committee; a committee head writes to their own committee.
export function broadcastAudiences(
  user: AuthzUser,
  committees: { id: string; name: string }[],
): { value: string; label: string }[] {
  if (MANAGEMENT.includes(user.globalRole)) {
    return [
      { value: "everyone", label: "Tüm üyeler" },
      ...committees.map((c) => ({ value: `committee:${c.id}`, label: `${c.name} komitesi` })),
    ];
  }
  return committees
    .filter((c) => user.committeeRoles[c.id] === "head")
    .map((c) => ({ value: `committee:${c.id}`, label: `${c.name} komitesi` }));
}

// Committee tasks (migration 0019; the SQL functions enforce the same).

// Assigns, edits and deletes the committee's tasks: its head and the ambassador.
export function isCommitteeLead(user: AuthzUser, committeeId: string | null | undefined) {
  return user.globalRole === "ambassador" || (!!committeeId && user.committeeRoles[committeeId] === "head");
}

// Comments on tasks; on Teknik also notes similar projects: anyone in the committee and the ambassador.
export function isCommitteeInsider(user: AuthzUser, committeeId: string | null | undefined) {
  return user.globalRole === "ambassador" || (!!committeeId && !!user.committeeRoles[committeeId]);
}

// Committee pages (Sosyal Medya, PR, Teknik, Organizasyon): the ambassador,
// the assistant and every committee head see all of them; anyone else only
// their own committee's. A plain member sees Dashboard, Bildirimler, YouTube,
// Medium and their own committee.
export function canSeeCommitteePage(user: AuthzUser, committeeId: string | null | undefined) {
  return (
    MANAGEMENT.includes(user.globalRole) ||
    Object.values(user.committeeRoles).includes("head") ||
    (!!committeeId && !!user.committeeRoles[committeeId])
  );
}

// Sosyal Medya: the same rule (heads also ask for designs there).
export function canSeeSocialPage(user: AuthzUser, socialId: string | null | undefined) {
  return canSeeCommitteePage(user, socialId);
}
