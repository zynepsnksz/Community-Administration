// Migration 0006: dashboard calendar and notes. Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};
let youtube, medium;

before(async () => {
  t = await createTestDb();
  youtube = await t.committeeId("youtube");
  medium = await t.committeeId("medium");
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.ytHead = await t.addUser({ email: "ytbaskan@x.com", committees: { youtube: "head" } });
  u.ytCore = await t.addUser({ email: "ytcore@x.com", committees: { youtube: "core" } });
  u.medHead = await t.addUser({ email: "medbaskan@x.com", committees: { medium: "head" } });
  u.medCore = await t.addUser({ email: "medcore@x.com", committees: { medium: "core" } });
  u.member = await t.addUser({ email: "uye@x.com" });
});

const err = (user, sql, params) => t.rpcError(user, sql, params);
const rows = (user, sql, params = []) => t.as(user, async () => (await t.db.query(sql, params)).rows);
const scalar = async (user, sql, params) => Object.values((await rows(user, sql, params))[0])[0];

test("calendar: core team suggests, the ambassador adds and approves", async () => {
  const suggestion = await scalar(u.ytCore, `select public.event_suggest('Kariyer günü', '2026-12-18', 'Salon A')`);
  assert.ok(suggestion);
  assert.ok(await scalar(u.assistant, `select public.event_suggest('Workshop', '2026-12-19', '')`));
  assert.match(await err(u.member, `select public.event_suggest('X', '2026-12-18', '')`), /NOT_ALLOWED/);
  assert.match(await err(u.ytCore, `select public.event_suggest(' ', '2026-12-18', '')`), /INVALID_TITLE/);
  assert.match(await err(u.ytCore, `select public.event_add('X', '2026-12-18', '')`), /NOT_ALLOWED/);
  assert.match(await err(u.ytHead, `select public.event_review($1, true)`, [suggestion]), /NOT_ALLOWED/);

  // Pending: only the suggester and the ambassador see it.
  const titles = async (user) => (await rows(user, `select title from public.calendar_events order by title`)).map((r) => r.title);
  assert.deepEqual(await titles(u.member), []);
  assert.deepEqual(await titles(u.ytCore), ["Kariyer günü"]);
  assert.deepEqual(await titles(u.ambassador), ["Kariyer günü", "Workshop"]);

  assert.equal(await err(u.ambassador, `select public.event_review($1, true)`, [suggestion]), null);
  assert.match(await err(u.ambassador, `select public.event_review($1, false)`, [suggestion]), /EVENT_NOT_FOUND/);
  assert.ok(await scalar(u.ambassador, `select public.event_add('Tanışma toplantısı', '2026-12-10', '')`));
  assert.deepEqual(await titles(u.member), ["Kariyer günü", "Tanışma toplantısı"]);

  // Deleting: the ambassador any, a suggester only their pending one.
  assert.match(await err(u.ytCore, `select public.event_delete($1)`, [suggestion]), /NOT_ALLOWED/);
  assert.equal(await err(u.ambassador, `select public.event_delete($1)`, [suggestion]), null);
});

test("notes: who may write to which audience", async () => {
  const add = (user, audience, committee = null, kind = "note") =>
    err(user, `select public.note_add($1, $2, $3, 'not')`, [audience, committee, kind]);

  // Committee member: everyone, own head, ambassador.
  assert.equal(await add(u.ytCore, "everyone"), null);
  assert.equal(await add(u.ytCore, "committee_head", youtube), null);
  assert.match(await add(u.ytCore, "committee_head", medium), /INVALID_AUDIENCE/);
  assert.equal(await add(u.ytCore, "ambassador"), null);
  assert.match(await add(u.ytCore, "leaders"), /INVALID_AUDIENCE/);
  assert.match(await add(u.ytCore, "everyone", null, "announcement"), /NOT_ALLOWED/);

  // Head and assistant: leaders or ambassador only.
  assert.equal(await add(u.ytHead, "leaders"), null);
  assert.equal(await add(u.ytHead, "ambassador"), null);
  assert.match(await add(u.ytHead, "everyone"), /INVALID_AUDIENCE/);
  assert.equal(await add(u.assistant, "leaders"), null);

  // Member without a committee: everyone or ambassador.
  assert.equal(await add(u.member, "everyone"), null);
  assert.match(await add(u.member, "committee_head", youtube), /INVALID_AUDIENCE/);

  // Ambassador: everyone, leaders or one committee, with a kind.
  assert.equal(await add(u.ambassador, "everyone", null, "announcement"), null);
  assert.equal(await add(u.ambassador, "leaders", null, "feedback"), null);
  assert.equal(await add(u.ambassador, "committee", medium, "report"), null);
  assert.match(await add(u.ambassador, "ambassador"), /INVALID_AUDIENCE/);
  assert.match(await err(u.member, `select public.note_add('everyone', null, 'note', '  ')`), /INVALID_BODY/);
});

