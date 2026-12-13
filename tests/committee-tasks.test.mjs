// Committee tasks (PR, Teknik), mentor suggestions and project ideas (0019),
// the assistant's member management and report notes (0018).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};
let pr, technical;

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.prHead = await t.addUser({ email: "prbaskan@x.com", committees: { pr: "head" } });
  u.prCore = await t.addUser({ email: "prcore@x.com", committees: { pr: "core" } });
  u.prCore2 = await t.addUser({ email: "prcore2@x.com", committees: { pr: "vice_head" } });
  u.techHead = await t.addUser({ email: "teknikbaskan@x.com", committees: { technical: "head" } });
  u.techCore = await t.addUser({ email: "teknikcore@x.com", committees: { technical: "core" } });
  u.member = await t.addUser({ email: "uye@x.com" });
  pr = await t.committeeId("pr");
  technical = await t.committeeId("technical");
});

const scalar = async (user, sql, params = []) => {
  const { rows } = await t.as(user, () => t.db.query(sql, params));
  return Object.values(rows[0])[0];
};
const err = (user, sql, params = []) => t.rpcError(user, sql, params);
const addTask = (user, committee, assignee, title = "Afiş hazırla") =>
  err(user, `select public.task_add($1, $2, 'Detay', 'Bahar Zirvesi', $3, '2026-12-20')`,
    [committee, title, assignee]);

test("only the committee head (or the ambassador) assigns tasks, to committee members", async () => {
  assert.equal(await addTask(u.prHead, pr, u.prCore), null);
  assert.equal(await addTask(u.ambassador, pr, u.prCore2, "Basın bülteni"), null);
  for (const who of [u.prCore, u.prCore2, u.assistant, u.member, u.techHead]) {
    assert.match(await addTask(who, pr, u.prCore) ?? "", /NOT_ALLOWED/);
  }
  // The assignee must be in the committee.
  assert.match(await addTask(u.prHead, pr, u.member) ?? "", /INVALID_ASSIGNEE/);
  assert.match(await addTask(u.prHead, pr, u.techCore) ?? "", /INVALID_ASSIGNEE/);
  assert.match(await addTask(u.prHead, pr, u.prCore, "  ") ?? "", /INVALID_TITLE/);
});

test("only the head edits or deletes; assignee moves status; members comment", async () => {
  const id = await scalar(u.prHead,
    `select public.task_add($1, 'Röportaj', '', '', $2, null)`, [pr, u.prCore]);

  const update = (who) => err(who,
    `select public.task_update($1, 'Röportaj 2', 'yeni', 'Etkinlik', $2, null)`, [id, u.prCore2]);
  for (const who of [u.prCore, u.prCore2, u.member, u.assistant]) {
    assert.match(await update(who) ?? "", /NOT_ALLOWED/);
  }
  assert.equal(await update(u.prHead), null);
  // Reassigned to prCore2: now prCore cannot move it, prCore2 can.
  assert.match(await err(u.prCore, `select public.task_set_status($1, 'started')`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.prCore2, `select public.task_set_status($1, 'started')`, [id]), null);
  assert.equal(await err(u.prCore2, `select public.task_set_status($1, 'done')`, [id]), null);
  assert.match(await err(u.prCore2, `select public.task_set_status($1, 'bitti')`, [id]) ?? "", /INVALID_STATUS/);
  assert.match(await err(u.member, `select public.task_set_status($1, 'assigned')`, [id]) ?? "", /NOT_ALLOWED/);

  // Comments: committee members and the ambassador; not outsiders.
  assert.equal(await err(u.prCore, `select public.task_comment_add($1, 'Başladım')`, [id]), null);
  assert.equal(await err(u.ambassador, `select public.task_comment_add($1, 'Süper')`, [id]), null);
  assert.match(await err(u.member, `select public.task_comment_add($1, 'Ben de')`, [id]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.techCore, `select public.task_comment_add($1, 'Ben de')`, [id]) ?? "", /NOT_ALLOWED/);
  assert.match(await err(u.prCore, `select public.task_comment_add($1, '  ')`, [id]) ?? "", /INVALID_BODY/);

  // Everyone with access reads tasks and comments.
  const seen = await t.as(u.member, () => t.db.query(
    `select count(*)::int n from public.committee_task_comments where task_id = $1`, [id]));
  assert.equal(seen.rows[0].n, 2);

  // A comment: deleted by its author or the head, not by others.
  const cid = await scalar(u.prCore2, `select public.task_comment_add($1, 'not')`, [id]);
  assert.match(await err(u.prCore, `select public.task_comment_delete($1)`, [cid]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.prHead, `select public.task_comment_delete($1)`, [cid]), null);

  for (const who of [u.prCore2, u.member]) {
    assert.match(await err(who, `select public.task_delete($1)`, [id]) ?? "", /NOT_ALLOWED/);
  }
  assert.equal(await err(u.prHead, `select public.task_delete($1)`, [id]), null);
});

