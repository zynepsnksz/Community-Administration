"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkNewPassword } from "@/lib/password";
import type { FormState } from "@/app/login/actions";

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  // From the invite link; without it the account waits for approval.
  const inviteToken = String(formData.get("token") ?? "").trim();

  if (!fullName || !email) return { error: "missing_fields" };
  const passwordError = checkNewPassword(password, confirm);
  if (passwordError) return { error: passwordError };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, ...(inviteToken ? { invite_token: inviteToken } : {}) } },
  });

  if (error) {
    if (error.code === "user_already_exists") return { error: "already_registered" };
    if (error.code === "weak_password") return { error: "weak_password" };
    return { error: "unknown" };
  }

  // Email confirmation is off, so sign-up returns a session right away.
  // Invited emails are approved at once and go into the site; everyone else
  // waits for approval: "/" sends them to /login?error=pending.
  redirect(data.session ? "/" : "/login?error=pending");
}
