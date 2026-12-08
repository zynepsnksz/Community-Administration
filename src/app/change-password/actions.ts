"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserForPasswordChange } from "@/lib/auth";
import { checkNewPassword } from "@/lib/password";
import type { FormState } from "@/app/login/actions";

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await getUserForPasswordChange();

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const passwordError = checkNewPassword(password, confirm);
  if (passwordError) return { error: passwordError };

  const supabase = await createClient();
  // The database trigger clears must_change_password when the password changes.
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "same_password" };
    if (error.code === "weak_password") return { error: "weak_password" };
    return { error: "unknown" };
  }

  redirect("/");
}
