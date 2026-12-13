import { getAuthzUser } from "@/lib/authz";
import { loadCommitteeTasks } from "../_committee/load";
import { TaskBoard } from "../_committee/task-board";

// PR ve Üye İlişkileri: the head assigns tasks (e.g. for an event's PR) to
// committee members; they mark progress and comment. Everyone can read.
export default async function PrPage() {
  const authz = await getAuthzUser();
  const { committee, members, tasks } = await loadCommitteeTasks("pr");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{committee?.name ?? "PR ve Üye İlişkileri"}</h1>
      {committee ? (
        <TaskBoard committeeId={committee.id} members={members} tasks={tasks} authz={authz} withShareChecks />
      ) : (
        <p className="text-sm text-slate-500">PR komitesi bulunamadı.</p>
      )}
    </div>
  );
}
