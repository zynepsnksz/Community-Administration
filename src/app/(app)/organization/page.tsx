import Link from "next/link";
import type { ReactNode } from "react";
import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { redirect } from "next/navigation";
import { getAuthzUser } from "@/lib/authz";
import { formatDate } from "@/lib/format";
import { canSeeCommitteePage, isCommitteeLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { loadCommitteeTasks } from "../_committee/load";
import { AssignTaskButton, Labeled, TaskBoard, type TaskStatus } from "../_committee/task-board";
import { setEventLogistics } from "./actions";
import { isOrgWorker, type SponsorStage } from "./labels";

type EventRow = { id: string; title: string; event_date: string; form_url: string | null };
type Logistics = { event_id: string; venue: string; venue_confirmed: boolean; notes: string };
type EventTask = {
  committee_id: string;
  source_id: string;
  status: TaskStatus;
  shared_linkedin: boolean;
  shared_instagram: boolean;
  assignee: { full_name: string } | null;
};
type SponsorRow = { id: string; name: string; stage: SponsorStage; event_id: string | null };

type Check = { state: "ok" | "wip" | "todo"; text: string };

const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }); // YYYY-MM-DD

// How far a committee's task for the event is, in words.
function taskCheck(task: EventTask | undefined, doneText: string): Check {
  if (!task) return { state: "todo", text: "Görev yok" };
  const who = task.assignee?.full_name ? ` (${task.assignee.full_name})` : "";
  switch (task.status) {
    case "done":
      return { state: "ok", text: doneText + who };
    case "started":
      return { state: "wip", text: "Hazırlanıyor" + who };
    case "assigned":
      return { state: "wip", text: "Atandı" + who };
    default:
      return { state: "todo", text: "Kimseye atanmadı" };
  }
}

function sharedCheck(task: EventTask | undefined): Check {
  const channels = [task?.shared_linkedin && "LinkedIn", task?.shared_instagram && "Instagram"].filter(Boolean);
  if (channels.length === 2) return { state: "ok", text: "LinkedIn ve Instagram" };
  if (channels.length === 1) return { state: "wip", text: `Sadece ${channels[0]}` };
  return { state: "todo", text: "Paylaşılmadı" };
}

