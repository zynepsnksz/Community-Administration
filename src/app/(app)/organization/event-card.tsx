import Link from "next/link";
import type { ReactNode } from "react";
import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { Modal } from "@/components/modal";
import { formatDate } from "@/lib/format";
import type { Task } from "../_committee/task-board";
import { addSponsor, setEventFormLink, setEventLogistics, setEventPoster, setSponsorStage } from "./actions";
import { CONTRIBUTIONS, SPONSOR_STAGES, STAGE_KEYS, type Contribution, type SponsorStage } from "./labels";

export type EventType = "face_to_face" | "youtube" | "online";
export type EventRow = { id: string; title: string; event_date: string; form_url: string | null; event_type: EventType };
export type Logistics = {
  event_id: string;
  venue: string;
  venue_confirmed: boolean;
  notes: string;
  poster_url: string | null;
};
export type SponsorRow = { id: string; name: string; stage: SponsorStage; event_id: string | null };

const EVENT_TYPES: Record<EventType, string> = { face_to_face: "Yüz yüze", youtube: "YouTube", online: "Online" };

type Check = { state: "ok" | "wip" | "todo"; text: string };

// How far a committee's task for the event is, in words.
function taskCheck(task: Task | undefined, doneText: string): Check {
  if (!task) return { state: "todo", text: "Görev yok" };
  const who = task.assignee?.full_name ? ` (${task.assignee.full_name})` : "";
  const parts = task.parts ?? [];
  const groups = parts.length ? ` · ${parts.filter((p) => p.done).length}/${parts.length} kişi` : "";
  switch (task.status) {
    case "done":
      return { state: "ok", text: doneText + who + groups };
    case "started":
      return { state: "wip", text: "Hazırlanıyor" + who + groups };
    case "assigned":
      return { state: "wip", text: "Atandı" + who + groups };
    default:
      return { state: "todo", text: "Kimseye atanmadı" };
  }
}

function sharedCheck(task: Task | undefined): Check {
  const channels = [task?.shared_linkedin && "LinkedIn", task?.shared_instagram && "Instagram"].filter(Boolean);
  if (channels.length === 2) return { state: "ok", text: "LinkedIn ve Instagram" };
  if (channels.length === 1) return { state: "wip", text: `Sadece ${channels[0]}` };
  return { state: "todo", text: "Paylaşılmadı" };
}

