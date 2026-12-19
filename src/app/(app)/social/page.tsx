import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { redirect } from "next/navigation";
import { getAuthzUser } from "@/lib/authz";
import { FAST_BONUS, FAST_HOURS, POINTS_PER_TASK, pointsBoard } from "@/lib/leaderboard";
import { canSeeSocialPage, isCommitteeLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { requestDesign } from "../_committee/actions";
import { loadCommitteeTasks } from "../_committee/load";
import { AssignTaskButton, Labeled, TaskBoard } from "../_committee/task-board";
import { Leaderboard } from "../medium/leaderboard";

// Sosyal Medya: tasks (also the ones that arrive by themselves from events,
// Medium and YouTube, and design requests from other heads), and the Top 3.
// Templates are on /social/templates.
export default async function SocialPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();
  const [{ committee, members, tasks }, { data: committeeRows }] = await Promise.all([
    loadCommitteeTasks("social-media"),
    supabase.from("committees").select("id, name, slug").eq("is_active", true).order("sort_order"),
  ]);

  if (!canSeeSocialPage(authz, committee?.id)) redirect("/");

  // "Tasarım iste": heads for their own committee; the ambassador and the
  // assistant for any committee.
  const management = authz.globalRole === "ambassador" || authz.globalRole === "ambassador_assistant";
  const requestFor = (committeeRows ?? []).filter(
    (c) => c.slug !== "social-media" && (management || authz.committeeRoles[c.id] === "head"),
  );

  const board = pointsBoard(
    tasks
      .filter((t) => t.status === "done" && t.assignee_id)
      .map((t) => ({ name: t.assignee?.full_name || "?", assigned_at: t.assigned_at, completed_at: t.completed_at })),
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{committee?.name ?? "Sosyal Medya"}</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/social/templates"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            🎨 Şablonlar
          </Link>
          {committee && isCommitteeLead(authz, committee.id) && (
            <AssignTaskButton committeeId={committee.id} members={members} />
          )}
          {requestFor.length > 0 && (
            <Modal label="+ Tasarım iste" title="Sosyal Medya'dan tasarım iste" variant="primary">
              <ActionForm action={requestDesign} submitLabel="İste" resetOnSuccess className="grid gap-3">
                <Labeled label="Hangi komite için">
                  <select name="committee_id" required className={inputClass}>
                    {requestFor.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </Labeled>
                <Labeled label="Ne lazım">
                  <input name="title" required placeholder="ör. Hackathon afişi" className={inputClass} />
                </Labeled>
                <Labeled label="Etkinlik (isteğe bağlı)">
                  <input name="event_name" className={inputClass} />
                </Labeled>
                <Labeled label="Ne zamana (isteğe bağlı)">
                  <input name="due_date" type="date" className={inputClass} />
                </Labeled>
                <Labeled label="Detaylar">
                  <textarea name="description" rows={3} placeholder="Boyut, metin, renkler…" className={inputClass} />
                </Labeled>
              </ActionForm>
            </Modal>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Top 3</h2>
        <p className="text-sm text-slate-500">
          Tamamlanan her görev {POINTS_PER_TASK} puan; atandıktan sonra {FAST_HOURS} saat içinde
          tamamlanırsa +{FAST_BONUS} puan daha.
        </p>
        {board.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz tamamlanan görev yok.</p>
        ) : (
          <Leaderboard places={board} unit="puan" />
        )}
      </section>

      {committee ? (
        <TaskBoard
          committeeId={committee.id}
          members={members}
          tasks={tasks}
          authz={authz}
          linkLabel="Link"
          withShareChecks
          hideAssignButton
        />
      ) : (
        <p className="text-sm text-slate-500">Sosyal Medya komitesi bulunamadı.</p>
      )}
    </div>
  );
}
