import { ActionForm, inputClass } from "@/components/action-form";
import { Badge, type BadgeTone } from "@/components/badge";
import { Modal } from "@/components/modal";
import { CoverField } from "./cover-field";
import { claimPost, deletePost, publishPost, savePost } from "./actions";

type Status = "waiting" | "in_review" | "ready" | "approved" | "revision" | "published";

const STATUSES: Record<Status, { label: string; tone: BadgeTone }> = {
  waiting: { label: "Boşta", tone: "slate" },
  in_review: { label: "İncelemeye alındı", tone: "blue" },
  ready: { label: "Onaya hazır", tone: "amber" },
  approved: { label: "Onay geldi", tone: "green" },
  revision: { label: "Revize geldi", tone: "red" },
  published: { label: "Yayına alındı", tone: "slate" },
};
const EDITABLE: Status[] = ["in_review", "ready", "approved", "revision"];

type Rights = { lead: boolean; publisher: boolean; canClaim: boolean };

export type Post = {
  id: string;
  title: string;
  author_name: string;
  status: Status;
  editor_id: string | null;
  editor_note: string;
  revision_note: string;
  url: string | null;
  draft_url: string | null;
  updated_at: string;
};

export type Editor = { id: string; full_name: string };

// Posts in the editorial process, for management and the Medium committee.
// Unassigned posts first: any Medium committee member can take one (0013).
// lead: Medium head + management (reassign, revision notes, delete);
// publisher: ambassador + Medium head ("Yayına alındı").
export function EditorBoard({
  posts,
  editors,
  ...rights
}: {
  posts: Post[];
  editors: Editor[];
} & Rights) {
  const editorName = (id: string | null) => editors.find((e) => e.id === id)?.full_name;
  const open = posts
    .filter((p) => p.status !== "published")
    .sort((a, b) => Number(b.status === "waiting") - Number(a.status === "waiting"));

  return open.length === 0 ? (
    <p className="text-sm text-slate-500">Süreçte yazı yok.</p>
  ) : (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {open.map((p) => (
        <PostCard key={p.id} post={p} editors={editors} editorName={editorName(p.editor_id)} {...rights} />
      ))}
    </ul>
  );
}

function PostCard({
  post,
  editors,
  editorName,
  lead,
  publisher,
  canClaim,
}: {
  post: Post;
  editors: Editor[];
  editorName?: string;
} & Rights) {
  const status = STATUSES[post.status];
  const waiting = post.status === "waiting";

  return (
    <li className="flex items-center">
      <Modal
        variant="row"
        title={post.title}
        label={
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{post.title}</span>
              <span className="block truncate text-xs text-slate-500">
                {post.author_name}
                {editorName && <> · Editör: {editorName}</>}
                {post.revision_note && <span className="text-red-700"> · Revize var</span>}
              </span>
            </span>
            <Badge tone={status.tone}>{status.label}</Badge>
          </>
        }
      >
        <p className="-mt-2 text-sm text-slate-600">
          {post.author_name}
          {editorName && <> · Editör: {editorName}</>}
          {(post.url ?? post.draft_url) && (
            <>
              {" · "}
              <a href={post.url ?? post.draft_url ?? undefined} target="_blank" rel="noopener noreferrer" className="underline">Yazıyı aç</a>
            </>
          )}
        </p>

        {waiting && !lead && post.editor_note && (
          <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-sm">{post.editor_note}</p>
        )}

        {post.revision_note && !lead && (
          <p className="whitespace-pre-line rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
            <span className="font-medium">Revize: </span>
            {post.revision_note}
          </p>
        )}

        {waiting && canClaim && (
          <ActionForm action={claimPost} submitLabel="İncelemeye başla">
            <input type="hidden" name="id" value={post.id} />
            <span className="text-sm text-slate-500">Seni editör yapar, durum &quot;İncelemeye alındı&quot; olur.</span>
          </ActionForm>
        )}

        {(!waiting || lead) && (
          <ActionForm action={savePost} submitLabel="Kaydet" className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={post.id} />
            <Labeled label="Durum">
              <select name="status" defaultValue={post.status} className={inputClass}>
                {(lead ? (["waiting", ...EDITABLE] as Status[]) : EDITABLE).map((s) => (
                  <option key={s} value={s}>{STATUSES[s].label}</option>
                ))}
              </select>
            </Labeled>
            {lead ? (
              <Labeled label="İnceleyen editör">
                <select name="editor_id" defaultValue={post.editor_id ?? ""} className={inputClass}>
                  <option value="">Seçilmedi (Boşta)</option>
                  {editors.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              </Labeled>
            ) : (
              <input type="hidden" name="editor_id" value={post.editor_id ?? ""} />
            )}
            <div className="sm:col-span-2">
              <Labeled label="Editör notu">
                <textarea name="editor_note" rows={2} defaultValue={post.editor_note} className={inputClass} />
              </Labeled>
            </div>
            {lead && (
              <div className="sm:col-span-2">
                <input type="hidden" name="revision_note_before" value={post.revision_note} />
                <Labeled label="Gelen revize (editöre not)">
                  <textarea name="revision_note" rows={2} defaultValue={post.revision_note} className={inputClass} />
                </Labeled>
              </div>
            )}
          </ActionForm>
        )}

        {(publisher || lead) && (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
            {publisher && (
              <Modal label="✓ Yayına alındı" title={`${post.title}: yayına alındı`} variant="primary">
                <ActionForm action={publishPost} submitLabel="Kaydet" className="grid gap-3">
                  <input type="hidden" name="id" value={post.id} />
                  <Labeled label="Yazının linki">
                    <input name="url" type="url" required placeholder="https://medium.com/@hsdhitit/…" className={inputClass} />
                  </Labeled>
                  <CoverField />
                </ActionForm>
              </Modal>
            )}
            {lead && (
              <ActionForm action={deletePost} submitLabel="Sil" danger confirmText={`"${post.title}" silinsin mi?`}>
                <input type="hidden" name="id" value={post.id} />
              </ActionForm>
            )}
          </div>
        )}
      </Modal>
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