test("Teknik: GitHub link by the assignee or head, http(s) only", async () => {
  const id = await scalar(u.techHead,
    `select public.task_add($1, 'API', '', '', $2, null)`, [technical, u.techCore]);
  const set = (who, url) => err(who, `select public.task_set_github($1, $2)`, [id, url]);
  assert.equal(await set(u.techCore, "https://github.com/hsd/api"), null);
  assert.match(await set(u.techCore, "javascript:alert(1)") ?? "", /INVALID_URL/);
  assert.match(await set(u.member, "https://github.com/x") ?? "", /NOT_ALLOWED/);
  assert.match(await set(u.prHead, "https://github.com/x") ?? "", /NOT_ALLOWED/);
  assert.equal(await set(u.techHead, ""), null);
  const { rows } = await t.db.query(`select github_url from public.committee_tasks where id = $1`, [id]);
  assert.equal(rows[0].github_url, null);
});

test("mentor suggestions: anyone suggests; suggester or Teknik head deletes", async () => {
  const add = (who, url = "https://linkedin.com/in/ayse") =>
    scalar(who, `select public.mentor_suggest('Ayşe Y.', $1, 'Flutter atölyesi')`, [url]);
  const a = await add(u.member);
  const b = await add(u.prCore);
  assert.match(await err(u.member, `select public.mentor_suggest('X', 'javascript:1', '')`) ?? "", /INVALID_URL/);
  assert.match(await err(u.member, `select public.mentor_suggest(' ', '', '')`) ?? "", /INVALID_NAME/);
  assert.match(await err(u.techCore, `select public.mentor_delete($1)`, [b]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.techHead, `select public.mentor_delete($1)`, [b]), null);
  assert.equal(await err(u.member, `select public.mentor_delete($1)`, [a]), null);
});

test("project ideas: anyone adds; similar-project info by suggester or Teknik committee", async () => {
  const id = await scalar(u.member, `select public.project_idea_add('Kampüs botu', 'Discord botu')`);
  const setSimilar = (who, has, url) =>
    err(who, `select public.project_idea_set_similar($1, $2, $3, 'not')`, [id, has, url]);
  assert.equal(await setSimilar(u.techCore, true, "https://github.com/benzer"), null);
  assert.equal(await setSimilar(u.member, false, ""), null);
  assert.match(await setSimilar(u.prCore, true, "https://x.com") ?? "", /NOT_ALLOWED/);
  assert.match(await setSimilar(u.techCore, true, "ftp://x") ?? "", /INVALID_URL/);
  assert.match(await err(u.techCore, `select public.project_idea_delete($1)`, [id]) ?? "", /NOT_ALLOWED/);
  assert.equal(await err(u.techHead, `select public.project_idea_delete($1)`, [id]), null);
});

test("assistant manages members directly, but never the ambassador's account", async () => {
  const youtube = await t.committeeId("youtube");
  assert.equal(await err(u.assistant, `select public.admin_set_global_role($1, 'ambassador_assistant')`,
    [u.member]), null);
  assert.equal(await err(u.assistant, `select public.admin_set_global_role($1, 'member')`, [u.member]), null);
  assert.equal(await err(u.assistant, `select public.admin_set_committee_role($1, $2, 'core')`,
    [u.member, youtube]), null);
  assert.equal(await err(u.assistant, `select public.admin_set_active($1, false)`, [u.member]), null);
  assert.equal(await err(u.assistant, `select public.admin_set_active($1, true)`, [u.member]), null);
  assert.equal(await err(u.assistant, `select public.set_temporary_password($1, 'gecici-sifre-1')`,
    [u.member]), null);

  // Never the ambassador.
  assert.match(await err(u.assistant, `select public.set_temporary_password($1, 'gecici-sifre-1')`,
    [u.ambassador]) ?? "", /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await err(u.assistant, `select public.admin_set_committee_role($1, $2, 'core')`,
    [u.ambassador, youtube]) ?? "", /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await err(u.assistant, `select public.admin_set_global_role($1, 'member')`,
    [u.ambassador]) ?? "", /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await err(u.assistant, `select public.admin_set_active($1, false)`,
    [u.ambassador]) ?? "", /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await err(u.assistant, `select public.admin_uninvite('elci@x.com')`) ?? "",
    /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
  assert.match(await err(u.assistant, `select public.transfer_ambassador($1)`, [u.member]) ?? "",
    /NOT_ALLOWED/);
  // Nor themselves.
  assert.match(await err(u.assistant, `select public.set_temporary_password($1, 'gecici-sifre-1')`,
    [u.assistant]) ?? "", /CANNOT_CHANGE_SELF_OR_AMBASSADOR/);
});

test("report notes on the dashboard are readable by everyone", async () => {
  await t.as(u.ambassador, () =>
    t.db.query(`select public.note_add('leaders', null, 'report', 'Aylık rapor')`));
  await t.as(u.ambassador, () =>
    t.db.query(`select public.note_add('leaders', null, 'note', 'Sadece liderler')`));
  const { rows } = await t.as(u.techCore, () => t.db.query(`select kind from public.dashboard_notes`));
  assert.deepEqual(rows.map((r) => r.kind), ["report"]);
});
