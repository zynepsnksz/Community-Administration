"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

const PATHS = "/medium";

export async function addPost(_prev: ActionState, formData: FormData) {
  return runRpc(
    "medium_post_add",
    { p_title: str(formData, "title"), p_author_name: str(formData, "author_name") },
    PATHS,
  );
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
  return runRpc(
    "medium_post_edit",
    {
      p_id: str(formData, "id"),
      p_title: str(formData, "title"),
      p_url: str(formData, "url"),
      p_author_name: str(formData, "author_name"),
    },
    PATHS,
  );
}

export async function claimPost(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_claim", { p_id: str(formData, "id") }, PATHS);
}

export async function setRevisionNote(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_revision_note", { p_id: str(formData, "id"), p_note: str(formData, "note") }, PATHS);
}

export async function publishPost(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_publish", { p_id: str(formData, "id"), p_url: str(formData, "url") }, PATHS);
}

export async function deletePost(_prev: ActionState, formData: FormData) {
  return runRpc("medium_post_delete", { p_id: str(formData, "id") }, PATHS);
}