// Organizasyon ve Sponsorluk (sponsors on /organization/sponsorship): for every approved event, is it
// ready? Venue is entered here; poster and announcement come from the
// Sosyal Medya and PR tasks the event created (0020), sponsors from
// /organization/sponsorship. Below that, the committee's own tasks.
export default async function OrganizationPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [{ committee, members, tasks }, { data: committeeRows }, { data: eventRows }] = await Promise.all([
    loadCommitteeTasks("organization"),
    supabase.from("committees").select("id, slug").in("slug", ["social-media", "pr"]),
    supabase
      .from("calendar_events")
      .select("id, title, event_date, form_url")
      .eq("status", "approved")
      .order("event_date"),
  ]);
  if (!canSeeCommitteePage(authz, committee?.id)) redirect("/");
  const events = (eventRows ?? []) as EventRow[];
  const ids = events.map((e) => e.id);
  const socialId = committeeRows?.find((c) => c.slug === "social-media")?.id;
  const prId = committeeRows?.find((c) => c.slug === "pr")?.id;

  const [{ data: logisticsRows }, { data: taskRows }, { data: sponsorRows }] = ids.length
    ? await Promise.all([
        supabase.from("event_logistics").select("event_id, venue, venue_confirmed, notes").in("event_id", ids),
        supabase
          .from("committee_tasks")
          .select(
            "committee_id, source_id, status, shared_linkedin, shared_instagram, " +
              "assignee:profiles!committee_tasks_assignee_id_fkey(full_name)",
          )
          .eq("source", "event")
          .in("committee_id", [socialId, prId].filter(Boolean) as string[])
          .in("source_id", ids),
        supabase.from("sponsors").select("id, name, stage, event_id").in("event_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const logistics = new Map(((logisticsRows ?? []) as Logistics[]).map((l) => [l.event_id, l]));
  const eventTasks = (taskRows ?? []) as unknown as EventTask[];
  const taskOf = (committeeId: string | undefined, eventId: string) =>
    eventTasks.find((t) => t.committee_id === committeeId && t.source_id === eventId);
  const sponsors = (sponsorRows ?? []) as SponsorRow[];

  const worker = isOrgWorker(authz, committee?.id);
  const now = today();
  const upcoming = events.filter((e) => e.event_date >= now);
  const past = events.filter((e) => e.event_date < now).reverse();

  const card = (e: EventRow) => {
    const l = logistics.get(e.id);
    const poster = taskOf(socialId, e.id);
    const announce = taskOf(prId, e.id);
    const eventSponsors = sponsors.filter((s) => s.event_id === e.id);
    const agreed = eventSponsors.filter((s) => s.stage === "agreed");

    const checks: { icon: string; label: string; check: Check }[] = [
      {
        icon: "📍",
        label: "Mekan",
        check: l?.venue_confirmed
          ? { state: "ok", text: l.venue }
          : l?.venue
            ? { state: "wip", text: `${l.venue} (kesinleşmedi)` }
            : { state: "todo", text: "Ayarlanmadı" },
      },
      { icon: "🎨", label: "Afiş", check: taskCheck(poster, "Hazır") },
      { icon: "📱", label: "Afiş paylaşıldı", check: sharedCheck(poster) },
      { icon: "📣", label: "PR duyurusu", check: taskCheck(announce, "Duyuruldu") },
    ];
    const ready = checks.filter((c) => c.check.state === "ok").length;

    return (
      <li key={e.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-medium">{e.title}</h3>
            <p className="text-sm text-slate-500">{formatDate(e.event_date)}</p>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              ready === checks.length ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"
            }`}
          >
            {ready}/{checks.length} hazır
          </span>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2">
          {checks.map((c) => (
            <CheckRow key={c.label} icon={c.icon} label={c.label} check={c.check} />
          ))}
          <CheckRow
            icon="📝"
            label="Kayıt formu"
            check={e.form_url ? { state: "ok", text: "Var" } : { state: "todo", text: "Eklenmedi" }}
            extra={
              e.form_url && (
                <a href={e.form_url} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                  Aç ↗
                </a>
              )
            }
          />
          <CheckRow
            icon="🤝"
            label="Sponsor"
            check={
              agreed.length
                ? { state: "ok", text: agreed.map((s) => s.name).join(", ") }
                : eventSponsors.length
                  ? { state: "wip", text: `${eventSponsors.length} görüşme sürüyor` }
                  : { state: "todo", text: "Yok" }
            }
            extra={
              eventSponsors.length > 0 && (
                <Link href="/organization/sponsorship" className="text-brand-700 hover:underline">
                  Gör
                </Link>
              )
            }
          />
        </ul>

        {l?.notes && <p className="whitespace-pre-wrap text-sm text-slate-600">{l.notes}</p>}

        {worker && (
          <Modal label="📍 Mekanı düzenle" title={`Mekan: ${e.title}`} variant="link">
            <ActionForm action={setEventLogistics} submitLabel="Kaydet" className="grid gap-3">
              <input type="hidden" name="event_id" value={e.id} />
              <Labeled label="Mekan">
                <input name="venue" defaultValue={l?.venue ?? ""} placeholder="ör. Mühendislik Fakültesi A Salonu" className={inputClass} />
              </Labeled>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="venue_confirmed" defaultChecked={l?.venue_confirmed ?? false} />
                Mekan ayarlandı (kesin)
              </label>
              <Labeled label="Notlar (isteğe bağlı)">
                <textarea name="notes" rows={3} defaultValue={l?.notes ?? ""} placeholder="İkram, kayıt masası, teknik ekipman…" className={inputClass} />
              </Labeled>
            </ActionForm>
          </Modal>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{committee?.name ?? "Organizasyon ve Sponsorluk"}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/organization/sponsorship"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            🤝 Sponsorluk
          </Link>
          {committee && isCommitteeLead(authz, committee.id) && (
            <AssignTaskButton committeeId={committee.id} members={members} />
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Etkinlik hazırlığı</h2>
        <p className="text-sm text-slate-500">
          Takvimde onaylanan etkinlikler. Afiş ve paylaşım bilgisi Sosyal Medya&apos;nın, duyuru PR&apos;ın
          görevlerinden geliyor; mekanı buradan giriyoruz.
        </p>
        {upcoming.length === 0 ? (
          <p className="text-sm text-slate-500">Yaklaşan onaylı etkinlik yok.</p>
        ) : (
          <ul className="space-y-3">{upcoming.map(card)}</ul>
        )}
        {past.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-sm text-slate-500 hover:text-slate-900">
              Geçmiş etkinlikler ({past.length})
            </summary>
            <ul className="mt-3 space-y-3">{past.map(card)}</ul>
          </details>
        )}
      </section>

      {committee ? (
        <TaskBoard committeeId={committee.id} members={members} tasks={tasks} authz={authz} hideAssignButton />
      ) : (
        <p className="text-sm text-slate-500">Organizasyon komitesi bulunamadı.</p>
      )}
    </div>
  );
}

const STATE_STYLES = {
  ok: { mark: "✓", className: "text-green-700" },
  wip: { mark: "…", className: "text-amber-700" },
  todo: { mark: "✗", className: "text-slate-400" },
};

function CheckRow({ icon, label, check, extra }: { icon: string; label: string; check: Check; extra?: ReactNode }) {
  const style = STATE_STYLES[check.state];
  return (
    <li className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
      <span aria-hidden="true">{icon}</span>
      <span className="shrink-0 text-slate-600">{label}:</span>
      <span className={`min-w-0 flex-1 truncate ${style.className}`} title={check.text}>
        <span aria-hidden="true">{style.mark} </span>
        {check.text}
      </span>
      {extra}
    </li>
  );
}
