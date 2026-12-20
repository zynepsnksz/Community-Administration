"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

const PATH = "/";

const eventArgs = (formData: FormData) => ({
  p_title: str(formData, "title"),
  p_date: str(formData, "date") || null,
  p_description: str(formData, "description"),
  p_type: str(formData, "event_type") || "face_to_face",
  p_time: str(formData, "event_time") || null,
  p_url: str(formData, "meeting_url") || null,
});

export async function suggestEvent(_prev: ActionState, formData: FormData) {
  return runRpc("event_suggest", eventArgs(formData), PATH);
}

export async function addEvent(_prev: ActionState, formData: FormData) {
  return runRpc("event_add", eventArgs(formData), PATH);
}

export async function reviewEvent(_prev: ActionState, formData: FormData) {
  return runRpc("event_review", { p_id: str(formData, "id"), p_approve: str(formData, "approve") === "true" }, PATH);
}

export async function setEventType(_prev: ActionState, formData: FormData) {
  return runRpc("event_set_type", { p_id: str(formData, "id"), p_type: str(formData, "event_type") }, PATH);
}

export async function setEventDetails(_prev: ActionState, formData: FormData) {
  return runRpc(
    "event_set_details",
    { p_id: str(formData, "id"), p_time: str(formData, "event_time") || null, p_url: str(formData, "meeting_url") || null },
    PATH,
  );
}

export async function deleteEvent(_prev: ActionState, formData: FormData) {
  return runRpc("event_delete", { p_id: str(formData, "id") }, PATH);
}

// audience is "everyone", "leaders", "ambassador" or "<audience>:<committee id>".
export async function addNote(_prev: ActionState, formData: FormData) {
  const [audience, committeeId] = str(formData, "audience").split(":");
  return runRpc(
    "note_add",
    {
      p_audience: audience,
      p_committee_id: committeeId || null,
      p_kind: str(formData, "kind") || "note",
      p_body: str(formData, "body"),
    },
    PATH,
  );
}

export async function deleteNote(_prev: ActionState, formData: FormData) {
  return runRpc("note_delete", { p_id: str(formData, "id") }, PATH);
}
