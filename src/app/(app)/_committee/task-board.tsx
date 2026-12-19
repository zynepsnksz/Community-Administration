import type { ReactNode } from "react";
import { ActionForm, inputClass } from "@/components/action-form";
import { Badge, type BadgeTone } from "@/components/badge";
import { Modal } from "@/components/modal";
import { formatDate, formatDateTime } from "@/lib/format";
import { COMMITTEE_ROLE_LABELS } from "@/lib/labels";
import { isCommitteeInsider, isCommitteeLead, type AuthzUser, type CommitteeRole } from "@/lib/permissions";
import {
  addTask,
  addTaskComment,
  addTaskPart,
  assignTask,
  deleteTaskPart,
  setTaskPartDone,
  setTaskShared,
  deleteTask,
  deleteTaskComment,
  setTaskGithub,
  setTaskStatus,
  updateTask,
} from "./actions";

export type TaskStatus = "new" | "assigned" | "started" | "done";
export type TaskSource = "manual" | "design_request" | "event" | "medium" | "youtube";

export type TaskComment = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  author: { full_name: string } | null;
};

// Another person on the task, with their part (e.g. "1. sınıf grubu").
export type TaskPart = {
  id: string;
  assignee_id: string;
  label: string;
  done: boolean;
  created_at: string;
  assignee: { full_name: string } | null;
};

export type Task = {
  id: string;
  committee_id: string;
  title: string;
  description: string;
  event_name: string;
  assignee_id: string | null;
  status: TaskStatus;
  due_date: string | null;
  github_url: string | null;
  created_at: string;
  created_by: string | null;
  assigned_at: string | null;
  completed_at: string | null;
  source: TaskSource;
  shared_linkedin: boolean;
  shared_instagram: boolean;
  assignee: { full_name: string } | null;
  requester: { name: string } | null;
  comments: TaskComment[];
  // Sign-up form of the event the task came from (calendar).
  form_url?: string | null;
  parts?: TaskPart[];
  // For event tasks outside Sosyal Medya: whether Sosyal Medya shared the post.
  social_share?: { linkedin: boolean; instagram: boolean } | null;
};

export type CommitteeMember = {
  user_id: string;
  role: CommitteeRole;
  profile: { full_name: string } | null;
};

export const TASK_STATUSES: Record<TaskStatus, { label: string; tone: BadgeTone }> = {
  new: { label: "Atanmadı", tone: "red" },
  assigned: { label: "Atandı", tone: "gray" },
  started: { label: "Başlatıldı", tone: "amber" },
  done: { label: "Tamamlandı", tone: "green" },
};

const SOURCE_LABELS: Record<TaskSource, string | null> = {
  manual: null,
  design_request: "Tasarım isteği",
  event: "Etkinlikten",
  medium: "Medium'dan",
  youtube: "YouTube'dan",
};

