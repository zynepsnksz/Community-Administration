import { getAuthzUser } from "@/lib/authz";
import { createClient } from "@/lib/supabase/server";
import { loadCommitteeTasks } from "../_committee/load";
import { TaskBoard } from "../_committee/task-board";
import { MentorSuggestions, type MentorSuggestion } from "./mentors";
import { ProjectIdeas, type ProjectIdea } from "./ideas";

// Teknik: tasks with progress notes and a GitHub link, then trainer / mentor
// suggestions, then project ideas, one under the other. Everyone can read and suggest.
export default async function TechnicalPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [{ committee, members, tasks }, { data: mentorRows }, { data: ideaRows }] = await Promise.all([
    loadCommitteeTasks("technical"),
    supabase
      .from("tech_mentor_suggestions")
      .select("id, full_name, linkedin_url, event_detail, suggested_by, created_at, suggester:profiles(full_name)")
      .order("created_at", { ascending: false }),
    supabase
      .from("tech_project_ideas")
      .select("id, title, description, has_similar, similar_url, similar_note, suggested_by, created_at, suggester:profiles(full_name)")
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold">{committee?.name ?? "Teknik"}</h1>

      {committee ? (
        <TaskBoard
          committeeId={committee.id}
          members={members}
          tasks={tasks}
          authz={authz}
          linkLabel="GitHub"
          commentsLabel="İlerleme notları"
          commentPlaceholder="Ne durumda? İlerleme notunu yaz…"
        />
      ) : (
        <p className="text-sm text-slate-500">Teknik komitesi bulunamadı.</p>
      )}
      <MentorSuggestions
        items={(mentorRows ?? []) as unknown as MentorSuggestion[]}
        authz={authz}
        committeeId={committee?.id ?? null}
      />
      <ProjectIdeas
        items={(ideaRows ?? []) as unknown as ProjectIdea[]}
        authz={authz}
        committeeId={committee?.id ?? null}
      />
    </div>
  );
}
