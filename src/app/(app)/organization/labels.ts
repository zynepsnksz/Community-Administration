import type { BadgeTone } from "@/components/badge";
import type { AuthzUser } from "@/lib/permissions";

export type SponsorStage = "candidate" | "contacted" | "negotiating" | "agreed" | "declined";
export type Contribution = "money" | "product" | "venue" | "other";

// In the order a sponsor moves through them.
export const SPONSOR_STAGES: Record<SponsorStage, { label: string; tone: BadgeTone }> = {
  candidate: { label: "Aday", tone: "gray" },
  contacted: { label: "İletişime geçildi", tone: "blue" },
  negotiating: { label: "Görüşülüyor", tone: "amber" },
  agreed: { label: "Anlaştık", tone: "green" },
  declined: { label: "Olmadı", tone: "red" },
};

export const CONTRIBUTIONS: Record<Contribution, string> = {
  money: "Para",
  product: "Ürün / ikram",
  venue: "Mekan",
  other: "Diğer",
};

export const STAGE_KEYS = Object.keys(SPONSOR_STAGES) as SponsorStage[];

// Writes venues, sponsors and files: anyone in the committee, the assistant
// and the ambassador (private.org_worker in 0024).
export function isOrgWorker(user: AuthzUser, orgId: string | null | undefined) {
  return (
    user.globalRole === "ambassador" ||
    user.globalRole === "ambassador_assistant" ||
    (!!orgId && !!user.committeeRoles[orgId])
  );
}

// Deletes anyone's sponsor or file: the committee head and the ambassador.
export function isOrgLead(user: AuthzUser, orgId: string | null | undefined) {
  return user.globalRole === "ambassador" || (!!orgId && user.committeeRoles[orgId] === "head");
}
