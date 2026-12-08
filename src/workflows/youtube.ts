// YouTube speaker suggestion workflow: statuses, Turkish labels and allowed
// transitions, in one place (PLAN.md, "Durumlar ve geçişler tek yerde").
//
// The database keeps the same transitions in workflow_transitions and checks
// them in yt_set_status(); tests/content.test.mjs fails if the two differ.
// To add a transition: add it here and insert the row in a new migration.
// Kept free of imports so Node can load it directly in tests.

export type Tone = "slate" | "blue" | "amber" | "green" | "red";

export const YT_STATUSES = {
  suggested: { label: "Önerildi", tone: "slate" },
  hsd_sent: { label: "Onaya gitti", tone: "amber" },
  hsd_approved: { label: "Onay geldi", tone: "blue" },
  hsd_rejected: { label: "Onay gelmedi", tone: "red" },
  contacted: { label: "İletişime geçildi", tone: "blue" },
  declined: { label: "Kabul etmedi", tone: "red" },
  scheduling: { label: "Saat-tarih planlanıyor", tone: "amber" },
  scheduled: { label: "Saat-tarih belirlendi", tone: "blue" },
  request_created: { label: "Yayın talebi oluşturuldu", tone: "blue" },
  questions_ready: { label: "Sorular hazırlandı", tone: "amber" },
  questions_sent: { label: "Konuşmacıya sorular gönderildi", tone: "green" },
  done: { label: "Yayın yapıldı", tone: "green" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export type YtStatus = keyof typeof YT_STATUSES;

// These leave the list on the YouTube page.
export const YT_CLOSED: YtStatus[] = ["hsd_rejected", "declined", "done"];

// Reached through their own form (date and note; broadcast name and link),
// not a plain status button.
export const YT_NEEDS_DETAILS: YtStatus[] = ["scheduled", "done"];

// from → to, and the permission action the change needs.
export const YT_TRANSITIONS: { from: YtStatus; to: YtStatus; action: string }[] = [
  { from: "suggested", to: "hsd_sent", action: "yt.status.hsd" },
  { from: "hsd_sent", to: "hsd_approved", action: "yt.status.hsd" },
  { from: "hsd_sent", to: "hsd_rejected", action: "yt.status.hsd" },
  { from: "hsd_approved", to: "contacted", action: "yt.status.contact" },
  { from: "contacted", to: "declined", action: "yt.status.contact" },
  { from: "contacted", to: "scheduling", action: "yt.status.contact" },
  { from: "scheduling", to: "scheduled", action: "yt.status.contact" },
  { from: "scheduled", to: "request_created", action: "yt.status.contact" },
  { from: "request_created", to: "questions_ready", action: "yt.status.contact" },
  { from: "questions_ready", to: "questions_sent", action: "yt.questions.approve" },
  { from: "questions_sent", to: "done", action: "yt.status.contact" },
];

export function nextStatuses(from: string) {
  return YT_TRANSITIONS.filter((t) => t.from === from);
}
