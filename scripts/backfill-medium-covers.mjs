// One-off: fills in covers for published Medium posts that have none, from
// each article's own Medium image (og:image). Safe to run again.
// Usage: npm run backfill:medium-covers
import { connectDb } from "./lib/db.mjs";
import { fetchMediumCover } from "../src/lib/medium-cover.ts";

const sql = connectDb();
try {
  const posts = await sql`
    select id, title, url from public.medium_posts
    where status = 'published' and cover_url is null and url is not null`;
  let found = 0;
  for (const post of posts) {
    const image = await fetchMediumCover(post.url);
    if (image) {
      await sql`update public.medium_posts set cover_url = ${image} where id = ${post.id} and cover_url is null`;
      found++;
    }
    console.log(`${image ? "✓" : "–"} ${post.title}`);
  }
  console.log(`${found}/${posts.length} kapak bulundu.`);
} finally {
  await sql.end();
}
