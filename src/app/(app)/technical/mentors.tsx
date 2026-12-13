import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { formatDate } from "@/lib/format";
import { isCommitteeLead, type AuthzUser } from "@/lib/permissions";
import { deleteMentor, suggestMentor } from "../_committee/actions";
import { Labeled } from "../_committee/task-board";

export type MentorSuggestion = {
  id: string;
  full_name: string;
  linkedin_url: string | null;
  event_detail: string;
  suggested_by: string;
  created_at: string;
  suggester: { full_name: string } | null;
};

// Trainer / mentor suggestions: anyone suggests (name, LinkedIn, which event);
// a card opens the details. The suggester or the Teknik head deletes.
export function MentorSuggestions({
  items,
  authz,
  committeeId,
}: {
  items: MentorSuggestion[];
  authz: AuthzUser;
  committeeId: string | null;
}) {
  const lead = isCommitteeLead(authz, committeeId);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Eğitmen / mentor önerileri</h2>
        <Modal label="+ Eğitmen / mentor öner" title="Eğitmen / mentor öner" variant="primary">
          <ActionForm action={suggestMentor} submitLabel="Öner" resetOnSuccess className="grid gap-3">
            <Labeled label="Ad soyad">
              <input name="full_name" required className={inputClass} />
            </Labeled>
            <Labeled label="LinkedIn linki">
              <input name="linkedin_url" type="url" placeholder="https://www.linkedin.com/in/…" className={inputClass} />
            </Labeled>
            <Labeled label="Etkinlik detayı">
              <textarea
                name="event_detail"
                rows={3}
                placeholder="Hangi etkinlik / konu için? (ör. Flutter atölyesi, 2 saat)"
                className={inputClass}
              />
            </Labeled>
          </ActionForm>
        </Modal>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz öneri yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((m) => (
            <li key={m.id}>
              <Modal
                variant="row"
                title={m.full_name}
                label={
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.full_name}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {m.event_detail || "Etkinlik detayı yok"}
                    </span>
                  </span>
                }
              >
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                  <dt className="text-slate-500">LinkedIn</dt>
                  <dd className="min-w-0 break-all">
                    {m.linkedin_url ? (
                      <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                        {m.linkedin_url}
                      </a>
                    ) : (
                      <span className="text-slate-400">Yok</span>
                    )}
                  </dd>
                  <dt className="text-slate-500">Öneren</dt>
                  <dd>
                    {m.suggester?.full_name || "?"} · {formatDate(m.created_at)}
                  </dd>
                </dl>
                {m.event_detail && (
                  <div className="space-y-1 text-sm">
                    <p className="text-slate-500">Etkinlik detayı</p>
                    <p className="whitespace-pre-line break-words text-slate-800">{m.event_detail}</p>
                  </div>
                )}
                {(m.suggested_by === authz.id || lead) && (
                  <ActionForm action={deleteMentor} submitLabel="Öneriyi sil" danger confirmText={`"${m.full_name}" önerisi silinsin mi?`}>
                    <input type="hidden" name="id" value={m.id} />
                  </ActionForm>
                )}
              </Modal>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
