"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

const PATHS = ["/pets"];

export async function adoptPet(_prev: ActionState, formData: FormData) {
  return runRpc(
    "pet_adopt",
    { p_species: str(formData, "species"), p_name: str(formData, "name"), p_color: str(formData, "color") },
    PATHS,
  );
}

// Called by the sidebar pet ("feed" or "play"); no form.
export async function carePet(kind: "feed" | "play") {
  return runRpc("pet_care", { p_kind: kind === "play" ? "play" : "feed" }, PATHS);
}

// One choice per slot: fields "slot_head", "slot_eyes"... ("" = none).
export async function wearAccessories(_prev: ActionState, formData: FormData) {
  const ids = [...formData.entries()]
    .filter(([key, value]) => key.startsWith("slot_") && typeof value === "string" && value)
    .map(([, value]) => String(value));
  return runRpc("pet_set_accessories", { p_ids: ids }, PATHS);
}

// "userId" or "userId:committeeId" from the person list.
export async function awardPoints(_prev: ActionState, formData: FormData) {
  const [userId, committeeId] = str(formData, "recipient").split(":");
  return runRpc(
    "points_award",
    {
      p_user_id: userId || null,
      p_points: Number(str(formData, "points")) || 0,
      p_reason: str(formData, "reason"),
      p_committee_id: committeeId || null,
    },
    PATHS,
  );
}

export async function deleteAward(_prev: ActionState, formData: FormData) {
  return runRpc("points_award_delete", { p_id: str(formData, "id") }, PATHS);
}
