"use server";

import type { ActionState } from "@/components/action-form";
import { runRpc, str } from "@/lib/actions";

export async function updateProfile(_prev: ActionState, formData: FormData) {
  return runRpc(
    "profile_update_self",
    { p_full_name: str(formData, "full_name"), p_linkedin_url: str(formData, "linkedin_url") },
    ["/profile", "/members", "/"],
  );
}
