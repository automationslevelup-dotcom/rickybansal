"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CITIES } from "@/lib/calculators";
import { computePanchang } from "@/lib/vedic";

/* ---------------- helpers ---------------- */
type Recent = { id: string; patientName: string; createdAt: string; rows?: { planet: string; remedies: string[] }[]; gemstones?: { stone: string }[] };

const PAD = "/prescription-pad";
const NAV: { label: string; href: string }[] = [
  { label: "Dashboard", href: `${PAD}/dashboard` },
  { label: "Create Kundali", href: `${PAD}?mode=kundali` },
  { label: "New Prescription", href: PAD },
  { label: "Saved Kundalis", href: `${PAD}?records=1` },
  { label: "Match Making", href: `${PAD}?view=milan` },
  { label: "Gemstone Catalog", href: `${PAD}/admin` },
  { label: "Panchang", href: "#panchang" },
  { label: "Clients", href: `${PAD}?records=1` },
  { label: "Settings", href: `${PAD}/admin` },
];
const QUICK: { label: string; href: string }[] = [
  { label: "New Prescription", href: PAD },
  { label: "Match Making", href: `${PAD}?view=milan` },
  { label: "Gemstone Catalog", href: `${PAD}/admin` },
  { label: "Saved Kundalis", href: `${PAD}?records=1` },
];

/** "1:30 PM - 3:00 PM" -> "1:30 – 3:00 PM" (drops the first AM/PM when both match) */
function compactRange(r: string): string {
  const m = r.match(/^(\d{1,2}:\d{2}) (AM|PM) - (\d{1,2}:\d{2}) (AM|PM)$/);
  if (!m) return r;
  return m[2] === m[4] ? `${m[1]} – ${m[3]} ${m[4]}` : `${m[1]} ${m[2]} – ${m[3]} ${m[4]}`;
}
const fmtLong = (d: Date) => {
  const wd = d.toLocaleDateString("en-GB", { weekday: "long" });
  const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return `${wd} · ${rest}`.toUpperCase();
};
const fmtShort = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/** type DD/MM/YYYY — slashes are added automatically */
function maskDMY(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  let out = d.slice(0, 2);
  if (d.length > 2) out += "/" + d.slice(2, 4);
  if (d.length > 4) out += "/" + d.slice(4, 8);
  return out;
}
function parseDMY(s: string): string {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const [, d, mo, y] = m;
  const dt = new Date(+y, +mo - 1, +d);
  return dt.getFullYear() === +y && dt.getMonth() === +mo - 1 && dt.getDate() === +d ? `${y}-${mo}-${d}` : "";
}

