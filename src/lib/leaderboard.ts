// "En çok yazanlar" on the Medium page: published posts per author.
// Kept free of imports so Node can load it directly in tests.

export type AuthorCount = { name: string; count: number };
export type Place = { place: number; count: number; names: string[] };

// Same person however the name was typed: trimmed, single spaces, Turkish
// lower case.
export function authorKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

// Places by number of posts, most first. Ties share a place and the next
// count gets the next place (1, 1, 2, 3...), so the podium always shows the
// three highest counts. Names keep the spelling used most often
// (pass names oldest post first so ties keep the first spelling).
export function leaderboard(authorNames: string[]): Place[] {
  const groups = new Map<string, Map<string, number>>();
  for (const raw of authorNames) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = authorKey(name);
    const spellings = groups.get(key) ?? new Map<string, number>();
    spellings.set(name, (spellings.get(name) ?? 0) + 1);
    groups.set(key, spellings);
  }

  const authors: AuthorCount[] = [...groups.values()].map((spellings) => {
    // Most used spelling; on a tie the first one entered (stable sort).
    const [name] = [...spellings.entries()].sort((a, b) => b[1] - a[1])[0];
    return { name, count: [...spellings.values()].reduce((a, b) => a + b, 0) };
  });

  const places: Place[] = [];
  for (const a of authors.sort((x, y) => y.count - x.count || x.name.localeCompare(y.name, "tr"))) {
    const last = places.at(-1);
    if (last && last.count === a.count) last.names.push(a.name);
    else places.push({ place: places.length + 1, count: a.count, names: [a.name] });
  }
  return places;
}

// "Top 3" on the Sosyal Medya page: points per finished task.
// Every finished task: 10 points (most content). Finished within
// FAST_HOURS of being assigned: 10 more (fastest).
export const POINTS_PER_TASK = 10;
export const FAST_BONUS = 10;
export const FAST_HOURS = 48;

export type FinishedTask = { name: string; assigned_at: string | null; completed_at: string | null };

export function taskPoints(t: FinishedTask) {
  if (!t.completed_at) return 0;
  const hours =
    t.assigned_at === null ? Infinity : (Date.parse(t.completed_at) - Date.parse(t.assigned_at)) / 3_600_000;
  return POINTS_PER_TASK + (hours <= FAST_HOURS ? FAST_BONUS : 0);
}

// Places by total points, ties share a place (as leaderboard()).
export function pointsBoard(tasks: FinishedTask[]): Place[] {
  const totals = new Map<string, number>();
  for (const t of tasks) {
    const points = taskPoints(t);
    if (points > 0 && t.name) totals.set(t.name, (totals.get(t.name) ?? 0) + points);
  }
  const places: Place[] = [];
  for (const [name, count] of [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"))) {
    const last = places.at(-1);
    if (last && last.count === count) last.names.push(name);
    else places.push({ place: places.length + 1, count, names: [name] });
  }
  return places;
}
