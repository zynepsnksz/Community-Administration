import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { PetSprite } from "@/components/pet-sprite";
import { getAuthzUser } from "@/lib/authz";
import { formatDate } from "@/lib/format";
import type { Place } from "@/lib/leaderboard";
import {
  ACCESSORIES, POINT_RULES, SOURCE_LABELS, SPECIES, canWear, happiness, moodLabel, visibleAccessories,
  type PetColor, type Species, type Standing,
} from "@/lib/pets";
import { createClient } from "@/lib/supabase/server";
import { Leaderboard } from "../medium/leaderboard";
import { deleteAward, awardPoints } from "./actions";
import { AdoptForm } from "./adopt-form";
import { Wardrobe } from "./wardrobe";

type PetRow = {
  user_id: string; species: Species; name: string; color: PetColor; accessories: string[];
  fed_at: string | null; played_at: string | null;
};
type BoardRow = {
  user_id: string; full_name: string; month_points: number; last_month_points: number;
  total_points: number; month_place: number | null; last_month_place: number | null;
};
type HistoryRow = { points: number; source: string; title: string; earned_at: string };
type AwardRow = { id: string; user_id: string; points: number; reason: string; created_by: string | null; created_at: string };

const standingOf = (row: BoardRow | undefined): Standing => ({
  totalPoints: row?.total_points ?? 0,
  monthPlace: row?.month_place ?? null,
  lastMonthPlace: row?.last_month_place ?? null,
});

