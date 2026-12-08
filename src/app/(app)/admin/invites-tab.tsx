import { ActionForm, inputClass } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { COMMITTEE_ROLE_LABELS } from "@/lib/labels";
import { can, requiresApproval } from "@/lib/permissions";
import { inviteMember, rotateInviteToken, uninviteEmail } from "./actions";
import { ApprovalHint } from "./approval-hint";
import type { AdminData } from "./types";

export function InvitesTab({ data }: { data: AdminData }) {
  const { authz, invites, profiles, committees, signupUrl } = data;
  const profileByEmail = new Map(profiles.map((p) => [p.email, p]));
  const committeeName = (id: string | null) => committees.find((c) => c.id === id)?.name ?? "?";
  const canRemove = can(authz, "invite.remove");
  const roleCommittees = committees.filter((c) => c.is_active && can(authz, "user.set_committee_role", c.id));
  const pending = invites.filter((i) => !profileByEmail.has(i.email));
  const registered = invites.filter((i) => profileByEmail.has(i.email));

  return (
    <div className="space-y-6">
      {can(authz, "invite.add") && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-medium">Üye ekle</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>E-postayı (ve istersen adını, komitesini) buraya ekle.</li>
            <li>
              Aşağıdaki listeden kişiye özel kayıt linkini kopyalayıp gönder. Bu linkle kayıt olan
              onaysız girer, komite rolü otomatik verilir.
            </li>
          </ol>
          <ActionForm action={inviteMember} submitLabel="Üye ekle" resetOnSuccess className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="text-slate-600">E-posta</span>
              <input name="email" type="email" required placeholder="ornek@gmail.com" className={inputClass} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-slate-600">Ad soyad (isteğe bağlı)</span>
              <input name="full_name" placeholder="Kayıtta kendisi de yazabilir" className={inputClass} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-slate-600">Komite (isteğe bağlı)</span>
              <select name="committee_id" defaultValue="" className={inputClass}>
                <option value="">Komitesiz</option>
                {roleCommittees.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-slate-600">Komite rolü</span>
              <select name="role" defaultValue="core" className={inputClass}>
                <option value="core">{COMMITTEE_ROLE_LABELS.core}</option>
                <option value="vice_head">{COMMITTEE_ROLE_LABELS.vice_head}</option>
                <option value="head">{COMMITTEE_ROLE_LABELS.head}</option>
              </select>
            </label>
            {roleCommittees.length > 0 && (
              <ApprovalHint show={requiresApproval(authz, "user.set_committee_role", roleCommittees[0].id)} />
            )}
          </ActionForm>
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            Genel kayıt linki (onay gerekir): <code className="rounded bg-slate-100 px-1.5 py-0.5">{signupUrl}</code>
            <CopyButton text={signupUrl} />
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-medium">Kayıt bekleyenler ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-slate-500">Hesap açmayı bekleyen davet yok.</p>
        ) : (
          <InviteList
            items={pending}
            render={(invite) => (
              <>
                <div>
                  <p className="text-sm font-medium">
                    {invite.full_name ? `${invite.full_name} · ` : ""}
                    {invite.email}
                  </p>
                  <p className="text-xs text-slate-500">
                    {invite.committee_id
                      ? `Kayıtta: ${committeeName(invite.committee_id)} · ${COMMITTEE_ROLE_LABELS[invite.committee_role!]}`
                      : "Komitesiz"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CopyButton
                    text={`${signupUrl}?email=${encodeURIComponent(invite.email)}&token=${invite.invite_token}`}
                    label="Kayıt linkini kopyala"
                  />
                  {can(authz, "invite.add") && (
                    <ActionForm
                      action={rotateInviteToken}
                      submitLabel="Linki yenile"
                      confirmText={`${invite.email} için yeni kayıt linki oluşturulsun mu? Eski link artık onay olmadan giriş sağlamaz.`}
                    >
                      <input type="hidden" name="email" value={invite.email} />
                    </ActionForm>
                  )}
                  {canRemove && (
                    <ActionForm
                      action={uninviteEmail}
                      submitLabel="Daveti sil"
                      danger
                      confirmText={`${invite.email} davetten çıkarılsın mı?`}
                    >
                      <input type="hidden" name="email" value={invite.email} />
                      <ApprovalHint show={requiresApproval(authz, "invite.remove")} />
                    </ActionForm>
                  )}
                </div>
              </>
            )}
          />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Hesap açanlar ({registered.length})</h2>
        <p className="text-sm text-slate-600">
          Listeden çıkarılan kişinin erişimi hemen kapanır.
        </p>
        <InviteList
          items={registered}
          render={(invite) => {
            const profile = profileByEmail.get(invite.email)!;
            const protectedEmail = profile.global_role === "ambassador" || profile.id === authz.id;
            return (
              <>
                <div>
                  <p className="text-sm font-medium">{profile.full_name || "(adsız)"}</p>
                  <p className="text-xs text-slate-500">{invite.email}</p>
                </div>
                {canRemove && !protectedEmail && (
                  <ActionForm
                    action={uninviteEmail}
                    submitLabel="Listeden çıkar"
                    danger
                    confirmText={`${invite.email} listeden çıkarılsın mı? Siteye erişimi kapanır.`}
                  >
                    <input type="hidden" name="email" value={invite.email} />
                    <ApprovalHint show={requiresApproval(authz, "invite.remove")} />
                  </ActionForm>
                )}
              </>
            );
          }}
        />
      </section>
    </div>
  );
}

function InviteList<T extends { email: string }>({
  items,
  render,
}: {
  items: T[];
  render: (item: T) => React.ReactNode;
}) {
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {items.map((item) => (
        <li key={item.email} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          {render(item)}
        </li>
      ))}
    </ul>
  );
}
