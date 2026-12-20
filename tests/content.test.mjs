// Migration 0003: link archives, YouTube suggestions and broadcasts,
// invites with a planned committee, own profile. Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDb } from "./helpers/db.mjs";
import { YT_STATUSES, YT_TRANSITIONS } from "../src/workflows/youtube.ts";

let t;
const u = {};
let youtube, medium, organization;

before(async () => {
  t = await createTestDb();
  youtube = await t.committeeId("youtube");
  medium = await t.committeeId("medium");
  organization = await t.committeeId("organization");
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.ytHead = await t.addUser({ email: "ytbaskan@x.com", committees: { youtube: "head" } });
  u.ytVice = await t.addUser({ email: "ytyrd@x.com", committees: { youtube: "vice_head" } });
  u.ytCore = await t.addUser({ email: "ytcore@x.com", committees: { youtube: "core" } });
  u.medCore = await t.addUser({ email: "medcore@x.com", committees: { medium: "core" } });
  u.orgHead = await t.addUser({ email: "org@x.com", committees: { organization: "head" } });
  u.social = await t.addUser({ email: "sosyal@x.com", committees: { "social-media": "core" } });
  u.member = await t.addUser({ email: "uye@x.com" });
});

const err = (user, sql, params) => t.rpcError(user, sql, params);
const one = async (sql, params) => (await t.db.query(sql, params)).rows[0];

async function addLink(user, kind, committee, title = "Başlık", url = "https://example.com/a") {
  return t.as(user, async () => {
    const { rows } = await t.db.query(
      `select public.link_add($1, $2, $3, $4, 'açıklama', '2026-10-14') as id`,
      [kind, committee, title, url],
    );
    return rows[0].id;
  });
}

test("workflow_transitions table matches src/workflows/youtube.ts", async () => {
  const { rows } = await t.db.query(
    `select from_status, to_status, action from public.workflow_transitions where workflow = 'youtube'`);
  const key = (r) => `${r.from_status ?? r.from}>${r.to_status ?? r.to}:${r.action}`;
  assert.deepEqual(rows.map(key).sort(), YT_TRANSITIONS.map(key).sort());

  // Every status in the config is accepted by the table's check rule.
  for (const status of Object.keys(YT_STATUSES)) {
    await t.db.exec("begin");
    await t.db.query(
      `insert into public.yt_suggestions (speaker_full_name, suggested_by, status)
       values ('Kontrol', $1, $2)`, [u.member, status]);
    await t.db.exec("rollback");
  }
});

test("links: committee members add in their own committee, others cannot", async () => {
  assert.ok(await addLink(u.ytCore, "youtube", null, "Yayın 1", "https://youtu.be/x"));
  assert.match(await err(u.medCore, `select public.link_add('youtube', null, 'X', 'https://a.b', '', null)`),
    /NOT_ALLOWED/);
  assert.ok(await addLink(u.medCore, "medium", null, "Yazı 1", "https://medium.com/@x/y"));
  assert.match(await err(u.member, `select public.link_add('medium', null, 'X', 'https://a.b', '', null)`),
    /NOT_ALLOWED/);

  // Reports belong to the committee chosen in the form.
  const reportId = await addLink(u.orgHead, "report", organization, "7-14 Ekim organizasyon raporu",
    "https://drive.google.com/drive/folders/abc");
  const row = await one(`select committee_id, title, url, description, created_by from public.archive_links where id = $1`,
    [reportId]);
  assert.equal(row.committee_id, organization);
  assert.equal(row.created_by, u.orgHead);
  assert.match(await err(u.orgHead, `select public.link_add('report', $1, 'X', 'https://a.b', '', null)`, [youtube]),
    /NOT_ALLOWED/);
  // Only the committee's head adds its reports (migration 0005), and the
  // ambassador for any committee (0015).
  assert.ok(await addLink(u.ytHead, "report", youtube));
  assert.ok(await addLink(u.ambassador, "report", organization));
  for (const user of [u.assistant, u.ytVice, u.ytCore, u.member]) {
    assert.match(await err(user, `select public.link_add('report', $1, 'X', 'https://a.b', '', null)`, [youtube]),
      /NOT_ALLOWED/);
  }
  // General reports (no committee, 0029): the ambassador and the assistant.
  const general = await addLink(u.ambassador, "report", null);
  assert.ok(await addLink(u.assistant, "report", null));
  for (const user of [u.ytHead, u.ytCore, u.member]) {
    assert.match(await err(user, `select public.link_add('report', null, 'X', 'https://a.b', '', null)`), /NOT_ALLOWED/);
    assert.match(await err(user, `select public.link_update($1, 'Y', 'https://a.b', '', null)`, [general]), /NOT_ALLOWED/);
    assert.match(await err(user, `select public.link_delete($1)`, [general]), /NOT_ALLOWED/);
  }
  assert.equal(await err(u.assistant, `select public.link_update($1, 'Yeni', 'https://a.b', '', null)`, [general]), null);
  assert.equal(await err(u.assistant, `select public.link_delete($1)`, [general]), null);
  assert.match(await err(u.ambassador, `select public.link_add('video', null, 'X', 'https://a.b', '', null)`),
    /INVALID_KIND/);
});

