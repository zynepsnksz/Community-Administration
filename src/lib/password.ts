import { randomInt } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 8;

// Returns an error code for the form, or null when the pair is acceptable.
export function checkNewPassword(password: string, confirm: string) {
  if (password.length < MIN_PASSWORD_LENGTH) return "password_too_short";
  if (password !== confirm) return "password_mismatch";
  return null;
}

const WORDS = [
  "kare", "nehir", "kalem", "bulut", "defne", "tepe", "ruzgar", "cinar",
  "deniz", "orman", "yildiz", "kitap", "liman", "vadi", "gunes", "ada",
];

// Readable temporary password, e.g. "nehir-kitap-4821". Used once, then the
// user must change it. Also used by scripts/bootstrap-ambassador.mjs.
export function generateTemporaryPassword() {
  const word = () => WORDS[randomInt(WORDS.length)];
  return `${word()}-${word()}-${randomInt(1000, 10000)}`;
}
