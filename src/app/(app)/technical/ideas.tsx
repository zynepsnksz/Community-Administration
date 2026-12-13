import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { Modal } from "@/components/modal";
import { formatDate } from "@/lib/format";
import { isCommitteeInsider, isCommitteeLead, type AuthzUser } from "@/lib/permissions";
import { addProjectIdea, deleteProjectIdea, setProjectSimilar } from "../_committee/actions";
import { Labeled } from "../_committee/task-board";

export type ProjectIdea = {
  id: string;
  title: string;
  description: string;
  has_similar: boolean | null;
  similar_url: string | null;
  similar_note: string;
  suggested_by: string;
  created_at: string;
  suggester: { full_name: string } | null;
};

function similarBadge(has: boolean | null) {
  if (has === true) return <Badge tone="amber">Benzeri var</Badge>;
  if (has === false) return <Badge tone="green">Benzeri yok</Badge>;
  return <Badge tone="gray">Bakılmadı</Badge>;
}

// Project ideas: anyone adds one; in its window the suggester or the Teknik
// committee notes whether a similar project exists, with its link.
export function ProjectIdeas({
  items,
  authz,
  committeeId,
}: {
  items: ProjectIdea[];
  authz: AuthzUser;
  committeeId: string | null;
}) {
  const lead = isCommitteeLead(authz, committeeId);
  const insider = isCommitteeInsider(authz, committeeId);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Proje önerileri</h2>
        <Modal label="+ Proje öner" title="Proje öner" variant="primary">
          <ActionForm action={addProjectIdea} submitLabel="Öner" resetOnSuccess className="grid gap-3">
            <Labeled label="Proje adı">
              <input name="title" required className={inputClass} />
            </Labeled>
            <Labeled label="Açıklama">
              <textarea name="description" rows={4} placeholder="Ne yapacak, kimin işine yarar?" className={inputClass} />
            </Labeled>
          </ActionForm>
        </Modal>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz proje önerisi yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((p) => {
            const canEdit = p.suggested_by === authz.id || insider;
            return (
              <li key={p.id}>
                <Modal
                  variant="row"
                  title={p.title}
                  label={
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.title}</span>
                        <span className="block truncate text-xs text-slate-500">{p.suggester?.full_name || "?"}</span>
                      </span>
                      <span className="shrink-0">{similarBadge(p.has_similar)}</span>
                    </>
                  }
                >
                  <p className="text-xs text-slate-500">
                    Öneren: {p.suggester?.full_name || "?"} · {formatDate(p.created_at)}
                  </p>
                  {p.description && <p className="whitespace-pre-line break-words text-sm text-slate-800">{p.description}</p>}

                  <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      Benzer proje var mı? {similarBadge(p.has_similar)}
                    </p>
                    {p.similar_url && (
                      <a href={p.similar_url} target="_blank" rel="noopener noreferrer" className="block break-all text-blue-700 underline">
                        {p.similar_url}
                      </a>
                    )}
                    {p.similar_note && <p className="whitespace-pre-line break-words text-slate-700">{p.similar_note}</p>}

                    {canEdit && (
                      <ActionForm action={setProjectSimilar} submitLabel="Kaydet" className="grid gap-2">
                        <input type="hidden" name="id" value={p.id} />
                        <fieldset className="flex flex-wrap items-center gap-4">
                          <legend className="sr-only">Benzer proje var mı?</legend>
                          {[
                            ["yes", "Var", p.has_similar === true],
                            ["no", "Yok", p.has_similar === false],
                            ["unknown", "Bakılmadı", p.has_similar === null],
                          ].map(([value, text, checked]) => (
                            <label key={value as string} className="flex items-center gap-1">
                              <input type="radio" name="has_similar" value={value as string} defaultChecked={checked as boolean} />
                              {text}
                            </label>
                          ))}
                        </fieldset>
                        <input
                          name="similar_url"
                          type="url"
                          defaultValue={p.similar_url ?? ""}
                          placeholder="Benzer projenin linki (varsa)"
                          aria-label="Benzer projenin linki"
                          className={inputClass}
                        />
                        <textarea
                          name="similar_note"
                          rows={2}
                          defaultValue={p.similar_note}
                          placeholder="Not: farkımız ne olur?"
                          aria-label="Not"
                          className={inputClass}
                        />
                      </ActionForm>
                    )}
                  </div>

                  {(p.suggested_by === authz.id || lead) && (
                    <ActionForm action={deleteProjectIdea} submitLabel="Öneriyi sil" danger confirmText={`"${p.title}" silinsin mi?`}>
                      <input type="hidden" name="id" value={p.id} />
                    </ActionForm>
                  )}
                </Modal>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
