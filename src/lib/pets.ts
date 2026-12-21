// Sanal hayvanlar ve puanlar: the catalogue and rules, mirroring migration
// 0025 (tests/pets.test.mjs checks they agree). Kept free of imports so Node
// can load it directly in tests.

export type Species = "cat" | "dog" | "rabbit" | "fox" | "penguin" | "canary" | "owl" | "octopus";
export type PetColor = "orange" | "gray" | "black" | "white" | "brown" | "cream" | "yellow";
export type Slot = "head" | "eyes" | "neck" | "back";

export const SPECIES: { id: Species; label: string }[] = [
  { id: "cat", label: "Kedi" },
  { id: "dog", label: "Köpek" },
  { id: "rabbit", label: "Tavşan" },
  { id: "fox", label: "Tilki" },
  { id: "penguin", label: "Penguen" },
  { id: "canary", label: "Kanarya" },
  { id: "owl", label: "Baykuş" },
  { id: "octopus", label: "Ahtapot" },
];

// Main fur colour and a darker shade for ears, tail tips and shadows.
export const COLORS: { id: PetColor; label: string; fur: string; shade: string }[] = [
  { id: "orange", label: "Turuncu", fur: "#F29B4B", shade: "#C96A22" },
  { id: "gray", label: "Gri", fur: "#A3A9B5", shade: "#6E7481" },
  { id: "black", label: "Siyah", fur: "#3B3B45", shade: "#1F1F26" },
  { id: "white", label: "Beyaz", fur: "#F5F3EF", shade: "#CFCAC0" },
  { id: "brown", label: "Kahverengi", fur: "#9A6A45", shade: "#6B4428" },
  { id: "cream", label: "Krem", fur: "#EED9B0", shade: "#C9AE7C" },
  { id: "yellow", label: "Sarı", fur: "#FFD43B", shade: "#E3A008" },
];

export type Accessory = {
  id: string;
  name: string;
  slot: Slot;
  minPoints: number;
  // null: always; otherwise the months (1-12) it can be worn, top 3 only.
  seasonMonths: number[] | null;
};

export const ACCESSORIES: Accessory[] = [
  // Unlocked by total points.
  { id: "bow", name: "Fiyonk", slot: "head", minPoints: 25, seasonMonths: null },
  { id: "roundglasses", name: "Yuvarlak gözlük", slot: "eyes", minPoints: 30, seasonMonths: null },
  { id: "partyhat", name: "Parti şapkası", slot: "head", minPoints: 40, seasonMonths: null },
  { id: "bandana", name: "Bandana", slot: "neck", minPoints: 50, seasonMonths: null },
  { id: "bowtie", name: "Papyon", slot: "neck", minPoints: 60, seasonMonths: null },
  { id: "headphones", name: "Kulaklık", slot: "head", minPoints: 75, seasonMonths: null },
  { id: "backpack", name: "Sırt çantası", slot: "back", minPoints: 80, seasonMonths: null },
  { id: "tie", name: "Kravat", slot: "neck", minPoints: 90, seasonMonths: null },
  { id: "sunglasses", name: "Güneş gözlüğü", slot: "eyes", minPoints: 100, seasonMonths: null },
  { id: "cap", name: "HSD şapkası", slot: "head", minPoints: 120, seasonMonths: null },
  { id: "beanie", name: "Bere", slot: "head", minPoints: 200, seasonMonths: null },
  { id: "heartglasses", name: "Kalpli gözlük", slot: "eyes", minPoints: 200, seasonMonths: null },
  { id: "tophat", name: "Silindir şapka", slot: "head", minPoints: 250, seasonMonths: null },
  { id: "medal", name: "Altın madalya", slot: "neck", minPoints: 250, seasonMonths: null },
  { id: "wizard", name: "Büyücü şapkası", slot: "head", minPoints: 300, seasonMonths: null },
  { id: "cape", name: "Pelerin", slot: "back", minPoints: 350, seasonMonths: null },
  { id: "vrgoggles", name: "VR gözlüğü", slot: "eyes", minPoints: 400, seasonMonths: null },
  { id: "crown", name: "Taç", slot: "head", minPoints: 500, seasonMonths: null },
  { id: "wings", name: "Melek kanatları", slot: "back", minPoints: 600, seasonMonths: null },
  { id: "halo", name: "Hale", slot: "head", minPoints: 750, seasonMonths: null },
  // Seasonal (dönemlik): in their months, for the top 3 of this or last month.
  { id: "newyear", name: "Yılbaşı şapkası", slot: "head", minPoints: 0, seasonMonths: [12, 1] },
  { id: "scarf", name: "Kış atkısı", slot: "neck", minPoints: 0, seasonMonths: [12, 1, 2] },
  { id: "earmuffs", name: "Peluş kulaklık", slot: "head", minPoints: 0, seasonMonths: [12, 1, 2] },
  { id: "heartballoon", name: "Kalp balon", slot: "back", minPoints: 0, seasonMonths: [2] },
  { id: "flowers", name: "Çiçek tacı", slot: "head", minPoints: 0, seasonMonths: [3, 4, 5] },
  { id: "butterfly", name: "Kelebek", slot: "back", minPoints: 0, seasonMonths: [4, 5] },
  { id: "strawhat", name: "Hasır şapka", slot: "head", minPoints: 0, seasonMonths: [6, 7, 8] },
  { id: "floatie", name: "Deniz simidi", slot: "neck", minPoints: 0, seasonMonths: [6, 7, 8] },
  { id: "gradcap", name: "Sonbahar kepi", slot: "head", minPoints: 0, seasonMonths: [9, 10, 11] },
  { id: "leafscarf", name: "Yaprak atkı", slot: "neck", minPoints: 0, seasonMonths: [9, 10, 11] },
  { id: "pumpkin", name: "Balkabağı şapka", slot: "head", minPoints: 0, seasonMonths: [10] },
];

