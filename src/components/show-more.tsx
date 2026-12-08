"use client";

import { Children, useState, type ReactNode } from "react";

// Shows the first `step` items of a list and a "Daha fazla göster" button
// that reveals `step` more each time. Items are rendered on the server.
export function ShowMore({
  children,
  step = 10,
  className,
}: {
  children: ReactNode;
  step?: number;
  className?: string;
}) {
  const items = Children.toArray(children);
  const [shown, setShown] = useState(step);
  const hidden = items.length - shown;

  return (
    <div className="space-y-3">
      <ul className={className}>{items.slice(0, shown)}</ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShown((n) => n + step)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50"
        >
          Daha fazla göster ({hidden})
        </button>
      )}
    </div>
  );
}
