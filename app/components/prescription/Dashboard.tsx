"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { cityByName, DEFAULT_PLACE, resolvePlace, validPlace, type Place } from "@/lib/place";
import { fmtOffset, offsetForLocal, zonedNow } from "@/lib/timezone";
import { PlaceSearch } from "./PlaceSearch";
import { computePanchang } from "@/lib/vedic";
import { DashboardShell, PAD, EYEBROW } from "./DashboardShell";

/* ---------------- helpers ---------------- */
type Recent = { id: string; patientName: string; createdAt: string; rows?: { planet: string; remedies: string[] }[]; gemstones?: { stone: string; rudraksha?: string }[] };

const QUICK: { label: string; href: string }[] = [
  { label: "New Prescription", href: PAD },
  { label: "Match Making", href: `${PAD}?view=milan` },
  { label: "Gemstone Catalog", href: `${PAD}/admin` },
  { label: "Saved Kundalis", href: `${PAD}/kundalis` },
];

/** "1:30 PM - 3:00 PM" -> "1:30 – 3:00 PM" (drops the first AM/PM when both match) */
function compactRange(r: string): string {
  const m = r.match(/^(\d{1,2}:\d{2}) (AM|PM) - (\d{1,2}:\d{2}) (AM|PM)$/);
  if (!m) return r;
  return m[2] === m[4] ? `${m[1]} – ${m[3]} ${m[4]}` : `${m[1]} ${m[2]} – ${m[3]} ${m[4]}`;
}
const fmtLong = (d: Date, timeZone: string) => {
  const wd = d.toLocaleDateString("en-GB", { weekday: "long", timeZone });
  const rest = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone });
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
  const [loc, setLoc] = useState<Place>(DEFAULT_PLACE); // panchang location
  const [locText, setLocText] = useState(DEFAULT_PLACE.label);
  const [locPicked, setLocPicked] = useState(true);
  const [recent, setRecent] = useState<Recent[] | null>(null);

  // hero form
  const [name, setName] = useState("");
  const [gender, setGender] = useState("");
  const [dobText, setDobText] = useState("");
  const [tob, setTob] = useState("");
  const [tobFocus, setTobFocus] = useState(false);
  const [place, setPlace] = useState("");
  const [birthLoc, setBirthLoc] = useState<Place | null>(null);

  useEffect(() => {
    setNow(new Date());
    try {
      const saved = localStorage.getItem("rx-dash-place");
      const p = (saved && validPlace(JSON.parse(saved))) || cityByName(localStorage.getItem("rx-dash-city") || "");
      if (p) { setLoc(p); setLocText(p.label); }
    } catch { /* storage unavailable */ }
    const tick = setInterval(() => setNow(new Date()), 60000); // rolls over at midnight of the chosen place
    fetch("/api/prescriptions?all=1").then((r) => r.json()).then((j) => setRecent(Array.isArray(j.consultations) ? j.consultations.slice(0, 3) : [])).catch(() => setRecent([]));
    return () => clearInterval(tick);
  }, []);

  const pickLoc = (text: string, p: Place | null) => {
    setLocText(text); setLocPicked(!!p);
    if (!p) return; // still typing: keep showing the last chosen place
    setLoc(p);
    try { localStorage.setItem("rx-dash-place", JSON.stringify(p)); } catch { /* ignore */ }
  };

  const panchang = useMemo(() => {
    if (!now) return null;
    try {
      const t = zonedNow(loc.tz, now); // the date THERE, not on this computer
      return computePanchang({ day: t.day, month: t.month, year: t.year, lat: loc.lat, lon: loc.lon, tzone: offsetForLocal(loc.tz, t.year, t.month, t.day, 12) });
    } catch { return null; }
  }, [now, loc]);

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

  const createKundali = async (e: FormEvent) => {
    e.preventDefault();
    const q = new URLSearchParams({ mode: "kundali" });
    if (name.trim()) q.set("name", name.trim());
    if (gender) q.set("gender", gender);
    const dob = parseDMY(dobText);
    if (dob) q.set("dob", dob);
    if (tob) q.set("tob", tob);
    if (place.trim()) q.set("place", place.trim());
    const p = birthLoc ?? (place.trim() ? await resolvePlace(place.trim()) : null);
    if (p) { q.set("lat", String(p.lat)); q.set("lon", String(p.lon)); q.set("tz", p.tz); }
    window.location.href = `${PAD}?${q.toString()}`;
  };

  const remedySummary = (r: Recent) => {
    const n = (r.rows ?? []).reduce((a, x) => a + (x.remedies?.length ?? 0), 0);
    const g = (r.gemstones ?? []).filter((x) => x.stone || x.rudraksha).length;
    const parts: string[] = [];
    if (n) parts.push(`${n} remed${n === 1 ? "y" : "ies"}`);
    if (g) parts.push(`${g} gemstone / rudraksha`);
    return parts.join(", ") || "Kundali only";
  };

  const field = "w-full rounded-xl border border-white/10 bg-white/[0.14] px-4 py-3 text-[15px] text-white outline-none transition placeholder:text-white/80 focus:border-[#deb35a] focus:bg-white/20 [color-scheme:dark]";
  const eyebrow = EYEBROW;

  return (
    <DashboardShell active="Dashboard">
      <>
        {/* greeting */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p suppressHydrationWarning className={`${eyebrow} min-h-[1em] text-[#6b5446]`}>{now ? fmtLong(now, loc.tz) : ""}</p>
            <h1 className="mt-3 font-serif text-4xl font-bold text-[#3b1d12] sm:text-5xl">Namaste, Ricky Ji</h1>
          </div>
          <div className="w-full max-w-[380px] rounded-2xl border border-[#e7d6c0] bg-white px-5 py-3 text-sm text-[#5a4538] shadow-sm">
            <p className="text-xs">Panchang location (worldwide)</p>
            <PlaceSearch value={locText} place={locPicked ? loc : null} onChange={pickLoc} ariaLabel="Panchang location" placeholder="Search any city or village" className="w-full bg-transparent py-1 font-bold text-[#3b1d12] outline-none" />
          </div>
        </div>

        {/* hero */}
        <section aria-label="Create Kundali" className="mt-8 rounded-[32px] bg-gradient-to-br from-[#8b2222] to-[#5c1414] p-7 text-white shadow-[0_24px_60px_-28px_rgba(60,15,15,0.7)] sm:p-10">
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
                <div className="sm:col-span-2">
                  <PlaceSearch dark value={place} place={birthLoc} onChange={(t, p) => { setPlace(t); setBirthLoc(p); }} date={{ dob: parseDMY(dobText), tob }} className={field} placeholder="Place of Birth (anywhere in the world)" ariaLabel="Place of Birth" />
                </div>
              </div>
              <button type="submit" className="mt-4 w-full rounded-xl bg-[#deb35a] px-7 py-3.5 text-base font-bold text-[#2b1408] transition hover:bg-[#e8c070] xl:hidden">Create Kundali →</button>
            </form>
          </div>
        </section>

        {/* panchang */}
        <section id="panchang" className="mt-10 scroll-mt-6" aria-labelledby="panchang-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="panchang-h" className="font-serif text-2xl font-bold">Aaj ka Panchang</h2>
            <p suppressHydrationWarning className="text-sm text-[#6b5446]">{loc.label} · local time{now ? ` (${fmtOffset(zonedNow(loc.tz, now).offset)})` : ""}, sunrise-based</p>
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
              <a href={`${PAD}/kundalis`} className="text-sm font-semibold text-[#8b2222] hover:underline">View all</a>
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
      </>
    </DashboardShell>
  );
}
