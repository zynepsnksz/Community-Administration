import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { Modal } from "@/components/modal";
import { ShowMore } from "@/components/show-more";
import { addLink, deleteLink, removeLinkCover, setLinkCover, updateLink } from "@/app/(app)/links/actions";
import { formatDate } from "@/lib/format";
import { can, canAddReport, canManageGeneralReport, requiresApproval, type AuthzUser } from "@/lib/permissions";
import { coverImage } from "@/lib/youtube-url";
import { CoverImage } from "@/components/cover-image";

export type LinkKind = "youtube" | "medium" | "report";

export type ArchiveLink = {
  id: string;
  kind: LinkKind;
  committee_id: string | null;
  title: string;
  url: string;
  description: string;
  published_at: string | null;
  created_at: string;
  cover_url: string | null;
  creator: { full_name: string } | null;
};

type Committee = { id: string; name: string; is_active: boolean };

const TEXT: Record<LinkKind, { add: string; titlePh: string; urlPh: string; date: string; empty: string }> = {
  youtube: {
    add: "Yayın ekle",
    titlePh: "Yayın adı (ör. Ayşe Yılmaz ile Bulut Bilişime Giriş)",
    urlPh: "https://www.youtube.com/watch?v=…",
    date: "Yayın tarihi",
    empty: "Henüz yayın yok.",
  },
  medium: {
    add: "Yazı ekle",
    titlePh: "Yazı başlığı",
    urlPh: "https://medium.com/@hsdhitit/…",
    date: "Paylaşım tarihi",
    empty: "Henüz yazı yok.",
  },
  report: {
    add: "Rapor ekle",
    titlePh: "Rapor adı (ör. 7-14 Ekim organizasyon raporu)",
    urlPh: "https://drive.google.com/…",
    date: "Etkinlik / rapor tarihi",
    empty: "Henüz rapor yok.",
  },
};

