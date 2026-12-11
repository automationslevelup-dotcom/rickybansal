"use client";

import { useState, type ReactNode } from "react";

export const PAD = "/prescription-pad";
export const NAV: { label: string; href: string }[] = [
  { label: "Dashboard", href: `${PAD}/dashboard` },
  { label: "Create Kundali", href: `${PAD}?mode=kundali` },
  { label: "New Prescription", href: PAD },
  { label: "Saved Kundalis", href: `${PAD}/kundalis` },
  { label: "Match Making", href: `${PAD}?view=milan` },
  { label: "Gemstone Catalog", href: `${PAD}/admin` },
  { label: "Panchang", href: `${PAD}/dashboard#panchang` },
  { label: "Clients", href: `${PAD}/clients` },
  { label: "Settings", href: `${PAD}/admin` },
];
export const EYEBROW = "text-[11px] font-semibold uppercase tracking-[0.22em]";

/** Sidebar + mobile menu shared by Dashboard, Saved Kundalis and Clients. */
export function DashboardShell({ active, children }: { active: string; children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const signOut = async () => {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch { /* ignore */ }
    window.location.href = "/rx-login";
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-[#3a1210] text-[#f6e9dc]">
      <div className="px-7 pb-6 pt-9">
        <p className={`${EYEBROW} text-[#deb35a]`}>Vedic Divine Astro</p>
        <p className="mt-3 font-serif text-[26px] leading-tight text-white">Prescription Pad</p>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-1.5 overflow-y-auto px-5">
        {NAV.map((n) => (
          <a
            key={n.label}
            href={n.href}
            onClick={() => setMenu(false)}
            aria-current={n.label === active ? "page" : undefined}
            className={`block rounded-xl px-5 py-3.5 text-[15px] font-medium transition-colors ${n.label === active ? "bg-[#8b2222] text-white" : "text-[#f6e9dc]/90 hover:bg-white/10"}`}
          >{n.label}</a>
        ))}
      </nav>
      <div className="mx-5 border-t border-white/10 px-5 pb-8 pt-5">
        <p className="text-[15px] font-semibold text-white">Pandit Ji</p>
        <p className="mt-1 text-sm text-[#f6e9dc]/80">Astrologer · <button onClick={signOut} className="underline-offset-2 hover:underline">Sign out</button></p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf3e7] text-[#3b1d12] lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#3a1210] px-4 py-3 text-white lg:hidden">
        <div>
          <p className={`${EYEBROW} text-[#deb35a]`}>Vedic Divine Astro</p>
          <p className="font-serif text-lg">Prescription Pad</p>
        </div>
        <button onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="grid h-10 w-10 place-items-center rounded-lg bg-white/10 text-xl">☰</button>
      </header>
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMenu(false)} />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute left-0 top-0 h-full w-[280px] shadow-2xl">
            <button onClick={() => setMenu(false)} aria-label="Close menu" className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white">✕</button>
            {sidebar}
          </div>
        </div>
      )}
      <main className="min-w-0 px-4 pb-14 pt-8 sm:px-8 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
