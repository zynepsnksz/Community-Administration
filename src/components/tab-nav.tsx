import Link from "next/link";

// Underlined tab links (?tab=…) used by the admin and committee pages.
export function TabNav({
  basePath,
  tabs,
  current,
}: {
  basePath: string;
  tabs: readonly { id: string; label: string }[];
  current: string;
}) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 text-sm">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`${basePath}?tab=${t.id}`}
          className={`whitespace-nowrap border-b-2 px-3 py-2 ${
            t.id === current
              ? "border-slate-900 font-medium text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

// Picks the requested tab, or the first one.
export function pickTab<T extends readonly { id: string }[]>(tabs: T, requested?: string): T[number]["id"] {
  return tabs.some((t) => t.id === requested) ? (requested as T[number]["id"]) : tabs[0].id;
}
