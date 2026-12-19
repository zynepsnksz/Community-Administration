"use client";

import { Children, useState, type ReactNode } from "react";

// Shows the first `limit` items of a list (the latest ones) and a
// "Hepsini gör" button at the bottom right that reveals the whole list;
// "Daha az göster" folds it back. Items are rendered on the server.
export function ShowMore({
  children,
  limit = 10,
  className,
}: {
  children: ReactNode;
  limit?: number;
  className?: string;
}) {
  const items = Children.toArray(children);
  const [all, setAll] = useState(false);
  const hidden = items.length - limit;

  return (
    <div className="space-y-3">
      <ul className={className}>{all ? items : items.slice(0, limit)}</ul>
      {hidden > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-slate-50"
          >
            {all ? "Daha az göster" : `Hepsini gör (${items.length})`}
          </button>
        </div>
      )}
    </div>
  );
}
