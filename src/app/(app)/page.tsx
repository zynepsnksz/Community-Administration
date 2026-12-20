import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { canSuggestEvent, isCommitteeInsider, isLeader, noteAudiences } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { Calendar, monthRange, parseMonth, type CalendarEvent } from "./_dashboard/calendar";
import { Notes, type Note } from "./_dashboard/notes";

// Today in Turkey as "2026-12-08".
const todayInTurkey = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ ay?: string; gun?: string }>;
}) {
  const authz = await getAuthzUser();
  const params = await searchParams;
  const today = todayInTurkey();
  const { year, month } = parseMonth(params.ay ?? params.gun?.slice(0, 7), today);
  const { from, to } = monthRange(year, month);
  const selected = params.gun && params.gun >= from && params.gun <= to ? params.gun : null;
  const isAmbassador = authz.globalRole === "ambassador";

  const supabase = await createClient();
  const [{ data: committeeRows }, { data: eventRows }, { data: pendingRows }, { data: noteRows }] =
    await Promise.all([
      supabase.from("committees").select("id, slug, name, is_active").eq("is_active", true).order("sort_order"),
      supabase
        .from("calendar_events")
        .select("id, title, description, event_date, event_type, event_time, meeting_url, status, form_url, suggested_by, suggester:profiles!calendar_events_suggested_by_fkey(full_name), logistics:event_logistics(venue)")
        .gte("event_date", from)
        .lte("event_date", to)
        .order("created_at"),
      // Suggestions waiting for the ambassador, from any month.
      isAmbassador
        ? supabase
            .from("calendar_events")
            .select("id, title, description, event_date, event_type, event_time, meeting_url, status, form_url, suggested_by, suggester:profiles!calendar_events_suggested_by_fkey(full_name), logistics:event_logistics(venue)")
            .eq("status", "suggested")
            .order("event_date")
        : Promise.resolve({ data: [] }),
      supabase
        .from("dashboard_notes")
        .select("id, author_id, audience, committee_id, kind, body, created_at, author:profiles!dashboard_notes_author_id_fkey(full_name)")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  const committees = committeesOrFallback(committeeRows);
  const orgId = committees.find((c) => c.slug === "organization")?.id;
  const monthEvents = (eventRows ?? []) as unknown as CalendarEvent[];
  const pending = (pendingRows ?? []) as unknown as CalendarEvent[];
  // Month events plus pending ones from other months (for the approval list).
  const events = [...monthEvents, ...pending.filter((p) => !monthEvents.some((e) => e.id === p.id))];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Calendar
        year={year}
        month={month}
        today={today}
        selected={selected}
        events={events}
        userId={authz.id}
        isAmbassador={isAmbassador}
        canSuggest={canSuggestEvent(authz)}
        canSetForm={isAmbassador || isLeader(authz)}
        canEditDetails={authz.globalRole === "ambassador_assistant" || isCommitteeInsider(authz, orgId)}
      />
      <Notes
        notes={(noteRows ?? []) as unknown as Note[]}
        audiences={noteAudiences(authz, committees)}
        committees={committees}
        userId={authz.id}
        isAmbassador={isAmbassador}
      />
    </div>
  );
}
