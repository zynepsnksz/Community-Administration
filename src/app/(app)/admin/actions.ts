"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { generateTemporaryPassword } from "@/lib/password";
import { slugify } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";

// Every admin action goes through a database function that checks the
// permission table itself (migration 0002), so these actions only collect
// the form and translate the result. Hiding buttons is not the protection.
async function run(fn: string, args: Record<string, unknown>): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: /^[A-Z_]+$/.test(error.message) ? error.message : "unknown" };
  revalidatePath("/admin");
  return { ok: true };
}

const str = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function inviteEmail(_prev: ActionState, formData: FormData) {
  return run("admin_invite", { p_email: str(formData, "email") });
}

// "Üye ekle": invite with name and, optionally, the committee role the person
// gets when they sign up (applied at once if they already have an account).
export async function inviteMember(_prev: ActionState, formData: FormData) {
  const committeeId = str(formData, "committee_id") || null;
  return run("admin_invite_member", {
    p_email: str(formData, "email"),
    p_full_name: str(formData, "full_name"),
    p_committee_id: committeeId,
    p_role: committeeId ? str(formData, "role") : null,
  });
}

// New secret token for a pending invite; the old sign-up link stops working (0008).
export async function rotateInviteToken(_prev: ActionState, formData: FormData) {
  return run("admin_rotate_invite_token", { p_email: str(formData, "email") });
}

export async function uninviteEmail(_prev: ActionState, formData: FormData) {
  return run("admin_uninvite", { p_email: str(formData, "email") });
}

export async function setGlobalRole(_prev: ActionState, formData: FormData) {
  return run("admin_set_global_role", {
    p_user_id: str(formData, "user_id"),
    p_role: str(formData, "role"),
  });
}

// Sets the role in one committee. With "Komite değiştir" ticked, the person
// then leaves their other committees, so changing a committee is a move.
export async function setCommitteeRole(_prev: ActionState, formData: FormData) {
  const userId = str(formData, "user_id");
  const committeeId = str(formData, "committee_id");
  const role = str(formData, "role") || null;
  const result = await run("admin_set_committee_role", {
    p_user_id: userId,
    p_committee_id: committeeId,
    p_role: role,
  });
  if (result.error || !role || formData.get("move") !== "on") return result;
  for (const other of formData.getAll("other_committee_id").map(String)) {
    if (other === committeeId) continue;
    const left = await run("admin_set_committee_role", { p_user_id: userId, p_committee_id: other, p_role: null });
    if (left.error) return left;
  }
  return result;
}

export async function setActive(_prev: ActionState, formData: FormData) {
  return run("admin_set_active", {
    p_user_id: str(formData, "user_id"),
    p_active: str(formData, "active") === "true",
  });
}

export async function assignTemporaryPassword(_prev: ActionState, formData: FormData) {
  const password = generateTemporaryPassword();
  const result = await run("set_temporary_password", {
    target_user_id: str(formData, "user_id"),
    temporary_password: password,
  });
  return result.ok ? { ok: true, tempPassword: password } : result;
}

export async function transferAmbassador(_prev: ActionState, formData: FormData) {
  if (formData.get("confirm") !== "on") return { error: "CONFIRM_REQUIRED" };
  return run("transfer_ambassador", { p_user_id: str(formData, "user_id") });
}

export async function createCommittee(_prev: ActionState, formData: FormData) {
  const name = str(formData, "name");
  return run("committee_create", { p_name: name, p_slug: slugify(name) });
}

export async function updateCommittee(_prev: ActionState, formData: FormData) {
  return run("committee_update", {
    p_committee_id: str(formData, "committee_id"),
    p_name: str(formData, "name"),
    p_sort_order: Number(str(formData, "sort_order")) || 0,
  });
}

export async function setCommitteeArchived(_prev: ActionState, formData: FormData) {
  return run("committee_set_archived", {
    p_committee_id: str(formData, "committee_id"),
    p_archived: str(formData, "archived") === "true",
  });
}

// Sign-ups waiting for approval (migration 0007).
export async function approveUser(_prev: ActionState, formData: FormData) {
  const committeeId = str(formData, "committee_id") || null;
  const result = await run("admin_approve_user", {
    p_user_id: str(formData, "user_id"),
    p_committee_id: committeeId,
    p_role: committeeId ? str(formData, "role") : null,
  });
  if (result.ok) revalidatePath("/", "layout"); // the badge on "Yönetim"
  return result;
}

export async function rejectUser(_prev: ActionState, formData: FormData) {
  const result = await run("admin_reject_user", { p_user_id: str(formData, "user_id") });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
