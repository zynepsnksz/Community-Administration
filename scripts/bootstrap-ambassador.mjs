// Sets up the first ambassador on a fresh database: invites the email,
// creates the account with a temporary password and gives it the ambassador
// role. The ambassador must pick a new password on first sign-in, then
// manages everyone else from the site.
// Usage: npm run bootstrap:ambassador -- someone@gmail.com "Ad Soyad"
import { connectDb, ensureAccount, generateTemporaryPassword } from "./lib/db.mjs";

const email = process.argv[2]?.trim().toLowerCase();
const fullName = process.argv[3] ?? "";
if (!email) {
  console.error('Kullanım: npm run bootstrap:ambassador -- e-posta@ornek.com "Ad Soyad"');
  process.exit(1);
}

const sql = connectDb();
try {
  const [current] = await sql`select email from public.profiles where global_role = 'ambassador'`;
  if (current && current.email !== email) {
    console.error(`Zaten bir elçi var: ${current.email}. Elçi devri siteden yapılır.`);
    process.exit(1);
  }

  const password = generateTemporaryPassword();
  const id = await ensureAccount(sql, { email, full_name: fullName, password });

  // After the password is set, because a password change clears the flag.
  await sql`
    update public.profiles
    set global_role = 'ambassador',
        approval_status = 'approved',
        is_active = true,
        must_change_password = true,
        full_name = coalesce(nullif(${fullName}, ''), full_name)
    where id = ${id}`;

  console.log(`${email} artık Kampüs Elçisi.`);
  console.log(`Geçici şifre: ${password}`);
  console.log("İlk girişte yeni şifre belirlemesi istenecek.");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
