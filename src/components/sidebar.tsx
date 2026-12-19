"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PetWidget, type SidebarPet } from "@/components/pet-widget";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";

export type NavItem = { href: string; label: string; icon: string; badge?: number };

// Left navigation that opens and closes. On wide screens it shrinks to a
// thin icon rail (the choice is remembered); on phones it slides over the
// page and closes after a link is picked.
export function Sidebar({
  nav,
  userName,
  userRole,
  defaultOpen,
  pet = null,
}: {
  nav: NavItem[];
  userName: string;
  userRole: string;
  defaultOpen: boolean;
  pet?: SidebarPet | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(defaultOpen);
  const [mobileOpen, setMobileOpen] = useState(false);

  function toggle() {
    const next = !open;
    setOpen(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
  }

  // The longest nav link that matches the address is the current page.
  const matches = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  const current = nav
    .map((item) => item.href)
    .filter(matches)
    .sort((a, b) => b.length - a.length)[0];
  const isActive = (href: string) => href === current;

  const content = (wide: boolean, onPick?: () => void) => (
    <>
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onPick}
            title={wide ? undefined : item.label}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
              isActive(item.href)
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-brand-50 hover:text-brand-700"
            }`}
          >
            <span aria-hidden="true" className="relative w-5 text-center">
              {item.icon}
              {!wide && item.badge ? (
                <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white" />
              ) : null}
            </span>
            {wide && <span className="flex-1">{item.label}</span>}
            {wide && item.badge ? (
              <span className={`rounded-full px-1.5 text-xs font-medium ${isActive(item.href) ? "bg-white text-brand-700" : "bg-brand-600 text-white"}`}>{item.badge}</span>
            ) : null}
          </Link>
        ))}
      </nav>

      {/* Sanal hayvan (Hayvan Bahçesi, migration 0025). */}
      <PetWidget pet={pet} wide={wide} />

      <div className="space-y-2 border-t border-slate-200 p-2 text-sm">
        <Link
          href="/profile"
          onClick={onPick}
          title={wide ? "Profilim" : `${userName} · Profilim`}
          className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-100"
        >
          <span aria-hidden="true" className="w-5 text-center">👤</span>
          {wide && (
            <span className="min-w-0">
              <span className="block truncate font-medium">{userName}</span>
              <span className="block truncate text-xs text-slate-500">{userRole}</span>
            </span>
          )}
        </Link>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            title="Çıkış"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100"
          >
            <span aria-hidden="true" className="w-5 text-center">⎋</span>
            {wide && <span>Çıkış</span>}
          </button>
        </form>
      </div>
    </>
  );

  return (
    <>
      {/* Phones: top strip with a menu button. */}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 border-t-4 border-t-brand-600 bg-white px-4 py-2 md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Menüyü aç"
          className="rounded-lg border border-slate-300 px-2.5 py-1 text-lg leading-none"
        >
          ☰
        </button>
        <Link href="/" aria-label="Ana sayfa">
          <Image src="/hsd-logo.png" alt="HSD Hitit" width={96} height={32} priority />
        </Link>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-30 md:hidden">
          <button
            type="button"
            aria-label="Menüyü kapat"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-slate-900/40"
          />
          <aside className="relative flex h-full w-64 flex-col border-t-4 border-brand-600 bg-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <Image src="/hsd-logo.png" alt="HSD Hitit" width={120} height={40} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Menüyü kapat"
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            {content(true, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Wide screens: fixed column that collapses to icons. */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-t-4 border-slate-200 border-t-brand-600 bg-white transition-[width] md:flex ${
          open ? "w-60" : "w-16"
        }`}
      >
        <div className={`flex items-center px-3 py-3 ${open ? "justify-between" : "justify-center"}`}>
          {open && (
            <Link href="/" className="px-2" aria-label="Ana sayfa">
              <Image src="/hsd-logo.png" alt="HSD Hitit" width={120} height={40} priority />
            </Link>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={open ? "Menüyü daralt" : "Menüyü genişlet"}
            aria-expanded={open}
            title={open ? "Menüyü daralt" : "Menüyü genişlet"}
            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            {open ? "«" : "»"}
          </button>
        </div>
        {content(open)}
      </aside>
    </>
  );
}
