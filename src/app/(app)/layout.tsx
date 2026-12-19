import { cookies } from "next/headers";
import type { SidebarPet } from "@/components/pet-widget";
import { Sidebar, type NavItem } from "@/components/sidebar";
import { getAuthzUser } from "@/lib/authz";
import { isAuthSkipped } from "@/lib/dev-skip-auth";
import { GLOBAL_ROLE_LABELS } from "@/lib/labels";
import { can, canSeeCommitteePage, canSeeSocialPage } from "@/lib/permissions";
import { visibleAccessories, type PetColor, type Species } from "@/lib/pets";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { createClient } from "@/lib/supabase/server";

// Shell for every signed-in page: a left menu that opens and closes, and the page.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const authz = await getAuthzUser();
  const user = authz.profile;
  const sidebarOpen = (await cookies()).get(SIDEBAR_COOKIE)?.value !== "closed";

  // Sign-ups waiting for approval, shown on "Yönetim" for those who approve.
  let pendingCount = 0;
  if (!isAuthSkipped && can(authz, "user.approve")) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("approval_status", "pending");
    pendingCount = count ?? 0;
  }

  // Unread personal notifications, shown on "Bildirimler".
  let unreadCount = 0;
  if (!isAuthSkipped) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unreadCount = count ?? 0;
  }

  // The signed-in user's pet at the bottom of the menu, wearing only what
  // their points allow right now (Hayvan Bahçesi, 0025).
  let pet: SidebarPet | null = null;
  if (!isAuthSkipped) {
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("pets")
      .select("species, name, color, accessories, fed_at, played_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (row) {
      const { data: board } = await supabase.rpc("points_board");
      const mine = ((board ?? []) as { user_id: string; total_points: number; month_place: number | null; last_month_place: number | null }[])
        .find((b) => b.user_id === user.id);
      pet = {
        species: row.species as Species,
        color: row.color as PetColor,
        name: row.name as string,
        accessories: visibleAccessories(
          (row.accessories ?? []) as string[],
          { totalPoints: mine?.total_points ?? 0, monthPlace: mine?.month_place ?? null, lastMonthPlace: mine?.last_month_place ?? null },
          new Date(),
        ),
        fedAt: row.fed_at as string | null,
        playedAt: row.played_at as string | null,
      };
    }
  }

  // Committee pages: a member sees only their own committee (the ambassador
  // and the assistant see all; committee heads also see Sosyal Medya, where
  // they ask for designs). The pages check the same.
  const committeeIds: Record<string, string> = {};
  if (!isAuthSkipped) {
    const supabase = await createClient();
    const { data: rows } = await supabase.from("committees").select("id, slug").eq("is_active", true);
    for (const c of rows ?? []) committeeIds[c.slug as string] = c.id as string;
  }
  const sees = (slug: string) => canSeeCommitteePage(authz, committeeIds[slug]);

  const nav: NavItem[] = [
    { href: "/", label: "Dashboard", icon: "🏠", show: true },
    { href: "/notifications", label: "Bildirimler", icon: "🔔", show: true, badge: unreadCount },
    { href: "/youtube", label: "YouTube", icon: "▶", show: true },
    { href: "/medium", label: "Medium", icon: "✎", show: true },
    { href: "/social", label: "Sosyal Medya", icon: "📱", show: canSeeSocialPage(authz, committeeIds["social-media"]) },
    { href: "/pr", label: "PR", icon: "📣", show: sees("pr") },
    { href: "/technical", label: "Teknik", icon: "🛠", show: sees("technical") },
    { href: "/organization", label: "Organizasyon", icon: "🎪", show: sees("organization") },
    { href: "/reports", label: "Raporlar", icon: "📄", show: true },
    { href: "/members", label: "Üyeler", icon: "👥", show: true },
    { href: "/admin", label: "Yönetim", icon: "⚙", show: can(authz, "admin.view"), badge: pendingCount },
  ]
    .filter((item) => item.show)
    .map(({ href, label, icon, badge }) => ({ href, label, icon, badge }));

  return (
    <>
      {isAuthSkipped && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
          Giriş geçici olarak kapalı (DEV_SKIP_AUTH). Veritabanı bağlı değil: listeler boş, kaydetme çalışmaz.
        </div>
      )}
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar
          nav={nav}
          userName={user.full_name || user.email}
          userRole={GLOBAL_ROLE_LABELS[user.global_role]}
          defaultOpen={sidebarOpen}
          pet={pet}
        />
        <main className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 py-8">{children}</main>
      </div>
    </>
  );
}
