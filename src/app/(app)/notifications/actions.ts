"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

const PATHS = ["/notifications", "/"];

export async function markRead(_prev: ActionState, formData: FormData) {
  return runRpc("notifications_mark_read", { p_id: str(formData, "id") || null }, PATHS);
}

export async function sendNote(_prev: ActionState, formData: FormData) {
  return runRpc("notification_send", { p_user_id: str(formData, "user_id"), p_body: str(formData, "body") }, PATHS);
}

// value "everyone" or "committee:<id>" from the "Kime" list.
export async function sendBroadcast(_prev: ActionState, formData: FormData) {
  const [audience, committeeId] = str(formData, "audience").split(":");
  return runRpc(
    "notification_broadcast",
    { p_audience: audience, p_committee_id: committeeId || null, p_body: str(formData, "body") },
    PATHS,
  );
}