// Committee tasks as stacked cards (name and status); a card opens a window
// with the details. The head assigns and edits (also tasks that arrived
// unassigned); the assignee moves the status and adds a link (GitHub on
// Teknik); committee members comment and tick "paylaşıldı".
export function TaskBoard({
  committeeId,
  members,
  tasks,
  authz,
  linkLabel,
  withShareChecks = false,
  commentsLabel = "Yorumlar",
  commentPlaceholder = "Yorum yaz…",
  hideAssignButton = false,
}: {
  committeeId: string;
  members: CommitteeMember[];
  tasks: Task[];
  authz: AuthzUser;
  // Shows a link field in the task window with this name (e.g. "GitHub").
  linkLabel?: string;
  // "LinkedIn'de / Instagram'da paylaşıldı" checkboxes.
  withShareChecks?: boolean;
  commentsLabel?: string;
  commentPlaceholder?: string;
  // The page shows AssignTaskButton itself (e.g. in its header).
  hideAssignButton?: boolean;
}) {
  const lead = isCommitteeLead(authz, committeeId);
  const mine = tasks.filter((t) => t.assignee_id === authz.id && t.status !== "done").length;
  const unassigned = tasks.filter((t) => t.status === "new").length;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">
          Görevler
          {mine > 0 && <span className="ml-2 text-sm font-normal text-slate-500">({mine} görev sende)</span>}
          {lead && unassigned > 0 && (
            <span className="ml-2 text-sm font-normal text-red-600">({unassigned} atanmayı bekliyor)</span>
          )}
        </h2>
        {lead && !hideAssignButton && <AssignTaskButton committeeId={committeeId} members={members} />}
      </div>

      {tasks.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz görev yok.</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {tasks.map((t) => (
            <li key={t.id}>
              <TaskCard
                task={t}
                members={members}
                authz={authz}
                lead={lead}
                linkLabel={linkLabel}
                withShareChecks={withShareChecks}
                commentsLabel={commentsLabel}
                commentPlaceholder={commentPlaceholder}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// "Görev ata" button; only render it for the committee lead (isCommitteeLead).
export function AssignTaskButton({ committeeId, members }: { committeeId: string; members: CommitteeMember[] }) {
  return (
    <Modal label="+ Görev ata" title="Görev ata" variant="primary">
      {members.length === 0 ? (
        <p className="text-sm text-slate-600">
          Komitede henüz üye yok.
        </p>
      ) : (
        <ActionForm action={addTask} submitLabel="Ata" resetOnSuccess className="grid gap-3">
          <input type="hidden" name="committee_id" value={committeeId} />
          <TaskFields members={members} />
        </ActionForm>
      )}
    </Modal>
  );
}

function TaskCard({
  task: t,
  members,
  authz,
  lead,
  linkLabel,
  withShareChecks,
  commentsLabel,
  commentPlaceholder,
}: {
  task: Task;
  members: CommitteeMember[];
  authz: AuthzUser;
  lead: boolean;
  linkLabel?: string;
  withShareChecks: boolean;
  commentsLabel: string;
  commentPlaceholder: string;
}) {
  const status = TASK_STATUSES[t.status];
  const isMine = t.assignee_id === authz.id;
  const canMove = (isMine || lead) && !!t.assignee_id;
  const canComment = isCommitteeInsider(authz, t.committee_id) || t.created_by === authz.id;
  const canShare = isCommitteeInsider(authz, t.committee_id);
  const source = SOURCE_LABELS[t.source];
  const overdue = t.status !== "done" && !!t.due_date && t.due_date < new Date().toISOString().slice(0, 10);
  const parts = t.parts ?? [];
  const partsDone = parts.filter((p) => p.done).length;
  const extraPeople = new Set(parts.map((p) => p.assignee_id).filter((id) => id !== t.assignee_id)).size;

  const label = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-medium ${t.status === "done" ? "text-slate-500 line-through" : ""}`}>
          {t.title}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {t.assignee_id ? t.assignee?.full_name || "?" : "Kimseye atanmadı"}
          {isMine && " (sen)"}
          {extraPeople > 0 && ` +${extraPeople} kişi`}
          {source && ` · ${source}`}
          {t.event_name && ` · ${t.event_name}`}
          {t.due_date && (
            <span className={overdue ? "text-red-600" : undefined}> · {formatDate(t.due_date)}</span>
          )}
        </span>
      </span>
      {withShareChecks && (t.shared_linkedin || t.shared_instagram) && (
        <span className="hidden shrink-0 text-xs text-slate-500 sm:inline">
          {t.shared_linkedin && "in ✓"} {t.shared_instagram && "ig ✓"}
        </span>
      )}
      {parts.length > 0 && (
        <span className="shrink-0 text-xs text-slate-500" aria-label={`${partsDone}/${parts.length} kısım tamam`}>
          👥 {partsDone}/{parts.length}
        </span>
      )}
      {t.comments.length > 0 && (
        <span className="shrink-0 text-xs text-slate-400" aria-label={`${t.comments.length} not`}>
          💬 {t.comments.length}
        </span>
      )}
      <span className="shrink-0">
        <Badge tone={status.tone}>{status.label}</Badge>
      </span>
    </>
  );

  return (
    <Modal label={label} title={t.title} variant="row">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-slate-500">Durum</dt>
        <dd><Badge tone={status.tone}>{status.label}</Badge></dd>
        <dt className="text-slate-500">Atanan</dt>
        <dd className="break-words">{t.assignee_id ? t.assignee?.full_name || "?" : "Kimseye atanmadı"}</dd>
        {source && (
          <>
            <dt className="text-slate-500">Nereden</dt>
            <dd className="break-words">
              {source}
              {t.requester && ` (${t.requester.name} komitesi)`}
            </dd>
          </>
        )}
        {t.event_name && (
          <>
            <dt className="text-slate-500">Etkinlik</dt>
            <dd className="break-words">{t.event_name}</dd>
          </>
        )}
        {t.due_date && (
          <>
            <dt className="text-slate-500">Son tarih</dt>
            <dd className={overdue ? "text-red-600" : undefined}>{formatDate(t.due_date)}</dd>
          </>
        )}
        {linkLabel && (
          <>
            <dt className="text-slate-500">{linkLabel}</dt>
            <dd className="min-w-0 break-all">
              {t.github_url ? (
                <a href={t.github_url} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">
                  {t.github_url}
                </a>
              ) : (
                <span className="text-slate-400">Eklenmedi</span>
              )}
            </dd>
          </>
        )}
      </dl>
      {t.description && <p className="whitespace-pre-line break-words text-sm text-slate-700">{t.description}</p>}
      {t.form_url && (
        <a
          href={t.form_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          📝 Etkinlik formunu aç
        </a>
      )}

      {lead && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-sm font-medium">{t.assignee_id ? "Başkasına ata" : "Birine ata"}</p>
          {members.length === 0 ? (
            <p className="text-sm text-slate-500">Komitede üye yok.</p>
          ) : (
            <ActionForm action={assignTask} submitLabel="Ata">
              <input type="hidden" name="id" value={t.id} />
              <select name="assignee_id" required defaultValue={t.assignee_id ?? ""} aria-label="Kime" className={`${inputClass} min-w-0 max-w-full`}>
                <option value="" disabled>Üye seç</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.profile?.full_name || "?"}</option>
                ))}
              </select>
            </ActionForm>
          )}
        </div>
      )}

      <TaskParts task={t} members={members} authz={authz} lead={lead} />

      {!withShareChecks && t.social_share && (
        <div className="space-y-1 border-t border-slate-100 pt-3 text-sm">
          <p className="font-medium">Sosyal Medya paylaşımı</p>
          <p className="text-slate-600">
            {t.social_share.linkedin ? "☑" : "☐"} LinkedIn · {t.social_share.instagram ? "☑" : "☐"} Instagram
          </p>
        </div>
      )}

      {withShareChecks && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-sm font-medium">Paylaşıldı mı?</p>
          <div className="flex flex-wrap gap-2">
            {([
              ["linkedin", "LinkedIn'de", t.shared_linkedin],
              ["instagram", "Instagram'da", t.shared_instagram],
            ] as const).map(([channel, name, shared]) =>
              canShare ? (
                <ActionForm key={channel} action={setTaskShared} submitLabel={`${shared ? "☑" : "☐"} ${name} paylaşıldı`}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="channel" value={channel} />
                  <input type="hidden" name="shared" value={shared ? "false" : "true"} />
                </ActionForm>
              ) : (
                <span key={channel} className="text-sm text-slate-600">
                  {shared ? "☑" : "☐"} {name} paylaşıldı
                </span>
              ),
            )}
          </div>
        </div>
      )}

      {canMove && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-sm font-medium">Durumu değiştir</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TASK_STATUSES) as TaskStatus[])
              .filter((s) => s !== t.status && s !== "new")
              .map((s) => (
                <ActionForm key={s} action={setTaskStatus} submitLabel={TASK_STATUSES[s].label}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="status" value={s} />
                </ActionForm>
              ))}
          </div>
          {linkLabel && (
            <ActionForm action={setTaskGithub} submitLabel="Linki kaydet" className="grid gap-2">
              <input type="hidden" name="id" value={t.id} />
              <input
                name="github_url"
                type="url"
                defaultValue={t.github_url ?? ""}
                placeholder="https://…"
                aria-label={`${linkLabel} linki`}
                className={inputClass}
              />
            </ActionForm>
          )}
        </div>
      )}

      <div className="space-y-2 border-t border-slate-100 pt-3">
        <p className="text-sm font-medium">{commentsLabel}</p>
        {t.comments.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz yok.</p>
        ) : (
          <ul className="space-y-2">
            {t.comments.map((c) => (
              <li key={c.id} className="rounded-lg bg-slate-50 p-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{c.author?.full_name || "?"}</span>
                  <span className="text-xs text-slate-400">{formatDateTime(c.created_at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-slate-800">{c.body}</p>
                {(c.author_id === authz.id || lead) && (
                  <div className="mt-1">
                    <ActionForm action={deleteTaskComment} submitLabel="Sil" danger confirmText="Silinsin mi?">
                      <input type="hidden" name="id" value={c.id} />
                    </ActionForm>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {canComment && (
          <ActionForm action={addTaskComment} submitLabel="Gönder" resetOnSuccess className="grid gap-2">
            <input type="hidden" name="task_id" value={t.id} />
            <textarea name="body" required rows={2} placeholder={commentPlaceholder} aria-label={commentsLabel} className={inputClass} />
          </ActionForm>
        )}
      </div>

      {lead && (
        <details className="border-t border-slate-100 pt-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-600">Görevi düzenle</summary>
          <ActionForm action={updateTask} submitLabel="Kaydet" className="mt-3 grid gap-3">
            <input type="hidden" name="id" value={t.id} />
            <TaskFields members={members} task={t} />
          </ActionForm>
          <div className="mt-3">
            <ActionForm action={deleteTask} submitLabel="Görevi sil" danger confirmText={`"${t.title}" silinsin mi?`}>
              <input type="hidden" name="id" value={t.id} />
            </ActionForm>
          </div>
        </details>
      )}
    </Modal>
  );
}

// People on the task besides (or with) its assignee, each with their part.
// The head adds and removes them; each person ticks their own part.
export function TaskParts({
  task: t,
  members,
  authz,
  lead,
}: {
  task: Task;
  members: CommitteeMember[];
  authz: AuthzUser;
  lead: boolean;
}) {
  const parts = t.parts ?? [];
  if (!lead && parts.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      <p className="text-sm font-medium">
        Kişiler{parts.length > 0 && ` (${parts.filter((p) => p.done).length}/${parts.length} tamam)`}
      </p>
      {parts.length > 0 && (
        <ul className="space-y-1.5">
          {parts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
              {p.assignee_id === authz.id || lead ? (
                <ActionForm action={setTaskPartDone} submitLabel={p.done ? "☑" : "☐"}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="done" value={p.done ? "false" : "true"} />
                </ActionForm>
              ) : (
                <span aria-hidden="true">{p.done ? "☑" : "☐"}</span>
              )}
              <span className={`min-w-0 flex-1 break-words ${p.done ? "text-slate-500 line-through" : ""}`}>
                {p.assignee?.full_name || "?"}
                {p.assignee_id === authz.id && " (sen)"}
                {p.label && <span className="text-slate-500"> · {p.label}</span>}
              </span>
              {lead && (
                <ActionForm action={deleteTaskPart} submitLabel="Çıkar" danger confirmText="Bu kişi görevden çıkarılsın mı?">
                  <input type="hidden" name="id" value={p.id} />
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {lead && members.length > 0 && (
        <ActionForm action={addTaskPart} submitLabel="+ Kişi ekle" resetOnSuccess>
          <input type="hidden" name="task_id" value={t.id} />
          <select name="assignee_id" required defaultValue="" aria-label="Kim" className={`${inputClass} min-w-0 max-w-full`}>
            <option value="" disabled>Üye seç</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>{m.profile?.full_name || "?"}</option>
            ))}
          </select>
          <input name="label" placeholder="Kısmı (ör. 1. sınıf grubu)" aria-label="Kısmı" className={`${inputClass} min-w-0`} />
        </ActionForm>
      )}
    </div>
  );
}

function TaskFields({ members, task }: { members: CommitteeMember[]; task?: Task }) {
  return (
    <>
      <Labeled label="Görev">
        <input name="title" required defaultValue={task?.title} className={inputClass} />
      </Labeled>
      <Labeled label="Kime">
        <select name="assignee_id" required defaultValue={task?.assignee_id ?? ""} className={inputClass}>
          <option value="" disabled>Üye seç</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.profile?.full_name || "?"} ({COMMITTEE_ROLE_LABELS[m.role]})
            </option>
          ))}
        </select>
      </Labeled>
      <Labeled label="Etkinlik (isteğe bağlı)">
        <input name="event_name" defaultValue={task?.event_name} placeholder="ör. Bahar Zirvesi" className={inputClass} />
      </Labeled>
      <Labeled label="Son tarih (isteğe bağlı)">
        <input name="due_date" type="date" defaultValue={task?.due_date ?? ""} className={inputClass} />
      </Labeled>
      <Labeled label="Detaylar">
        <textarea name="description" rows={3} defaultValue={task?.description} className={inputClass} />
      </Labeled>
    </>
  );
}

export function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm text-slate-600">
      {label}
      {children}
    </label>
  );
}
