// Sanal hayvanlar ve puanlar (0025).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";
import { ACCESSORIES, SPECIES, COLORS, canWear, visibleAccessories, happiness } from "../src/lib/pets.ts";

let t;
const u = {};

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yrd@x.com", globalRole: "ambassador_assistant" });
  u.techHead = await t.addUser({ email: "teknik@x.com", committees: { technical: "head" } });
  u.tech = await t.addUser({ email: "uye@x.com", committees: { technical: "core" } });
  u.other = await t.addUser({ email: "diger@x.com", committees: { medium: "core" } });
  await t.db.query(`update public.profiles set full_name = 'Ali Veli' where id = $1`, [u.tech]);
});

const err = (user, sql, params = []) => t.rpcError(user, sql, params);
const rows = async (user, sql, params = []) => (await t.as(user, () => t.db.query(sql, params))).rows;
const board = async () => Object.fromEntries((await rows(u.tech, `select * from public.points_board()`)).map((r) => [r.user_id, r]));

test("catalogue in the app matches the database", async () => {
  const db = (await rows(u.tech, `select * from public.pet_accessories order by sort`)).map((a) => ({
    id: a.id, name: a.name, slot: a.slot, minPoints: a.min_points, seasonMonths: a.season_months,
  }));
  assert.deepEqual(db, ACCESSORIES);
  // Species and colours accepted by the database are exactly the app's.
  for (const s of SPECIES) assert.equal(await err(u.other, `select public.pet_adopt($1, 'X', 'gray')`, [s.id]), null);
  for (const c of COLORS) assert.equal(await err(u.other, `select public.pet_adopt('cat', 'X', $1)`, [c.id]), null);
  assert.match(await err(u.other, `select public.pet_adopt('dragon', 'X', 'gray')`) ?? "", /INVALID_SPECIES/);
  assert.match(await err(u.other, `select public.pet_adopt('cat', '', 'gray')`) ?? "", /INVALID_PET_NAME/);
});

test("adopt, rename, feed and play; only one pet per person", async () => {
  assert.match(await err(u.tech, `select public.pet_care('feed')`) ?? "", /PET_NOT_FOUND/);
  assert.equal(await err(u.tech, `select public.pet_adopt('fox', 'Pıtırcık', 'orange')`), null);
  assert.equal(await err(u.tech, `select public.pet_adopt('dog', 'Karabaş', 'black')`), null);
  const mine = await rows(u.tech, `select * from public.pets where user_id = $1`, [u.tech]);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].species, "dog");
  assert.equal(await err(u.tech, `select public.pet_care('feed')`), null);
  assert.equal(await err(u.tech, `select public.pet_care('play')`), null);
  assert.match(await err(u.tech, `select public.pet_care('bath')`) ?? "", /INVALID_KIND/);
  // Pets cannot be written directly.
  await assert.rejects(t.as(u.tech, () => t.db.query(`update public.pets set accessories = '{crown}'`)));
});

test("points come from finished tasks, published posts and approved events", async () => {
  const committee = await t.committeeId("technical");
  // Fast task: 15; slow task: 10.
  for (const [title, hours] of [["Hızlı", 2], ["Yavaş", 100]]) {
    await t.db.query(
      `insert into public.committee_tasks (committee_id, title, assignee_id, status, assigned_at, completed_at)
       values ($1, $2, $3, 'done', now() - make_interval(hours => $4), now())`,
      [committee, title, u.tech, hours]);
  }
  // Published post by "ali  VELİ"-style name goes to Ali Veli; editor gets 5.
  await t.db.query(
    `insert into public.medium_posts (title, author_name, status, url, published_at, editor_id)
     values ('Yazı', ' ali  veli ', 'published', 'https://medium.com/a', now(), $1)`, [u.other]);
  // Approved suggestion: 5. Ambassador's own event: nothing.
  const ev = (await rows(u.tech, `select public.event_suggest('Atölye', current_date, '')`))[0].event_suggest;
  await t.as(u.ambassador, () => t.db.query(`select public.event_review($1, true)`, [ev]));
  await t.as(u.ambassador, () => t.db.query(`select public.event_add('Kendi', current_date, '')`)).catch(() => {});

  const b = await board();
  assert.equal(b[u.tech].month_points, 15 + 10 + 20 + 5);
  assert.equal(b[u.tech].total_points, 50);
  assert.equal(b[u.tech].month_place, 1);
  assert.equal(b[u.other].month_points, 5);
  assert.equal(b[u.other].month_place, 2);
  assert.equal(b[u.ambassador], undefined);

  const history = await rows(u.other, `select * from public.points_history($1)`, [u.tech]);
  assert.deepEqual(history.map((h) => h.source).sort(), ["event", "medium", "task", "task"]);
});