// One approved event: a summary card; clicking it opens a window. Organizasyon
// edits the venue, a poster link, the form link and the sponsors there; the
// poster task, its sharing and the PR announcement only show what Sosyal
// Medya and PR marked on their own tasks.
export function EventCard({
  event: e,
  logistics: l,
  poster,
  announce,
  sponsors,
  worker,
}: {
  event: EventRow;
  logistics: Logistics | undefined;
  poster: Task | undefined;
  announce: Task | undefined;
  sponsors: SponsorRow[];
  worker: boolean;
}) {
  const needsVenue = e.event_type === "face_to_face";
  const agreed = sponsors.filter((s) => s.stage === "agreed");
  const posterCheck: Check =
    poster?.status === "done"
      ? taskCheck(poster, "Hazır")
      : l?.poster_url
        ? { state: "ok", text: "Afiş linki eklendi" }
        : taskCheck(poster, "Hazır");

  const checks: { icon: string; label: string; check: Check }[] = [
    ...(needsVenue
      ? [
          {
            icon: "📍",
            label: "Mekan",
            check: (l?.venue_confirmed
              ? { state: "ok", text: l.venue }
              : l?.venue
                ? { state: "wip", text: `${l.venue} (kesinleşmedi)` }
                : { state: "todo", text: "Ayarlanmadı" }) as Check,
          },
        ]
      : []),
    { icon: "🎨", label: "Afiş", check: posterCheck },
    { icon: "📱", label: "Afiş paylaşıldı", check: sharedCheck(poster) },
    { icon: "📣", label: "PR duyurusu", check: taskCheck(announce, "Duyuruldu") },
  ];
  const ready = checks.filter((c) => c.check.state === "ok").length;
  const formCheck: Check = e.form_url ? { state: "ok", text: "Var" } : { state: "todo", text: "Eklenmedi" };
  const sponsorCheck: Check = agreed.length
    ? { state: "ok", text: agreed.map((s) => s.name).join(", ") }
    : sponsors.length
      ? { state: "wip", text: `${sponsors.length} görüşme sürüyor` }
      : { state: "todo", text: "Yok" };

  const summary = (
    <span className="block w-full min-w-0 space-y-3 py-1">
      <span className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-medium">{e.title}</span>
          <span className="block text-sm text-slate-500">
            {formatDate(e.event_date)} · {EVENT_TYPES[e.event_type] ?? "Yüz yüze"}
          </span>
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            ready === checks.length ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"
          }`}
        >
          {ready}/{checks.length} hazır
        </span>
      </span>
      <span className="grid gap-2 sm:grid-cols-2">
        {checks.map((c) => (
          <CheckRow key={c.label} icon={c.icon} label={c.label} check={c.check} />
        ))}
        <CheckRow icon="📝" label="Kayıt formu" check={formCheck} />
        <CheckRow icon="🤝" label="Sponsor" check={sponsorCheck} />
      </span>
      {needsVenue && l?.notes && <span className="block whitespace-pre-wrap text-sm text-slate-600">{l.notes}</span>}
    </span>
  );

  return (
    <li className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <Modal label={summary} title={e.title} variant="row">
        <p className="text-sm text-slate-500">
          {formatDate(e.event_date)} · {EVENT_TYPES[e.event_type] ?? "Yüz yüze"}
        </p>

        {needsVenue && (
          <Section title="📍 Mekan">
            {worker ? (
              <ActionForm action={setEventLogistics} submitLabel="Kaydet" className="grid gap-3">
                <input type="hidden" name="event_id" value={e.id} />
                <input name="venue" defaultValue={l?.venue ?? ""} placeholder="ör. Mühendislik Fakültesi A Salonu" aria-label="Mekan" className={inputClass} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="venue_confirmed" defaultChecked={l?.venue_confirmed ?? false} />
                  Mekan ayarlandı (kesin)
                </label>
                <textarea name="notes" rows={2} defaultValue={l?.notes ?? ""} placeholder="Notlar: ikram, kayıt masası, ekipman…" aria-label="Notlar" className={inputClass} />
              </ActionForm>
            ) : (
              <p className="text-sm text-slate-600">{l?.venue || "Ayarlanmadı"}</p>
            )}
          </Section>
        )}

        <Section title="🎨 Afiş">
          <ReadOnly label="Sosyal Medya görevi" check={taskCheck(poster, "Hazır")} />
          {l?.poster_url && (
            <a href={l.poster_url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 underline">
              Afişi aç ↗
            </a>
          )}
          {worker && (
            <ActionForm action={setEventPoster} submitLabel="Kaydet">
              <input type="hidden" name="event_id" value={e.id} />
              <input name="poster_url" type="url" defaultValue={l?.poster_url ?? ""} placeholder="Afiş linki (Canva, Drive…)" aria-label="Afiş linki" className={`${inputClass} min-w-0 flex-1`} />
            </ActionForm>
          )}
        </Section>

        <Section title="📱 Afiş paylaşımı">
          <ReadOnly label="Sosyal Medya" check={sharedCheck(poster)} />
          <p className="text-xs text-slate-500">Sosyal Medya iki yerde de paylaşıldı diye işaretleyince tamamlanır.</p>
        </Section>

        <Section title="📣 PR duyurusu">
          <ReadOnly label="PR görevi" check={taskCheck(announce, "Duyuruldu")} />
          <p className="text-xs text-slate-500">PR görevi tamamlanınca burada da tamamlandı olur.</p>
        </Section>

        <Section title="📝 Kayıt formu">
          {e.form_url && (
            <a href={e.form_url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 underline">
              Formu aç ↗
            </a>
          )}
          {worker ? (
            <ActionForm action={setEventFormLink} submitLabel="Kaydet">
              <input type="hidden" name="id" value={e.id} />
              <input name="form_url" type="url" defaultValue={e.form_url ?? ""} placeholder="https://forms.gle/…" aria-label="Form linki" className={`${inputClass} min-w-0 flex-1`} />
            </ActionForm>
          ) : (
            !e.form_url && <p className="text-sm text-slate-500">Eklenmedi</p>
          )}
        </Section>

        <Section title="🤝 Sponsorlar">
          {sponsors.length === 0 ? (
            <p className="text-sm text-slate-500">Bu etkinlik için sponsor yok.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {sponsors.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{s.name}</span>
                  {worker ? (
                    <ActionForm action={setSponsorStage} submitLabel="Kaydet">
                      <input type="hidden" name="id" value={s.id} />
                      <select name="stage" defaultValue={s.stage} aria-label="Durum" className={inputClass}>
                        {STAGE_KEYS.map((k) => (
                          <option key={k} value={k}>{SPONSOR_STAGES[k].label}</option>
                        ))}
                      </select>
                    </ActionForm>
                  ) : (
                    <Badge tone={SPONSOR_STAGES[s.stage].tone}>{SPONSOR_STAGES[s.stage].label}</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
          {worker && (
            <details>
              <summary className="cursor-pointer text-sm text-slate-600 hover:text-slate-900">+ Bu etkinliğe sponsor ekle</summary>
              <ActionForm action={addSponsor} submitLabel="Ekle" resetOnSuccess className="mt-2 grid gap-2">
                <input type="hidden" name="event_id" value={e.id} />
                <input name="name" required placeholder="Firma / kurum" aria-label="Firma" className={inputClass} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <select name="contribution" defaultValue="money" aria-label="Ne veriyor" className={inputClass}>
                    {(Object.keys(CONTRIBUTIONS) as Contribution[]).map((c) => (
                      <option key={c} value={c}>{CONTRIBUTIONS[c]}</option>
                    ))}
                  </select>
                  <select name="stage" defaultValue="candidate" aria-label="Durum" className={inputClass}>
                    {STAGE_KEYS.map((k) => (
                      <option key={k} value={k}>{SPONSOR_STAGES[k].label}</option>
                    ))}
                  </select>
                </div>
              </ActionForm>
            </details>
          )}
          <Link href="/organization/sponsorship" className="text-sm text-brand-700 hover:underline">
            Sponsorluk sayfasına git →
          </Link>
        </Section>
      </Modal>
    </li>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      <p className="text-sm font-medium">{title}</p>
      {children}
    </div>
  );
}

function ReadOnly({ label, check }: { label: string; check: Check }) {
  const style = STATE_STYLES[check.state];
  return (
    <p className="text-sm">
      <span className="text-slate-600">{label}: </span>
      <span className={style.className}>
        {style.mark} {check.text}
      </span>
    </p>
  );
}

const STATE_STYLES = {
  ok: { mark: "✓", className: "text-green-700" },
  wip: { mark: "…", className: "text-amber-700" },
  todo: { mark: "✗", className: "text-slate-400" },
};

function CheckRow({ icon, label, check }: { icon: string; label: string; check: Check }) {
  const style = STATE_STYLES[check.state];
  return (
    <span className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
      <span aria-hidden="true">{icon}</span>
      <span className="shrink-0 text-slate-600">{label}:</span>
      <span className={`min-w-0 flex-1 truncate ${style.className}`} title={check.text}>
        <span aria-hidden="true">{style.mark} </span>
        {check.text}
      </span>
    </span>
  );
}
