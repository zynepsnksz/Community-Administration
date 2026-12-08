// Migration 0005: Medium editorial process. Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";

let t;
const u = {};

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.assistant = await t.addUser({ email: "yardimci@x.com", globalRole: "ambassador_assistant" });
  u.medHead = await t.addUser({ email: "medbaskan@x.com", committees: { medium: "head" } });
  u.medCore = await t.addUser({ email: "medcore@x.com", committees: { medium: "core" } });
  u.ytHead = await t.addUser({ email: "ytbaskan@x.com", committees: { youtube: "head" } });
  u.member = await t.addUser({ email: "uye@x.com" });
});

const err = (user, sql, params) => t.rpcError(user, sql, params);
const one = async (sql, params) => (await t.db.query(sql, params)).rows[0];

async function addPost(user, title = "Bulut Bilişime Giriş", author = "Ayşe Yılmaz") {
  return t.as(user, async () =>
    (await t.db.query(`select public.medium_post_add($1, $2) as id`, [title, author])).rows[0].id);
}

async function visible(user, sql) {
  return t.as(user, async () => (await t.db.query(sql)).rows);
}

test("medium: anyone submits a post; only management and the Medium committee see the process", async () => {
  assert.ok(await addPost(u.medCore));
  assert.ok(await addPost(u.assistant));
  assert.ok(await addPost(u.member, "Üyenin yazısı", "Ali Veli"));
  assert.match(await err(null, `select public.medium_post_add('X', 'Y')`), /permission denied/);
  assert.match(await err(u.medCore, `select public.medium_post_add('  ', 'Y')`), /INVALID_TITLE/);
  assert.match(await err(u.medCore, `select public.medium_post_add('X', ' ')`), /INVALID_NAME/);

  assert.ok((await visible(u.medCore, `select id from public.medium_posts`)).length >= 3);
  assert.ok((await visible(u.ambassador, `select id from public.medium_posts`)).length >= 2);
  assert.equal((await visible(u.member, `select id from public.medium_posts`)).length, 0);
  assert.equal((await visible(u.ytHead, `select id from public.medium_posts`)).length, 0);
});

test("medium: statuses, editor, notes and publishing", async () => {
  const id = await addPost(u.medCore, "Yapay Zekâya Giriş", "Mehmet Demir");
  const update = (user, status, note = "") =>
    err(user, `select public.medium_post_update($1, $2, $3, $4)`, [id, status, u.medCore, note]);

  // A new post waits unassigned; an editor takes it (0013).
  assert.equal((await one(`select status, editor_id from public.medium_posts where id = $1`, [id])).status, "waiting");
  assert.equal(await err(u.medCore, `select public.medium_post_claim($1)`, [id]), null);
  assert.equal(await update(u.medCore, "ready", "Dil kontrolü yapıldı"), null);
  let row = await one(`select status, editor_id, editor_note from public.medium_posts where id = $1`, [id]);
  assert.deepEqual(row, { status: "ready", editor_id: u.medCore, editor_note: "Dil kontrolü yapıldı" });
  assert.match(await update(u.medCore, "published"), /INVALID_STATUS/);
  assert.match(await update(u.member, "approved"), /NOT_ALLOWED/);

  // Revision notes: Medium head and management only.
  assert.match(await err(u.medCore, `select public.medium_post_revision_note($1, 'x')`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.medHead, `select public.medium_post_revision_note($1, ' Girişi kısalt ')`, [id]), null);
  assert.equal((await one(`select revision_note from public.medium_posts where id = $1`, [id])).revision_note,
    "Girişi kısalt");

  // Publishing: only the ambassador and the Medium head (0013), with a link;
  // then every member sees it.
  for (const who of [u.medCore, u.assistant]) {
    assert.match(await err(who, `select public.medium_post_publish($1, 'https://medium.com/@hsd/yz')`, [id]), /NOT_ALLOWED/);
  }
  assert.match(await err(u.medHead, `select public.medium_post_publish($1, 'medium.com/x')`, [id]), /INVALID_URL/);
  assert.equal(await err(u.medHead, `select public.medium_post_publish($1, 'https://medium.com/@hsd/yz')`, [id]), null);
  const seen = await visible(u.member, `select title, author_name, url from public.medium_published()`);
  assert.deepEqual(seen.map((r) => r.title), ["Yapay Zekâya Giriş"]);
  assert.equal(seen[0].author_name, "Mehmet Demir");
  assert.equal(seen[0].url, "https://medium.com/@hsd/yz");

  // Moving it back off "published" (publishers only) removes it from the Medium page.
  assert.match(await update(u.medCore, "revision"), /NOT_ALLOWED/);
  assert.match(await update(u.assistant, "revision"), /NOT_ALLOWED/);
  assert.equal(await update(u.medHead, "revision"), null);
  assert.equal((await visible(u.member, `select id from public.medium_published()`)).length, 0);

  // Deleting: Medium head and management only.
  assert.match(await err(u.medCore, `select public.medium_post_delete($1)`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.medHead, `select public.medium_post_delete($1)`, [id]), null);
});

