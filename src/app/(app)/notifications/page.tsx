import Link from "next/link";
import { ActionForm, inputClass } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { getAuthzUser } from "@/lib/authz";
import { formatDateTime } from "@/lib/format";
import { broadcastAudiences } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { markRead, sendBroadcast, sendNote } from "./actions";

type Notification = {
  id: string;
  kind: "medium_published" | "event_approved" | "event_rejected" | "yt_closed" | "note" | "announcement";
  title: string;
  body: string;
  link: string | null;
  created_at: string;
  read_at: string | null;
};

const ICONS: Record<Notification["kind"], string> = {
  medium_published: "✎",
  event_approved: "✅",
  event_rejected: "✖",
  yt_closed: "▶",
  note: "💬",
  announcement: "📢",
};

// Bildirimler: notes for this account only (published post, approved event,
// closed YouTube suggestion with its reason, notes others left), and a form
// to leave someone a note. Management and committee heads can also send a
// note to all members or to a committee (0022). The database shows each
// person only their own.
export default async function NotificationsPage() {
  const authz = await getAuthzUser();
  const supabase = await createClient();
  const [{ data: rows }, { data: people }, { data: committees }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, title, body, link, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .neq("id", authz.profile.id)
      .order("full_name"),
    supabase.from("committees").select("id, name").eq("is_active", true).order("sort_order"),
  ]);
  const audiences = broadcastAudiences(authz, (committees ?? []) as { id: string; name: string }[]);
  const items = (rows ?? []) as Notification[];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Bildirimler</h1>
        <div className="flex flex-wrap items-center gap-2">
          {unread > 0 && <ActionForm action={markRead} submitLabel="Tümünü okundu say" />}
          {audiences.length > 0 && (
            <Modal label="📢 Üyelere not gönder" title="Üyelere not gönder">
              <ActionForm action={sendBroadcast} submitLabel="Gönder" resetOnSuccess className="grid gap-3">
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-600">Kime</span>
                  <select name="audience" required defaultValue={audiences[0].value} className={inputClass}>
                    {audiences.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-600">Not</span>
                  <textarea name="body" required rows={4} className={inputClass} />
                </label>
                <p className="text-xs text-slate-500">
                  Seçtiğin herkes notu kendi Bildirimler sayfasında görür (sen hariç).
                </p>
              </ActionForm>
            </Modal>
          )}
          <Modal label="+ Birine not bırak" title="Birine not bırak" variant="primary">
            <ActionForm action={sendNote} submitLabel="Gönder" resetOnSuccess className="grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Kime</span>
                <select name="user_id" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Kişi seç
                  </option>
                  {(people ?? []).map((p) => (
                    <option key={p.id as string} value={p.id as string}>
                      {(p.full_name as string) || "?"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-slate-600">Not</span>
                <textarea name="body" required rows={4} className={inputClass} />
              </label>
              <p className="text-xs text-slate-500">Notu yalnızca o kişi görür, kendi Bildirimler sayfasında.</p>
            </ActionForm>
          </Modal>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Henüz bildirimin yok.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border p-4 ${n.read_at ? "border-slate-200 bg-white" : "border-brand-200 bg-brand-50"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 font-medium text-slate-900">
                  <span aria-hidden="true" className="mr-2">{ICONS[n.kind]}</span>
                  {n.link ? (
                    <Link href={n.link} className="underline-offset-2 hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    n.title
                  )}
                </p>
                <span className="text-xs text-slate-500">{formatDateTime(n.created_at)}</span>
              </div>
              {n.body && <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{n.body}</p>}
              {!n.read_at && (
                <ActionForm action={markRead} submitLabel="Okundu" className="mt-2 flex justify-end">
                  <input type="hidden" name="id" value={n.id} />
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
