const TURKISH: Record<string, string> = {
  ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u",
  Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u",
};

// "PR ve Üye İlişkileri" → "pr-ve-uye-iliskileri"
export function slugify(name: string) {
  return name
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (ch) => TURKISH[ch])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
