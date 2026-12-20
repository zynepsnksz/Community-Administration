import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { formatDate } from "@/lib/format";
import { setEventForm } from "../_committee/actions";
import { addEvent, deleteEvent, reviewEvent, setEventDetails, setEventType, suggestEvent } from "./actions";
import { EventTypeFields } from "./type-fields";

export type CalendarEvent = {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_type: EventType;
  event_time: string | null;
  meeting_url: string | null;
  logistics: { venue: string } | { venue: string }[] | null;
  status: "suggested" | "approved" | "rejected";
  form_url: string | null;
  suggested_by: string | null;
  suggester: { full_name: string } | null;
};

export type EventType = "face_to_face" | "youtube" | "online";

export const EVENT_TYPES: Record<EventType, string> = {
  face_to_face: "Yüz yüze",
  youtube: "YouTube",
  online: "Online",
};

// Colour group of an event: pending ones share one colour; approved ones get
// one per type. Past days use the darker shade, today and later the lighter.
type Tone = "pending" | EventType;
const toneOf = (e: CalendarEvent): Tone => (e.status === "approved" ? e.event_type ?? "face_to_face" : "pending");

const CHIP: Record<Tone, { past: string; future: string }> = {
  pending: { past: "bg-amber-300 text-amber-950", future: "bg-amber-100 text-amber-900" },
  face_to_face: { past: "bg-emerald-300 text-emerald-950", future: "bg-emerald-100 text-emerald-900" },
  youtube: { past: "bg-red-300 text-red-950", future: "bg-red-100 text-red-900" },
  online: { past: "bg-blue-300 text-blue-950", future: "bg-blue-100 text-blue-900" },
};
const DOT: Record<Tone, { past: string; future: string }> = {
  pending: { past: "bg-amber-600", future: "bg-amber-400" },
  face_to_face: { past: "bg-emerald-600", future: "bg-emerald-400" },
  youtube: { past: "bg-red-600", future: "bg-red-400" },
  online: { past: "bg-blue-600", future: "bg-blue-400" },
};
const LEGEND: { tone: Tone; label: string }[] = [
  { tone: "pending", label: "Onay bekliyor" },
  { tone: "face_to_face", label: "Yüz yüze" },
  { tone: "youtube", label: "YouTube" },
  { tone: "online", label: "Online" },
];