// A list of links whose titles open the link (video, post, Drive folder),
// with a description, plus add / edit / delete forms for those allowed.
// committeeId: the committee new links belong to (YouTube, Medium). For
// reports it is null and the form asks which committee the report is for.
// compact: broadcast cards with a cover image, without the add form (YouTube,
// whose links come from marking a guest's broadcast done).
export function LinkArchive({
  kind,
  items,
  authz,
  committeeId,
  committees = [],
  compact = false,
}: {
  kind: LinkKind;
  items: ArchiveLink[];
  authz: AuthzUser;
  committeeId: string | null;
  committees?: Committee[];
  compact?: boolean;
}) {
  const text = TEXT[kind];
  const committeeName = (id: string | null) => (id ? committees.find((c) => c.id === id)?.name : "Genel rapor");
  const addable = committeeId
    ? can(authz, "link.add", committeeId)
      ? committees.filter((c) => c.id === committeeId)
      : []
    : [
        ...(kind === "report" && canManageGeneralReport(authz)
          ? [{ id: "general", name: "Genel rapor", is_active: true }]
          : []),
        ...committees.filter((c) => c.is_active && canAddReport(authz, c.id)),
      ];

  if (compact) {
    return items.length === 0 ? (
      <p className="text-sm text-slate-500">{text.empty}</p>
    ) : (
      <ShowMore className="space-y-3">
        {items.map((item) => (
          <BroadcastCard key={item.id} item={item} authz={authz} />
        ))}
      </ShowMore>
    );
  }

  return (
    <div className="space-y-4">
      {addable.length > 0 && (
        <div>
          <Modal label={`+ ${text.add}`} title={text.add} variant="primary">
            <ActionForm action={addLink} submitLabel={text.add} resetOnSuccess className="grid gap-3">
              <input type="hidden" name="kind" value={kind} />
              {committeeId ? (
                <input type="hidden" name="committee_id" value={committeeId} />
              ) : (
                <Labeled label="Komite">
                  <select name="committee_id" required className={inputClass}>
                    {addable.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </Labeled>
              )}
              <LinkFields kind={kind} />
            </ActionForm>
          </Modal>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{text.empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <LinkCard
              key={item.id}
              item={item}
              authz={authz}
              committeeName={kind === "report" ? committeeName(item.committee_id) : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

// A past broadcast: cover (uploaded photo, else the YouTube thumbnail), title
// and date; the card opens the video.
function BroadcastCard({ item, authz }: { item: ArchiveLink; authz: AuthzUser }) {
  const canEdit = can(authz, "link.update", item.committee_id);
  const canDelete = can(authz, "link.delete", item.committee_id);
  const cover = coverImage(item.url, item.cover_url);

  return (
    <li className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-col gap-3 hover:bg-slate-50 sm:flex-row sm:items-center"
      >
        <CoverImage src={cover} />
        <div className="min-w-0 px-4 pb-3 sm:py-3 sm:pl-0">
          <p className="font-medium text-slate-900">{item.title}</p>
          {item.published_at && <p className="mt-1 text-sm text-slate-500">{formatDate(item.published_at)}</p>}
        </div>
      </a>
      {(canEdit || canDelete) && (
        <div className="border-t border-slate-100 px-4 py-1.5 text-right">
          <Modal label="düzenle" title={item.title} variant="link">
            <div className="space-y-5">
              {canEdit && (
                <ActionForm action={updateLink} submitLabel="Kaydet" className="grid gap-3">
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="kind" value={item.kind} />
                  <LinkFields kind={item.kind} values={item} />
                </ActionForm>
              )}
              {canEdit && (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <p className="text-sm font-medium">Kapak fotoğrafı</p>
                  <ActionForm action={setLinkCover} submitLabel="Yükle" resetOnSuccess>
                    <input type="hidden" name="id" value={item.id} />
                    <input name="cover" type="file" required accept="image/jpeg,image/png,image/webp" className="text-sm" />
                  </ActionForm>
                  <p className="text-xs text-slate-500">JPG, PNG ya da WEBP, en fazla 2 MB.</p>
                  {item.cover_url && (
                    <ActionForm action={removeLinkCover} submitLabel="Kapağı kaldır" danger>
                      <input type="hidden" name="id" value={item.id} />
                    </ActionForm>
                  )}
                </div>
              )}
              {canDelete && (
                <ActionForm action={deleteLink} submitLabel="Sil" danger confirmText={`"${item.title}" silinsin mi?`}>
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="kind" value={item.kind} />
                  {requiresApproval(authz, "link.delete", item.committee_id) && (
                    <span className="text-xs text-amber-700">(onaya düşer)</span>
                  )}
                </ActionForm>
              )}
            </div>
          </Modal>
        </div>
      )}
    </li>
  );
}

function LinkCard({
  item,
  authz,
  committeeName,
}: {
  item: ArchiveLink;
  authz: AuthzUser;
  committeeName?: string;
}) {
  const general = item.committee_id === null;
  const canEdit = general ? canManageGeneralReport(authz) : can(authz, "link.update", item.committee_id);
  const canDelete = general ? canManageGeneralReport(authz) : can(authz, "link.delete", item.committee_id);

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-brand-700 underline-offset-2 hover:underline"
        >
          {item.title} <span aria-hidden="true">↗</span>
        </a>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {committeeName && <Badge>{committeeName}</Badge>}
          {item.published_at && <span>{formatDate(item.published_at)}</span>}
        </div>
      </div>
      {item.description && (
        <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{item.description}</p>
      )}
      <p className="mt-2 text-xs text-slate-400">
        Ekleyen: {item.creator?.full_name || "?"} · {formatDate(item.created_at)}
      </p>

      {(canEdit || canDelete) && (
        <div className="mt-2">
          <Modal label="Düzenle" title={item.title} variant="link">
            <div className="space-y-4">
              {canEdit && (
                <ActionForm action={updateLink} submitLabel="Kaydet" className="grid gap-3">
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="kind" value={item.kind} />
                  <LinkFields kind={item.kind} values={item} />
                </ActionForm>
              )}
              {canDelete && (
                <ActionForm
                  action={deleteLink}
                  submitLabel="Sil"
                  danger
                  confirmText={`"${item.title}" silinsin mi?`}
                >
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="kind" value={item.kind} />
                  {!general && requiresApproval(authz, "link.delete", item.committee_id) && (
                    <span className="text-xs text-amber-700">(onaya düşer)</span>
                  )}
                </ActionForm>
              )}
            </div>
          </Modal>
        </div>
      )}
    </li>
  );
}

function LinkFields({ kind, values }: { kind: LinkKind; values?: ArchiveLink }) {
  const text = TEXT[kind];
  return (
    <>
      <Labeled label="Başlık">
        <input name="title" required defaultValue={values?.title} placeholder={text.titlePh} className={inputClass} />
      </Labeled>
      <Labeled label="Link">
        <input
          name="url"
          type="url"
          required
          defaultValue={values?.url}
          placeholder={text.urlPh}
          className={inputClass}
        />
      </Labeled>
      <Labeled label="Açıklama">
        <textarea
          name="description"
          rows={3}
          defaultValue={values?.description}
          placeholder="Kısa açıklama (isteğe bağlı)"
          className={inputClass}
        />
      </Labeled>
      <Labeled label={text.date}>
        <input
          name="published_at"
          type="date"
          defaultValue={values?.published_at ?? ""}
          className={`${inputClass} w-44`}
        />
      </Labeled>
    </>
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

// Columns to select for <LinkArchive>.
export const LINK_COLUMNS =
  "id, kind, committee_id, title, url, description, published_at, created_at, cover_url, creator:profiles!archive_links_created_by_fkey(full_name)";
