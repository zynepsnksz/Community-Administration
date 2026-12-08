import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Eksik ortam değişkeni: ${name} (.env.local dosyasına ekle)`);
    process.exit(1);
  }
  return value;
}
