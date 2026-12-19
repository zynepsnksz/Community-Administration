import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthzUser } from "@/lib/authz";
import { canSeeCommitteePage, isCommitteeLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { loadCommitteeTasks } from "../_committee/load";
import { AssignTaskButton, TaskBoard, type Task } from "../_committee/task-board";
import { EventCard, type EventRow, type Logistics, type SponsorRow } from "./event-card";
import { isOrgWorker } from "./labels";

const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }); // YYYY-MM-DD

// Organizasyon ve Sponsorluk (sponsors on /organization/sponsorship): for
// every approved event, is it ready? The venue (face-to-face events only),
// a poster link, the form link and sponsors are edited on the event's card;
// the poster task, its sharing and the announcement come from the Sosyal
// Medya and PR tasks the event created (0020). Below, the committee's tasks.
export default async function OrganizationPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [org, social, pr, { data: eventRows }] = await Promise.all([
    loadCommitteeTasks("organization"),
    loadCommitteeTasks("social-media"),
    loadCommitteeTasks("pr"),
    supabase
      .from("calendar_events")
      .select("id, title, event_date, form_url, event_type")
      .eq("status", "approved")
      .order("event_date"),
  ]);
  const { committee, members, tasks } = org;
  if (!canSeeCommitteePage(authz, committee?.id)) redirect("/");
  const events = (eventRows ?? []) as EventRow[];
  const ids = events.map((e) => e.id);

  const [{ data: logisticsRows }, { data: sponsorRows }] = ids.length
    ? await Promise.all([
        supabase.from("event_logistics").select("event_id, venue, venue_confirmed, notes, poster_url").in("event_id", ids),
        supabase.from("sponsors").select("id, name, stage, event_id").in("event_id", ids),
      ])
    : [{ data: [] }, { data: [] }];

  const logistics = new Map(((logisticsRows ?? []) as Logistics[]).map((l) => [l.event_id, l]));
  const sponsors = (sponsorRows ?? []) as SponsorRow[];
  const eventTask = (list: Task[], eventId: string) =>
    list.find((t) => t.source === "event" && (t as Task & { source_id?: string | null }).source_id === eventId);

  const worker = isOrgWorker(authz, committee?.id);
  const now = today();
  const upcoming = events.filter((e) => e.event_date >= now);
  const past = events.filter((e) => e.event_date < now).reverse();

  const card = (e: EventRow) => (
    <EventCard
      key={e.id}
      event={e}
      logistics={logistics.get(e.id)}
      poster={eventTask(social.tasks, e.id)}
      announce={eventTask(pr.tasks, e.id)}
      sponsors={sponsors.filter((s) => s.event_id === e.id)}
      worker={worker}
    />
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{committee?.name ?? "Organizasyon ve Sponsorluk"}</h1>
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
