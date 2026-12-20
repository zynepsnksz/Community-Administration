"use server";

import { revalidatePath } from "next/cache";
import { runRpc, str } from "@/lib/actions";
import { clearCover, coverFile, saveCover } from "@/lib/covers";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/action-form";

// Pages that list each kind of link.
const PATHS: Record<string, string> = { youtube: "/youtube", medium: "/medium", report: "/reports" };
const pathFor = (formData: FormData) => PATHS[str(formData, "kind")] ?? "/";

const optionalDate = (formData: FormData) => str(formData, "published_at") || null;

export async function addLink(_prev: ActionState, formData: FormData) {
  return runRpc(
    "link_add",
    {
      p_kind: str(formData, "kind"),
      // "general": a report without a committee (Genel rapor).
      p_committee_id: ["", "general"].includes(str(formData, "committee_id")) ? null : str(formData, "committee_id"),
      p_title: str(formData, "title"),
      p_url: str(formData, "url"),
      p_description: str(formData, "description"),
      p_published_at: optionalDate(formData),
    },
    pathFor(formData),
  );
}

export async function updateLink(_prev: ActionState, formData: FormData) {
  return runRpc(
    "link_update",
    {
      p_id: str(formData, "id"),
      p_title: str(formData, "title"),
      p_url: str(formData, "url"),
      p_description: str(formData, "description"),
      p_published_at: optionalDate(formData),
    },
    pathFor(formData),
  );
}

export async function deleteLink(_prev: ActionState, formData: FormData) {
  return runRpc("link_delete", { p_id: str(formData, "id") }, pathFor(formData));
}

// Cover photo of a YouTube link (migration 0011).
export async function setLinkCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = coverFile(formData);
  if (!file) return { error: "COVER_REQUIRED" };
  const error = await saveCover(await createClient(), str(formData, "id"), file);
  if (error) return { error };
  revalidatePath("/youtube");
  return { ok: true };
}

export async function removeLinkCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const error = await clearCover(await createClient(), str(formData, "id"));
  if (error) return { error };
  revalidatePath("/youtube");
  return { ok: true };
}
