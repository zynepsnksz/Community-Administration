// A throwaway in-memory Postgres (PGlite) with just enough of Supabase
// (auth schema, roles, default grants) to run our migrations and check RLS
// and functions without a Supabase project. Real-project checks still run
// with `npm run test:auth`.
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema extensions;
  create extension pgcrypto schema extensions;

  create schema auth;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb,
    encrypted_password text, updated_at timestamptz
  );
  create table auth.sessions (id serial primary key, user_id uuid);
  -- Same lookup as Supabase's auth.uid().
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(
      coalesce(current_setting('request.jwt.claim.sub', true),
               (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')),
      '')::uuid
  $$;

  grant usage on schema public, auth to anon, authenticated;
  -- Like newer Supabase projects: tables made by migrations get no read
  -- access for the API roles by default (migration 0007 grants it).
  alter default privileges in schema public grant delete, truncate, references, trigger on tables to anon, authenticated;
`;

export async function createTestDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_STUB);

  const dir = new URL("../../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  }
  return wrap(db);
}

function wrap(db) {
  return {
    db,

    // Runs fn as the given user (null = anonymous), the way RLS sees them.
    async as(userId, fn) {
      await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [
        userId ? JSON.stringify({ sub: userId, role: "authenticated" }) : "",
      ]);
      try {
        return await fn();
      } finally {
        await db.exec("reset role");
        await db.query(`select set_config('request.jwt.claims', '', false)`);
      }
    },

    // Calls a function as a user; returns the error message or null.
    async rpcError(userId, sql, params = []) {
      try {
        await this.as(userId, () => db.query(sql, params));
        return null;
      } catch (err) {
        return err.message;
      }
    },

    // Invites and creates a user (the sign-up trigger makes the profile).
    async addUser({ email, globalRole = "member", committees = {} }) {
      const id = randomUUID();
      await db.query(`insert into public.allowed_emails (email) values ($1)`, [email]);
      // Sign-up carries the invite link's token (migration 0007).
      await db.query(
        `insert into auth.users (id, email, raw_user_meta_data)
         select $1, $2, jsonb_build_object('invite_token', invite_token)
         from public.allowed_emails where email = $2`,
        [id, email],
      );
      await db.query(`update public.profiles set global_role = $1 where id = $2`, [globalRole, id]);
      for (const [slug, role] of Object.entries(committees)) {
        await db.query(
          `insert into public.committee_members (user_id, committee_id, role)
           select $1, id, $2 from public.committees where slug = $3`,
          [id, role, slug],
        );
      }
      return id;
    },

    async committeeId(slug) {
      const { rows } = await db.query(`select id from public.committees where slug = $1`, [slug]);
      return rows[0].id;
    },
  };
}