test("links: title and url are validated", async () => {
  assert.match(await err(u.ytHead, `select public.link_add('youtube', null, '  ', 'https://a.b', '', null)`),
    /INVALID_TITLE/);
  assert.match(await err(u.ytHead, `select public.link_add('youtube', null, 'X', 'drive.google.com/x', '', null)`),
    /INVALID_URL/);
  assert.match(await err(u.ytHead, `select public.link_add('youtube', null, 'X', 'javascript:alert(1)', '', null)`),
    /INVALID_URL/);
});

test("links: update and delete follow the permission table", async () => {
  const id = await addLink(u.ytHead, "youtube", null);
  assert.equal(await err(u.ytCore,
    `select public.link_update($1, 'Yeni başlık', 'https://youtu.be/y', 'yeni', null)`, [id]), null);
  assert.equal((await one(`select title from public.archive_links where id = $1`, [id])).title, "Yeni başlık");
  assert.match(await err(u.medCore,
    `select public.link_update($1, 'X', 'https://a.b', '', null)`, [id]), /NOT_ALLOWED/);

  assert.match(await err(u.ytCore, `select public.link_delete($1)`, [id]), /NOT_ALLOWED/);
  assert.match(await err(u.ytVice, `select public.link_delete($1)`, [id]), /NEEDS_APPROVAL/);
  assert.match(await err(u.assistant, `select public.link_delete($1)`, [id]), /NEEDS_APPROVAL/);
  assert.equal(await err(u.ytHead, `select public.link_delete($1)`, [id]), null);
  assert.match(await err(u.ytHead, `select public.link_delete($1)`, [id]), /LINK_NOT_FOUND/);
});

test("links: everyone with access reads, nobody writes the table directly", async () => {
  const { rows } = await t.as(u.member, () => t.db.query(`select * from public.archive_links`));
  assert.ok(rows.length > 0);
  // Anonymous visitors have no read grant (0007): an error is as good as no rows.
  const anon = await t.as(null, () => t.db.query(`select * from public.archive_links`)).catch(() => ({ rows: [] }));
  assert.equal(anon.rows.length, 0);
  assert.match(await err(u.ytHead,
    `insert into public.archive_links (kind, committee_id, title, url) values ('youtube', $1, 'X', 'https://a.b')`,
    [youtube]), /row-level security|permission denied/);
});

async function suggest(user, name, linkedin = "") {
  return t.as(user, async () => {
    const { rows } = await t.db.query(`select public.yt_suggest($1, $2, true) as id`, [name, linkedin]);
    return rows[0].id;
  });
}

