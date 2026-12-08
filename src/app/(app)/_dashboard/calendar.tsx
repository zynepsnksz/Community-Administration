import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { formatDate } from "@/lib/format";
import { addEvent, deleteEvent, reviewEvent, suggestEvent } from "./actions";

export type CalendarEvent = {
  id: string;
  title: string;
  description: string;
  event_date: string;
  status: "suggested" | "approved" | "rejected";
  suggested_by: string | null;
  suggester: { full_name: string } | null;
};

const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// "2026-12" → year and month (1-12); anything else → the month of `today`.
export function parseMonth(value: string | undefined, today: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (m && +m[2] >= 1 && +m[2] <= 12) return { year: +m[1], month: +m[2] };
  return { year: +today.slice(0, 4), month: +today.slice(5, 7) };
}

export function monthRange(year: number, month: number) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: iso(year, month, 1), to: iso(year, month, last) };
}

// Month grid. A day is a link (?gun=…); the chosen day opens a panel below
// with its events and the suggest / add form.
export function Calendar({
  year,
  month,
  today,
  selected,
  events,
  userId,
  isAmbassador,
  canSuggest,
}: {
  year: number;
  month: number;
  today: string;
  selected: string | null;
  events: CalendarEvent[];
  userId: string;
  isAmbassador: boolean;
  canSuggest: boolean;
}) {
  const ym = `${year}-${pad(month)}`;
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const cells: (number | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const shown = events.filter((e) => e.status !== "rejected");
  const onDay = (date: string) => shown.filter((e) => e.event_date === date);
  const dayEvents = selected ? events.filter((e) => e.event_date === selected) : [];
  const pending = isAmbassador ? events.filter((e) => e.status === "suggested") : [];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">
          {MONTHS[month - 1]} {year}
        </h2>
        <nav className="flex gap-1 text-sm">
          <Link href={`/?ay=${prev}`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50 sm:px-2.5 sm:py-1" aria-label="Önceki ay">‹</Link>
          <Link href="/" className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50 sm:px-2.5 sm:py-1">Bugün</Link>
          <Link href={`/?ay=${next}`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50 sm:px-2.5 sm:py-1" aria-label="Sonraki ay">›</Link>
        </nav>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1.5">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            if (day === null) return <div key={i} className="min-h-14 border-b border-r sm:min-h-20 border-slate-100 bg-slate-50/50" />;
            const date = iso(year, month, day);
            const list = onDay(date);
            return (
              <Link
                key={i}
                href={`/?ay=${ym}&gun=${date}`}
                scroll={false}
                className={`min-h-14 border-b border-r sm:min-h-20 border-slate-100 p-1.5 text-left hover:bg-slate-50 ${
                  date === selected ? "bg-blue-50 ring-2 ring-inset ring-blue-400" : ""
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                    date === today ? "bg-slate-900 font-semibold text-white" : "text-slate-600"
                  }`}
                >
                  {day}
                </span>
                <span className="mt-0.5 block space-y-0.5">
                  {list.slice(0, 3).map((e) => (
                    <span
                      key={e.id}
                      className={`block truncate rounded px-1 text-[11px] ${
                        e.status === "approved" ? "bg-blue-100 text-blue-900" : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {e.title}
                    </span>
                  ))}
                  {list.length > 3 && <span className="block text-[11px] text-slate-500">+{list.length - 3}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">{formatDate(selected)}</h3>
            <Link href={`/?ay=${ym}`} scroll={false} className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900 sm:p-0">Kapat ✕</Link>
          </div>

          {dayEvents.length > 0 && (
            <ul className="space-y-2">
              {dayEvents.map((e) => (
                <EventRow key={e.id} event={e} userId={userId} isAmbassador={isAmbassador} />
              ))}
            </ul>
          )}

          {isAmbassador ? (
            <EventForm action={addEvent} date={selected} submitLabel="Etkinlik ekle" />
          ) : canSuggest ? (
            <EventForm action={suggestEvent} date={selected} submitLabel="Etkinlik öner" />
          ) : (
            dayEvents.length === 0 && <p className="text-sm text-slate-500">Bu gün etkinlik yok.</p>
          )}
        </div>
      )}

      {pending.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Onay bekleyen etkinlikler ({pending.length})</h3>
          <ul className="space-y-2">
            {pending.map((e) => (
              <EventRow key={e.id} event={e} userId={userId} isAmbassador showDate />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function EventRow({
  event: e,
  userId,
  isAmbassador,
  showDate = false,
}: {
  event: CalendarEvent;
  userId: string;
  isAmbassador: boolean;
  showDate?: boolean;
}) {
  const canDelete = isAmbassador || (e.suggested_by === userId && e.status === "suggested");
  return (
    <li className="rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{e.title}</p>
          <p className="text-xs text-slate-500">
            {showDate && <>{formatDate(e.event_date)} · </>}
            Öneren: {e.suggester?.full_name || "?"}
          </p>
        </div>
        {e.status === "suggested" && <Badge tone="amber">Onay bekliyor</Badge>}
        {e.status === "rejected" && <Badge tone="red">Reddedildi</Badge>}
      </div>
      {e.description && <p className="mt-1 whitespace-pre-line text-slate-700">{e.description}</p>}
      {(isAmbassador || canDelete) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {isAmbassador && e.status === "suggested" && (
            <>
              <ActionForm action={reviewEvent} submitLabel="Onayla">
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="approve" value="true" />
              </ActionForm>
              <ActionForm action={reviewEvent} submitLabel="Reddet" danger>
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="approve" value="false" />
              </ActionForm>
            </>
          )}
          {canDelete && (
            <ActionForm action={deleteEvent} submitLabel="Sil" danger confirmText={`"${e.title}" silinsin mi?`}>
              <input type="hidden" name="id" value={e.id} />
            </ActionForm>
          )}
        </div>
      )}
    </li>
  );
}

function EventForm({
  action,
  date,
  submitLabel,
}: {
  action: typeof addEvent;
  date: string;
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} submitLabel={submitLabel} resetOnSuccess className="grid gap-2 border-t border-slate-100 pt-3">
      <input type="hidden" name="date" value={date} />
      <input name="title" required placeholder="Etkinlik adı" aria-label="Etkinlik adı" className={inputClass} />
      <textarea name="description" rows={2} placeholder="Açıklama (isteğe bağlı)" aria-label="Açıklama" className={inputClass} />
    </ActionForm>
  );
}
