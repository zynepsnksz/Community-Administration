import { isCommitteeInsider, isCommitteeLead, type AuthzUser } from "@/lib/permissions";
import { MentorAddButton, MentorCard, type MentorSuggestion } from "./mentors";
import { ProjectAddButton, ProjectCard, type ProjectIdea } from "./ideas";

// Trainer / mentor suggestions and project ideas in one list, newest first;
// each card says on its right what it was added for. Everyone can suggest.
export function Suggestions({
  mentors,
  ideas,
  authz,
  committeeId,
}: {
  mentors: MentorSuggestion[];
  ideas: ProjectIdea[];
  authz: AuthzUser;
  committeeId: string | null;
}) {
  const lead = isCommitteeLead(authz, committeeId);
  const insider = isCommitteeInsider(authz, committeeId);
  const items = [
    ...mentors.map((m) => ({ kind: "mentor" as const, created_at: m.created_at, m })),
    ...ideas.map((p) => ({ kind: "project" as const, created_at: p.created_at, p })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Öneriler</h2>
        <div className="flex flex-wrap gap-2">
          <MentorAddButton />
          <ProjectAddButton />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz öneri yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((it) =>
            it.kind === "mentor" ? (
              <li key={`m-${it.m.id}`}>
                <MentorCard m={it.m} authz={authz} lead={lead} />
              </li>
            ) : (
              <li key={`p-${it.p.id}`}>
                <ProjectCard p={it.p} authz={authz} lead={lead} insider={insider} />
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}
