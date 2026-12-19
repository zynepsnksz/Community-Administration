// Bildirimler (0021): personal notices, Medium article link, YouTube reason.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.medHead = await t.addUser({ email: "medium@x.com", committees: { medium: "head" } });
  u.ytHead = await t.addUser({ email: "yt@x.com", committees: { youtube: "head" } });
  u.member = await t.addUser({ email: "uye@x.com", committees: { technical: "core" } });
  u.other = await t.addUser({ email: "diger@x.com" });
});

const err = (user, sql, params = []) => t.rpcError(user, sql, params);
const scalar = async (user, sql, params = []) => {
  const { rows } = await t.as(user, () => t.db.query(sql, params));
  return Object.values(rows[0])[0];
};
const inbox = async (user) =>
  (await t.as(user, () => t.db.query(`select kind, title, body, read_at from public.notifications order by created_at`))).rows;

test("Medium post: link at submission; publishing notifies the submitter", async () => {
  assert.match(await err(u.member, `select public.medium_post_add('Yazı', 'Ali', 'javascript:1')`) ?? "", /INVALID_URL/);
  const id = await scalar(u.member, `select public.medium_post_add('Yazım', 'Ali Veli', 'https://docs.google.com/x')`);
  const [row] = (await t.db.query(`select draft_url from public.medium_posts where id = $1`, [id])).rows;
  assert.equal(row.draft_url, "https://docs.google.com/x");
  assert.equal(await err(u.medHead, `select public.medium_post_publish($1, 'https://medium.com/a')`, [id]), null);
  const notes = await inbox(u.member);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].kind, "medium_published");
  assert.match(notes[0].title, /Yazın yayınlandı: Yazım/);
  // Nobody else sees it.
  assert.equal((await inbox(u.other)).length, 0);
  assert.equal((await inbox(u.medHead)).length, 0);
});

test("suggested event approved / rejected notifies the suggester", async () => {
  const a = await scalar(u.member, `select public.event_suggest('Atölye', '2027-02-01', '')`);
  const b = await scalar(u.member, `select public.event_suggest('Gezi', '2027-02-02', '')`);
  await t.as(u.ambassador, () => t.db.query(`select public.event_review($1, true)`, [a]));
  await t.as(u.ambassador, () => t.db.query(`select public.event_review($1, false)`, [b]));
  const kinds = (await inbox(u.member)).map((n) => n.kind);
  assert.ok(kinds.includes("event_approved"));
  assert.ok(kinds.includes("event_rejected"));
});

test("YouTube guest closed with a reason notifies the suggester", async () => {
  const id = await scalar(u.other, `select public.yt_suggest('Konuk Kişi', '', false)`);
  await t.as(u.ambassador, () => t.db.query(`select public.yt_set_status($1, 'hsd_sent')`, [id]));
  await t.as(u.ambassador, () =>
    t.db.query(`select public.yt_set_status($1, 'hsd_rejected', 'Konu HSD kapsamı dışında')`, [id]));
  const [n] = await inbox(u.other);
  assert.equal(n.kind, "yt_closed");
  assert.match(n.title, /HSD onayı gelmedi: Konuk Kişi/);
  assert.equal(n.body, "Neden: Konu HSD kapsamı dışında");
});

test("personal notes: to someone else only; read by the recipient; mark read", async () => {
  assert.match(await err(u.member, `select public.notification_send($1, 'merhaba')`, [u.member]) ?? "", /USER_NOT_FOUND/);
  assert.match(await err(u.member, `select public.notification_send($1, '  ')`, [u.ytHead]) ?? "", /INVALID_BODY/);
  assert.equal(await err(u.member, `select public.notification_send($1, 'Sunumu bana atar mısın?')`, [u.ytHead]), null);
  const [n] = await inbox(u.ytHead);
  assert.equal(n.kind, "note");
  assert.equal(n.read_at, null);
  // Someone else cannot mark it read.
  await t.as(u.member, () => t.db.query(`select public.notifications_mark_read()`));
  assert.equal((await inbox(u.ytHead))[0].read_at, null);
  await t.as(u.ytHead, () => t.db.query(`select public.notifications_mark_read()`));
  assert.ok((await inbox(u.ytHead))[0].read_at);
});

test("notes to many (0022): who may send to whom; recipients only", async () => {
  const send = (user, audience, committee, body = "Toplantı cuma 18:00") =>
    err(user, `select public.notification_broadcast($1, $2, $3)`, [audience, committee, body]);
  const committeeId = async (slug) =>
    (await t.db.query(`select id from public.committees where slug = $1`, [slug])).rows[0].id;
  const tech = await committeeId("technical");
  const medium = await committeeId("medium");
  const assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  const count = async (user) =>
    (await inbox(user)).filter((n) => n.kind === "announcement").length;

  // A plain member, or a head writing to everyone / another committee: refused.
  assert.match(await send(u.member, "everyone", null) ?? "", /INVALID_AUDIENCE/);
  assert.match(await send(u.member, "committee", tech) ?? "", /INVALID_AUDIENCE/);
  assert.match(await send(u.medHead, "everyone", null) ?? "", /INVALID_AUDIENCE/);
  assert.match(await send(u.medHead, "committee", tech) ?? "", /INVALID_AUDIENCE/);
  assert.match(await send(u.ambassador, "everyone", null, "  ") ?? "", /INVALID_BODY/);
  assert.match(await send(u.ambassador, "nobody", null) ?? "", /INVALID_AUDIENCE/);

  // A head writes to their own committee: only its members get it.
  assert.equal(await send(u.medHead, "committee", medium), null);
  assert.equal(await count(u.medHead), 0); // not the sender
  assert.equal(await count(u.member), 0);

  // The assistant writes to the Teknik committee: only u.member is in it.
  assert.equal(await send(assistant, "committee", tech), null);
  assert.equal(await count(u.member), 1);
  assert.equal(await count(u.other), 0);
  const [n] = (await inbox(u.member)).filter((x) => x.kind === "announcement");
  assert.match(n.title, /komitesine not gönderdi/);

  // The ambassador writes to everyone: every approved active user but herself.
  assert.equal(await send(u.ambassador, "everyone", null), null);
  assert.equal(await count(u.other), 1);
  assert.equal(await count(u.member), 2);
  assert.equal(await count(assistant), 1);
  assert.equal(await count(u.ambassador), 0);
});
