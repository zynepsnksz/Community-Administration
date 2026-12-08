import { ActionForm, inputClass } from "@/components/action-form";
import { formatDate } from "@/lib/format";
import { COMMITTEE_ROLE_LABELS } from "@/lib/labels";
import { approveUser, rejectUser } from "./actions";
import type { AdminData, AdminProfile } from "./types";

// People who signed up without an invite and wait for approval (migration 0007).
export function PendingTab({ data, pending }: { data: AdminData; pending: AdminProfile[] }) {
  const committees = data.committees.filter((c) => c.is_active);

  if (pending.length === 0) {
    return <p className="text-sm text-slate-500">Onay bekleyen kimse yok.</p>;
  }

  return (
    <ul className="space-y-3">
      {pending.map((p) => (
        <li key={p.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="font-medium">{p.full_name || "(adsız)"}</p>
            <p className="text-sm text-slate-500">
              {p.email} · {formatDate(p.created_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <ActionForm action={approveUser} submitLabel="Onayla" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="user_id" value={p.id} />
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Komite</span>
                <select name="committee_id" defaultValue="" className={inputClass}>
                  <option value="">Komitesiz</option>
                  {committees.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Rol</span>
                <select name="role" defaultValue="core" className={inputClass}>
                  <option value="core">{COMMITTEE_ROLE_LABELS.core}</option>
                  <option value="vice_head">{COMMITTEE_ROLE_LABELS.vice_head}</option>
                  <option value="head">{COMMITTEE_ROLE_LABELS.head}</option>
                </select>
              </label>
            </ActionForm>
            <ActionForm
              action={rejectUser}
              submitLabel="Reddet"
              danger
              confirmText={`${p.full_name || p.email} reddedilsin mi?`}
            >
              <input type="hidden" name="user_id" value={p.id} />
            </ActionForm>
          </div>
        </li>
      ))}
    </ul>
  );
}
