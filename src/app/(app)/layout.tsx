import { cookies } from "next/headers";
import { Sidebar, type NavItem } from "@/components/sidebar";
import { getAuthzUser } from "@/lib/authz";
import { isAuthSkipped } from "@/lib/dev-skip-auth";
import { GLOBAL_ROLE_LABELS } from "@/lib/labels";
import { can } from "@/lib/permissions";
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

  const nav: NavItem[] = [
    { href: "/", label: "Dashboard", icon: "🏠", show: true },
    { href: "/notifications", label: "Bildirimler", icon: "🔔", show: true, badge: unreadCount },
    { href: "/youtube", label: "YouTube", icon: "▶", show: true },
    { href: "/medium", label: "Medium", icon: "✎", show: true },
    { href: "/social", label: "Sosyal Medya", icon: "📱", show: true },
    { href: "/pr", label: "PR", icon: "📣", show: true },
    { href: "/technical", label: "Teknik", icon: "🛠", show: true },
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
        />
        <main className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 py-8">{children}</main>
      </div>
    </>
  );
}
