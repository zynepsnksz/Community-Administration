import { Badge } from "@/components/badge";
import { getAuthzUser } from "@/lib/authz";
import { committeesOrFallback } from "@/lib/dev-skip-auth";
import { COMMITTEE_ROLE_LABELS, GLOBAL_ROLE_LABELS } from "@/lib/labels";
import type { CommitteeRole, GlobalRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

type Member = { id: string; full_name: string; linkedin_url: string | null; global_role: GlobalRole };

const ROLE_ORDER: Record<CommitteeRole, number> = { head: 0, vice_head: 1, core: 2 };

// Who is in which committee. Visible to every member; names link to LinkedIn.
export default async function MembersPage() {
  await getAuthzUser();
  const supabase = await createClient();
  const [{ data: profiles }, { data: committeeRows }, { data: memberships }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, linkedin_url, global_role")
      .eq("is_active", true)
      .order("full_name"),
    supabase.from("committees").select("id, name").eq("is_active", true).order("sort_order"),
    supabase.from("committee_members").select("user_id, committee_id, role"),
  ]);

  const committees = committeesOrFallback(committeeRows);
  const people = (profiles ?? []) as Member[];
  const byId = new Map(people.map((p) => [p.id, p]));
  const leaders = people.filter((p) => p.global_role !== "member");
  const inCommittee = new Set((memberships ?? []).map((m) => m.user_id));
  const noCommittee = people.filter((p) => !inCommittee.has(p.id) && p.global_role === "member");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Üyeler</h1>
        <p className="mt-1 text-sm text-slate-600">{people.length} aktif üye.</p>
      </div>

      {leaders.length > 0 && (
        <Group title="Yönetim">
          {leaders.map((p) => (
            <Person key={p.id} p={p} role={GLOBAL_ROLE_LABELS[p.global_role]} />
          ))}
        </Group>
      )}

      {(committees ?? []).map((c) => {
        const list = (memberships ?? [])
          .filter((m) => m.committee_id === c.id && byId.has(m.user_id))
          .sort((a, b) => ROLE_ORDER[a.role as CommitteeRole] - ROLE_ORDER[b.role as CommitteeRole]);
        return (
          <Group key={c.id} title={`${c.name} (${list.length})`}>
            {list.length === 0 ? (
              <li className="px-4 py-2.5 text-sm text-slate-500">Henüz üye yok.</li>
            ) : (
              list.map((m) => (
                <Person
                  key={m.user_id}
                  p={byId.get(m.user_id)!}
                  role={COMMITTEE_ROLE_LABELS[m.role as CommitteeRole]}
                />
              ))
            )}
          </Group>
        );
      })}

      {noCommittee.length > 0 && (
        <Group title={`Komitesi olmayanlar (${noCommittee.length})`}>
          {noCommittee.map((p) => (
            <Person key={p.id} p={p} />
          ))}
        </Group>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-medium">{title}</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">{children}</ul>
    </section>
  );
}

function Person({ p, role }: { p: Member; role?: string }) {
  const name = p.full_name || "(adsız)";
  return (
    <li className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
      {p.linkedin_url ? (
        <a
          href={p.linkedin_url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-700 underline-offset-2 hover:underline"
        >
          {name} <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <span>{name}</span>
      )}
      {role && <Badge>{role}</Badge>}
    </li>
  );
}
