import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { Modal } from "@/components/modal";
import { daysSince, formatDate, formatDateTime, toLocalInput } from "@/lib/format";
import { can, requiresApproval, type Action, type AuthzUser } from "@/lib/permissions";
import { nextStatuses, YT_NEEDS_DETAILS, YT_STATUSES, type YtStatus } from "@/workflows/youtube";
import {
  completeGuest,
  deleteSuggestion,
  scheduleGuest,
  setSuggestionNotes,
  setSuggestionStatus,
  suggestSpeaker,
} from "./actions";

export type Suggestion = {
  id: string;
  speaker_full_name: string;
  linkedin_url: string;
  can_moderate: boolean;
  status: YtStatus;
  hsd_sent_at: string | null;
  scheduled_at: string | null;
  schedule_note: string;
  notes: string;
  created_at: string;
  suggested_by: string;
  suggester: { full_name: string } | null;
};

// From "Saat-tarih planlanıyor" until the broadcast, the date can be set or corrected.
const SCHEDULABLE: YtStatus[] = ["scheduling", "scheduled", "request_created", "questions_ready", "questions_sent"];

export function SuggestButton() {
  return (
    <Modal label="+ Konuk öner" title="Konuk öner" variant="primary">
      <ActionForm action={suggestSpeaker} submitLabel="Öner" resetOnSuccess className="grid gap-3">
        <Labeled label="Ad soyad">
          <input name="speaker_full_name" required className={inputClass} />
        </Labeled>
        <Labeled label="LinkedIn linki">
          <input name="linkedin_url" type="url" placeholder="https://www.linkedin.com/in/…" className={inputClass} />
        </Labeled>
        <fieldset className="flex items-center gap-4 text-sm">
          <legend className="mb-1 text-slate-600">Moderatörlük yapabilir mi?</legend>
          <label className="flex items-center gap-1">
            <input type="radio" name="can_moderate" value="yes" /> Evet
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="can_moderate" value="no" defaultChecked /> Hayır
          </label>
        </fieldset>
      </ActionForm>
    </Modal>
  );
}

// Guests whose process is still going on.
export function Suggestions({
  items,
  authz,
  youtubeId,
}: {
  items: Suggestion[];
  authz: AuthzUser;
  youtubeId: string;
}) {
  return items.length === 0 ? (
    <p className="text-sm text-slate-500">Süreçte konuk yok.</p>
  ) : (
    <ul className="space-y-3">
      {items.map((s) => (
        <GuestCard key={s.id} s={s} authz={authz} youtubeId={youtubeId} />
      ))}
    </ul>
  );
}

