"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";
import { checkCover, clearMediumCover, coverFile, saveMediumCover } from "@/lib/covers";
import { fetchMediumCover } from "@/lib/medium-cover";
import { createClient } from "@/lib/supabase/server";

const PATHS = "/medium";

const code = (message: string) => (/^[A-Z_]+$/.test(message) ? message : "unknown");

// Uses the article's own Medium image as cover, unless someone uploaded one.
// Best effort: a page that can't be read just leaves the placeholder.
async function autoCover(postId: string, url: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("medium_posts").select("cover_url").eq("id", postId).maybeSingle();
  if (data?.cover_url?.includes("/storage/v1/object/public/covers/")) return true;
  const image = await fetchMediumCover(url);
  if (!image) return false;
  if (image !== data?.cover_url) {
    const { error } = await supabase.rpc("medium_post_set_cover", { p_id: postId, p_cover_url: image });
    if (error) return false;
  }
  return true;
}

// "Medium görselini getir": tries the article's own image again.
export async function refetchMediumCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const found = await autoCover(str(formData, "id"), str(formData, "url"));
  revalidatePath(PATHS);
  return found ? { ok: true } : { error: "COVER_NOT_FOUND" };
}

export async function addPost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = coverFile(formData);
  const invalid = file && checkCover(file);
  if (invalid) return { error: invalid };
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("medium_post_add", {
    p_title: str(formData, "title"),
    p_author_name: str(formData, "author_name"),
    p_url: str(formData, "url") || null,
  });
  if (error) return { error: code(error.message) };
  const coverError = file ? await saveMediumCover(supabase, id as string, file) : null;
  revalidatePath(PATHS);
  return coverError ? { error: coverError } : { ok: true };
}

export async function setMediumCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = coverFile(formData);
  if (!file) return { error: "COVER_REQUIRED" };
  const error = await saveMediumCover(await createClient(), str(formData, "id"), file);
  if (error) return { error };
  revalidatePath(PATHS);
  return { ok: true };
}

// Removes an uploaded cover; the article's Medium image comes back if found.
export async function removeMediumCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = str(formData, "id");
  const error = await clearMediumCover(await createClient(), id);
  if (error) return { error };
  const url = str(formData, "url");
  if (url) await autoCover(id, url);
  revalidatePath(PATHS);
  return { ok: true };
}

export async function updatePost(_prev: ActionState, formData: FormData) {
  return runRpc(
    "medium_post_update",
    {
      p_id: str(formData, "id"),
      p_status: str(formData, "status"),
      p_editor_id: str(formData, "editor_id") || null,
      p_editor_note: str(formData, "editor_note"),
    },
    PATHS,
  );
}

// One Kaydet in the post window: status, editor and editor note, plus the
// revision note when the form carries it (only for Medium head and
// management) and it changed. Each part keeps its own permission check.
export async function savePost(prev: ActionState, formData: FormData) {
  const result = await updatePost(prev, formData);
  if (result.error || !formData.has("revision_note")) return result;
  const note = str(formData, "revision_note");
  if (note === str(formData, "revision_note_before")) return result;
  return runRpc("medium_post_revision_note", { p_id: str(formData, "id"), p_note: note }, PATHS);
}

// Title, link and author of a post (Medium head and management, 0014).
export async function editPost(_prev: ActionState, formData: FormData) {
  const result = await runRpc(
    "medium_post_edit",
    {
      p_id: str(formData, "id"),
      p_title: str(formData, "title"),
      p_url: str(formData, "url"),
      p_author_name: str(formData, "author_name"),
    },
    PATHS,
  );
  if (result.ok && str(formData, "url") !== str(formData, "url_before")) {
    await autoCover(str(formData, "id"), str(formData, "url"));
    revalidatePath(PATHS);
  }
  return result;
}

export async function claimPost(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_claim", { p_id: str(formData, "id") }, PATHS);
}

// On publish: an uploaded cover if one was picked, else the article's image.
export async function publishPost(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = coverFile(formData);
  const invalid = file && checkCover(file);
  if (invalid) return { error: invalid };
  const id = str(formData, "id");
  const result = await runRpc("medium_post_publish", { p_id: id, p_url: str(formData, "url") }, PATHS);
  if (!result.ok) return result;
  const coverError = file ? await saveMediumCover(await createClient(), id, file) : null;
  if (!file) await autoCover(id, str(formData, "url"));
  revalidatePath(PATHS);
  return coverError ? { error: coverError } : result;
}

export async function deletePost(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_delete", { p_id: str(formData, "id") }, PATHS);
}
