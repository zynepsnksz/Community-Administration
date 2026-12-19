// Cover photos for YouTube links (migration 0011), on a local Postgres.
// Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";
import { coverImage, youtubeVideoId } from "../src/lib/youtube-url.ts";
import { extractOgImage, isMediumArticleUrl, isMediumImageUrl } from "../src/lib/medium-cover.ts";

let t;
const u = {};
let linkId;
const COVER = "https://abc.supabase.co/storage/v1/object/public/covers/youtube/x.jpg?v=1";

before(async () => {
  t = await createTestDb();
  u.ambassador = await t.addUser({ email: "elci@x.com", globalRole: "ambassador" });
  u.ytHead = await t.addUser({ email: "ytbaskan@x.com", committees: { youtube: "head" } });
  u.medHead = await t.addUser({ email: "medbaskan@x.com", committees: { medium: "head" } });
  u.member = await t.addUser({ email: "uye@x.com" });
  const youtube = await t.committeeId("youtube");
  const { rows } = await t.db.query(
    `insert into public.archive_links (kind, committee_id, title, url)
     values ('youtube', $1, 'Code Cast: Ayten Binay', 'https://www.youtube.com/watch?v=tgt9YE41KZg') returning id`,
    [youtube]);
  linkId = rows[0].id;
});

const setCover = (user, url) => t.rpcError(user, `select public.link_set_cover($1, $2)`, [linkId, url]);
const cover = async () =>
  (await t.db.query(`select cover_url from public.archive_links where id = $1`, [linkId])).rows[0].cover_url;

test("only those who edit YouTube links set or remove a cover", async () => {
  assert.match(await setCover(u.member, COVER), /NOT_ALLOWED/);
  assert.match(await setCover(u.medHead, COVER), /NOT_ALLOWED/);
  assert.match(await setCover(null, COVER), /permission denied/);
  assert.equal(await setCover(u.ytHead, COVER), null);
  assert.equal(await cover(), COVER);
  assert.equal(await setCover(u.ambassador, null), null);
  assert.equal(await cover(), null);
});

test("a cover must be an image in the covers bucket", async () => {
  for (const bad of ["javascript:alert(1)", "https://evil.example/x.jpg", "http://abc.supabase.co/storage/v1/object/public/covers/a.jpg"]) {
    assert.match(await setCover(u.ytHead, bad), /INVALID_URL/, bad);
  }
  await assert.rejects(
    t.db.query(`update public.archive_links set cover_url = 'https://evil.example/x.jpg' where id = $1`, [linkId]),
    /archive_links_cover_url_check/);
});

test("uploads are allowed only under youtube/ and only with link.update there", async () => {
  const allowed = async (user, name) =>
    (await t.as(user, () => t.db.query(`select public.cover_upload_allowed($1) ok`, [name]))).rows[0].ok;
  assert.equal(await allowed(u.ytHead, "youtube/abc.jpg"), true);
  assert.equal(await allowed(u.ambassador, "youtube/abc.jpg"), true);
  assert.equal(await allowed(u.ytHead, "medium/abc.jpg"), false);
  assert.equal(await allowed(u.medHead, "youtube/abc.jpg"), false);
  assert.equal(await allowed(u.member, "youtube/abc.jpg"), false);
});

test("video ids and default covers come from any YouTube link shape", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=tgt9YE41KZg",
    "https://youtu.be/tgt9YE41KZg?si=abc",
    "https://www.youtube.com/live/tgt9YE41KZg?si=cssiU0wFy_RNTQ7u",
    "https://m.youtube.com/shorts/tgt9YE41KZg",
  ]) {
    assert.equal(youtubeVideoId(url), "tgt9YE41KZg", url);
  }
  assert.equal(youtubeVideoId("https://example.com/watch?v=tgt9YE41KZg"), null);
  assert.equal(coverImage("https://youtu.be/tgt9YE41KZg", null), "https://i.ytimg.com/vi/tgt9YE41KZg/hqdefault.jpg");
  assert.equal(coverImage("https://youtu.be/tgt9YE41KZg", COVER), COVER);
  assert.equal(coverImage("https://drive.google.com/x", null), null);
});

