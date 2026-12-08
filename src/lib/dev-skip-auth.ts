// Development-only switch to look at the pages without signing in, e.g. while
// the database is unavailable. Set DEV_SKIP_AUTH=true in .env.local; it is
// always off in production builds. No "server-only" import: the proxy uses it.

export const isAuthSkipped =
  process.env.NODE_ENV !== "production" && process.env.DEV_SKIP_AUTH === "true";

// The pretend signed-in user while auth is skipped (sees everything).
export const PREVIEW_USER = {
  id: "00000000-0000-0000-0000-000000000000",
  full_name: "Önizleme (giriş kapalı)",
  email: "onizleme@local",
  global_role: "ambassador" as const,
};

// The committees seeded by migration 0002, used when the database returns none.
export const FALLBACK_COMMITTEES = [
  { slug: "youtube", name: "YouTube" },
  { slug: "medium", name: "Medium" },
  { slug: "social-media", name: "Sosyal Medya" },
  { slug: "organization", name: "Organizasyon ve Sponsorluk" },
  { slug: "technical", name: "Teknik" },
  { slug: "pr", name: "PR ve Üye İlişkileri" },
].map((c, i) => ({
  id: `00000000-0000-0000-0000-00000000000${i + 1}`,
  slug: c.slug,
  name: c.name,
  sort_order: i + 1,
  is_active: true,
}));

// The committees a page loaded, or the fallback ones while auth is skipped
// and the database returned nothing.
export function committeesOrFallback<T>(
  data: T[] | null | undefined,
  slugs?: string[],
): T[] {
  if (data && data.length > 0) return data;
  if (!isAuthSkipped) return data ?? [];
  const list = slugs
    ? FALLBACK_COMMITTEES.filter((c) => slugs.includes(c.slug))
    : FALLBACK_COMMITTEES;
  return list as unknown as T[];
}
