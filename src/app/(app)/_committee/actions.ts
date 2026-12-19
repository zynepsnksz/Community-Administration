"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

// Committee tasks live on /pr and /technical; mentor suggestions and
// project ideas on /technical. The database functions (0019) check who may.
const PATHS = ["/pr", "/technical", "/social", "/social/templates", "/organization"];

const optionalDate = (formData: FormData, key: string) => str(formData, key) || null;

export async function addTask(_prev: ActionState, formData: FormData) {
  return runRpc(
    "task_add",
    {
      p_committee_id: str(formData, "committee_id"),
      p_title: str(formData, "title"),
      p_description: str(formData, "description"),
      p_event_name: str(formData, "event_name"),
      p_assignee_id: str(formData, "assignee_id") || null,
      p_due_date: optionalDate(formData, "due_date"),
    },
    PATHS,
  );
}

export async function updateTask(_prev: ActionState, formData: FormData) {
  return runRpc(
    "task_update",
    {
      p_id: str(formData, "id"),
      p_title: str(formData, "title"),
      p_description: str(formData, "description"),
      p_event_name: str(formData, "event_name"),
      p_assignee_id: str(formData, "assignee_id") || null,
      p_due_date: optionalDate(formData, "due_date"),
    },
    PATHS,
  );
}

export async function deleteTask(_prev: ActionState, formData: FormData) {
  return runRpc("task_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function setTaskStatus(_prev: ActionState, formData: FormData) {
  return runRpc("task_set_status", { p_id: str(formData, "id"), p_status: str(formData, "status") }, PATHS);
}

export async function setTaskGithub(_prev: ActionState, formData: FormData) {
  return runRpc("task_set_github", { p_id: str(formData, "id"), p_url: str(formData, "github_url") }, PATHS);
}

export async function addTaskComment(_prev: ActionState, formData: FormData) {
  return runRpc("task_comment_add", { p_task_id: str(formData, "task_id"), p_body: str(formData, "body") }, PATHS);
}

export async function deleteTaskComment(_prev: ActionState, formData: FormData) {
  return runRpc("task_comment_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function suggestMentor(_prev: ActionState, formData: FormData) {
  return runRpc(
    "mentor_suggest",
    {
      p_full_name: str(formData, "full_name"),
      p_linkedin_url: str(formData, "linkedin_url"),
      p_event_detail: str(formData, "event_detail"),
    },
    PATHS,
  );
}

export async function deleteMentor(_prev: ActionState, formData: FormData) {
  return runRpc("mentor_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function addProjectIdea(_prev: ActionState, formData: FormData) {
  return runRpc(
    "project_idea_add",
    { p_title: str(formData, "title"), p_description: str(formData, "description") },
    PATHS,
  );
}

export async function setProjectSimilar(_prev: ActionState, formData: FormData) {
  const has = str(formData, "has_similar");
  return runRpc(
    "project_idea_set_similar",
    {
      p_id: str(formData, "id"),
      p_has_similar: has === "yes" ? true : has === "no" ? false : null,
      p_similar_url: str(formData, "similar_url"),
      p_similar_note: str(formData, "similar_note"),
    },
    PATHS,
  );
}

export async function deleteProjectIdea(_prev: ActionState, formData: FormData) {
  return runRpc("project_idea_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function assignTask(_prev: ActionState, formData: FormData) {
  return runRpc(
    "task_assign",
    { p_id: str(formData, "id"), p_assignee_id: str(formData, "assignee_id") || null },
    PATHS,
  );
}

export async function setTaskShared(_prev: ActionState, formData: FormData) {
  return runRpc(
    "task_set_shared",
    { p_id: str(formData, "id"), p_channel: str(formData, "channel"), p_shared: str(formData, "shared") === "true" },
    PATHS,
  );
}

export async function requestDesign(_prev: ActionState, formData: FormData) {
  return runRpc(
    "design_request",
    {
      p_committee_id: str(formData, "committee_id") || null,
      p_title: str(formData, "title"),
      p_description: str(formData, "description"),
      p_event_name: str(formData, "event_name"),
      p_due_date: optionalDate(formData, "due_date"),
    },
    PATHS,
  );
}

export async function setEventForm(_prev: ActionState, formData: FormData) {
  return runRpc("event_set_form", { p_id: str(formData, "id"), p_url: str(formData, "form_url") }, [...PATHS, "/"]);
}

export async function addTemplate(_prev: ActionState, formData: FormData) {
  return runRpc("template_add", { p_title: str(formData, "title"), p_url: str(formData, "url") }, PATHS);
}

export async function deleteTemplate(_prev: ActionState, formData: FormData) {
  return runRpc("template_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function addTaskPart(_prev: ActionState, formData: FormData) {
  return runRpc(
    "task_part_add",
    { p_task_id: str(formData, "task_id"), p_assignee_id: str(formData, "assignee_id") || null, p_label: str(formData, "label") },
    PATHS,
  );
}

export async function setTaskPartDone(_prev: ActionState, formData: FormData) {
  return runRpc("task_part_set_done", { p_id: str(formData, "id"), p_done: str(formData, "done") === "true" }, PATHS);
}

export async function deleteTaskPart(_prev: ActionState, formData: FormData) {
  return runRpc("task_part_delete", { p_id: str(formData, "id") }, PATHS);
}
