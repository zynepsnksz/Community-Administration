// Step 2 permission rules, checked on a local Postgres (tests/helpers/db.mjs).
// Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";
import { permissionMode } from "../src/lib/permissions.ts";

let t; // test db helpers
const u = {}; // user ids by name
let youtube, medium;

before(async () => {
  t = await createTestDb();
  youtube = await t.committeeId("youtube");
  medium = await t.committeeId("medium");
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.head = await t.addUser({ email: "baskan@x.com", committees: { youtube: "head" } });
  u.vice = await t.addUser({ email: "yrd@x.com", committees: { youtube: "vice_head" } });
  u.core = await t.addUser({ email: "core@x.com", committees: { youtube: "core", medium: "core" } });
  u.member = await t.addUser({ email: "uye@x.com" });

  // A committee-scoped test action, to exercise committee roles.
  await t.db.exec(`
    insert into public.permission_actions values ('test.committee_action', 'committee', 'test');
    insert into public.permission_rules values
      ('test.committee_action', 'head', false),
      ('test.committee_action', 'vice_head', true),
      ('test.committee_action', 'core', false);
  `);
});

const sqlMode = (userId, action, committeeId = null) =>
  t.as(userId, async () => {
    const { rows } = await t.db.query(`select public.permission_mode($1, $2) as m`, [action, committeeId]);
    return rows[0].m;
  });

// Builds the AuthzUser the app would load (lib/authz.ts) from the database.
async function loadAuthzUser(userId) {
  const { rows: [profile] } = await t.db.query(
    `select global_role from public.profiles where id = $1`, [userId]);
  const { rows: memberships } = await t.db.query(
    `select cm.committee_id, cm.role from public.committee_members cm
     join public.committees c on c.id = cm.committee_id
     where cm.user_id = $1 and c.is_active`, [userId]);
  const { rows: rules } = await t.db.query(`select action, role, needs_approval from public.permission_rules`);
  return {
    id: userId,
    globalRole: profile.global_role,
    committeeRoles: Object.fromEntries(memberships.map((m) => [m.committee_id, m.role])),
    rules,
  };
}

async function assertParity() {
  const { rows } = await t.db.query(`select action from public.permission_actions`);
  const actions = [...rows.map((r) => r.action), "unknown.action"];
  for (const [name, id] of Object.entries(u)) {
    // The app never builds an AuthzUser for someone without access (e.g. a
    // temporary password): getCurrentUser() redirects them first.
    const status = await t.as(id, () => t.db.query(`select public.access_status() s`));
    if (status.rows[0].s !== "ok") continue;
    const authz = await loadAuthzUser(id);
    for (const action of actions) {
      for (const committeeId of [null, youtube, medium]) {
        const fromSql = await sqlMode(id, action, committeeId);
        const fromTs = permissionMode(authz, action, committeeId);
        assert.equal(fromTs, fromSql, `${name} / ${action} / ${committeeId ?? "global"}`);
      }
    }
  }
}

test("can()/requiresApproval() agree with the database for every user, action and committee", async () => {
  await assertParity();
});

test("ambassador acts directly, even on unknown actions", async () => {
  assert.equal(await sqlMode(u.ambassador, "user.set_temp_password"), "direct");
  assert.equal(await sqlMode(u.ambassador, "unknown.action"), "direct");
});

test("assistant: member management direct (0018), ambassador transfer denied", async () => {
  assert.equal(await sqlMode(u.assistant, "invite.add"), "direct");
  assert.equal(await sqlMode(u.assistant, "invite.remove"), "direct");
  assert.equal(await sqlMode(u.assistant, "user.set_global_role"), "direct");
  assert.equal(await sqlMode(u.assistant, "user.set_temp_password"), "direct");
  assert.equal(await sqlMode(u.assistant, "user.approve"), "direct");
  assert.equal(await sqlMode(u.assistant, "ambassador.transfer"), null);
});

test("committee roles count only in their own committee; stronger role wins", async () => {
  assert.equal(await sqlMode(u.head, "test.committee_action", youtube), "direct");
  assert.equal(await sqlMode(u.head, "test.committee_action", medium), null);
  assert.equal(await sqlMode(u.head, "test.committee_action"), null);
  assert.equal(await sqlMode(u.vice, "test.committee_action", youtube), "approval");
  assert.equal(await sqlMode(u.core, "test.committee_action", medium), "direct");
  assert.equal(await sqlMode(u.member, "admin.view"), null);
});

