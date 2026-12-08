import { LINK_COLUMNS, LinkArchive, type ArchiveLink } from "@/components/link-archive";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { YT_CLOSED } from "@/workflows/youtube";
import { SuggestButton, Suggestions, type Suggestion } from "./suggestions";

// One page: past broadcasts first, then the guests whose process is going on.
export default async function YouTubePage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [{ data: committeeRows }, { data: links }, { data: guests }] = await Promise.all([
    supabase.from("committees").select("id, slug, name, is_active").eq("slug", "youtube"),
    supabase
      .from("archive_links")
      .select(LINK_COLUMNS)
      .eq("kind", "youtube")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("yt_suggestions")
      .select(
        "id, speaker_full_name, linkedin_url, can_moderate, status, hsd_sent_at, scheduled_at, schedule_note, notes, created_at, suggested_by, suggester:profiles!yt_suggestions_suggested_by_fkey(full_name)",
      )
      .not("status", "in", `(${YT_CLOSED.join(",")})`)
      .order("created_at", { ascending: true }),
  ]);
  const committees = committeesOrFallback(committeeRows, ["youtube"]);
  const youtube = committees[0];

  if (!youtube) return <p className="text-sm text-slate-500">YouTube komitesi bulunamadı.</p>;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{youtube.name}</h1>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Konuklar</h2>
          {can(authz, "yt.suggest") && <SuggestButton />}
        </div>
        <Suggestions items={(guests ?? []) as unknown as Suggestion[]} authz={authz} youtubeId={youtube.id} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Yapılan yayınlar</h2>
        <LinkArchive
          kind="youtube"
          items={(links ?? []) as unknown as ArchiveLink[]}
          authz={authz}
          committeeId={youtube.is_active ? youtube.id : null}
          committees={committees}
          compact
        />
      </section>
    </div>
  );
}
