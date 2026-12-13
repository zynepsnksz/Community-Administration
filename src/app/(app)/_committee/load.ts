import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CommitteeMember, Task } from "./task-board";

const TASK_COLUMNS =
  "id, committee_id, title, description, event_name, assignee_id, status, due_date, github_url, created_at, " +
  "created_by, assigned_at, completed_at, source, source_id, shared_linkedin, shared_instagram, " +
  "assignee:profiles!committee_tasks_assignee_id_fkey(full_name), " +
  "requester:committees!committee_tasks_requested_by_committee_fkey(name), " +
  "comments:committee_task_comments(id, author_id, body, created_at, author:profiles(full_name))";

const STATUS_ORDER = { new: 0, assigned: 1, started: 2, done: 3 } as const;

// A committee (by slug), its members and its tasks: unassigned and newly
// assigned on top, then started, finished at the bottom; newest first within
// each group. Tasks that came from a calendar event carry its form link.
export async function loadCommitteeTasks(slug: string) {
  const supabase = await createClient();
  const { data: committee } = await supabase
    .from("committees")
    .select("id, name, is_active")
    .eq("slug", slug)
    .maybeSingle();
  if (!committee) return { committee: null, members: [], tasks: [] };

  const [{ data: memberRows }, { data: taskRows }] = await Promise.all([
    supabase
      .from("committee_members")
      .select("user_id, role, profile:profiles(full_name)")
      .eq("committee_id", committee.id),
    supabase.from("committee_tasks").select(TASK_COLUMNS).eq("committee_id", committee.id),
  ]);

  const members = ((memberRows ?? []) as unknown as CommitteeMember[]).sort((a, b) =>
    (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? "", "tr"),
  );
  const rows = (taskRows ?? []) as unknown as (Task & { source_id: string | null })[];
  const eventIds = rows.filter((t) => t.source === "event" && t.source_id).map((t) => t.source_id as string);
  const { data: events } = eventIds.length
    ? await supabase.from("calendar_events").select("id, form_url").in("id", eventIds)
    : { data: [] as { id: string; form_url: string | null }[] };
  const formUrl = new Map((events ?? []).map((e) => [e.id, e.form_url]));

  const tasks = rows
    .map((t) => ({
      ...t,
      form_url: t.source === "event" && t.source_id ? formUrl.get(t.source_id) ?? null : null,
      comments: [...(t.comments ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.created_at.localeCompare(a.created_at));
  return { committee, members, tasks };
}