test("members and anonymous visitors cannot write tables directly", async () => {
  const insert = await t.rpcError(u.member, `insert into public.committees (slug, name) values ('x', 'X')`);
  assert.match(insert, /row-level security|permission denied/);
  // Refused outright (no write grant) or filtered by RLS: either way nothing changes.
  await t.as(u.member, () =>
    t.db.query(`update public.profiles set global_role = 'ambassador' where id = $1`, [u.member]))
    .catch(() => {});
  const { rows } = await t.db.query(`select global_role from public.profiles where id = $1`, [u.member]);
  assert.equal(rows[0].global_role, "member");

  // No read grant for anonymous visitors (0007): an error is as good as no rows.
  const anonRows = await t.as(null, () => t.db.query(`select * from public.committees`)).catch(() => ({ rows: [] }));
  assert.equal(anonRows.rows.length, 0);
});

test("only invite managers can read the invite list", async () => {
  const forMember = await t.as(u.member, () => t.db.query(`select * from public.allowed_emails`));
  assert.equal(forMember.rows.length, 0);
  const forAssistant = await t.as(u.assistant, () => t.db.query(`select * from public.allowed_emails`));
  assert.ok(forAssistant.rows.length > 0);
});

test("invites: add, validate, remove, protect the ambassador", async () => {
  assert.match(await t.rpcError(u.member, `select public.admin_invite('a@x.com')`), /NOT_ALLOWED/);
  assert.equal(await t.rpcError(u.assistant, `select public.admin_invite(' Yeni@X.com ')`), null);
  const { rows } = await t.db.query(`select invited_by from public.allowed_emails where email = 'yeni@x.com'`);
  assert.equal(rows[0].invited_by, u.assistant);
  assert.match(await t.rpcError(u.assistant, `select public.admin_invite('bozuk')`), /INVALID_EMAIL/);

  assert.match(await t.rpcError(u.ambassador, `select public.admin_uninvite('elci@x.com')`),
    /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await t.rpcError(u.assistant, `select public.admin_uninvite('elci@x.com')`),
    /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.equal(await t.rpcError(u.assistant, `select public.admin_uninvite('yeni@x.com')`), null);
});

test("global roles: assistant sets them directly, ambassador role only by transfer", async () => {
  const set = (actor, target, role) =>
    t.rpcError(actor, `select public.admin_set_global_role($1, $2)`, [target, role]);
  assert.equal(await set(u.assistant, u.member, "ambassador_assistant"), null);
  assert.equal(await set(u.assistant, u.member, "member"), null);
  assert.match(await set(u.ambassador, u.member, "ambassador"), /INVALID_ROLE/);
  assert.match(await set(u.ambassador, u.ambassador, "member"), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.equal(await set(u.ambassador, u.member, "ambassador_assistant"), null);
  assert.equal(await set(u.ambassador, u.member, "member"), null);
});

test("committee roles: assign, one head per committee, remove", async () => {
  const set = (actor, target, committee, role) =>
    t.rpcError(actor, `select public.admin_set_committee_role($1, $2, $3)`, [target, committee, role]);
  assert.match(await set(u.head, u.member, youtube, "core"), /NOT_ALLOWED/);
  assert.equal(await set(u.assistant, u.member, youtube, "core"), null);
  assert.match(await set(u.ambassador, u.member, youtube, "head"), /COMMITTEE_HAS_HEAD/);
  assert.match(await set(u.ambassador, u.member, youtube, "kral"), /INVALID_ROLE/);
  assert.equal(await set(u.ambassador, u.member, youtube, "core"), null);
  assert.equal(await set(u.ambassador, u.member, youtube, null), null);
  const { rows } = await t.db.query(
    `select count(*)::int n from public.committee_members where user_id = $1`, [u.member]);
  assert.equal(rows[0].n, 0);
});

test("roles and committees: only the ambassador and assistant; nobody else, not oneself", async () => {
  const setC = (actor, target, committee, role) =>
    t.rpcError(actor, `select public.admin_set_committee_role($1, $2, $3)`, [target, committee, role]);
  const setG = (actor, target, role) =>
    t.rpcError(actor, `select public.admin_set_global_role($1, $2)`, [target, role]);
  for (const who of [u.head, u.vice, u.core, u.member]) {
    assert.match(await setC(who, u.member, medium, "head"), /NOT_ALLOWED/);
    assert.match(await setC(who, who, medium, "head"), /NOT_ALLOWED/);
    assert.match(await setG(who, who, "ambassador_assistant"), /NOT_ALLOWED/);
  }
  // The assistant (direct since 0018), never on themselves or the ambassador:
  assert.equal(await setC(u.assistant, u.member, medium, "head"), null);
  assert.equal(await setC(u.assistant, u.member, medium, null), null);
  assert.match(await setC(u.assistant, u.assistant, medium, "head"), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await setC(u.assistant, u.ambassador, medium, "core"), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await setG(u.assistant, u.assistant, "member"), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await setG(u.assistant, u.member, "ambassador"), /INVALID_ROLE/);
  assert.match(await setG(u.assistant, u.assistant, "ambassador"), /INVALID_ROLE|CANNOT_CHANGE/);
  assert.match(await setG(u.assistant, u.ambassador, "member"), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  // The ambassador may put themselves into a committee; their global role stays.
  assert.equal(await setC(u.ambassador, u.ambassador, medium, "core"), null);
  assert.equal(await setC(u.ambassador, u.ambassador, medium, null), null);
  const { rows } = await t.db.query(`select global_role from public.profiles where id = $1`, [u.ambassador]);
  assert.equal(rows[0].global_role, "ambassador");
});

test("deactivation ends access and sessions; self and ambassador are protected", async () => {
  const setActive = (actor, target, active) =>
    t.rpcError(actor, `select public.admin_set_active($1, $2)`, [target, active]);
  await t.db.query(`insert into auth.sessions (user_id) values ($1)`, [u.member]);

  assert.match(await setActive(u.assistant, u.ambassador, false), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await setActive(u.ambassador, u.ambassador, false), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.equal(await setActive(u.assistant, u.member, false), null);

  const status = await t.as(u.member, () => t.db.query(`select public.access_status() s`));
  assert.equal(status.rows[0].s, "no_access");
  const { rows } = await t.db.query(`select count(*)::int n from auth.sessions where user_id = $1`, [u.member]);
  assert.equal(rows[0].n, 0);

  assert.equal(await setActive(u.assistant, u.member, true), null); // reactivation is direct
});

test("temporary password: ambassador and assistant, never on the ambassador", async () => {
  const sql = `select public.set_temporary_password($1, 'Gecici-12345')`;
  assert.match(await t.rpcError(u.head, sql, [u.member]), /NOT_ALLOWED/);
  assert.match(await t.rpcError(u.assistant, sql, [u.ambassador]), /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.equal(await t.rpcError(u.assistant, sql, [u.member]), null);
  assert.equal(await t.rpcError(u.ambassador, sql, [u.member]), null);
  await t.db.query(`update public.profiles set must_change_password = false where id = $1`, [u.member]);
});

test("committees: create, rename, archive; archived roles stop counting", async () => {
  assert.match(await t.rpcError(u.member, `select public.committee_create('X', 'x')`), /NOT_ALLOWED/);
  assert.equal(await t.rpcError(u.assistant, `select public.committee_create('Etkinlik', 'etkinlik')`), null);
  assert.match(await t.rpcError(u.assistant, `select public.committee_create('Tekrar', 'etkinlik')`), /SLUG_TAKEN/);
  assert.match(await t.rpcError(u.assistant, `select public.committee_create('Bozuk', 'Büyük Harf')`),
    /INVALID_COMMITTEE/);

  const { rows: [created] } = await t.db.query(
    `select id, sort_order from public.committees where slug = 'etkinlik'`);
  assert.equal(created.sort_order, 7);
  assert.equal(await t.rpcError(u.assistant,
    `select public.committee_update($1, 'Etkinlik Komitesi', 3)`, [created.id]), null);

  assert.equal(await t.rpcError(u.assistant, `select public.committee_set_archived($1, true)`, [youtube]), null);
  assert.equal(await sqlMode(u.head, "test.committee_action", youtube), null);
  assert.match(await t.rpcError(u.ambassador,
    `select public.admin_set_committee_role($1, $2, 'core')`, [u.member, youtube]), /COMMITTEE_NOT_FOUND/);
  await assertParity(); // also with an archived committee

  assert.equal(await t.rpcError(u.ambassador, `select public.committee_set_archived($1, false)`, [youtube]), null);
  assert.equal(await sqlMode(u.head, "test.committee_action", youtube), "direct");
});

test("ambassador transfer: one ambassador, old one becomes a member", async () => {
  assert.match(await t.rpcError(u.assistant, `select public.transfer_ambassador($1)`, [u.member]), /NOT_ALLOWED/);
  assert.match(await t.rpcError(u.ambassador, `select public.transfer_ambassador($1)`, [u.ambassador]),
    /INVALID_TARGET/);
  assert.equal(await t.rpcError(u.ambassador, `select public.transfer_ambassador($1)`, [u.assistant]), null);

  const { rows } = await t.db.query(
    `select id, global_role from public.profiles where global_role = 'ambassador'`);
  assert.deepEqual(rows.map((r) => r.id), [u.assistant]);
  assert.equal(await sqlMode(u.ambassador, "admin.view"), null);
});
