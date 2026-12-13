import { ActionForm, inputClass } from "@/components/action-form";
import { Badge, type BadgeTone } from "@/components/badge";
import { formatDateTime } from "@/lib/format";
import type { NoteAudience } from "@/lib/permissions";
import { addNote, deleteNote } from "./actions";

export type Note = {
  id: string;
  author_id: string;
  audience: NoteAudience;
  committee_id: string | null;
  kind: "note" | "announcement" | "feedback" | "report";
  body: string;
  created_at: string;
  author: { full_name: string } | null;
};

const KINDS: Record<Note["kind"], { label: string; tone: BadgeTone } | null> = {
  note: null,
  announcement: { label: "Duyuru", tone: "blue" },
  feedback: { label: "Geri bildirim", tone: "amber" },
  report: { label: "Rapor", tone: "green" },
};

function audienceLabel(n: Note, committeeName: (id: string | null) => string) {
  switch (n.audience) {
    case "everyone": return "Herkes";
    case "leaders": return "Elçi yrd. ve başkanlar";
    case "committee_head": return `${committeeName(n.committee_id)} başkanı ve elçi`;
    case "committee": return `${committeeName(n.committee_id)} komitesi`;
    case "ambassador": return "Sadece elçi";
  }
}

export function Notes({
  notes,
  audiences,
  committees,
  userId,
  isAmbassador,
}: {
  notes: Note[];
  audiences: { value: string; label: string }[];
  committees: { id: string; name: string }[];
  userId: string;
  isAmbassador: boolean;
}) {
  const committeeName = (id: string | null) => committees.find((c) => c.id === id)?.name ?? "Komite";

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Notlar</h2>

      <ActionForm action={addNote} submitLabel="Gönder" resetOnSuccess className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <textarea name="body" required rows={3} placeholder="Notunu yaz…" aria-label="Not" className={inputClass} />
        <div className="flex min-w-0 flex-wrap gap-2">
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm text-slate-600">
            Kimler görsün
            <select name="audience" className={`${inputClass} min-w-0 max-w-full`}>
              {audiences.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </label>
          {isAmbassador && (
            <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-slate-600">
              Tür
              <select name="kind" className={inputClass}>
                <option value="note">Not</option>
                <option value="announcement">Duyuru</option>
                <option value="feedback">Geri bildirim</option>
                <option value="report">Rapor</option>
              </select>
            </label>
          )}
        </div>
      </ActionForm>

      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz not yok.</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => {
            const kind = KINDS[n.kind];
            return (
              <li key={n.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-medium">{n.author?.full_name || "?"}</span>
                    {kind && <Badge tone={kind.tone}>{kind.label}</Badge>}
                    <Badge tone="gray">{audienceLabel(n, committeeName)}</Badge>
                  </span>
                  <span className="text-xs text-slate-400">{formatDateTime(n.created_at)}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-line break-words text-slate-800">{n.body}</p>
                {(n.author_id === userId || isAmbassador) && (
                  <div className="mt-1.5">
                    <ActionForm action={deleteNote} submitLabel="Sil" danger confirmText="Not silinsin mi?">
                      <input type="hidden" name="id" value={n.id} />
                    </ActionForm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