test("suggestions: anyone suggests; same name or LinkedIn is rejected", async () => {
  const id = await suggest(u.member, "  Ayşe   Yılmaz ", "https://www.linkedin.com/in/ayse/");
  const row = await one(`select speaker_full_name, suggested_by, status from public.yt_suggestions where id = $1`, [id]);
  assert.equal(row.speaker_full_name, "Ayşe Yılmaz");
  assert.equal(row.suggested_by, u.member);
  assert.equal(row.status, "suggested");

  assert.match(await err(u.ytCore, `select public.yt_suggest('ayşe yılmaz', '', false)`), /DUPLICATE_SUGGESTION/);
  assert.match(await err(u.ytCore, `select public.yt_suggest('Başka İsim', 'http://linkedin.com/in/ayse?x=1', false)`),
    /DUPLICATE_SUGGESTION/);
  assert.match(await err(u.member, `select public.yt_suggest('', '', false)`), /INVALID_NAME/);
  assert.match(await err(u.member, `select public.yt_suggest('Ali', 'linkedin.com/in/ali', false)`), /INVALID_URL/);
  assert.match(await err(null, `select public.yt_suggest('Ali', '', false)`), /permission denied/);
});

test("suggestions: the whole process up to the broadcast (migration 0004)", async () => {
  const id = await suggest(u.member, "Mehmet Demir");
  const set = (user, status) => err(user, `select public.yt_set_status($1, $2)`, [id, status]);
  const status = async () => (await one(`select status from public.yt_suggestions where id = $1`, [id])).status;

  assert.match(await set(u.ambassador, "contacted"), /INVALID_TRANSITION/);
  assert.match(await set(u.ytHead, "hsd_sent"), /NOT_ALLOWED/);
  assert.match(await set(u.assistant, "hsd_sent"), /NEEDS_APPROVAL/);
  assert.equal(await set(u.ambassador, "hsd_sent"), null);
  assert.ok((await one(`select hsd_sent_at from public.yt_suggestions where id = $1`, [id])).hsd_sent_at);
  assert.equal(await set(u.ambassador, "hsd_approved"), null);
  assert.ok((await one(`select hsd_replied_at from public.yt_suggestions where id = $1`, [id])).hsd_replied_at);

  assert.match(await set(u.member, "contacted"), /NOT_ALLOWED/);
  assert.match(await set(u.ytVice, "contacted"), /NEEDS_APPROVAL/);
  assert.equal(await set(u.ytCore, "contacted"), null);
  assert.equal(await set(u.ytHead, "scheduling"), null);

  // Date, time and note: through yt_schedule only.
  const when = "2026-12-20T19:00:00+03:00";
  assert.match(await set(u.ytHead, "scheduled"), /DETAILS_REQUIRED/);
  assert.match(await err(u.member, `select public.yt_schedule($1, $2, 'x')`, [id, when]), /NOT_ALLOWED/);
  assert.match(await err(u.ytCore, `select public.yt_schedule($1, null, 'x')`, [id]), /INVALID_DATE/);
  assert.equal(await err(u.ytCore, `select public.yt_schedule($1, $2, ' Zoom linki gönderildi ')`, [id, when]), null);
  let row = await one(`select status, scheduled_at, schedule_note from public.yt_suggestions where id = $1`, [id]);
  assert.equal(row.status, "scheduled");
  assert.equal(new Date(row.scheduled_at).toISOString(), "2026-12-20T16:00:00.000Z");
  assert.equal(row.schedule_note, "Zoom linki gönderildi");

  assert.equal(await set(u.ytCore, "request_created"), null);
  assert.equal(await set(u.ytCore, "questions_ready"), null);

  // Only the ambassador approves the questions.
  for (const user of [u.ytHead, u.assistant, u.ytCore]) {
    assert.match(await set(user, "questions_sent"), /NOT_ALLOWED|NEEDS_APPROVAL/);
  }
  assert.equal(await set(u.ambassador, "questions_sent"), null);

  // Broadcast done: name and video link go to the YouTube links.
  const complete = (user, title, url) => err(user, `select public.yt_complete($1, $2, $3)`, [id, title, url]);
  assert.match(await set(u.ytCore, "done"), /DETAILS_REQUIRED/);
  assert.match(await complete(u.member, "Codecast : Mehmet Demir", "https://youtu.be/m"), /NOT_ALLOWED/);
  assert.match(await complete(u.ytCore, "Codecast : Mehmet Demir", "youtu.be/m"), /INVALID_URL/);
  assert.match(await complete(u.ytCore, "  ", "https://youtu.be/m"), /INVALID_TITLE/);
  assert.equal(await complete(u.ytCore, "Codecast : Mehmet Demir", "https://youtu.be/m"), null);
  assert.equal(await status(), "done");
  assert.match(await complete(u.ytHead, "Tekrar", "https://youtu.be/m2"), /INVALID_TRANSITION/);

  const link = await one(
    `select l.kind, l.committee_id, l.title, l.url, l.published_at::text as day
     from public.yt_suggestions s join public.archive_links l on l.id = s.link_id where s.id = $1`, [id]);
  assert.deepEqual(link, {
    kind: "youtube", committee_id: youtube, title: "Codecast : Mehmet Demir",
    url: "https://youtu.be/m", day: "2026-12-20",
  });
});

