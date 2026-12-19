import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Badge } from "@/components/badge";
import { Modal } from "@/components/modal";
import { getAuthzUser } from "@/lib/authz";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Labeled } from "../_committee/task-board";
import {
  addSponsor,
  addSponsorshipFile,
  deleteSponsor,
  deleteSponsorshipFile,
  setSponsorStage,
  updateSponsor,
} from "../organization/actions";
import {
  CONTRIBUTIONS,
  isOrgLead,
  isOrgWorker,
  SPONSOR_STAGES,
  STAGE_KEYS,
  type Contribution,
  type SponsorStage,
} from "../organization/labels";

type Sponsor = {
  id: string;
  name: string;
  contact_name: string;
  contact_info: string;
  event_id: string | null;
  contribution: Contribution;
  contribution_detail: string;
  stage: SponsorStage;
  notes: string;
  created_by: string;
  updated_at: string;
};
type EventOption = { id: string; title: string; event_date: string };
type SponsorFile = { id: string; title: string; url: string; created_by: string };

// Work in progress first, finished ones at the bottom.
const SECTION_ORDER: SponsorStage[] = ["negotiating", "contacted", "candidate", "agreed", "declined"];

// Sponsorluk (Organizasyon ve Sponsorluk): sponsors as cards grouped by
// stage; a card opens its details. Below, sponsorship files (deck, offer).
export default async function SponsorshipPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();
  const [{ data: committee }, { data: sponsorRows }, { data: eventRows }, { data: fileRows }] = await Promise.all([
    supabase.from("committees").select("id, name").eq("slug", "organization").maybeSingle(),
    supabase
      .from("sponsors")
      .select("id, name, contact_name, contact_info, event_id, contribution, contribution_detail, stage, notes, created_by, updated_at")
      .order("updated_at", { ascending: false }),
    supabase.from("calendar_events").select("id, title, event_date").eq("status", "approved").order("event_date", { ascending: false }),
    supabase.from("sponsorship_files").select("id, title, url, created_by").order("title"),
  ]);
  const sponsors = (sponsorRows ?? []) as Sponsor[];
  const events = (eventRows ?? []) as EventOption[];
  const files = (fileRows ?? []) as SponsorFile[];
  const eventTitle = new Map(events.map((e) => [e.id, e.title]));

  const orgId = committee?.id ?? null;
  const worker = isOrgWorker(authz, orgId);
  const lead = isOrgLead(authz, orgId);

  const fields = (s?: Sponsor) => (
    <>
      <Labeled label="Firma / kurum">
        <input name="name" required defaultValue={s?.name} placeholder="ör. Huawei Türkiye" className={inputClass} />
      </Labeled>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label="İletişim kişisi">
          <input name="contact_name" defaultValue={s?.contact_name} className={inputClass} />
        </Labeled>
        <Labeled label="E-posta / telefon">
          <input name="contact_info" defaultValue={s?.contact_info} className={inputClass} />
        </Labeled>
      </div>
      <Labeled label="Hangi etkinlik için (isteğe bağlı)">
        <select name="event_id" defaultValue={s?.event_id ?? ""} className={inputClass}>
          <option value="">Genel / belirli değil</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} · {formatDate(e.event_date)}
            </option>
          ))}
        </select>
      </Labeled>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label="Ne veriyor">
          <select name="contribution" defaultValue={s?.contribution ?? "money"} className={inputClass}>
            {(Object.keys(CONTRIBUTIONS) as Contribution[]).map((c) => (
              <option key={c} value={c}>{CONTRIBUTIONS[c]}</option>
            ))}
          </select>
        </Labeled>
        <Labeled label="Durum">
          <select name="stage" defaultValue={s?.stage ?? "candidate"} className={inputClass}>
            {STAGE_KEYS.map((k) => (
              <option key={k} value={k}>{SPONSOR_STAGES[k].label}</option>
            ))}
          </select>
        </Labeled>
      </div>
      <Labeled label="Detay (isteğe bağlı)">
        <input name="contribution_detail" defaultValue={s?.contribution_detail} placeholder="ör. 5.000 TL, 50 kişilik ikram" className={inputClass} />
      </Labeled>
      <Labeled label="Notlar">
        <textarea name="notes" rows={3} defaultValue={s?.notes} placeholder="Görüşme notları, sonraki adım…" className={inputClass} />
      </Labeled>
    </>
  );

  const counts = STAGE_KEYS.map((k) => ({ key: k, n: sponsors.filter((s) => s.stage === k).length }));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Sponsorluk</h1>
          <p className="text-sm text-slate-500">{committee?.name ?? "Organizasyon ve Sponsorluk"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/organization"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            🎪 Etkinlikler
          </Link>
          {worker && (
            <Modal label="+ Sponsor ekle" title="Sponsor ekle" variant="primary">
              <ActionForm action={addSponsor} submitLabel="Ekle" resetOnSuccess className="grid gap-3">
                {fields()}
              </ActionForm>
            </Modal>
          )}
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {counts.map(({ key, n }) => (
            <Badge key={key} tone={SPONSOR_STAGES[key].tone}>
              {SPONSOR_STAGES[key].label}: {n}
            </Badge>
          ))}
        </div>

        {sponsors.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz sponsor eklenmedi.</p>
        ) : (
          SECTION_ORDER.map((stage) => {
            const list = sponsors.filter((s) => s.stage === stage);
            if (list.length === 0) return null;
            return (
              <div key={stage} className="space-y-2">
                <h2 className="text-sm font-medium text-slate-600">{SPONSOR_STAGES[stage].label}</h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {list.map((s) => (
                    <li key={s.id}>
                      <Modal
                        variant="row"
                        title={s.name}
                        label={
                          <>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{s.name}</span>
                              <span className="block truncate text-xs text-slate-500">
                                {CONTRIBUTIONS[s.contribution]}
                                {s.contribution_detail && ` · ${s.contribution_detail}`}
                                {s.event_id && eventTitle.get(s.event_id) && ` · ${eventTitle.get(s.event_id)}`}
                              </span>
                            </span>
                            <Badge tone={SPONSOR_STAGES[s.stage].tone}>{SPONSOR_STAGES[s.stage].label}</Badge>
                          </>
                        }
                      >
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                          <dt className="text-slate-500">Durum</dt>
                          <dd>{SPONSOR_STAGES[s.stage].label}</dd>
                          <dt className="text-slate-500">İletişim</dt>
                          <dd className="break-words">{[s.contact_name, s.contact_info].filter(Boolean).join(" · ") || "—"}</dd>
                          <dt className="text-slate-500">Etkinlik</dt>
                          <dd>{(s.event_id && eventTitle.get(s.event_id)) || "Genel"}</dd>
                          <dt className="text-slate-500">Ne veriyor</dt>
                          <dd>
                            {CONTRIBUTIONS[s.contribution]}
                            {s.contribution_detail && ` · ${s.contribution_detail}`}
                          </dd>
                          <dt className="text-slate-500">Güncellendi</dt>
                          <dd>{formatDate(s.updated_at)}</dd>
                        </dl>
                        {s.notes && <p className="whitespace-pre-wrap text-sm text-slate-700">{s.notes}</p>}

                        {worker && (
                          <>
                            <ActionForm action={setSponsorStage} submitLabel="Durumu değiştir">
                              <input type="hidden" name="id" value={s.id} />
                              <select name="stage" defaultValue={s.stage} className={inputClass}>
                                {STAGE_KEYS.map((k) => (
                                  <option key={k} value={k}>{SPONSOR_STAGES[k].label}</option>
                                ))}
                              </select>
                            </ActionForm>
                            <details>
                              <summary className="cursor-pointer text-sm text-slate-500 hover:text-slate-900">Düzenle</summary>
                              <ActionForm action={updateSponsor} submitLabel="Kaydet" className="mt-3 grid gap-3">
                                <input type="hidden" name="id" value={s.id} />
                                {fields(s)}
                              </ActionForm>
                            </details>
                          </>
                        )}
                        {(s.created_by === authz.id || lead) && (
                          <ActionForm action={deleteSponsor} submitLabel="Sil" danger confirmText={`"${s.name}" silinsin mi?`}>
                            <input type="hidden" name="id" value={s.id} />
                          </ActionForm>
                        )}
                      </Modal>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Sponsorluk dosyaları</h2>
          {worker && (
            <Modal label="+ Dosya ekle" title="Sponsorluk dosyası ekle">
              <ActionForm action={addSponsorshipFile} submitLabel="Ekle" resetOnSuccess className="grid gap-3">
                <Labeled label="Ne dosyası">
                  <input name="title" required placeholder="ör. 2026-27 sponsorluk sunumu" className={inputClass} />
                </Labeled>
                <Labeled label="Link">
                  <input name="url" type="url" required placeholder="https://drive.google.com/…" className={inputClass} />
                </Labeled>
              </ActionForm>
            </Modal>
          )}
        </div>
        {files.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz dosya yok. Sunum ve teklif dosyalarının linklerini buraya ekleyin.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {files.map((f) => (
              <li key={f.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white">
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-28 flex-1 flex-col items-center justify-center gap-2 rounded-t-xl p-4 text-center hover:bg-slate-50"
                >
                  <span className="text-3xl" aria-hidden="true">📁</span>
                  <span className="break-words text-sm font-medium">{f.title}</span>
                  <span className="text-xs text-slate-500">Aç ↗</span>
                </a>
                {(f.created_by === authz.id || lead) && (
                  <div className="border-t border-slate-100 px-3 py-2">
                    <ActionForm action={deleteSponsorshipFile} submitLabel="Sil" danger confirmText={`"${f.title}" silinsin mi?`}>
                      <input type="hidden" name="id" value={f.id} />
                    </ActionForm>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
