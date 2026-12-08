// Cover photos for YouTube links (migration 0011), on a local Postgres.
// Run: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./helpers/db.mjs";
import { coverImage, youtubeVideoId } from "../src/lib/youtube-url.ts";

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
