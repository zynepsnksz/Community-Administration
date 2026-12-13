// Security checks (SECURITY.md). Part of `npm test`, so every new feature is
// checked against the same rules: new tables, functions and pages must pass
// these without changes here. If a test fails, fix the new code; only extend
// an allowlist below with a comment saying why it is safe.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.member = await t.addUser({ email: "uye@x.com", committees: { youtube: "core" } });
  u.inactive = await t.addUser({ email: "pasif@x.com", committees: { youtube: "head" } });
  u.uninvited = await t.addUser({ email: "cikarilan@x.com" });
  u.tempPassword = await t.addUser({ email: "gecici@x.com" });
  await t.db.query(`update public.profiles set is_active = false where id = $1`, [u.inactive]);
  await t.db.query(`delete from public.allowed_emails where email = 'cikarilan@x.com'`);
  await t.db.query(`update public.profiles set must_change_password = true where id = $1`, [u.tempPassword]);
  // Signed up without an invite, and with an invited address but no token: both wait for approval.
  u.pending = randomUUID();
  await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'bekleyen@x.com', '{}')`,
    [u.pending]);
  await t.db.query(`insert into public.allowed_emails (email) values ('tahmin@x.com')`);
  u.guessed = randomUUID();
  await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'tahmin@x.com', '{}')`,
    [u.guessed]);
});

const rows = async (sql, params = []) => (await t.db.query(sql, params)).rows;

// Raw sign-up, the way the Auth API inserts the user (trigger runs).
async function rawSignUp(email, meta) {
  try {
    await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
      [randomUUID(), email, JSON.stringify(meta)]);
    return null;
  } catch (err) {
    return err.message;
  }
}

// --- Sign-up and account takeover -----------------------------------------------

test("sign-up needs the invite link's token, not just an invited address", async () => {
  const medium = await t.committeeId("medium");
  await t.as(u.ambassador, () =>
    t.db.query(`select public.admin_invite_member('hedef@x.com', 'Hedef', $1, 'head')`, [medium]));
  const [{ invite_token: token }] = await rows(
    `select invite_token from public.allowed_emails where email = 'hedef@x.com'`);
  assert.match(token, /^[0-9a-f]{32}$/);

  // Without the right token the account only waits for approval (0009):
  // no access and no committee role, even though the address is invited.
  const pendingAccount = async (email) => {
    const [p] = await rows(`select id, approval_status from public.profiles where email = $1`, [email]);
    const roles = await rows(`select 1 from public.committee_members where user_id = $1`, [p.id]);
    return p.approval_status === "pending" && roles.length === 0;
  };
  assert.equal(await rawSignUp("hedef@x.com", { invite_token: "0".repeat(32) }), null);
  assert.ok(await pendingAccount("hedef@x.com"));

  // A new token makes the old link useless.
  await t.as(u.ambassador, () =>
    t.db.query(`select public.admin_invite_member('hedef2@x.com', 'Hedef', $1, 'head')`, [medium]));
  const [{ invite_token: old }] = await rows(
    `select invite_token from public.allowed_emails where email = 'hedef2@x.com'`);
  await t.as(u.ambassador, () => t.db.query(`select public.admin_rotate_invite_token('hedef2@x.com')`));
  assert.equal(await rawSignUp("hedef2@x.com", { invite_token: old }), null);
  assert.ok(await pendingAccount("hedef2@x.com"));

  await t.as(u.ambassador, () => t.db.query(`select public.admin_invite('hedef3@x.com')`));
  const [{ invite_token: fresh }] = await rows(
    `select invite_token from public.allowed_emails where email = 'hedef3@x.com'`);
  assert.equal(await rawSignUp("hedef3@x.com", { invite_token: fresh }), null);
  const [p3] = await rows(`select approval_status from public.profiles where email = 'hedef3@x.com'`);
  assert.equal(p3.approval_status, "approved");
});

test("only invite managers rotate tokens or read them", async () => {
  const msg = await t.rpcError(u.member, `select public.admin_rotate_invite_token('elci@x.com')`);
  assert.match(msg, /NOT_ALLOWED/);
  const seen = await t.as(u.member, () => rows(`select invite_token from public.allowed_emails`));
  assert.equal(seen.length, 0);
  assert.match(await t.rpcError(null, `select public.admin_rotate_invite_token('elci@x.com')`),
    /permission denied/);
});

test("the sign-in email cannot be changed (would bypass the invite list)", async () => {
  await assert.rejects(
    t.db.query(`update auth.users set email = 'baska@x.com' where id = $1`, [u.member]),
    /EMAIL_CHANGE_NOT_ALLOWED/);
  // Other updates (e.g. password) still work.
  await t.db.query(`update auth.users set updated_at = now() where id = $1`, [u.member]);
});

// --- Database invariants: every table and function, current and future -------

