import type { CommitteeRole, GlobalRole } from "@/lib/permissions";

export const GLOBAL_ROLE_LABELS: Record<GlobalRole, string> = {
  ambassador: "Kampüs Elçisi",
  ambassador_assistant: "Elçi Yardımcısı",
  member: "Üye",
};

export const COMMITTEE_ROLE_LABELS: Record<CommitteeRole, string> = {
  head: "Başkan",
  vice_head: "Başkan Yardımcısı",
  core: "Core Team",
};

// Role names as stored in permission_rules.
export const RULE_ROLE_LABELS: Record<string, string> = {
  ambassador_assistant: "Elçi Yardımcısı",
  member: "Herkes",
  ...COMMITTEE_ROLE_LABELS,
};
