import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "./env.mjs";

// Direct database connection (bypasses RLS). Only for maintainer scripts.
export function connectDb() {
  return postgres(requireEnv("DATABASE_URL"), { ssl: "require", max: 1, onnotice: () => {} });
}

// Project ref from the API URL and from the database user; both must agree.
export function projectRefs() {
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const apiRef = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/)?.[1];
  const dbUser = decodeURIComponent(new URL(requireEnv("DATABASE_URL")).username);
  const dbRef = dbUser.startsWith("postgres.") ? dbUser.slice("postgres.".length) : null;
  return { apiRef, dbRef };
}

export async function isDevProject(sql) {
  const [row] = await sql`select private.is_dev_project() as dev`;
  return row.dev;
}

export { generateTemporaryPassword } from "../../src/lib/password.ts";

// Invites the email and makes sure an account with this password exists.
// New accounts go through the public sign-up API, so the database invite
// check (handle_new_user) runs exactly as it does for real users.
export async function ensureAccount(sql, { email, full_name, password }) {
  email = email.toLowerCase();
  await sql`insert into public.allowed_emails (email) values (${email}) on conflict do nothing`;

  const [existing] = await sql`select id from auth.users where lower(email) = ${email}`;
  if (existing) {
    await sql`
      update auth.users
      set encrypted_password = extensions.crypt(${password}, extensions.gen_salt('bf')),
          updated_at = now()
      where id = ${existing.id}`;
    return existing.id;
  }

  const anon = createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const [invite] = await sql`select invite_token from public.allowed_emails where email = ${email}`;
  const { data, error } = await anon.auth.signUp({
    email,
    password,
    options: { data: { full_name, invite_token: invite.invite_token } },
  });
  if (error) throw new Error(`${email} oluşturulamadı: ${error.message}`);
  return data.user.id;
}
