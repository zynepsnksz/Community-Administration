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