function GuestCard({ s, authz, youtubeId }: { s: Suggestion; authz: AuthzUser; youtubeId: string }) {
  const status = YT_STATUSES[s.status];
  const moves = nextStatuses(s.status).filter(
    (t) => !YT_NEEDS_DETAILS.includes(t.to) && can(authz, t.action as Action, youtubeId),
  );
  const canContact = can(authz, "yt.status.contact", youtubeId);
  const canNotes = can(authz, "yt.notes", youtubeId);
  const ownWithdrawable = s.suggested_by === authz.id && s.status === "suggested";
  const canDelete = ownWithdrawable || can(authz, "yt.suggestion.delete", youtubeId);
  const waiting = s.status === "hsd_sent" ? daysSince(s.hsd_sent_at) : null;
  const awaitingAmbassador = s.status === "questions_ready" && !can(authz, "yt.questions.approve", youtubeId);

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {s.linkedin_url ? (
            <a
              href={s.linkedin_url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand-700 underline-offset-2 hover:underline"
            >
              {s.speaker_full_name} <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <span className="font-medium">{s.speaker_full_name}</span>
          )}
          <p className="text-xs text-slate-500">
            Öneren: {s.suggester?.full_name || "?"} · {formatDate(s.created_at)} · Moderatörlük:{" "}
            {s.can_moderate ? "Evet" : "Hayır"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Badge tone={status.tone}>{status.label}</Badge>
          {waiting !== null && <Badge tone="amber">{waiting} gündür onayda</Badge>}
          {awaitingAmbassador && <Badge tone="amber">Elçi onayında</Badge>}
        </div>
      </div>

      {s.scheduled_at && (
        <p className="mt-2 text-sm">
          <span className="font-medium">📅 {formatDateTime(s.scheduled_at)}</span>
          {s.schedule_note && <span className="text-slate-600"> · {s.schedule_note}</span>}
        </p>
      )}
      {s.notes && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{s.notes}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {moves.map((m) => {
          const to = YT_STATUSES[m.to];
          const final = to.tone === "red";
          const label = m.to === "questions_sent" ? "Soruları onayla → Konuşmacıya gönderildi" : `→ ${to.label}`;
          const pending = requiresApproval(authz, m.action as Action, youtubeId) && (
            <span className="text-xs text-amber-700">(onaya düşer)</span>
          );
          if (final) {
            // Closing moves ask why; the suggester gets the reason in Bildirimler.
            return (
              <Modal key={m.to} label={label} title={`${s.speaker_full_name}: ${to.label}`}>
                <ActionForm action={setSuggestionStatus} submitLabel={`"${to.label}" olarak işaretle`} danger className="grid gap-3">
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="status" value={m.to} />
                  <Labeled label="Neden? (öneren kişiye bildirim olarak gider)">
                    <textarea name="reason" required rows={3} className={inputClass} />
                  </Labeled>
                  <p className="text-xs text-slate-500">Konuk listeden çıkar.</p>
                  {pending}
                </ActionForm>
              </Modal>
            );
          }
          return (
            <ActionForm key={m.to} action={setSuggestionStatus} submitLabel={label}>
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="status" value={m.to} />
              {pending}
            </ActionForm>
          );
        })}

        {canContact && SCHEDULABLE.includes(s.status) && (
          <Modal
            label={s.scheduled_at ? "Saat-tarihi düzenle" : "→ Saat-tarih belirlendi"}
            title={`${s.speaker_full_name}: saat ve tarih`}
          >
            <ActionForm action={scheduleGuest} submitLabel="Kaydet" className="grid gap-3">
              <input type="hidden" name="id" value={s.id} />
              <Labeled label="Tarih ve saat">
                <input
                  type="datetime-local"
                  name="scheduled_at"
                  required
                  defaultValue={toLocalInput(s.scheduled_at)}
                  className={inputClass}
                />
              </Labeled>
              <Labeled label="Not">
                <textarea name="note" rows={3} defaultValue={s.schedule_note} className={inputClass} />
              </Labeled>
              {requiresApproval(authz, "yt.status.contact", youtubeId) && (
                <span className="text-xs text-amber-700">(onaya düşer)</span>
              )}
            </ActionForm>
          </Modal>
        )}

        {canContact && s.status === "questions_sent" && (
          <Modal label="✓ Yayın yapıldı" title="Yayın yapıldı" variant="primary">
            <ActionForm action={completeGuest} submitLabel="Kaydet" className="grid gap-3">
              <input type="hidden" name="id" value={s.id} />
              <Labeled label="Yayının adı">
                <input
                  name="title"
                  required
                  defaultValue={s.speaker_full_name}
                  placeholder="ör. Code Cast: Ayşe Yılmaz"
                  className={inputClass}
                />
              </Labeled>
              <Labeled label="Yayın linki">
                <input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" className={inputClass} />
              </Labeled>
              <Labeled label="Kapak fotoğrafı (isteğe bağlı, en fazla 2 MB)">
                <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" />
              </Labeled>
            </ActionForm>
          </Modal>
        )}

        {(canNotes || canDelete) && (
          <Modal label="Not / sil" title={s.speaker_full_name} variant="link">
            <div className="space-y-4">
              {canNotes && (
                <ActionForm action={setSuggestionNotes} submitLabel="Notu kaydet" className="grid gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <textarea name="notes" rows={3} defaultValue={s.notes} aria-label="Not" className={inputClass} />
                </ActionForm>
              )}
              {canDelete && (
                <ActionForm
                  action={deleteSuggestion}
                  submitLabel={ownWithdrawable ? "Önerimi geri çek" : "Sil"}
                  danger
                  confirmText={`${s.speaker_full_name} önerisi silinsin mi?`}
                >
                  <input type="hidden" name="id" value={s.id} />
                  {!ownWithdrawable && requiresApproval(authz, "yt.suggestion.delete", youtubeId) && (
                    <span className="text-xs text-amber-700">(onaya düşer)</span>
                  )}
                </ActionForm>
              )}
            </div>
          </Modal>
        )}
      </div>
    </li>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-slate-600">{label}</span>
      {children}
    </label>
  );
}
