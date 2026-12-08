import { ActionForm, inputClass } from "@/components/action-form";
import { getAuthzUser } from "@/lib/authz";
import { COMMITTEE_ROLE_LABELS, GLOBAL_ROLE_LABELS } from "@/lib/labels";
import type { CommitteeRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { updateProfile } from "./actions";

export default async function ProfilePage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, linkedin_url").eq("id", authz.id).single(),
    supabase.from("committee_members").select("role, committees(name)").eq("user_id", authz.id),
  ]);

  return (
    <div className="max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold">Profilim</h1>

      <div className="space-y-1 text-sm text-slate-600">
        <p>{profile?.email}</p>
        <p>{GLOBAL_ROLE_LABELS[authz.globalRole]}</p>
        {(memberships ?? []).map((m, i) => (
          <p key={i}>
            {(m.committees as unknown as { name: string } | null)?.name} ·{" "}
            {COMMITTEE_ROLE_LABELS[m.role as CommitteeRole]}
          </p>
        ))}
      </div>

      <ActionForm action={updateProfile} submitLabel="Kaydet" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="grid gap-1 text-sm">
          <span className="text-slate-600">Ad soyad</span>
          <input name="full_name" required defaultValue={profile?.full_name ?? ""} className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-slate-600">LinkedIn linki</span>
          <input
            name="linkedin_url"
            type="url"
            defaultValue={profile?.linkedin_url ?? ""}
            placeholder="https://www.linkedin.com/in/…"
            className={inputClass}
          />
        </label>
      </ActionForm>

      <p className="text-xs text-slate-500">
        Şifreni unutursan Kampüs Elçisi&apos;nden geçici şifre iste.
      </p>
    </div>
  );
}