// Medium post covers (migration 0016).
test("Medium covers: only Medium leads set them, only Storage or Medium images", async () => {
  const { rows } = await t.db.query(
    `insert into public.medium_posts (title, author_name, status, url, published_at)
     values ('Merge Sort', 'HSD Hitit', 'published', 'https://medium.com/x/merge-sort-1', now()) returning id`);
  const id = rows[0].id;
  const set = (user, url) => t.rpcError(user, `select public.medium_post_set_cover($1, $2)`, [id, url]);
  const MIRO = "https://miro.medium.com/v2/resize:fit:1200/1*abc.png";
  const STORED = "https://abc.supabase.co/storage/v1/object/public/covers/medium/x.jpg?v=1";

  assert.match(await set(u.member, MIRO), /NOT_ALLOWED/);
  assert.match(await set(u.ytHead, MIRO), /NOT_ALLOWED/);
  assert.match(await set(null, MIRO), /permission denied/);
  assert.equal(await set(u.medHead, MIRO), null);
  assert.equal(await set(u.ambassador, STORED), null);
  for (const bad of [
    "https://evil.example/x.jpg",
    "https://miro.medium.com.evil.example/x.jpg",
    "https://abc.supabase.co/storage/v1/object/public/covers/youtube/x.jpg",
    "javascript:alert(1)",
  ]) {
    assert.match(await set(u.medHead, bad), /INVALID_URL/, bad);
  }
  await assert.rejects(
    t.db.query(`update public.medium_posts set cover_url = 'https://evil.example/x.jpg' where id = $1`, [id]),
    /medium_posts_cover_url_check/);

  const listed = await t.as(u.member, () => t.db.query(`select cover_url from public.medium_published() where id = $1`, [id]));
  assert.equal(listed.rows[0].cover_url, STORED);
});

test("Medium cover uploads only under medium/ and only for Medium leads", async () => {
  const allowed = async (user, name) =>
    (await t.as(user, () => t.db.query(`select public.cover_upload_allowed($1) ok`, [name]))).rows[0].ok;
  assert.equal(await allowed(u.medHead, "medium/abc.jpg"), true);
  assert.equal(await allowed(u.ambassador, "medium/abc.jpg"), true);
  assert.equal(await allowed(u.member, "medium/abc.jpg"), false);
  assert.equal(await allowed(u.ytHead, "medium/abc.jpg"), false);
  assert.equal(await allowed(u.medHead, "other/abc.jpg"), false);
});

test("only Medium pages are fetched and only Medium images kept", () => {
  assert.equal(isMediumArticleUrl("https://medium.com/huawei-student-developers-turkiye/x-1"), true);
  assert.equal(isMediumArticleUrl("https://hsd.medium.com/x"), true);
  for (const bad of ["http://medium.com/x", "https://medium.com.evil.example/x", "https://evilmedium.com/x",
    "https://user:pw@medium.com/x", "https://medium.com:8443/x", "https://127.0.0.1/x", "file:///etc/passwd"]) {
    assert.equal(isMediumArticleUrl(bad), false, bad);
  }
  assert.equal(isMediumImageUrl("https://miro.medium.com/v2/1*a.png"), true);
  assert.equal(isMediumImageUrl("https://cdn-images-1.medium.com/max/1200/1*a.png"), true);
  assert.equal(isMediumImageUrl("https://evil.example/a.png"), false);
  assert.equal(isMediumImageUrl("http://miro.medium.com/a.png"), false);

  const html = `<head><meta name="twitter:image:src" content="https://evil.example/x.png">
    <meta property="og:image" content="https://miro.medium.com/v2/resize:fit:1200/1*abc.png?a=1&amp;b=2"></head>`;
  assert.equal(extractOgImage(html), "https://miro.medium.com/v2/resize:fit:1200/1*abc.png?a=1&b=2");
  assert.equal(extractOgImage(`<meta property="og:image" content="https://evil.example/x.png">`), null);
  assert.equal(extractOgImage("<p>no meta</p>"), null);
});

// Migration 0023: the author of an unpublished post adds its cover.
test("Medium covers: the author sets the cover of their own unpublished post", async () => {
  const id = await t.as(u.member, async () =>
    (await t.db.query(`select public.medium_post_add('Yığınlar', 'Üye', 'https://docs.google.com/x')`)).rows[0].medium_post_add);
  const STORED = "https://abc.supabase.co/storage/v1/object/public/covers/medium/" + id + ".jpg?v=1";
  const set = (user) => t.rpcError(user, `select public.medium_post_set_cover($1, $2)`, [id, STORED]);
  const allowed = async (user, name) =>
    (await t.as(user, () => t.db.query(`select public.cover_upload_allowed($1) ok`, [name]))).rows[0].ok;

  assert.equal(await allowed(u.member, `medium/${id}.jpg`), true);
  assert.equal(await allowed(u.member, `medium/${id}.gif`), false);
  assert.equal(await allowed(u.member, "medium/not-a-uuid.jpg"), false);
  assert.equal(await allowed(u.ytHead, `medium/${id}.jpg`), false);
  assert.equal(await set(u.member), null);
  assert.match(await set(u.ytHead), /NOT_ALLOWED/);

  // Once published, only Medium leads change it.
  await t.db.query(`update public.medium_posts set status = 'published', url = 'https://medium.com/x/y-1', published_at = now() where id = $1`, [id]);
  assert.equal(await allowed(u.member, `medium/${id}.jpg`), false);
  assert.match(await set(u.member), /NOT_ALLOWED/);
  assert.equal(await set(u.medHead), null);
});
