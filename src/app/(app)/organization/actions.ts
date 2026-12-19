"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

// Organizasyon ve Sponsorluk: venue per event (/organization), sponsors and
// sponsorship files (/organization/sponsorship). The database functions (0024) check who may.
const PATHS = ["/organization", "/organization/sponsorship"];

export async function setEventLogistics(_prev: ActionState, formData: FormData) {
  return runRpc(
    "event_logistics_set",
    {
      p_event_id: str(formData, "event_id"),
      p_venue: str(formData, "venue"),
      p_venue_confirmed: str(formData, "venue_confirmed") === "on",
      p_notes: str(formData, "notes"),
    },
    PATHS,
  );
}

const sponsorArgs = (formData: FormData) => ({
  p_name: str(formData, "name"),
  p_contact_name: str(formData, "contact_name"),
  p_contact_info: str(formData, "contact_info"),
  p_event_id: str(formData, "event_id") || null,
  p_contribution: str(formData, "contribution"),
  p_contribution_detail: str(formData, "contribution_detail"),
  p_stage: str(formData, "stage"),
  p_notes: str(formData, "notes"),
});

export async function addSponsor(_prev: ActionState, formData: FormData) {
  return runRpc("sponsor_add", sponsorArgs(formData), PATHS);
}

export async function updateSponsor(_prev: ActionState, formData: FormData) {
  return runRpc("sponsor_update", { p_id: str(formData, "id"), ...sponsorArgs(formData) }, PATHS);
}

export async function setSponsorStage(_prev: ActionState, formData: FormData) {
  return runRpc("sponsor_set_stage", { p_id: str(formData, "id"), p_stage: str(formData, "stage") }, PATHS);
}

export async function deleteSponsor(_prev: ActionState, formData: FormData) {
  return runRpc("sponsor_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function addSponsorshipFile(_prev: ActionState, formData: FormData) {
  return runRpc("sponsorship_file_add", { p_title: str(formData, "title"), p_url: str(formData, "url") }, PATHS);
}

export async function deleteSponsorshipFile(_prev: ActionState, formData: FormData) {
  return runRpc("sponsorship_file_delete", { p_id: str(formData, "id") }, PATHS);
}

export async function setEventPoster(_prev: ActionState, formData: FormData) {
  return runRpc("event_set_poster", { p_event_id: str(formData, "event_id"), p_url: str(formData, "poster_url") }, PATHS);
}

export async function setEventFormLink(_prev: ActionState, formData: FormData) {
  return runRpc("event_set_form", { p_id: str(formData, "id"), p_url: str(formData, "form_url") }, [...PATHS, "/", "/pr", "/social"]);
}