const publicTables = () =>
  rows(`select c.relname as name, c.relrowsecurity as rls from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')`);

test("every public table has row-level security", async () => {
  for (const tbl of await publicTables()) {
    assert.ok(tbl.rls, `public.${tbl.name}: RLS kapalı (alter table … enable row level security)`);
  }
});

test("tables have read policies only; writes go through checked functions", async () => {
  const policies = await rows(
    `select tablename, policyname, cmd, qual from pg_policies where schemaname = 'public'`);
  for (const p of policies) {
    assert.equal(p.cmd, "SELECT", `${p.tablename}.${p.policyname}: yazma politikası (${p.cmd})`);
    // Every policy must build on an access check, never "true".
    assert.match(p.qual ?? "", /has_access|_visible\(|_access\(|permission_mode/,
      `${p.tablename}.${p.policyname}: erişim kontrolü yok (${p.qual})`);
  }
});

const publicFunctions = () =>
  rows(`select p.oid, p.proname as name, p.prosecdef as definer, p.proconfig as config,
               p.prosrc as src, pg_get_function_identity_arguments(p.oid) as args,
               t.typname as returns
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        join pg_type t on t.oid = p.prorettype
        where n.nspname in ('public', 'private') and p.prokind = 'f'`);

test("API roles may only read tables: anon nothing, authenticated SELECT only", async () => {
  const grants = await rows(
    `select grantee, table_name, privilege_type from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'authenticated')`);
  for (const g of grants) {
    assert.ok(g.grantee === "authenticated" && g.privilege_type === "SELECT",
      `public.${g.table_name}: ${g.grantee} → ${g.privilege_type} izni (sadece authenticated SELECT olmalı)`);
  }
  for (const tbl of await publicTables()) {
    assert.ok(grants.some((g) => g.table_name === tbl.name),
      `public.${tbl.name}: authenticated okuyamıyor (0007_table_grants'taki gibi grant select)`);
  }
});

test("security definer functions pin search_path", async () => {
  for (const f of await publicFunctions()) {
    if (!f.definer) continue;
    assert.ok((f.config ?? []).some((c) => c.startsWith("search_path=")),
      `${f.name}(${f.args}): security definer ama "set search_path = ''" yok`);
  }
});

test("anonymous visitors cannot call any function", async () => {
  const fns = (await publicFunctions()).filter((f) => f.returns !== "trigger");
  for (const f of fns) {
    const [{ ok }] = await rows(`select has_function_privilege('anon', $1::oid, 'execute') as ok`, [f.oid]);
    if (ok) {
      // Functions in private are unreachable through the API (schema not exposed).
      const [{ schema }] = await rows(
        `select n.nspname as schema from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where p.oid = $1`, [f.oid]);
      assert.equal(schema, "private",
        `public.${f.name}(${f.args}): anon çağırabiliyor (revoke execute … from public, anon)`);
    }
  }
});

// Read-only helpers that only answer about the caller, safe without a check.
const NO_CHECK_NEEDED = new Set(["access_status", "has_access"]);

test("every public function checks access before doing anything", async () => {
  for (const f of await publicFunctions()) {
    if (f.returns === "trigger" || NO_CHECK_NEEDED.has(f.name)) continue;
    const [{ schema }] = await rows(
      `select n.nspname as schema from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where p.oid = $1`, [f.oid]);
    if (schema !== "public") continue;
    assert.match(f.src, /has_access\(\)|require_permission\(|_access\(\)|permission_mode\(/,
      `public.${f.name}(${f.args}): yetki kontrolü yok (has_access / require_permission)`);
  }
});

test("users without access see no data: anonymous, inactive, uninvited, temporary password", async () => {
  const tables = (await publicTables()).map((r) => r.name);
  for (const [who, id] of [["anon", null], ["pasif", u.inactive], ["çıkarılan", u.uninvited],
    ["geçici şifre", u.tempPassword], ["onay bekleyen", u.pending], ["token'sız davetli", u.guessed]]) {
    for (const tbl of tables) {
      // Anonymous visitors have no read grant at all (0007): an error counts as nothing seen.
      const found = await t.as(id, () => rows(`select * from public.${tbl}`))
        .catch((err) => (id === null && /permission denied/.test(err.message) ? [] : Promise.reject(err)));
      // Everyone may read their own profile (to see why access is denied).
      const visible = tbl === "profiles" ? found.filter((r) => r.id !== id) : found;
      assert.equal(visible.length, 0, `${who} → public.${tbl}: ${visible.length} satır görüyor`);
    }
  }
});

test("users without access cannot use any write function", async () => {
  const calls = [
    `select public.yt_suggest('Biri', '', false)`,
    `select public.medium_post_add('Başlık', 'Yazar')`,
    `select public.note_add('ambassador', null, 'note', 'merhaba')`,
    `select public.event_suggest('Etkinlik', current_date, '')`,
    `select public.profile_update_self('Yeni Ad', '')`,
    `select public.admin_invite('kotu@x.com')`,
  ];
  for (const id of [u.inactive, u.uninvited, u.tempPassword, u.pending, u.guessed]) {
    for (const sql of calls) {
      assert.match(await t.rpcError(id, sql) ?? "", /NOT_ALLOWED/, `${sql} erişimsiz kullanıcıda çalıştı`);
    }
  }
});

test("members cannot raise their own role or write tables directly", async () => {
  for (const sql of [
    `update public.profiles set global_role = 'ambassador' where id = auth.uid()`,
    `insert into public.committee_members (user_id, committee_id, role)
       select auth.uid(), id, 'head' from public.committees where slug = 'medium'`,
    `update public.committee_members set role = 'head' where user_id = auth.uid()`,
    `insert into public.allowed_emails (email) values ('arkadas@x.com')`,
    `insert into public.permission_rules values ('user.set_global_role', 'member', false)`,
  ]) {
    await t.as(u.member, () => t.db.query(sql)).catch(() => {});
  }
  assert.equal((await rows(`select global_role from public.profiles where id = $1`, [u.member]))[0]
    .global_role, "member");
  assert.deepEqual((await rows(`select role from public.committee_members where user_id = $1`,
    [u.member])).map((r) => r.role), ["core"]);
  assert.equal((await rows(`select 1 from public.allowed_emails where email = 'arkadas@x.com'`)).length, 0);
  assert.equal((await rows(`select 1 from public.permission_rules where role = 'member'
    and action = 'user.set_global_role'`)).length, 0);
});

// --- App code: static checks over src/ ------------------------------------------

async function sourceFiles(dir = new URL("../src/", import.meta.url)) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
    if (entry.isDirectory()) out.push(...(await sourceFiles(url)));
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      out.push({ path: url.pathname.split("/src/")[1], text: await readFile(url, "utf8") });
    }
  }
  return out;
}

test("app code: no service key, no raw HTML, only public env vars that are meant to be public", async () => {
  for (const f of await sourceFiles()) {
    assert.doesNotMatch(f.text, /service_role|SERVICE_ROLE|SUPABASE_SECRET|sb_secret_/i,
      `${f.path}: servis anahtarı uygulama kodunda kullanılmamalı (RLS'i atlar)`);
    assert.doesNotMatch(f.text, /dangerouslySetInnerHTML|\.innerHTML\s*=/, `${f.path}: ham HTML`);
    for (const [name] of f.text.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) {
      assert.ok(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"].includes(name),
        `${f.path}: ${name} tarayıcıya gider; gizli değer olmamalı`);
    }
    // New tabs must not get window.opener.
    for (const m of f.text.matchAll(/target="_blank"/g)) {
      const around = f.text.slice(m.index, m.index + 120);
      assert.match(around, /rel="noopener noreferrer"/, `${f.path}: target=_blank rel'siz`);
    }
  }
});

test("app code: dev-only switches are off in production builds", async () => {
  const files = Object.fromEntries((await sourceFiles()).map((f) => [f.path, f.text]));
  assert.match(files["lib/dev-skip-auth.ts"], /NODE_ENV !== "production" &&/);
});

test("app code: every signed-in page loads the user; server actions go through the database", async () => {
  for (const f of await sourceFiles()) {
    if (f.path.startsWith("app/(app)/") && f.path.endsWith("/page.tsx")) {
      assert.match(f.text, /getAuthzUser\(|getCurrentUser\(/, `${f.path}: kullanıcı kontrolü yok`);
    }
    if (/^\s*["']use server["']/.test(f.text)) {
      // Server actions use the signed-in user's client, so RLS and the
      // functions' checks apply. Never a client built from other keys.
      assert.doesNotMatch(f.text, /@supabase\/supabase-js|createServerClient\(/,
        `${f.path}: server action kendi Supabase istemcisini kuruyor`);
    }
  }
});

test("app code: links to user-entered URLs are only http(s) (checked in the database)", async () => {
  // Every column a page renders as href must have the http(s) check.
  const checks = await rows(
    `select conrelid::regclass::text as tbl, pg_get_constraintdef(oid) as def
     from pg_constraint where contype = 'c'`);
  for (const [tbl, col] of [["archive_links", "url"], ["medium_posts", "url"],
    ["yt_suggestions", "linkedin_url"], ["profiles", "linkedin_url"],
    ["committee_tasks", "github_url"], ["tech_mentor_suggestions", "linkedin_url"],
    ["tech_project_ideas", "similar_url"], ["calendar_events", "form_url"],
    ["social_templates", "url"]]) {
    assert.ok(checks.some((c) => c.tbl.endsWith(tbl) && c.def.includes(col) && c.def.includes("https?")),
      `${tbl}.${col}: http(s) kontrolü yok (javascript: linkleri)`);
  }
});