test("suggestions: rejected and declined end the process", async () => {
  const a = await suggest(u.member, "Onaysız Konuk");
  await t.as(u.ambassador, () => t.db.query(`select public.yt_set_status($1, 'hsd_sent')`, [a]));
  assert.equal(await err(u.ambassador, `select public.yt_set_status($1, 'hsd_rejected')`, [a]), null);
  assert.match(await err(u.ambassador, `select public.yt_set_status($1, 'hsd_approved')`, [a]), /INVALID_TRANSITION/);

  const b = await suggest(u.member, "Kabul Etmeyen Konuk");
  for (const s of ["hsd_sent", "hsd_approved", "contacted"]) {
    await t.as(u.ambassador, () => t.db.query(`select public.yt_set_status($1, $2)`, [b, s]));
  }
  assert.equal(await err(u.ytCore, `select public.yt_set_status($1, 'declined')`, [b]), null);
  assert.match(await err(u.ytCore, `select public.yt_set_status($1, 'scheduling')`, [b]), /INVALID_TRANSITION/);
});

test("suggestions: notes and deletion", async () => {
  const id = await suggest(u.member, "Zeynep Kaya");
  assert.match(await err(u.member, `select public.yt_set_notes($1, 'not')`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.ytCore, `select public.yt_set_notes($1, ' Mail atıldı ')`, [id]), null);
  assert.equal((await one(`select notes from public.yt_suggestions where id = $1`, [id])).notes, "Mail atıldı");

  // Others need the permission; the suggester may withdraw while 'suggested'.
  assert.match(await err(u.ytCore, `select public.yt_delete_suggestion($1)`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.member, `select public.yt_delete_suggestion($1)`, [id]), null);

  const id2 = await suggest(u.member, "Can Öz");
  await t.as(u.ambassador, () => t.db.query(`select public.yt_set_status($1, 'hsd_sent')`, [id2]));
  assert.match(await err(u.member, `select public.yt_delete_suggestion($1)`, [id2]), /NOT_ALLOWED/);
  assert.match(await err(u.ytVice, `select public.yt_delete_suggestion($1)`, [id2]), /NEEDS_APPROVAL/);
  assert.equal(await err(u.ytHead, `select public.yt_delete_suggestion($1)`, [id2]), null);
});

async function signUp(email, fullName = "") {
  const id = randomUUID();
  // With the invite link's token, as /signup sends it (migration 0007).
  await t.db.query(
    `insert into auth.users (id, email, raw_user_meta_data)
     select $1, $2, jsonb_build_object('full_name', $3::text, 'invite_token', invite_token)
     from public.allowed_emails where email = $2`,
    [id, email, fullName]);
  return id;
}

