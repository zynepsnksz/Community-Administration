// Organizasyon ve Sponsorluk (0024): automatic event task, venue entry,
// sponsors, sponsorship files.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};
let org;

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.orgHead = await t.addUser({ email: "orgbaskan@x.com", committees: { organization: "head" } });
  u.orgCore = await t.addUser({ email: "orgcore@x.com", committees: { organization: "core" } });
  u.orgCore2 = await t.addUser({ email: "orgcore2@x.com", committees: { organization: "core" } });
  u.prHead = await t.addUser({ email: "pr@x.com", committees: { pr: "head" } });
  u.member = await t.addUser({ email: "uye@x.com" });
  org = await t.committeeId("organization");
});

const err = (user, sql, params = []) => t.rpcError(user, sql, params);
const scalar = async (user, sql, params = []) => {
  const { rows } = await t.as(user, () => t.db.query(sql, params));
  return Object.values(rows[0])[0];
};
const addEvent = (title, date = "2027-03-10") =>
  scalar(u.ambassador, `select public.event_add($1, $2, '')`, [title, date]);

const SPONSOR_ADD = `select public.sponsor_add($1, 'Ayşe', 'ayse@firma.com', $2, $3, '5000 TL', $4, '')`;

test("approved events give Organizasyon an unassigned preparation task, once", async () => {
  const id = await addEvent("Bahar Zirvesi");
  const { rows } = await t.db.query(
    `select * from public.committee_tasks where committee_id = $1 and source = 'event' and source_id = $2`,
    [org, id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "new");
  assert.match(rows[0].title, /Etkinlik hazırlığı: Bahar Zirvesi/);
  // Approving again / changing the date does not duplicate it.
  await t.db.query(`update public.calendar_events set event_date = '2027-03-11' where id = $1`, [id]);
  const again = await t.db.query(
    `select count(*)::int as n from public.committee_tasks where committee_id = $1 and source_id = $2`, [org, id]);
  assert.equal(again.rows[0].n, 1);

  // Suggestions create nothing until approved.
  const sid = await scalar(u.orgCore, `select public.event_suggest('Atölye', '2027-04-01', '')`);
  const none = await t.db.query(`select count(*)::int as n from public.committee_tasks where source_id = $1`, [sid]);
  assert.equal(none.rows[0].n, 0);
});

test("venue: committee members, assistant and ambassador set it; others cannot", async () => {
  const id = await addEvent("Kariyer Günü");
  const sql = `select public.event_logistics_set($1, $2, $3, '')`;
  assert.match(await err(u.member, sql, [id, "A Salonu", true]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.prHead, sql, [id, "A Salonu", true]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.orgCore, sql, [id, "", true]) ?? "", /VENUE_REQUIRED/);
  assert.equal(await err(u.orgCore, sql, [id, "A Salonu", false]), null);
  assert.equal(await err(u.assistant, sql, [id, "A Salonu", true]), null);
  const { rows } = await t.db.query(`select * from public.event_logistics where event_id = $1`, [id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].venue_confirmed, true);
  assert.equal(rows[0].updated_by, u.assistant);

  // Only approved events.
  const sid = await scalar(u.orgCore, `select public.event_suggest('Öneri', '2027-05-01', '')`);
  assert.match(await err(u.orgCore, sql, [sid, "B", true]) ?? "", /EVENT_NOT_FOUND/);

  // Everyone with access reads it.
  const n = await scalar(u.member, `select count(*)::int from public.event_logistics`);
  assert.equal(n, 1);
});

test("sponsors: committee adds and moves stages; outsiders cannot; delete by adder or head", async () => {
  const ev = await addEvent("Hackathon");
  assert.match(await err(u.member, SPONSOR_ADD, ["Firma", ev, "money", "candidate"]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.prHead, SPONSOR_ADD, ["Firma", ev, "money", "candidate"]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.orgCore, SPONSOR_ADD, ["  ", ev, "money", "candidate"]) ?? "", /INVALID_NAME/);
  assert.match(await err(u.orgCore, SPONSOR_ADD, ["Firma", ev, "gold", "candidate"]) ?? "", /INVALID_FIELD/);
  assert.match(await err(u.orgCore, SPONSOR_ADD, ["Firma", ev, "money", "won"]) ?? "", /INVALID_STATUS/);

  const id = await scalar(u.orgCore, SPONSOR_ADD, ["Firma A", ev, "money", "candidate"]);
  assert.equal(await err(u.orgCore2, `select public.sponsor_set_stage($1, 'agreed')`, [id]), null);
  assert.match(await err(u.member, `select public.sponsor_set_stage($1, 'declined')`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.assistant,
    `select public.sponsor_update($1, 'Firma A2', '', '', null, 'venue', 'Salon', 'negotiating', 'not')`, [id]), null);
  const [row] = (await t.db.query(`select * from public.sponsors where id = $1`, [id])).rows;
  assert.equal(row.name, "Firma A2");
  assert.equal(row.stage, "negotiating");
  assert.equal(row.event_id, null);

  // Another core member cannot delete it; the adder and the head can.
  assert.match(await err(u.orgCore2, `select public.sponsor_delete($1)`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.orgCore, `select public.sponsor_delete($1)`, [id]), null);
  const id2 = await scalar(u.orgCore2, SPONSOR_ADD, ["Firma B", null, "product", "contacted"]);
  assert.equal(await err(u.orgHead, `select public.sponsor_delete($1)`, [id2]), null);
  const id3 = await scalar(u.orgCore2, SPONSOR_ADD, ["Firma C", ev, "other", "candidate"]);
  assert.equal(await err(u.ambassador, `select public.sponsor_delete($1)`, [id3]), null);
});

test("sponsorship files: committee adds https links; adder or head deletes", async () => {
  const sql = `select public.sponsorship_file_add($1, $2)`;
  assert.match(await err(u.member, sql, ["Sunum", "https://drive.google.com/x"]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.orgCore, sql, ["Sunum", "javascript:alert(1)"]) ?? "", /INVALID_URL/);
  const id = await scalar(u.orgCore, sql, ["Sponsorluk sunumu", "https://drive.google.com/x"]);
  assert.match(await err(u.orgCore2, `select public.sponsorship_file_delete($1)`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.orgHead, `select public.sponsorship_file_delete($1)`, [id]), null);
  const n = await scalar(u.member, `select count(*)::int from public.sponsorship_files`);
  assert.equal(n, 0);
});
