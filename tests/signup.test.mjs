// Open sign-up with approval (migration 0007), on a local Postgres.
// Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.member = await t.addUser({ email: "uye@x.com" });
});

// Signs up the way /signup does; the token comes from the invite link.
async function signUp(email, token = null) {
  const id = randomUUID();
  const meta = { full_name: "Yeni Kişi", ...(token ? { invite_token: token } : {}) };
  await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    email,
    JSON.stringify(meta),
  ]);
  return id;
}

async function invite(email, committeeSlug = null, role = null) {
  const committee = committeeSlug ? await t.committeeId(committeeSlug) : null;
  const { rows } = await t.db.query(
    `insert into public.allowed_emails (email, committee_id, committee_role) values ($1, $2, $3)
     returning invite_token`,
    [email, committee, role],
  );
  return rows[0].invite_token;
}

const status = async (id) =>
  (await t.as(id, () => t.db.query(`select public.access_status() s`))).rows[0].s;
const approval = async (id) =>
  (await t.db.query(`select approval_status s from public.profiles where id = $1`, [id])).rows[0].s;

test("uninvited sign-up creates a pending account with no data access", async () => {
  const id = await signUp("acik@x.com");
  assert.equal(await approval(id), "pending");
  assert.equal(await status(id), "pending");

  // Sees only their own profile, nothing else.
  const { rows } = await t.as(id, () => t.db.query(`select id from public.profiles`));
  assert.deepEqual(rows.map((r) => r.id), [id]);
  const links = await t.as(id, () => t.db.query(`select count(*)::int n from public.archive_links`));
  assert.equal(links.rows[0].n, 0);
});

test("invited sign-up with the link's token is approved at once, with the planned role", async () => {
  const token = await invite("davetli@x.com", "medium", "head");
  const id = await signUp("davetli@x.com", token);
  assert.equal(await approval(id), "approved");
  assert.equal(await status(id), "ok");
  const { rows } = await t.db.query(`select role from public.committee_members where user_id = $1`, [id]);
  assert.deepEqual(rows.map((r) => r.role), ["head"]);
});

test("knowing an invited email without the token only gives a pending account, no role", async () => {
  await invite("hedef@x.com", "youtube", "head");
  for (const [email, token] of [["hedef@x.com", null]]) {
    const id = await signUp(email, token);
    assert.equal(await approval(id), "pending");
    assert.equal(await status(id), "pending"); // even though the email is on allowed_emails
    const { rows } = await t.db.query(`select 1 from public.committee_members where user_id = $1`, [id]);
    assert.equal(rows.length, 0);
  }
  await invite("baska@x.com");
  const wrong = await signUp("baska@x.com", "yanlis-token");
  assert.equal(await status(wrong), "pending");
});

test("pending accounts are hidden from members, visible to the ambassador", async () => {
  const id = await signUp("gizli@x.com");
  const seen = async (viewer) =>
    (await t.as(viewer, () => t.db.query(`select 1 from public.profiles where id = $1`, [id]))).rows.length;
  assert.equal(await seen(u.member), 0);
  assert.equal(await seen(u.ambassador), 1);
});

test("only the ambassador approves; approval gives access and the committee role", async () => {
  const id = await signUp("onay@x.com");
  const youtube = await t.committeeId("youtube");
  const approve = (actor) =>
    t.rpcError(actor, `select public.admin_approve_user($1, $2, 'core')`, [id, youtube]);

  assert.match(await approve(u.member), /NOT_ALLOWED/);
  assert.match(await approve(u.assistant), /NOT_ALLOWED/);
  assert.match(await approve(id), /NOT_ALLOWED/); // pending user cannot approve themself
  assert.equal(await approve(u.ambassador), null);

  assert.equal(await approval(id), "approved");
  assert.equal(await status(id), "ok");
  const { rows } = await t.db.query(
    `select role from public.committee_members where user_id = $1 and committee_id = $2`, [id, youtube]);
  assert.equal(rows[0].role, "core");
  assert.match(await approve(u.ambassador), /NOT_PENDING/);
});

test("rejection ends sessions and access; only pending accounts can be rejected", async () => {
  const id = await signUp("red@x.com");
  await t.db.query(`insert into auth.sessions (user_id) values ($1)`, [id]);
  const reject = (actor, target = id) => t.rpcError(actor, `select public.admin_reject_user($1)`, [target]);

  assert.match(await reject(u.member), /NOT_ALLOWED/);
  assert.equal(await reject(u.ambassador), null);
  assert.equal(await approval(id), "rejected");
  assert.equal(await status(id), "no_access");
  const { rows } = await t.db.query(`select count(*)::int n from auth.sessions where user_id = $1`, [id]);
  assert.equal(rows[0].n, 0);

  assert.match(await reject(u.ambassador, u.member), /NOT_PENDING/);
});

test("inviting a pending person does not approve them; the ambassador approves explicitly", async () => {
  const id = await signUp("sonradan@x.com");
  assert.equal(
    await t.rpcError(u.ambassador, `select public.admin_invite_member('sonradan@x.com', '', null, null)`),
    null,
  );
  assert.equal(await approval(id), "pending");
  assert.equal(await status(id), "pending");
  assert.equal(await t.rpcError(u.ambassador, `select public.admin_approve_user($1)`, [id]), null);
  assert.equal(await status(id), "ok");
});

test("the ambassador and existing accounts are approved", async () => {
  assert.equal(await approval(u.ambassador), "approved");
  assert.equal(await status(u.ambassador), "ok");
});
