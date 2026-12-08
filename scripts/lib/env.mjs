import { config } from "dotenv";

// Betikler varsayılan olarak .env.local'ı okur (geliştirme projesi).
// Canlı veritabanı için: ENV_FILE=.env.production.local npm run db:migrate
export const envFile = process.env.ENV_FILE || ".env.local";
export const isProductionEnv = /production/i.test(envFile);

config({ path: envFile, quiet: true, override: true });

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Eksik ortam değişkeni: ${name} (${envFile} dosyasına ekle)`);
    process.exit(1);
  }
  return value;
}
