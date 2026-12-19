import { ActionForm, inputClass } from "@/components/action-form";
import { COMMITTEE_ROLE_LABELS, GLOBAL_ROLE_LABELS } from "@/lib/labels";
import { can, requiresApproval } from "@/lib/permissions";
import {
  assignTemporaryPassword,
  setActive,
  setCommitteeRole,
  setGlobalRole,
  transferAmbassador,
} from "./actions";
import { ApprovalHint } from "./approval-hint";
import type { AdminData, AdminProfile } from "./types";

export function UsersTab({ data }: { data: AdminData }) {
  const { authz, profiles } = data;
  // Ambassador first, then active users, then inactive ones.
  const sorted = [...profiles].sort(
    (a, b) =>
      Number(b.global_role === "ambassador") - Number(a.global_role === "ambassador") ||
      Number(b.is_active) - Number(a.is_active),
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {profiles.length} kullanıcı. Kullanıcılar silinmez; mezun olan pasife alınır, geçmiş
        kayıtları durur.
      </p>
      {sorted.map((p) => (
        <UserCard key={p.id} profile={p} data={data} isSelf={p.id === authz.id} />
      ))}
    </div>
  );
}

function UserCard({ profile: p, data, isSelf }: { profile: AdminProfile; data: AdminData; isSelf: boolean }) {
  const { authz, committees, members } = data;
  const isAmbassador = p.global_role === "ambassador";
  const protectedUser = isSelf || isAmbassador;
  const memberships = members.filter((m) => m.user_id === p.id);
  const committeeName = (id: string) => committees.find((c) => c.id === id)?.name ?? "?";
  // Only the ambassador changes their own committee role (0017), and only
  // the ambassador touches the ambassador's account (0018).
  const viewerIsAmbassador = authz.globalRole === "ambassador";
  const selfBlocked = !viewerIsAmbassador && (isSelf || isAmbassador);
  const editableCommittees = selfBlocked
    ? []
    : committees.filter((c) => c.is_active && can(authz, "user.set_committee_role", c.id));

  // Current committees this viewer may take the person out of: left when the
  // committee is changed with "Komite değiştir" ticked.
  const movable = memberships.filter((m) => editableCommittees.some((c) => c.id === m.committee_id));

  const canGlobal = !protectedUser && can(authz, "user.set_global_role");
  const activeAction = p.is_active ? "user.deactivate" : "user.reactivate";
  const canActive = !protectedUser && can(authz, activeAction);
  const canTemp = !protectedUser && can(authz, "user.set_temp_password");
  const canTransfer = !isSelf && p.is_active && can(authz, "ambassador.transfer");
  const hasActions = canGlobal || editableCommittees.length > 0 || canActive || canTemp || canTransfer;

  return (
    <div className={`rounded-xl border bg-white p-4 ${p.is_active ? "border-slate-200" : "border-dashed border-slate-300 opacity-75"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {p.full_name || "(adsız)"} {isSelf && <span className="text-xs text-slate-500">(sen)</span>}
          </p>
          <p className="text-sm text-slate-500">{p.email}</p>
        </div>
        <div className="flex flex-wrap gap-1 text-xs">
          <Badge>{GLOBAL_ROLE_LABELS[p.global_role]}</Badge>
          {!p.is_active && <Badge tone="gray">Pasif</Badge>}
          {p.must_change_password && <Badge tone="amber">Şifre değiştirmeli</Badge>}
        </div>
      </div>

      <p className="mt-2 text-sm text-slate-600">
        {memberships.length > 0
          ? memberships.map((m) => `${committeeName(m.committee_id)} · ${COMMITTEE_ROLE_LABELS[m.role]}`).join(", ")
          : !isAmbassador && <span className="text-slate-400">Komitesi yok</span>}
      </p>

      {hasActions && (
        <details className="mt-3">
          <summary className="inline-block cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
            Düzenle (rol, komite)
          </summary>
          <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
            {canGlobal && (
              <ActionForm action={setGlobalRole} submitLabel="Kaydet">
                <input type="hidden" name="user_id" value={p.id} />
                <label className="text-sm text-slate-600">Genel rol</label>
                <select name="role" defaultValue={p.global_role} className={inputClass}>
                  <option value="member">{GLOBAL_ROLE_LABELS.member}</option>
                  <option value="ambassador_assistant">{GLOBAL_ROLE_LABELS.ambassador_assistant}</option>
                </select>
                <ApprovalHint show={requiresApproval(authz, "user.set_global_role")} />
              </ActionForm>
            )}

            {editableCommittees.length > 0 && (
              <ActionForm action={setCommitteeRole} submitLabel="Kaydet">
                <input type="hidden" name="user_id" value={p.id} />
                <label className="text-sm text-slate-600">Komite ve görev</label>
                <select name="committee_id" className={inputClass}>
                  {editableCommittees.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select name="role" defaultValue="core" className={inputClass}>
                  <option value="head">{COMMITTEE_ROLE_LABELS.head}</option>
                  <option value="vice_head">{COMMITTEE_ROLE_LABELS.vice_head}</option>
                  <option value="core">{COMMITTEE_ROLE_LABELS.core}</option>
                  <option value="">Komiteden çıkar</option>
                </select>
                {movable.length > 0 && (
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input type="checkbox" name="move" defaultChecked />
                    Komite değiştir: {movable.map((m) => committeeName(m.committee_id)).join(", ")} komitesinden çıkar
                  </label>
                )}
                {movable.map((m) => (
                  <input key={m.committee_id} type="hidden" name="other_committee_id" value={m.committee_id} />
                ))}
                <ApprovalHint show={requiresApproval(authz, "user.set_committee_role", editableCommittees[0].id)} />
              </ActionForm>
            )}

            <div className="flex flex-wrap gap-2">
              {canActive && (
                <ActionForm
                  action={setActive}
                  submitLabel={p.is_active ? "Pasife al" : "Aktif et"}
                  danger={p.is_active}
                  confirmText={p.is_active ? `${p.email} pasife alınsın mı? Giriş yapamayacak.` : undefined}
                >
                  <input type="hidden" name="user_id" value={p.id} />
                  <input type="hidden" name="active" value={String(!p.is_active)} />
                  <ApprovalHint show={requiresApproval(authz, activeAction)} />
                </ActionForm>
              )}
              {canTemp && (
                <ActionForm
                  action={assignTemporaryPassword}
                  submitLabel="Geçici şifre ata"
                  confirmText={`${p.email} için geçici şifre oluşturulsun mu? Mevcut şifresi ve oturumları geçersiz olur.`}
                >
                  <input type="hidden" name="user_id" value={p.id} />
                </ActionForm>
              )}
            </div>

            {canTransfer && (
              <ActionForm action={transferAmbassador} submitLabel="Elçiliği devret" danger>
                <input type="hidden" name="user_id" value={p.id} />
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" name="confirm" />
                  Elçiliği bu kişiye devrediyorum; ben üye olacağım.
                </label>
              </ActionForm>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "gray" | "amber" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    gray: "bg-slate-200 text-slate-600",
    amber: "bg-amber-100 text-amber-800",
  };
  return <span className={`rounded-full px-2 py-0.5 ${tones[tone]}`}>{children}</span>;
}