// Hayvan Bahçesi: your pet (pick, rename, dress), the monthly points board,
// how points are earned, everyone's pets, and thank-you points from leaders.
export default async function PetsPage() {
  const authz = await getAuthzUser();
  const me = authz.profile.id;
  const supabase = await createClient();

  const [{ data: petRows }, { data: boardRows }, { data: historyRows }, { data: awardRows }, { data: people }, { data: committees }, { data: memberships }] =
    await Promise.all([
      supabase.from("pets").select("user_id, species, name, color, accessories, fed_at, played_at").order("created_at"),
      supabase.rpc("points_board"),
      supabase.rpc("points_history", { p_user_id: me }),
      supabase.from("point_awards").select("id, user_id, points, reason, created_by, created_at").order("created_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("id, full_name, email").eq("is_active", true).eq("approval_status", "approved").order("full_name"),
      supabase.from("committees").select("id, name").eq("is_active", true).order("sort_order"),
      supabase.from("committee_members").select("user_id, committee_id"),
    ]);

  const now = new Date();
  const pets = (petRows ?? []) as PetRow[];
  const board = (boardRows ?? []) as BoardRow[];
  const byUser = new Map(board.map((b) => [b.user_id, b]));
  const names = new Map((people ?? []).map((p) => [p.id as string, ((p.full_name as string) || (p.email as string)) ?? "?"]));
  const myPet = pets.find((p) => p.user_id === me) ?? null;
  const mine = standingOf(byUser.get(me));
  const unlocked = ACCESSORIES.filter((a) => canWear(a, mine, now)).map((a) => a.id);

  // This month's places for the podium.
  const places: Place[] = [];
  for (const b of board.filter((r) => r.month_place !== null).sort((x, y) => (x.month_place ?? 0) - (y.month_place ?? 0))) {
    const last = places.at(-1);
    if (last && last.place === b.month_place) last.names.push(b.full_name);
    else places.push({ place: b.month_place!, count: b.month_points, names: [b.full_name] });
  }

  // Who I may thank: management anyone; a head the members of their committee.
  const management = authz.globalRole === "ambassador" || authz.globalRole === "ambassador_assistant";
  const headOf = (committees ?? []).filter((c) => authz.committeeRoles[c.id as string] === "head");
  const recipients: { value: string; label: string }[] = management
    ? (people ?? []).filter((p) => p.id !== me).map((p) => ({ value: p.id as string, label: names.get(p.id as string)! }))
    : headOf.flatMap((c) =>
        (memberships ?? [])
          .filter((m) => m.committee_id === c.id && m.user_id !== me && names.has(m.user_id as string))
          .map((m) => ({ value: `${m.user_id}:${c.id}`, label: `${names.get(m.user_id as string)} (${c.name})` })),
      );

  const mood = myPet ? happiness(myPet.fed_at, myPet.played_at, now) : 0;
  const myRow = byUser.get(me);

  return (
    <div className="space-y-10">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Hayvan Bahçesi</h1>
        <p className="text-sm text-slate-600">
          Herkesin bir sanal hayvanı var. Komitede iş çıkardıkça puan kazanırsın, puanın arttıkça hayvanına aksesuar
          açılır. Dönemlik aksesuarları sadece ayın ilk 3&apos;ü takabilir.
        </p>
      </div>

      {/* My pet */}
      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-[auto_1fr]">
        {myPet ? (
          <>
            <div className="flex justify-center rounded-xl bg-gradient-to-b from-sky-50 to-green-50 px-6 py-4">
              <PetSprite
                species={myPet.species}
                color={myPet.color}
                accessories={visibleAccessories(myPet.accessories, mine, now)}
                size={150}
                happy={mood >= 75}
                title={myPet.name}
              />
            </div>
            <div className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold">{myPet.name}</h2>
                <p className="text-sm text-slate-500">
                  {SPECIES.find((s) => s.id === myPet.species)?.label} · {moodLabel(mood)}
                </p>
              </div>
              <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-100" title={`Mutluluk ${mood}/100`}>
                <div className="h-full rounded-full bg-green-500" style={{ width: `${mood}%` }} />
              </div>
              <dl className="flex flex-wrap gap-6 text-sm">
                <div>
                  <dt className="text-slate-500">Bu ay</dt>
                  <dd className="text-lg font-semibold">{myRow?.month_points ?? 0} puan{myRow?.month_place ? ` · ${myRow.month_place}.` : ""}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Toplam</dt>
                  <dd className="text-lg font-semibold">{mine.totalPoints} puan</dd>
                </div>
              </dl>
              <p className="text-xs text-slate-500">Beslemek ve top atmak için soldaki menünün altındaki hayvana bak.</p>
              <div className="flex flex-wrap gap-2">
                <Modal label="👗 Dolap" title={`${myPet.name} için aksesuar`} variant="primary">
                  <Wardrobe species={myPet.species} color={myPet.color} worn={myPet.accessories} unlocked={unlocked} totalPoints={mine.totalPoints} />
                </Modal>
                <Modal label="Değiştir" title="Hayvanını değiştir">
                  <AdoptForm current={myPet} />
                </Modal>
              </div>
            </div>
          </>
        ) : (
          <div className="sm:col-span-2">
            <h2 className="mb-3 text-lg font-semibold">Bir hayvan sahiplen</h2>
            <div className="max-w-md">
              <AdoptForm current={null} />
            </div>
          </div>
        )}
      </section>

      {/* Board */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Bu ayın puan tablosu</h2>
          {recipients.length > 0 && (
            <Modal label="⭐ Teşekkür puanı ver" title="Teşekkür puanı ver">
              <ActionForm action={awardPoints} submitLabel="Puan ver" resetOnSuccess className="grid gap-3">
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-600">Kime</span>
                  <select name="recipient" required defaultValue="" className={inputClass}>
                    <option value="" disabled>Kişi seç</option>
                    {recipients.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-600">Puan (1-20)</span>
                  <input name="points" type="number" min={1} max={20} required defaultValue={5} className={inputClass} />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-600">Neden</span>
                  <input name="reason" required maxLength={200} placeholder="ör. Etkinlik afişini bir günde hazırladı" className={inputClass} />
                </label>
                <p className="text-xs text-slate-500">Kişiye bildirim gider; herkes puan geçmişinde görür.</p>
              </ActionForm>
            </Modal>
          )}
        </div>
        {places.length === 0 ? (
          <p className="text-sm text-slate-500">Bu ay henüz kimse puan almadı.</p>
        ) : (
          <Leaderboard places={places} unit="puan" />
        )}
      </section>

      {/* Rules + my history */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Nasıl puan kazanılır?</h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
            {POINT_RULES.map((r) => (
              <li key={r.label} className="flex items-baseline justify-between gap-3 px-4 py-2">
                <span>{r.label}</span>
                <span className="shrink-0 font-semibold text-brand-700">{r.points}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">
            Hayvanı beslemek ve onunla oynamak puan vermez, sadece mutlu eder. Aksesuarlar toplam puanla açılır:{" "}
            {ACCESSORIES.filter((a) => !a.seasonMonths).map((a) => `${a.name} ${a.minPoints}`).join(", ")}.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Puan geçmişin</h2>
          {(historyRows ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">Henüz puanın yok. İlk tamamladığın görevle başlar.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white text-sm">
              {((historyRows ?? []) as HistoryRow[]).map((h, i) => (
                <li key={i} className="flex items-baseline gap-3 px-4 py-2">
                  <span className="w-10 shrink-0 font-semibold text-green-700">+{h.points}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-slate-500">{SOURCE_LABELS[h.source] ?? h.source}:</span> {h.title}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{formatDate(h.earned_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Everyone's pets */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Bahçedekiler</h2>
        {pets.length === 0 ? (
          <p className="text-sm text-slate-500">Bahçe henüz boş.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pets.map((p) => {
              const row = byUser.get(p.user_id);
              return (
                <li key={p.user_id} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-gradient-to-b from-sky-50 to-white p-3 text-center">
                  <PetSprite species={p.species} color={p.color} accessories={visibleAccessories(p.accessories, standingOf(row), now)} size={84} title={p.name} />
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="w-full truncate text-xs text-slate-500">{names.get(p.user_id) ?? "?"}</p>
                  <p className="text-xs text-slate-400">
                    {row?.month_place && row.month_place <= 3 ? ["🥇", "🥈", "🥉"][row.month_place - 1] + " " : ""}
                    {row?.total_points ?? 0} puan
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Thank-you points */}
      {(awardRows ?? []).length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Son teşekkürler</h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
            {((awardRows ?? []) as AwardRow[]).map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2">
                <span className="font-semibold text-green-700">+{a.points}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{names.get(a.user_id) ?? "?"}</span>: {a.reason}
                  <span className="text-slate-400"> · {a.created_by ? names.get(a.created_by) ?? "?" : "?"}, {formatDate(a.created_at)}</span>
                </span>
                {(a.created_by === me || authz.globalRole === "ambassador") && (
                  <ActionForm action={deleteAward} submitLabel="Geri al" danger confirmText="Bu puan geri alınsın mı?">
                    <input type="hidden" name="id" value={a.id} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