// How points are earned (the SQL in private.point_events() is the source).
export const POINT_RULES: { label: string; points: string }[] = [
  { label: "Komite görevini tamamlamak", points: "10" },
  { label: "Görevi atandıktan sonra 48 saat içinde bitirmek", points: "+5" },
  { label: "Medium yazının yayınlanması (yazara)", points: "20" },
  { label: "Önerdiğin YouTube konuğuyla yayın yapılması", points: "15" },
  { label: "Önerdiğin etkinliğin onaylanması", points: "5" },
  { label: "Elçi, yardımcısı veya komite başkanından teşekkür", points: "1-20" },
];

export const SOURCE_LABELS: Record<string, string> = {
  task: "Görev",
  medium: "Medium yazısı",
  youtube: "YouTube konuğu",
  event: "Etkinlik önerisi",
  award: "Teşekkür",
};

export type Standing = {
  totalPoints: number;
  monthPlace: number | null;
  lastMonthPlace: number | null;
};

// Month (1-12) in Turkey, like the database.
export function turkeyMonth(now: Date) {
  return Number(new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Europe/Istanbul" }).format(now));
}

export const isTop3 = (s: Standing) => (s.monthPlace ?? 99) <= 3 || (s.lastMonthPlace ?? 99) <= 3;

// Same rule as private.can_wear().
export function canWear(a: Accessory, s: Standing, now: Date) {
  if (s.totalPoints < a.minPoints) return false;
  if (a.seasonMonths === null) return true;
  return a.seasonMonths.includes(turkeyMonth(now)) && isTop3(s);
}

// What a pet shows: what it wears that is still allowed (a seasonal piece
// disappears when its season ends or its owner drops out of the top 3).
export function visibleAccessories(worn: string[], s: Standing, now: Date) {
  return worn.filter((id) => {
    const a = ACCESSORIES.find((x) => x.id === id);
    return !!a && canWear(a, s, now);
  });
}

// 0 (sad) .. 100 (very happy): food lasts 12 hours, play 24 hours.
export function happiness(fedAt: string | null, playedAt: string | null, now: Date) {
  const hours = (at: string | null) => (at ? (now.getTime() - Date.parse(at)) / 3_600_000 : Infinity);
  const food = Math.max(0, 1 - hours(fedAt) / 12);
  const play = Math.max(0, 1 - hours(playedAt) / 24);
  return Math.round(food * 60 + play * 40);
}

export function moodLabel(score: number) {
  if (score >= 75) return "Çok mutlu";
  if (score >= 45) return "Keyfi yerinde";
  if (score >= 20) return "Biraz acıktı";
  return "Çok acıktı";
}