test("member invite: name and committee role are applied at sign-up", async () => {
  const invite = (user, email, name, committee, role) =>
    err(user, `select public.admin_invite_member($1, $2, $3, $4)`, [email, name, committee, role]);

  assert.match(await invite(u.member, "a@x.com", "A", null, null), /NOT_ALLOWED/);
  assert.match(await invite(u.ambassador, "bozuk", "A", null, null), /INVALID_EMAIL/);
  assert.match(await invite(u.ambassador, "a@x.com", "A", youtube, "kral"), /INVALID_ROLE/);
  assert.match(await invite(u.ambassador, "a@x.com", "A", youtube, "head"), /COMMITTEE_HAS_HEAD/);
  // Assistants invite directly, committee roles too (0018).
  assert.equal(await invite(u.assistant, "a@x.com", "A", youtube, "core"), null);
  assert.equal(await invite(u.assistant, "plain@x.com", "Düz Üye", null, "core"), null);
  const plain = await one(`select committee_id, committee_role from public.allowed_emails where email = 'plain@x.com'`);
  assert.equal(plain.committee_id, null);
  assert.equal(plain.committee_role, null);

  assert.equal(await invite(u.ambassador, " Yeni@X.com ", "Yeni Üye", medium, "core"), null);
  const id = await signUp("yeni@x.com"); // signed up without a name
  const p = await one(`select full_name from public.profiles where id = $1`, [id]);
  assert.equal(p.full_name, "Yeni Üye");
  const m = await one(`select role from public.committee_members where user_id = $1 and committee_id = $2`, [id, medium]);
  assert.equal(m.role, "core");

  // The name typed at sign-up wins over the invite's.
  assert.equal(await invite(u.ambassador, "iki@x.com", "Davet Adı", null, null), null);
  const id2 = await signUp("iki@x.com", "Kendi Adı");
  assert.equal((await one(`select full_name from public.profiles where id = $1`, [id2])).full_name, "Kendi Adı");
});

test("member invite: a role that cannot be given no longer blocks sign-up", async () => {
  await t.db.query(`delete from public.committee_members where committee_id = $1 and role = 'head'`, [medium]);
  assert.equal(await t.rpcError(u.ambassador,
    `select public.admin_invite_member('bas1@x.com', 'B1', $1, 'head')`, [medium]), null);
  assert.equal(await t.rpcError(u.ambassador,
    `select public.admin_invite_member('bas2@x.com', 'B2', $1, 'head')`, [medium]), null);
  await signUp("bas1@x.com");
  const id2 = await signUp("bas2@x.com"); // head taken in the meantime: signs up without the role
  const r = await one(`select count(*)::int n from public.committee_members where user_id = $1`, [id2]);
  assert.equal(r.n, 0);
});

test("member invite: existing account gets the committee role at once", async () => {
  assert.equal(await t.rpcError(u.ambassador,
    `select public.admin_invite_member('uye@x.com', 'Üye', $1, 'core')`, [organization]), null);
  const m = await one(`select role from public.committee_members where user_id = $1 and committee_id = $2`,
    [u.member, organization]);
  assert.equal(m.role, "core");
});

test("profile: users edit only their own name and LinkedIn", async () => {
  assert.equal(await err(u.member, `select public.profile_update_self(' Yeni Ad ', 'https://linkedin.com/in/uye')`), null);
  const p = await one(`select full_name, linkedin_url from public.profiles where id = $1`, [u.member]);
  assert.equal(p.full_name, "Yeni Ad");
  assert.equal(p.linkedin_url, "https://linkedin.com/in/uye");
  assert.match(await err(u.member, `select public.profile_update_self('', null)`), /INVALID_NAME/);
  assert.match(await err(u.member, `select public.profile_update_self('Ad', 'linkedin')`), /INVALID_URL/);
  assert.equal(await err(u.member, `select public.profile_update_self('Ad', '')`), null);
  assert.equal((await one(`select linkedin_url from public.profiles where id = $1`, [u.member])).linkedin_url, null);
});

