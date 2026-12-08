// Marks the connected database as the DEVELOPMENT project. Only then can
// test users (@hsdhitit.test) be created; the database rejects them elsewhere.
// Never run this against the production project.
// Usage: npm run db:mark-dev -- <proje-ref>
import { connectDb, projectRefs } from "./lib/db.mjs";

const ref = process.argv[2];
const { apiRef, dbRef } = projectRefs();

if (!ref || ref !== apiRef || ref !== dbRef) {
  console.error(
    `Proje ref eşleşmedi. .env.local içindeki proje: URL=${apiRef ?? "?"}, DB=${dbRef ?? "?"}.\n` +
      "Kullanım: npm run db:mark-dev -- <proje-ref>  (sadece geliştirme projesi için)",
  );
  process.exit(1);
}

const sql = connectDb();
try {
  await sql`
    insert into private.settings (key, value) values ('environment', 'dev')
    on conflict (key) do update set value = excluded.value`;
  console.log(`${ref} geliştirme projesi olarak işaretlendi. Test kullanıcıları oluşturulabilir.`);
} finally {
  await sql.end();
}