test("thank-you points: management to anyone, heads to their own committee", async () => {
  const tech = await t.committeeId("technical");
  const medium = await t.committeeId("medium");
  const award = (by, to, pts, committee) =>
    err(by, `select public.points_award($1, $2, 'Harika iş', $3)`, [to, pts, committee]);

  assert.equal(await award(u.assistant, u.other, 10, null), null);
  assert.equal(await award(u.techHead, u.tech, 5, tech), null);
  assert.match(await award(u.techHead, u.other, 5, medium) ?? "", /NOT_ALLOWED/);   // not their committee
  assert.match(await award(u.techHead, u.other, 5, tech) ?? "", /NOT_ALLOWED/);     // not a member
  assert.match(await award(u.tech, u.other, 5, tech) ?? "", /NOT_ALLOWED/);         // not a head
  assert.match(await award(u.ambassador, u.ambassador, 5, null) ?? "", /INVALID_RECIPIENT/);
  assert.match(await award(u.ambassador, u.tech, 50, null) ?? "", /INVALID_POINTS/);
  assert.match(await err(u.ambassador, `select public.points_award($1, 5, '  ', null)`, [u.tech]) ?? "", /INVALID_REASON/);

  const notes = await rows(u.other, `select title from public.notifications`);
  assert.ok(notes.some((n) => /sana 10 puan verdi/.test(n.title)));

  // The giver or the ambassador takes it back; nobody else.
  const [{ id }] = await rows(u.tech, `select id from public.point_awards where user_id = $1`, [u.other]);
  assert.match(await err(u.techHead, `select public.points_award_delete($1)`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.ambassador, `select public.points_award_delete($1)`, [id]), null);
  await assert.rejects(t.as(u.ambassador, () =>
    t.db.query(`insert into public.point_awards (user_id, points, reason) values ($1, 20, 'x')`, [u.ambassador])));
});

test("accessories: earned by points, one per slot; seasonal only for the top 3 in season", async () => {
  // u.tech has 55 points: bow (25) and bandana (50) yes, sunglasses (100) no.
  assert.equal(await err(u.tech, `select public.pet_set_accessories('{bow,bandana}')`), null);
  assert.match(await err(u.tech, `select public.pet_set_accessories('{sunglasses}')`) ?? "", /ACCESSORY_LOCKED/);
  assert.match(await err(u.tech, `select public.pet_set_accessories('{bow,crown}')`) ?? "", /SLOT_TAKEN/);
  assert.match(await err(u.tech, `select public.pet_set_accessories('{nope}')`) ?? "", /SLOT_TAKEN|LOCKED/);

  const [{ m }] = (await t.db.query(`select extract(month from now() at time zone 'Europe/Istanbul')::int as m`)).rows;
  const inSeason = ACCESSORIES.find((a) => a.seasonMonths?.includes(m) && a.slot === "neck")
    ?? ACCESSORIES.find((a) => a.seasonMonths?.includes(m));
  const outSeason = ACCESSORIES.find((a) => a.seasonMonths && !a.seasonMonths.includes(m));
  // Top 3 (u.tech is first) may wear this season's piece, not another season's.
  assert.equal(await err(u.tech, `select public.pet_set_accessories($1)`, [[inSeason.id]]), null);
  assert.match(await err(u.tech, `select public.pet_set_accessories($1)`, [[outSeason.id]]) ?? "", /LOCKED/);
  // Someone without points is not in the top 3.
  await err(u.techHead, `select public.pet_adopt('cat', 'Tekir', 'gray')`);
  assert.match(await err(u.techHead, `select public.pet_set_accessories($1)`, [[inSeason.id]]) ?? "", /LOCKED/);
});

test("app rules match: canWear, visibleAccessories, happiness", () => {
  const dec = new Date("2026-12-15T12:00:00Z");
  const jul = new Date("2026-07-15T12:00:00Z");
  const scarf = ACCESSORIES.find((a) => a.id === "scarf");
  const crown = ACCESSORIES.find((a) => a.id === "crown");
  const top = { totalPoints: 10, monthPlace: 2, lastMonthPlace: null };
  const low = { totalPoints: 600, monthPlace: 7, lastMonthPlace: 4 };
  assert.equal(canWear(scarf, top, dec), true);
  assert.equal(canWear(scarf, top, jul), false);
  assert.equal(canWear(scarf, low, dec), false);
  assert.equal(canWear(crown, low, jul), true);
  assert.equal(canWear(crown, top, jul), false);
  assert.deepEqual(visibleAccessories(["scarf", "crown", "x"], top, dec), ["scarf"]);
  assert.equal(happiness(dec.toISOString(), dec.toISOString(), dec), 100);
  assert.equal(happiness(null, null, dec), 0);
});
