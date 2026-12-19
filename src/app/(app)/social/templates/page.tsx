import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { redirect } from "next/navigation";
import { getAuthzUser } from "@/lib/authz";
import { canSeeCommitteePage, isCommitteeInsider, isCommitteeLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { addTemplate, deleteTemplate } from "../../_committee/actions";
import { Labeled } from "../../_committee/task-board";

type Template = { id: string; title: string; url: string; created_by: string };

// Ready-made templates: cards side by side; a card opens its Canva link.
// Sosyal Medya members (and the assistant) add; the adder or the head deletes.
export default async function TemplatesPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();
  const [{ data: committee }, { data: rows }] = await Promise.all([
    supabase.from("committees").select("id").eq("slug", "social-media").maybeSingle(),
    supabase.from("social_templates").select("id, title, url, created_by").order("title"),
  ]);
  const templates = (rows ?? []) as Template[];
  const committeeId = committee?.id ?? null;
  if (!canSeeCommitteePage(authz, committeeId)) redirect("/");
  const canAdd = authz.globalRole === "ambassador_assistant" || isCommitteeInsider(authz, committeeId);
  const lead = isCommitteeLead(authz, committeeId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/social" className="text-sm text-slate-500 hover:text-slate-900">← Sosyal Medya</Link>
          <h1 className="text-2xl font-semibold">Şablonlar</h1>
        </div>
        {canAdd && (
          <Modal label="+ Şablon ekle" title="Şablon ekle" variant="primary">
            <ActionForm action={addTemplate} submitLabel="Ekle" resetOnSuccess className="grid gap-3">
              <Labeled label="Neyin şablonu">
                <input name="title" required placeholder="ör. Etkinlik duyuru postu" className={inputClass} />
              </Labeled>
              <Labeled label="Canva linki">
                <input name="url" type="url" required placeholder="https://www.canva.com/design/…" className={inputClass} />
              </Labeled>
            </ActionForm>
          </Modal>
        )}
      </div>

      {templates.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz şablon yok.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {templates.map((t) => (
            <li key={t.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white">
              <a
                href={t.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-28 flex-1 flex-col items-center justify-center gap-2 rounded-t-xl p-4 text-center hover:bg-slate-50"
              >
                <span className="text-3xl" aria-hidden="true">🎨</span>
                <span className="break-words text-sm font-medium">{t.title}</span>
                <span className="text-xs text-slate-500">Canva&apos;da aç ↗</span>
              </a>
              {(t.created_by === authz.id || lead) && (
                <div className="border-t border-slate-100 px-3 py-2">
                  <ActionForm action={deleteTemplate} submitLabel="Sil" danger confirmText={`"${t.title}" şablonu silinsin mi?`}>
                    <input type="hidden" name="id" value={t.id} />
                  </ActionForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
