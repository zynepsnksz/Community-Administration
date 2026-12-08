import { LINK_COLUMNS, LinkArchive, type ArchiveLink } from "@/components/link-archive";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { createClient } from "@/lib/supabase/server";

// Reports: each title links to the report (e.g. its Google Drive folder).
// Committee heads add reports for their own committee; the ambassador for
// any committee (migration 0015).
export default async function ReportsPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();

  const [{ data }, { data: links }] = await Promise.all([
    supabase.from("committees").select("id, slug, name, is_active").order("sort_order"),
    supabase
      .from("archive_links")
      .select(LINK_COLUMNS)
      .eq("kind", "report")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  ]);
  const committees = committeesOrFallback(data);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Raporlar</h1>
      <LinkArchive
        kind="report"
        items={(links ?? []) as unknown as ArchiveLink[]}
        authz={authz}
        committeeId={null}
        committees={committees}
      />
    </div>
  );
}
