"use server";

import type { ActionState } from "@/components/action-form";
import { revalidatePath } from "next/cache";
import { runRpc, str } from "@/lib/actions";
import { checkCover, coverFile, saveCover } from "@/lib/covers";
import { TR_OFFSET } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const PATH = "/youtube";

export async function suggestSpeaker(_prev: ActionState, formData: FormData) {
  return runRpc(
    "yt_suggest",
    {
      p_name: str(formData, "speaker_full_name"),
      p_linkedin_url: str(formData, "linkedin_url"),
      p_can_moderate: str(formData, "can_moderate") === "yes",
    },
    PATH,
  );
}

export async function setSuggestionStatus(_prev: ActionState, formData: FormData) {
  return runRpc(
    "yt_set_status",
    { p_id: str(formData, "id"), p_status: str(formData, "status"), p_reason: str(formData, "reason") || null },
    PATH,
  );
}

export async function setSuggestionNotes(_prev: ActionState, formData: FormData) {
  return runRpc("yt_set_notes", { p_id: str(formData, "id"), p_notes: str(formData, "notes") }, PATH);
}

export async function deleteSuggestion(_prev: ActionState, formData: FormData) {
  return runRpc("yt_delete_suggestion", { p_id: str(formData, "id") }, PATH);
}

// Date and time come from the form in Turkish local time ("2026-12-20T19:00").
export async function scheduleGuest(_prev: ActionState, formData: FormData) {
  const local = str(formData, "scheduled_at");
  return runRpc(
    "yt_schedule",
    {
      p_id: str(formData, "id"),
      p_scheduled_at: local ? `${local}:00${TR_OFFSET}` : null,
      p_note: str(formData, "note"),
    },
    PATH,
  );
}

// "Yayın yapıldı": the broadcast name and video link go to the links list.
// Marks the broadcast done; its link (and the optional cover photo) goes to
// "Yapılan yayınlar".
export async function completeGuest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const cover = coverFile(formData);
  if (cover) {
    const invalid = checkCover(cover);
    if (invalid) return { error: invalid };
  }
  const supabase = await createClient();
  const { data: linkId, error } = await supabase.rpc("yt_complete", {
    p_id: str(formData, "id"),
    p_title: str(formData, "title"),
    p_url: str(formData, "url"),
  });
  if (error) return { error: /^[A-Z_]+$/.test(error.message) ? error.message : "unknown" };
  revalidatePath(PATH);
  // The broadcast is saved either way; a failed cover can be added later.
  if (cover && linkId) {
    const coverError = await saveCover(supabase, linkId as string, cover);
    if (coverError) return { error: "COVER_SAVED_LATER" };
  }
  return { ok: true };
}
