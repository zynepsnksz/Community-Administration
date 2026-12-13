import type { Place } from "@/lib/leaderboard";

const PODIUM = [
  { place: 2, medal: "🥈", height: "h-16 sm:h-20", tone: "bg-slate-200" },
  { place: 1, medal: "🥇", height: "h-24 sm:h-28", tone: "bg-amber-200" },
  { place: 3, medal: "🥉", height: "h-12 sm:h-14", tone: "bg-orange-200" },
];

// "En çok yazanlar" (and the Sosyal Medya Top 3): a podium for the top three places, everyone else below.
export function Leaderboard({ places, unit = "yazı" }: { places: Place[]; unit?: string }) {
  const byPlace = new Map(places.map((p) => [p.place, p]));
  const rest = places.filter((p) => p.place > 3);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
        {PODIUM.map(({ place, medal, height, tone }) => {
          const p = byPlace.get(place);
          if (!p) return <div key={place} />;
          return (
            <div key={place} className="flex min-w-0 flex-col items-center gap-1 text-center">
              <span className="text-2xl" aria-hidden="true">{medal}</span>
              <p className="w-full text-sm font-medium leading-tight sm:text-base">{p.names.join(", ")}</p>
              <p className="text-xs text-slate-500">{p.count} {unit}</p>
              <div className={`flex w-full items-start justify-center rounded-t-lg pt-1 text-lg font-semibold text-slate-700 ${height} ${tone}`}>
                {place}
              </div>
            </div>
          );
        })}
      </div>

      {rest.length > 0 && (
        <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
          {rest.map((p) => (
            <li key={p.place} className="flex items-baseline gap-3 px-4 py-2">
              <span className="w-6 shrink-0 text-right font-medium text-slate-500">{p.place}.</span>
              <span className="min-w-0 flex-1">{p.names.join(", ")}</span>
              <span className="shrink-0 text-slate-500">{p.count} {unit}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
