// Applies supabase/migrations/*.sql in order, each once, each in a transaction.
// Usage: npm run db:migrate
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";
import { requireEnv } from "./lib/env.mjs";

const dir = "supabase/migrations";
const sql = postgres(requireEnv("DATABASE_URL"), { ssl: "require", max: 1, onnotice: () => {} });

try {
  await sql`create schema if not exists private`;
  await sql`
    create table if not exists private.applied_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`;

  const applied = new Set(
    (await sql`select name from private.applied_migrations`).map((r) => r.name),
  );
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const pending = files.filter((f) => !applied.has(f));

  if (pending.length === 0) console.log("Veritabanı güncel.");

  for (const file of pending) {
    const body = await readFile(`${dir}/${file}`, "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into private.applied_migrations (name) values (${file})`;
    });
    console.log(`Uygulandı: ${file}`);
  }
} catch (err) {
  console.error("Migration hatası:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
