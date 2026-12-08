// Dates are shown in Turkey's time zone, whatever the server's zone is
// (Vercel runs in UTC). Turkey has been UTC+3 all year since 2016.
const TZ = "Europe/Istanbul";
export const TR_OFFSET = "+03:00";

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  // A plain date ("2026-10-14") has no time; read it as noon so no zone shifts it.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  return new Date(value).toLocaleString("tr-TR", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ,
  });
}

// "2026-12-20T19:00" for <input type="datetime-local">, in Turkey's time.
export function toLocalInput(value: string | null | undefined) {
  if (!value) return "";
  const shifted = new Date(new Date(value).getTime() + 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

export function daysSince(value: string | null | undefined) {
  if (!value) return null;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}