/* ---------------- component ---------------- */
export function Dashboard() {
  const [now, setNow] = useState<Date | null>(null);
  const [city, setCity] = useState("Lucknow");
  const [menu, setMenu] = useState(false);
  const [recent, setRecent] = useState<Recent[] | null>(null);

  // hero form
  const [name, setName] = useState("");
  const [gender, setGender] = useState("");
  const [dobText, setDobText] = useState("");
  const [tob, setTob] = useState("");
  const [tobFocus, setTobFocus] = useState(false);
  const [place, setPlace] = useState("");

  useEffect(() => {
    setNow(new Date());
    try { const c = localStorage.getItem("rx-dash-city"); if (c && CITIES.some((x) => x.name === c)) setCity(c); } catch { /* storage unavailable */ }
    fetch("/api/prescriptions?all=1").then((r) => r.json()).then((j) => setRecent(Array.isArray(j.consultations) ? j.consultations.slice(0, 3) : [])).catch(() => setRecent([]));
  }, []);

  const pickCity = (c: string) => {
    setCity(c);
    try { localStorage.setItem("rx-dash-city", c); } catch { /* ignore */ }
  };

  const panchang = useMemo(() => {
    if (!now) return null;
    const c = CITIES.find((x) => x.name === city) ?? CITIES[0];
    try {
      return computePanchang({ day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear(), lat: c.lat, lon: c.lon, tzone: c.tzone });
    } catch { return null; }
  }, [now, city]);

  const v = (s?: string) => s ?? "—";
  const cards: { key: string; label: string; value: string; note?: string; tone?: "bad" | "good" }[] = [
    { key: "rahu", label: "Rahu Kaal", value: panchang ? compactRange(panchang.rahukaal) : "—", note: "Avoid new beginnings", tone: "bad" },
    { key: "gulika", label: "Gulika Kaal", value: panchang ? compactRange(panchang.gulika) : "—" },
    { key: "yama", label: "Yamaganda", value: panchang ? compactRange(panchang.yamghanta) : "—" },
    { key: "abhijit", label: "Abhijit Muhurat", value: panchang ? compactRange(panchang.abhijit_muhurta) : "—", tone: "good" },
    { key: "tithi", label: "Tithi", value: v(panchang?.tithi.details.tithi_name) },
    { key: "nak", label: "Nakshatra", value: v(panchang?.nakshatra.details.nak_name) },
    { key: "sun", label: "Sunrise · Sunset", value: panchang ? `${panchang.sunrise} · ${panchang.sunset}` : "—" },
    { key: "yoga", label: "Yoga · Karana", value: panchang ? `${panchang.yog.details.yog_name} · ${panchang.karan.details.karan_name}` : "—" },
  ];

  const createKundali = (e: FormEvent) => {
    e.preventDefault();
    const q = new URLSearchParams({ mode: "kundali" });
    if (name.trim()) q.set("name", name.trim());
    if (gender) q.set("gender", gender);
    const dob = parseDMY(dobText);
    if (dob) q.set("dob", dob);
    if (tob) q.set("tob", tob);
    if (place.trim()) q.set("place", place.trim());
    window.location.href = `${PAD}?${q.toString()}`;
  };

  const signOut = async () => {
    try { await fetch("/api/admin/logout", { method: "POST" }); } catch { /* ignore */ }
    window.location.href = "/rx-login";
  };

  const remedySummary = (r: Recent) => {
    const n = (r.rows ?? []).reduce((a, x) => a + (x.remedies?.length ?? 0), 0);
    const g = (r.gemstones ?? []).filter((x) => x.stone).length;
    const parts: string[] = [];
    if (n) parts.push(`${n} remed${n === 1 ? "y" : "ies"}`);
    if (g) parts.push(`${g} gemstone${g === 1 ? "" : "s"}`);
    return parts.join(", ") || "Kundali only";
  };

  const field = "w-full rounded-xl border border-white/10 bg-white/[0.14] px-4 py-3 text-[15px] text-white outline-none transition placeholder:text-white/80 focus:border-[#deb35a] focus:bg-white/20 [color-scheme:dark]";
  const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.22em]";

  const sidebar = (
    <div className="flex h-full flex-col bg-[#3a1210] text-[#f6e9dc]">
      <div className="px-7 pb-6 pt-9">
        <p className={`${eyebrow} text-[#deb35a]`}>Vedic Divine Astro</p>
        <p className="mt-3 font-serif text-[26px] leading-tight text-white">Prescription Pad</p>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-1.5 overflow-y-auto px-5">
        {NAV.map((n, i) => (
          <a
            key={n.label}
            href={n.href}
            onClick={() => setMenu(false)}
            aria-current={i === 0 ? "page" : undefined}
            className={`block rounded-xl px-5 py-3.5 text-[15px] font-medium transition-colors ${i === 0 ? "bg-[#8b2222] text-white" : "text-[#f6e9dc]/90 hover:bg-white/10"}`}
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
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>

      {/* mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#3a1210] px-4 py-3 text-white lg:hidden">
        <div>
          <p className={`${eyebrow} text-[#deb35a]`}>Vedic Divine Astro</p>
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

      <main className="min-w-0 px-4 pb-14 pt-8 sm:px-8 lg:px-10 lg:pt-10">
        {/* greeting */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p suppressHydrationWarning className={`${eyebrow} min-h-[1em] text-[#6b5446]`}>{now ? fmtLong(now) : ""}</p>
            <h1 className="mt-3 font-serif text-4xl font-bold text-[#3b1d12] sm:text-5xl">Namaste, Pandit Ji</h1>
          </div>
          <label className="flex items-center gap-2 rounded-2xl border border-[#e7d6c0] bg-white px-5 py-3 text-sm text-[#5a4538] shadow-sm">
            Location:
            <select value={city} onChange={(e) => pickCity(e.target.value)} aria-label="Location" className="cursor-pointer bg-transparent font-bold text-[#3b1d12] outline-none">
              {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
        </div>

        {/* hero */}
        <section aria-label="Create Kundali" className="mt-8 overflow-hidden rounded-[32px] bg-gradient-to-br from-[#8b2222] to-[#5c1414] p-7 text-white shadow-[0_24px_60px_-28px_rgba(60,15,15,0.7)] sm:p-10">
          <div className="grid items-center gap-8 xl:grid-cols-[1.1fr_1fr]">
            <div>
              <p className={`${eyebrow} text-[#deb35a]`}>Start here</p>
              <h2 className="mt-4 font-serif text-4xl font-bold sm:text-5xl">Create Kundali</h2>
              <p className="mt-4 max-w-[520px] text-base leading-relaxed text-white/90 sm:text-lg">Enter client&apos;s birth details, generate the chart, and move straight to the prescription pad with the kundali attached.</p>
              <button type="submit" form="kundali-form" className="mt-8 hidden rounded-xl bg-[#deb35a] px-7 py-3.5 text-base font-bold text-[#2b1408] transition hover:bg-[#e8c070] xl:inline-block">Create Kundali →</button>
            </div>
            <form id="kundali-form" onSubmit={createKundali} className="rounded-3xl border border-white/15 bg-white/[0.08] p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" autoComplete="off" />
                <select className={`${field} ${gender ? "" : "text-white/80"}`} value={gender} onChange={(e) => setGender(e.target.value)} aria-label="Gender">
                  <option value="" className="text-black">Gender</option>
                  <option value="पुरुष" className="text-black">Male</option>
                  <option value="स्त्री" className="text-black">Female</option>
                  <option value="अन्य" className="text-black">Other</option>
                </select>
                <input className={field} value={dobText} onChange={(e) => setDobText(maskDMY(e.target.value))} placeholder="Date of Birth" aria-label="Date of Birth (DD/MM/YYYY)" inputMode="numeric" maxLength={10} />
                <input type={tob || tobFocus ? "time" : "text"} className={field} value={tob} onChange={(e) => setTob(e.target.value)} onFocus={() => setTobFocus(true)} onBlur={() => setTobFocus(false)} placeholder="Time of Birth" aria-label="Time of Birth" />
                <input className={`${field} sm:col-span-2`} list="dash-cities" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Place of Birth" aria-label="Place of Birth" />
                <datalist id="dash-cities">{CITIES.map((c) => <option key={c.name} value={c.name} />)}</datalist>
              </div>
              <button type="submit" className="mt-4 w-full rounded-xl bg-[#deb35a] px-7 py-3.5 text-base font-bold text-[#2b1408] transition hover:bg-[#e8c070] xl:hidden">Create Kundali →</button>
            </form>
          </div>
        </section>

        {/* panchang */}
        <section id="panchang" className="mt-10 scroll-mt-6" aria-labelledby="panchang-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="panchang-h" className="font-serif text-2xl font-bold">Aaj ka Panchang</h2>
            <p className="text-sm text-[#6b5446]">Timings approximate, sunrise-based</p>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 min-[1400px]:grid-cols-5">
            {cards.map((c) => {
              const tone = c.tone === "bad" ? "border-[#dcb4b0] bg-[#fef4f1]" : c.tone === "good" ? "border-[#bfe0ba] bg-[#f1f8ef]" : "border-[#ecdcc9] bg-white";
              const lab = c.tone === "bad" ? "text-[#8b2222]" : c.tone === "good" ? "text-[#1f5a2a]" : "text-[#6b5446]";
              const val = c.tone === "bad" ? "text-[#8b2222]" : c.tone === "good" ? "text-[#1f5a2a]" : "text-[#3b1d12]";
              return (
                <div key={c.key} className={`rounded-3xl border p-6 ${tone}`}>
                  <p className={`${eyebrow} text-[11px] ${lab}`}>{c.label}</p>
                  <p className={`mt-4 text-[22px] font-bold leading-snug ${val}`}>{c.value}</p>
                  {c.note && <p className="mt-3 text-sm text-[#6b5446]">{c.note}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* quick actions + recent */}
        <div className="mt-8 grid gap-5 xl:grid-cols-[0.95fr_1.35fr]">
          <section className="rounded-3xl border border-[#ecdcc9] bg-white p-7" aria-labelledby="qa-h">
            <h2 id="qa-h" className="font-serif text-2xl font-bold">Quick Actions</h2>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {QUICK.map((q) => (
                <a key={q.label} href={q.href} className="rounded-2xl border border-[#ecdcc9] bg-[#fffaf0] px-5 py-5 text-[15px] font-semibold leading-snug text-[#2b1408] transition hover:border-[#c8902c] hover:bg-[#fdf1d8]">{q.label}</a>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-[#ecdcc9] bg-white p-7" aria-labelledby="rp-h">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="rp-h" className="font-serif text-2xl font-bold">Recent Prescriptions</h2>
              <a href={`${PAD}?records=1`} className="text-sm font-semibold text-[#8b2222] hover:underline">View all</a>
            </div>
            <ul className="mt-4 divide-y divide-[#ecdcc9] border-t border-[#ecdcc9]">
              {recent === null && <li className="py-4 text-sm text-[#6b5446]">Loading…</li>}
              {recent?.length === 0 && <li className="py-4 text-sm text-[#6b5446]">No prescriptions yet. Create the first one from Quick Actions.</li>}
              {recent?.map((r) => (
                <li key={r.id}>
                  <a href={`${PAD}?open=${encodeURIComponent(r.id)}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4 text-[15px] transition hover:bg-[#fffaf0]">
                    <span className="font-medium text-[#3b1d12]">{r.patientName || "Unnamed client"}</span>
                    <span className="text-[#6b5446]">{fmtShort(r.createdAt)} · {remedySummary(r)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
