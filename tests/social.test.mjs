// Sosyal Medya (0020): unassigned and automatic tasks, design requests,
// shared checkboxes, event form links, templates.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};
let social, pr;

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.smHead = await t.addUser({ email: "smbaskan@x.com", committees: { "social-media": "head" } });
  u.smCore = await t.addUser({ email: "smcore@x.com", committees: { "social-media": "core" } });
  u.techHead = await t.addUser({ email: "teknik@x.com", committees: { technical: "head" } });
  u.techCore = await t.addUser({ email: "teknikcore@x.com", committees: { technical: "core" } });
  u.medHead = await t.addUser({ email: "medium@x.com", committees: { medium: "head" } });
  u.ytHead = await t.addUser({ email: "yt@x.com", committees: { youtube: "head" } });
  u.member = await t.addUser({ email: "uye@x.com" });
  social = await t.committeeId("social-media");
  pr = await t.committeeId("pr");
});

const err = (user, sql, params = []) => t.rpcError(user, sql, params);
const scalar = async (user, sql, params = []) => {
  const { rows } = await t.as(user, () => t.db.query(sql, params));
  return Object.values(rows[0])[0];
};
const tasksFor = async (committee, source) =>
  (await t.db.query(
    `select * from public.committee_tasks where committee_id = $1 and source = $2 order by created_at`,
    [committee, source])).rows;

test("design request: other heads ask, task arrives unassigned; the SM head assigns it", async () => {
  const technical = await t.committeeId("technical");
  assert.match(await err(u.techCore, `select public.design_request($1, 'Afiş', '', '', null)`, [technical]) ?? "",
    /NOT_ALLOWED/);
  assert.match(await err(u.techHead, `select public.design_request($1, 'Afiş', '', '', null)`,
    [await t.committeeId("medium")]) ?? "", /NOT_ALLOWED/);
  const id = await scalar(u.techHead,
    `select public.design_request($1, 'Hackathon afişi', 'A4', 'Hackathon', '2026-12-30')`, [technical]);
  const [task] = (await t.db.query(`select * from public.committee_tasks where id = $1`, [id])).rows;
  assert.equal(task.status, "new");
  assert.equal(task.assignee_id, null);
  assert.equal(task.committee_id, social);

  // The requester comments; the assignee cannot be set by others.
  assert.equal(await err(u.techHead, `select public.task_comment_add($1, 'Logo büyük olsun')`, [id]), null);
  assert.match(await err(u.smCore, `select public.task_assign($1, $2)`, [id, u.smCore]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.smCore, `select public.task_set_status($1, 'started')`, [id]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.smHead, `select public.task_assign($1, $2)`, [id, u.techCore]) ?? "",
    /INVALID_ASSIGNEE/);
  assert.equal(await err(u.smHead, `select public.task_assign($1, $2)`, [id, u.smCore]), null);
  const [assigned] = (await t.db.query(`select * from public.committee_tasks where id = $1`, [id])).rows;
  assert.equal(assigned.status, "assigned");
  assert.ok(assigned.assigned_at);

  assert.equal(await err(u.smCore, `select public.task_set_status($1, 'done')`, [id]), null);
  const [done] = (await t.db.query(`select * from public.committee_tasks where id = $1`, [id])).rows;
  assert.ok(done.completed_at);
  assert.equal(await err(u.smCore, `select public.task_set_status($1, 'started')`, [id]), null);
  const [again] = (await t.db.query(`select completed_at from public.committee_tasks where id = $1`, [id])).rows;
  assert.equal(again.completed_at, null);
});

test("approved events create a post task (SM) and an announcement task (PR), once", async () => {
  await t.as(u.ambassador, () => t.db.query(`select public.event_add('Bahar Zirvesi', '2027-03-10', 'Kayıt formu')`));
  const sm = await tasksFor(social, "event");
  const prTasks = await tasksFor(pr, "event");
  assert.equal(sm.length, 1);
  assert.equal(prTasks.length, 1);
  assert.equal(sm[0].status, "new");
  assert.equal(sm[0].due_date.toISOString?.().slice(0, 10) ?? sm[0].due_date, "2027-03-10");

  // A suggestion creates nothing until approved.
  const sid = await scalar(u.techHead, `select public.event_suggest('Atölye', '2027-04-01', '')`);
  assert.equal((await tasksFor(social, "event")).length, 1);
  await t.as(u.ambassador, () => t.db.query(`select public.event_review($1, true)`, [sid]));
  assert.equal((await tasksFor(social, "event")).length, 2);
});