test("medium: the reviewing editor must be in the Medium committee", async () => {
  const id = await addPost(u.member, "Editör denemesi", "Ali Veli");
  const setEditor = (editor) =>
    err(u.medHead, `select public.medium_post_update($1, 'in_review', $2, '')`, [id, editor]);
  assert.match(await setEditor(u.ytHead), /INVALID_EDITOR/);
  assert.match(await setEditor(u.member), /INVALID_EDITOR/);
  assert.equal(await setEditor(u.medCore), null);
  assert.equal(await setEditor(null), null);
});

test("medium: editors take unassigned posts themselves; a taken post stays theirs", async () => {
  u.medVice ??= await t.addUser({ email: "medyrd@x.com", committees: { medium: "vice_head" } });
  const id = await addPost(u.member, "Boştaki yazı", "Ali Veli");
  const claim = (user) => err(user, `select public.medium_post_claim($1)`, [id]);

  assert.match(await claim(u.member), /NOT_ALLOWED/);
  assert.match(await claim(u.ytHead), /NOT_ALLOWED/);
  assert.equal(await claim(u.medCore), null);
  const row = await one(`select status, editor_id from public.medium_posts where id = $1`, [id]);
  assert.deepEqual(row, { status: "in_review", editor_id: u.medCore });

  assert.match(await claim(u.medVice), /ALREADY_TAKEN/);
  const reassign = (user, editor) =>
    err(user, `select public.medium_post_update($1, 'in_review', $2, '')`, [id, editor]);
  assert.match(await reassign(u.medVice, u.medVice), /NOT_ALLOWED/);
  assert.equal(await reassign(u.medHead, u.medVice), null);
  assert.equal(await reassign(u.ambassador, u.medCore), null);

  // Back to unassigned: no editor.
  assert.match(await err(u.medHead, `select public.medium_post_update($1, 'waiting', $2, '')`, [id, u.medCore]), /INVALID_STATUS/);
  assert.equal(await err(u.medHead, `select public.medium_post_update($1, 'waiting', null, '')`, [id]), null);
  assert.equal(await claim(u.medVice), null);
});

test("medium: the vice head cannot publish", async () => {
  u.medVice ??= await t.addUser({ email: "medyrd@x.com", committees: { medium: "vice_head" } });
  const id = await addPost(u.member, "Yardımcı denemesi", "Ali Veli");
  assert.match(await err(u.medVice, `select public.medium_post_publish($1, 'https://medium.com/x')`, [id]), /NOT_ALLOWED/);
  assert.equal(await err(u.ambassador, `select public.medium_post_publish($1, 'https://medium.com/x')`, [id]), null);
});

test("medium: the Medium head and management fix title, link and author", async () => {
  const id = await addPost(u.member, "Eski başlık", "HSD Hitit");
  await t.as(u.medHead, () => t.db.query(`select public.medium_post_publish($1, 'https://medium.com/a')`, [id]));
  const edit = (user, title, url, author) =>
    err(user, `select public.medium_post_edit($1, $2, $3, $4)`, [id, title, url, author]);

  assert.match(await edit(u.medCore, "X", "https://medium.com/a", "Ali"), /NOT_ALLOWED/);
  assert.match(await edit(u.member, "X", "https://medium.com/a", "Ali"), /NOT_ALLOWED/);
  assert.match(await edit(u.medHead, " ", "https://medium.com/a", "Ali"), /INVALID_TITLE/);
  assert.match(await edit(u.medHead, "X", "https://medium.com/a", " "), /INVALID_NAME/);
  assert.match(await edit(u.medHead, "X", "javascript:alert(1)", "Ali"), /INVALID_URL/);

  assert.equal(await edit(u.medHead, " Yeni başlık ", "https://medium.com/b", " Ayşe   Yılmaz "), null);
  assert.equal(await edit(u.assistant, "Yeni başlık", "https://medium.com/b", "Ayşe Yılmaz"), null);
  const row = await one(`select title, url, author_name, status from public.medium_posts where id = $1`, [id]);
  assert.deepEqual(row, { title: "Yeni başlık", url: "https://medium.com/b", author_name: "Ayşe Yılmaz", status: "published" });
  const seen = await visible(u.member, `select author_name from public.medium_published()`);
  assert.ok(seen.some((r) => r.author_name === "Ayşe Yılmaz"));
});
