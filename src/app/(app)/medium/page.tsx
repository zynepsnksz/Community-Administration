import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { ShowMore } from "@/components/show-more";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { canPublishMedium, canUseMediumEditor, inMediumCommittee, isMediumLead } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { addPost, editPost, updatePost } from "./actions";
import { leaderboard } from "@/lib/leaderboard";
import { EditorBoard, type Editor, type Post } from "./editor-board";
import { Leaderboard } from "./leaderboard";

type Published = { id: string; title: string; author_name: string; url: string };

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
        .select("id, title, author_name, status, editor_id, editor_note, revision_note, url, updated_at")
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
          <ShowMore className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {published.map((p) => {
              const post = byId.get(p.id);
              return (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-4 py-3">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-blue-700 underline-offset-2 hover:underline"
                  >
                    {p.title}
                  </a>
                  <span className="text-sm text-slate-500">· {p.author_name}</span>
                  {post && (lead || publisher) && (
                    <Modal label="düzenle" title={p.title} variant="link">
                      <div className="space-y-5">
                        {lead && (
                          <ActionForm action={editPost} submitLabel="Kaydet" className="grid gap-3">
                            <input type="hidden" name="id" value={p.id} />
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