test("published Medium post and scheduled YouTube broadcast create SM tasks", async () => {
  await t.db.query(`insert into public.medium_posts (title, author_name, status, url, published_at)
                    values ('Yazı', 'Ayşe', 'published', 'https://medium.com/x', now())`);
  const medium = await tasksFor(social, "medium");
  assert.equal(medium.length, 1);
  assert.match(medium[0].title, /Medium yazısını paylaş: Yazı/);

  const sid = (await t.db.query(
    `insert into public.yt_suggestions (speaker_full_name, linkedin_url, can_moderate, suggested_by, status)
     values ('Konuk Kişi', '', false, $1, 'scheduling') returning id`, [u.ytHead])).rows[0].id;
  await t.db.query(`update public.yt_suggestions set scheduled_at = '2027-01-15T19:00:00+03:00' where id = $1`, [sid]);
  await t.db.query(`update public.yt_suggestions set scheduled_at = '2027-01-20T19:00:00+03:00' where id = $1`, [sid]);
  const yt = await tasksFor(social, "youtube");
  assert.equal(yt.length, 1);
  const due = yt[0].due_date instanceof Date ? yt[0].due_date.toISOString().slice(0, 10) : yt[0].due_date;
  assert.equal(due, "2027-01-20");
});

test("shared on LinkedIn / Instagram: committee members tick it", async () => {
  const [task] = await tasksFor(pr, "event");
  assert.match(await err(u.member, `select public.task_set_shared($1, 'linkedin', true)`, [task.id]) ?? "",
    /NOT_ALLOWED/);
  assert.equal(await err(u.ambassador, `select public.task_set_shared($1, 'linkedin', true)`, [task.id]), null);
  assert.match(await err(u.ambassador, `select public.task_set_shared($1, 'tiktok', true)`, [task.id]) ?? "",
    /INVALID_FIELD/);
  const [row] = (await t.db.query(`select shared_linkedin, shared_instagram from public.committee_tasks where id = $1`,
    [task.id])).rows;
  assert.deepEqual(row, { shared_linkedin: true, shared_instagram: false });
});

test("event form link: ambassador, assistant, heads; http(s) only", async () => {
  const id = (await t.db.query(`select id from public.calendar_events limit 1`)).rows[0].id;
  assert.match(await err(u.member, `select public.event_set_form($1, 'https://forms.gle/x')`, [id]) ?? "",
    /NOT_ALLOWED/);
  assert.equal(await err(u.techHead, `select public.event_set_form($1, 'https://forms.gle/x')`, [id]), null);
  assert.match(await err(u.assistant, `select public.event_set_form($1, 'javascript:1')`, [id]) ?? "", /INVALID_URL/);
  assert.equal(await err(u.assistant, `select public.event_set_form($1, '')`, [id]), null);
});

test("templates: SM committee adds, head or adder deletes, everyone reads", async () => {
  assert.match(await err(u.member, `select public.template_add('Etkinlik postu', 'https://canva.com/a')`) ?? "",
    /NOT_ALLOWED/);
  const a = await scalar(u.smCore, `select public.template_add('Etkinlik postu', 'https://canva.com/a')`);
  assert.match(await err(u.smCore, `select public.template_add('Story', 'canva.com')`) ?? "", /INVALID_URL/);
  const seen = await t.as(u.member, () => t.db.query(`select title from public.social_templates`));
  assert.equal(seen.rows.length, 1);
  assert.match(await err(u.techHead, `select public.template_delete($1)`, [a]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.smHead, `select public.template_delete($1)`, [a]), null);
});
