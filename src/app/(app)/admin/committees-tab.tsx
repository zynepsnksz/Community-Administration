import { ActionForm, inputClass } from "@/components/action-form";
import { can, requiresApproval } from "@/lib/permissions";
import { createCommittee, setCommitteeArchived, updateCommittee } from "./actions";
import { ApprovalHint } from "./approval-hint";
import type { AdminData } from "./types";

export function CommitteesTab({ data }: { data: AdminData }) {
  const { authz, committees, members } = data;
  const canUpdate = can(authz, "committee.update");
  const canArchive = can(authz, "committee.archive");

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Komiteler silinmez, arşivlenir; geçmiş kayıtları durur. Arşivlenen komitedeki roller
        yetki vermez. Sıra, menülerde ve listelerde görünme sırasıdır.
      </p>

      {can(authz, "committee.create") && (
        <ActionForm action={createCommittee} submitLabel="Komite ekle">
          <input
            name="name"
            required
            placeholder="Yeni komite adı"
            aria-label="Yeni komite adı"
            className={`${inputClass} w-64 max-w-full`}
          />
        </ActionForm>
      )}

      <ul className="space-y-2">
        {committees.map((c) => {
          const count = members.filter((m) => m.committee_id === c.id).length;
          return (
            <li
              key={c.id}
              className={`rounded-xl border bg-white p-4 ${c.is_active ? "border-slate-200" : "border-dashed border-slate-300 opacity-75"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {c.name}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    /{c.slug} · {count} üye{!c.is_active && " · Arşivlendi"}
                  </span>
                </p>
                {canArchive && (
                  <ActionForm
                    action={setCommitteeArchived}
                    submitLabel={c.is_active ? "Arşivle" : "Arşivden çıkar"}
                    danger={c.is_active}
                    confirmText={c.is_active ? `${c.name} arşivlensin mi?` : undefined}
                  >
                    <input type="hidden" name="committee_id" value={c.id} />
                    <input type="hidden" name="archived" value={String(c.is_active)} />
                    <ApprovalHint show={requiresApproval(authz, "committee.archive")} />
                  </ActionForm>
                )}
              </div>

              {canUpdate && (
                <ActionForm action={updateCommittee} submitLabel="Kaydet" className="mt-3 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="committee_id" value={c.id} />
                  <input
                    name="name"
                    defaultValue={c.name}
                    required
                    aria-label="Komite adı"
                    className={`${inputClass} w-64 max-w-full`}
                  />
                  <label className="flex items-center gap-1 text-sm text-slate-600">
                    Sıra
                    <input
                      name="sort_order"
                      type="number"
                      defaultValue={c.sort_order}
                      className={`${inputClass} w-16`}
                    />
                  </label>
                </ActionForm>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