const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const venueOf = (e: CalendarEvent) =>
  (Array.isArray(e.logistics) ? e.logistics[0]?.venue : e.logistics?.venue)?.trim() || "";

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
  canSetForm = false,
  canEditDetails = false,
}: {
  year: number;
  month: number;
  today: string;
  selected: string | null;
  events: CalendarEvent[];
  userId: string;
  isAmbassador: boolean;
  canSuggest: boolean;
  canSetForm?: boolean;
  canEditDetails?: boolean;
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
            const when = date < today ? "past" : "future";
            return (
              <Link
                key={i}
                href={`/?ay=${ym}&gun=${date}`}
                scroll={false}
                className={`min-h-14 min-w-0 overflow-hidden border-b border-r sm:min-h-20 border-slate-100 p-1 text-left sm:p-1.5 ${
                  date === selected
                    ? "bg-brand-50 ring-2 ring-inset ring-brand-400"
                    : when === "past"
                      ? "bg-slate-100 hover:bg-slate-200"
                      : "bg-white hover:bg-slate-50"
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                    date === today
                      ? "bg-brand-600 font-semibold text-white"
                      : when === "past"
                        ? "text-slate-500"
                        : "font-medium text-slate-800"
                  }`}
                >
                  {day}
                </span>
                {/* Phones: a dot per event (titles do not fit); tap the day for details. */}
                {list.length > 0 && (
                  <span className="mt-0.5 flex flex-wrap gap-0.5 sm:hidden" aria-label={`${list.length} etkinlik`}>
                    {list.slice(0, 4).map((e) => (
                      <span
                        key={e.id}
                        className={`h-1.5 w-1.5 rounded-full ${DOT[toneOf(e)][when]}`}
                      />
                    ))}
                  </span>
                )}
                <span className="mt-0.5 hidden space-y-0.5 sm:block">
                  {list.slice(0, 3).map((e) => (
                    <span
                      key={e.id}
                      className={`block truncate rounded px-1 text-[11px] ${CHIP[toneOf(e)][when]}`}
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

      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Renk açıklaması">
        {LEGEND.map((l) => (
          <li key={l.tone} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${DOT[l.tone].future}`} />
            {l.label}
          </li>
        ))}
      </ul>

      {selected && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">{formatDate(selected)}</h3>
            <Link href={`/?ay=${ym}`} scroll={false} className="px-2 py-2 text-sm text-slate-500 hover:text-slate-900 sm:p-0">Kapat ✕</Link>
          </div>

          {dayEvents.length > 0 && (
            <ul className="space-y-2">
              {dayEvents.map((e) => (
                <EventRow key={e.id} event={e} userId={userId} isAmbassador={isAmbassador} canSetForm={canSetForm} canEditDetails={canEditDetails} />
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
  canSetForm = false,
  canEditDetails = false,
}: {
  event: CalendarEvent;
  userId: string;
  isAmbassador: boolean;
  showDate?: boolean;
  canSetForm?: boolean;
  canEditDetails?: boolean;
}) {
  const canDelete = isAmbassador || (e.suggested_by === userId && e.status === "suggested");
  const canSetType = e.status !== "rejected" && canDelete;
  const canSetDetails = e.status !== "rejected" && (canDelete || canEditDetails);
  const online = (e.event_type ?? "face_to_face") !== "face_to_face";
  const venue = venueOf(e);
  return (
    <li className="rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-medium">{e.title}</p>
          <p className="text-xs text-slate-500">
            {showDate && <>{formatDate(e.event_date)} · </>}
            {e.event_time && <>{e.event_time.slice(0, 5)} · </>}
            {EVENT_TYPES[e.event_type ?? "face_to_face"]} · Öneren: {e.suggester?.full_name || "?"}
          </p>
        </div>
        {e.status === "suggested" && <Badge tone="amber">Onay bekliyor</Badge>}
        {e.status === "rejected" && <Badge tone="red">Reddedildi</Badge>}
      </div>
      {online
        ? e.meeting_url && (
            <a
              href={e.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 block truncate text-brand-700 underline hover:text-brand-800"
            >
              🔗 {e.meeting_url}
            </a>
          )
        : venue && <p className="mt-1 break-words text-slate-700">📍 {venue}</p>}
      {e.description && <p className="mt-1 whitespace-pre-line break-words text-slate-700">{e.description}</p>}
      {e.form_url && (
        <a
          href={e.form_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          📝 Formu aç
        </a>
      )}
      {canSetType && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-slate-500">Türünü değiştir</summary>
          <ActionForm action={setEventType} submitLabel="Kaydet" className="mt-2 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={e.id} />
            <TypeSelect defaultValue={e.event_type ?? "face_to_face"} />
          </ActionForm>
        </details>
      )}
      {canSetDetails && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-slate-500">{online ? "Saat ve linki düzenle" : "Saati düzenle"}</summary>
          <ActionForm action={setEventDetails} submitLabel="Kaydet" className="mt-2 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={e.id} />
            <input name="event_time" type="time" defaultValue={e.event_time?.slice(0, 5) ?? ""} aria-label="Saat" className={`${inputClass} w-32`} />
            {online && (
              <input
                name="meeting_url"
                type="url"
                defaultValue={e.meeting_url ?? ""}
                placeholder="https://…"
                aria-label="Bağlantı linki"
                className={`${inputClass} min-w-0 flex-1`}
              />
            )}
          </ActionForm>
        </details>
      )}
      {canSetForm && e.status === "approved" && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-slate-500">{e.form_url ? "Form linkini değiştir" : "Form linki ekle"}</summary>
          <ActionForm action={setEventForm} submitLabel="Kaydet" className="mt-2 grid gap-2">
            <input type="hidden" name="id" value={e.id} />
            <input
              name="form_url"
              type="url"
              defaultValue={e.form_url ?? ""}
              placeholder="https://forms.gle/…"
              aria-label="Form linki"
              className={inputClass}
            />
          </ActionForm>
        </details>
      )}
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
      <EventTypeFields />
      <textarea name="description" rows={2} placeholder="Açıklama (isteğe bağlı)" aria-label="Açıklama" className={inputClass} />
    </ActionForm>
  );
}

function TypeSelect({ defaultValue = "face_to_face" }: { defaultValue?: EventType }) {
  return (
    <select name="event_type" defaultValue={defaultValue} aria-label="Etkinlik türü" className={inputClass}>
      {(Object.keys(EVENT_TYPES) as EventType[]).map((t) => (
        <option key={t} value={t}>{EVENT_TYPES[t]}</option>
      ))}
    </select>
  );
}