test("notes: who reads which note", async () => {
  const seen = async (user) =>
    (await rows(user, `select a.email, n.audience, n.kind from public.dashboard_notes n
                       join public.profiles a on a.id = n.author_id`))
      .map((r) => `${r.email.split("@")[0]}>${r.audience}${r.kind === "note" ? "" : `:${r.kind}`}`)
      .sort();

  const all = await seen(u.ambassador);
  assert.equal(all.length, 10);

  // Report notes are read by everyone (0018).
  assert.deepEqual(await seen(u.member), [
    "elci>committee:report", "elci>everyone:announcement", "uye>everyone", "ytcore>everyone",
  ]);
  assert.deepEqual(await seen(u.ytHead), [
    "elci>committee:report", "elci>everyone:announcement", "elci>leaders:feedback", "uye>everyone",
    "yardimci>leaders", "ytbaskan>ambassador", "ytbaskan>leaders",
    "ytcore>committee_head", "ytcore>everyone",
  ]);
  assert.deepEqual(await seen(u.medHead), [
    "elci>committee:report", "elci>everyone:announcement", "elci>leaders:feedback", "uye>everyone",
    "yardimci>leaders", "ytbaskan>leaders", "ytcore>everyone",
  ]);
  assert.deepEqual(await seen(u.medCore), [
    "elci>committee:report", "elci>everyone:announcement", "uye>everyone", "ytcore>everyone",
  ]);

  // Delete: author or ambassador.
  const [{ id }] = await rows(u.ytCore, `select id from public.dashboard_notes where audience = 'ambassador' and author_id = $1`, [u.ytCore]);
  assert.match(await err(u.ytHead, `select public.note_delete($1)`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.ytCore, `select public.note_delete($1)`, [id]), null);
});

// Migration 0023: event type (yüz yüze / YouTube / online).
test("calendar: event type is set on suggest/add and changed by the right people", async () => {
  const type = async (id) => (await t.db.query(`select event_type from public.calendar_events where id = $1`, [id])).rows[0].event_type;
  const plain = await scalar(u.ytCore, `select public.event_suggest('Eski çağrı', '2027-01-05', '')`);
  assert.equal(await type(plain), "face_to_face");
  const yt = await scalar(u.ytCore, `select public.event_suggest('Code Cast', '2027-01-06', '', 'youtube')`);
  assert.equal(await type(yt), "youtube");
  const online = await scalar(u.ambassador, `select public.event_add('Webinar', '2027-01-07', '', 'online')`);
  assert.equal(await type(online), "online");
  assert.match(await err(u.ytCore, `select public.event_suggest('X', '2027-01-08', '', 'party')`), /INVALID_EVENT_TYPE/);
  assert.match(await err(u.ambassador, `select public.event_add('X', '2027-01-08', '', null)`), /INVALID_EVENT_TYPE/);

  // Suggester changes their own pending one; others can't; ambassador any.
  assert.equal(await err(u.ytCore, `select public.event_set_type($1, 'online')`, [yt]), null);
  assert.equal(await type(yt), "online");
  assert.match(await err(u.medCore, `select public.event_set_type($1, 'youtube')`, [yt]), /NOT_ALLOWED/);
  assert.match(await err(u.ytCore, `select public.event_set_type($1, 'youtube')`, [online]), /NOT_ALLOWED/);
  assert.match(await err(u.ytCore, `select public.event_set_type($1, 'party')`, [yt]), /INVALID_EVENT_TYPE/);
  assert.equal(await err(u.ambassador, `select public.event_review($1, true)`, [yt]), null);
  assert.match(await err(u.ytCore, `select public.event_set_type($1, 'youtube')`, [yt]), /NOT_ALLOWED/);
  assert.equal(await err(u.ambassador, `select public.event_set_type($1, 'youtube')`, [yt]), null);
  assert.equal(await type(yt), "youtube");
});

test("calendar: event time and online meeting link (0028)", async () => {
  const online = await scalar(
    u.ambassador,
    `select public.event_add('Online sohbet', '2027-01-05', '', 'online', '19:30', 'https://meet.google.com/abc')`,
  );
  const f2f = await scalar(
    u.ambassador,
    `select public.event_add('Atölye', '2027-01-06', '', 'face_to_face', '14:00', 'https://meet.google.com/x')`,
  );
  const ev = async (id) => (await rows(u.member, `select event_time, meeting_url from public.calendar_events where id = $1`, [id]))[0];
  assert.deepEqual(await ev(online), { event_time: "19:30:00", meeting_url: "https://meet.google.com/abc" });
  // Face-to-face events keep no link (their venue comes from Organizasyon).
  assert.deepEqual(await ev(f2f), { event_time: "14:00:00", meeting_url: null });

  assert.match(
    await err(u.ambassador, `select public.event_add('X', '2027-01-07', '', 'online', null, 'javascript:alert(1)')`),
    /INVALID_URL/,
  );
  const mine = await scalar(u.ytCore, `select public.event_suggest('Yayın', '2027-01-08', '', 'youtube', '20:00', 'https://youtu.be/x')`);

  // Editing: the ambassador and assistant any; a suggester only their pending one.
  assert.equal(await err(u.ytCore, `select public.event_set_details($1, '21:00', 'https://youtu.be/y')`, [mine]), null);
  assert.match(await err(u.ytCore, `select public.event_set_details($1, '10:00', null)`, [online]), /NOT_ALLOWED/);
  assert.match(await err(u.member, `select public.event_set_details($1, '10:00', null)`, [online]), /NOT_ALLOWED/);
  assert.equal(await err(u.assistant, `select public.event_set_details($1, '10:00', 'https://zoom.us/j/1')`, [online]), null);
  assert.deepEqual(await ev(online), { event_time: "10:00:00", meeting_url: "https://zoom.us/j/1" });
  assert.match(await err(u.ambassador, `select public.event_set_details($1, null, 'ftp://x')`, [online]), /INVALID_URL/);
});
