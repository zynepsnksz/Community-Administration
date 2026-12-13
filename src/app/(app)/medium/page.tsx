import { ActionForm, inputClass } from "@/components/action-form";
import { CoverImage } from "@/components/cover-image";
import { Modal } from "@/components/modal";
import { ShowMore } from "@/components/show-more";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { canPublishMedium, canUseMediumEditor, inMediumCommittee, isMediumLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { CoverField } from "./cover-field";
import { addPost, editPost, refetchMediumCover, removeMediumCover, setMediumCover, updatePost } from "./actions";
import { leaderboard } from "@/lib/leaderboard";
import { EditorBoard, type Editor, type Post } from "./editor-board";
import { Leaderboard } from "./leaderboard";

type Published = { id: string; title: string; author_name: string; url: string; published_at: string | null; cover_url: string | null };

// Medium: anyone submits a post; the editorial process is only for
// management and the Medium committee. Below: "En çok yazanlar" and the
// published posts, for every member.
export default async function MediumPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [{ data: committeeRows }, { data: publishedRows }] = await Promise.all([
    supabase.from("committees").select("id, slug").eq("slug", "medium"),
    supabase.rpc("medium_published"),
  ]);
  const medium = committeesOrFallback(committeeRows, ["medium"])[0];
  const published = (publishedRows ?? []) as Published[];
  const editor = canUseMediumEditor(authz, medium?.id);
  const publisher = canPublishMedium(authz, medium?.id);
  const lead = isMediumLead(authz, medium?.id);

  let posts: Post[] = [];
  let editors: Editor[] = [];
  let memberNames: string[] = [];
  if (lead) {
    // Names to pick as author; any other name can still be typed.
    const { data } = await supabase.from("profiles").select("full_name").eq("is_active", true).order("full_name");
    memberNames = (data ?? []).map((p) => p.full_name as string).filter(Boolean);
  }
  if (editor) {
    const [{ data: postRows }, { data: memberRows }] = await Promise.all([
      supabase
        .from("medium_posts")
        .select("id, title, author_name, status, editor_id, editor_note, revision_note, url, draft_url, updated_at")
        .order("updated_at", { ascending: false }),
      supabase
        .from("committee_members")
        .select("user_id, profiles!inner(full_name)")
        .eq("committee_id", medium?.id ?? ""),
    ]);
    posts = (postRows ?? []) as Post[];
    editors = (memberRows ?? []).map((m) => ({
      id: m.user_id as string,
      full_name: (m.profiles as unknown as { full_name: string } | null)?.full_name ?? "?",
    }));
  }
  const byId = new Map(posts.map((p) => [p.id, p]));
  // Oldest first, so an author's first spelling wins on ties.
  const places = leaderboard(published.map((p) => p.author_name).reverse());

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">Medium</h1>
          <Modal label="+ Yazı ekle" title="Yazı ekle" variant="primary">
            <ActionForm action={addPost} submitLabel="Ekle" resetOnSuccess className="grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Yazı başlığı</span>
                <input name="title" required className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Yazar (ad soyad)</span>
                <input name="author_name" required className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Yazı linki (Medium taslağı, Google Docs vb.)</span>
                <input name="url" type="url" required placeholder="https://…" className={inputClass} />
              </label>
              {lead && <CoverField />}
            </ActionForm>
          </Modal>
        </div>

        {editor && (
          <div className="space-y-3">
            <h2 className="text-lg font-medium">Süreçteki yazılar</h2>
            <EditorBoard
              posts={posts}
              editors={editors}
              lead={lead}
              publisher={publisher}
              canClaim={inMediumCommittee(authz, medium?.id)}
            />
          </div>
        )}
      </section>

      {places.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">En çok yazanlar</h2>
          <Leaderboard places={places} />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Yayınlanan yazılarımız</h2>
        {lead && (
          <datalist id="medium-authors">
            {memberNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
        {published.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz yazı yok.</p>
        ) : (
          <ShowMore className="space-y-3">
            {published.map((p) => {
              const post = byId.get(p.id);
              return (
                <li key={p.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col gap-3 hover:bg-slate-50 sm:flex-row sm:items-center"
                  >
                    <CoverImage src={p.cover_url} />
                    <div className="min-w-0 px-4 pb-3 sm:py-3 sm:pl-0">
                      <p className="font-medium text-slate-900">{p.title}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {p.author_name}
                        {p.published_at && <> · {formatDate(p.published_at)}</>}
                      </p>
                    </div>
                  </a>
                  {post && (lead || publisher) && (
                    <div className="border-t border-slate-100 px-4 py-1.5 text-right">
                      <Modal label="düzenle" title={p.title} variant="link">
                        <div className="space-y-5 text-left">
                          {lead && (
                            <ActionForm action={editPost} submitLabel="Kaydet" className="grid gap-3">
                              <input type="hidden" name="id" value={p.id} />
                              <input type="hidden" name="url_before" value={p.url} />
                              <label className="grid gap-1 text-sm">
                                <span className="text-slate-600">Başlık</span>
                                <input name="title" required defaultValue={p.title} className={inputClass} />
                              </label>
                              <label className="grid gap-1 text-sm">
                                <span className="text-slate-600">Link</span>
                                <input name="url" type="url" required defaultValue={p.url} className={inputClass} />
                              </label>
                              <label className="grid gap-1 text-sm">
                                <span className="text-slate-600">Yazar (listeden seç ya da yaz)</span>
                                <input
                                  name="author_name"
                                  required
                                  list="medium-authors"
                                  defaultValue={p.author_name}
                                  autoComplete="off"
                                  className={inputClass}
                                />
                              </label>
                            </ActionForm>
                          )}
                          {lead && (
                            <div className="space-y-2 border-t border-slate-200 pt-4">
                              <p className="text-sm font-medium">Kapak fotoğrafı</p>
                              <ActionForm action={setMediumCover} submitLabel="Yükle" resetOnSuccess>
                                <input type="hidden" name="id" value={p.id} />
                                <input name="cover" type="file" required accept="image/jpeg,image/png,image/webp" className="text-sm" />
                              </ActionForm>
                              <p className="text-xs text-slate-500">
                                JPG, PNG ya da WEBP, en fazla 2 MB. Yüklemezsen yazının Medium görseli denenir, bulunamazsa HSD logosu görünür.
                              </p>
                              {!p.cover_url?.includes("/storage/v1/object/public/covers/") && (
                                <ActionForm action={refetchMediumCover} submitLabel="Medium görselini getir">
                                  <input type="hidden" name="id" value={p.id} />
                                  <input type="hidden" name="url" value={p.url} />
                                </ActionForm>
                              )}
                              {p.cover_url?.includes("/storage/v1/object/public/covers/") && (
                                <ActionForm action={removeMediumCover} submitLabel="Kapağı kaldır" danger>
                                  <input type="hidden" name="id" value={p.id} />
                                  <input type="hidden" name="url" value={p.url} />
                                </ActionForm>
                              )}
                            </div>
                          )}
                          {publisher && (
                            <ActionForm action={updatePost} submitLabel="Yayından geri al" danger className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                              <input type="hidden" name="id" value={post.id} />
                              <input type="hidden" name="status" value="revision" />
                              <input type="hidden" name="editor_id" value={post.editor_id ?? ""} />
                              <input type="hidden" name="editor_note" value={post.editor_note} />
                              <span className="text-sm text-slate-600">Yazı listeden çıkar, süreçte &quot;Revize geldi&quot; olur.</span>
                            </ActionForm>
                          )}
                        </div>
                      </Modal>
                    </div>
                  )}
                </li>
              );
            })}
          </ShowMore>
        )}
      </section>
    </div>
  );
}
