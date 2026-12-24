import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/astro/guard";
import { fmtCoords, normPlace, type Place } from "@/lib/place";
import { isTimeZone } from "@/lib/timezone";

export const dynamic = "force-dynamic";

/**
 * GET ?q= — worldwide place search (cities, towns, villages) with exact coordinates + IANA zone.
 *   1. "30.8138, 75.1688"  → used as they are, only the time zone is looked up
 *   2. Open-Meteo geocoding (GeoNames data)
 *   3. OpenStreetMap Nominatim, when nothing matches (tiny villages, local spellings)
 * Only the typed place text leaves the server — never a client's name or birth data.
 *
 * Optional env: OPEN_METEO_API_KEY (paid plan) switches to the customer endpoints.
 */
const KEY = process.env.OPEN_METEO_API_KEY?.trim();
const GEO = KEY ? "https://customer-geocoding-api.open-meteo.com" : "https://geocoding-api.open-meteo.com";
const FORECAST = KEY ? "https://customer-api.open-meteo.com" : "https://api.open-meteo.com";
const withKey = (u: string) => (KEY ? `${u}&apikey=${encodeURIComponent(KEY)}` : u);

type Hit = { name?: string; latitude: number; longitude: number; timezone?: string; population?: number; country?: string; country_code?: string; admin1?: string; admin2?: string };

const cache = new Map<string, { at: number; places: Place[] }>();
const TTL = 24 * 3600 * 1000;

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { "User-Agent": "prescription-pad/1.0", Accept: "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

async function zoneAt(lat: number, lon: number): Promise<string | null> {
  const j = await getJson<{ timezone?: string }>(withKey(`${FORECAST}/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto`));
  return isTimeZone(j.timezone) ? j.timezone : null;
}

function parseCoords(q: string): { lat: number; lon: number } | null {
  const m = q.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?\s*$/i);
  if (!m) return null;
  const lat = +m[1] * (/s/i.test(m[2] || "") ? -1 : 1), lon = +m[3] * (/w/i.test(m[4] || "") ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

const join = (parts: (string | undefined)[]) => {
  const out: string[] = [];
  for (const p of parts) if (p && !out.some((x) => normPlace(x) === normPlace(p))) out.push(p);
  return out.join(", ");
};

async function openMeteo(q: string): Promise<Place[]> {
  const [first, ...rest] = q.split(",").map((s) => s.trim()).filter(Boolean);
  if (!first) return [];
  const lang = /[\u0900-\u097f]/.test(first) ? "hi" : "en";
  const j = await getJson<{ results?: Hit[] }>(withKey(`${GEO}/v1/search?name=${encodeURIComponent(first)}&count=${rest.length ? 100 : 50}&language=${lang}&format=json`));
  const want = normPlace(first), hints = rest.map(normPlace);
  const score = (h: Hit) => {
    const name = normPlace(h.name || "");
    const area = [h.admin1, h.admin2, h.country, h.country_code].map((x) => normPlace(x || ""));
    const hint = hints.filter((x) => area.some((a) => a === x || (x.length > 3 && a.includes(x)))).length;
    return hint * 100 + (name === want ? 50 : name.startsWith(want) ? 20 : 0) + Math.log10((h.population || 0) + 1) * 3;
  };
  const list = (j.results ?? []).filter((h) => isTimeZone(h.timezone)).map((h) => ({ h, s: score(h) })).sort((a, b) => b.s - a.s);
  // "Moga, Punjab" must not offer Mogadishu: when hints were typed, keep only places that match one
  const kept = hints.length ? list.filter((x) => x.s >= 100) : list;
  return kept.map(({ h }) => ({ label: join([h.name, h.admin2?.replace(/ district$/i, ""), h.admin1, h.country]), lat: h.latitude, lon: h.longitude, tz: h.timezone! }));
}

type Osm = { lat: string; lon: string; name?: string; display_name: string; address?: Record<string, string> };
let osmNext = 0; // Nominatim policy: at most one request per second
async function nominatim(q: string): Promise<Place[]> {
  const wait = Math.max(0, osmNext - Date.now());
  osmNext = Date.now() + wait + 1100;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const j = await getJson<Osm[]>(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=5&accept-language=en`);
  const out = await Promise.all(j.map(async (x) => {
    const lat = +x.lat, lon = +x.lon, a = x.address ?? {};
    const tz = await zoneAt(lat, lon).catch(() => null);
    return tz ? { label: join([x.name || x.display_name.split(",")[0], a.state_district || a.county, a.state, a.country]), lat, lon, tz } : null;
  }));
  return out.filter((p): p is NonNullable<typeof p> => !!p);
}

export async function GET(req: Request) {
  const denied = await requireAuth(); if (denied) return denied;
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 120);
  if (q.length < 2) return NextResponse.json({ ok: true, places: [] });
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ ok: true, places: hit.places });

  let places: Place[] = [], failed = false;
  const c = parseCoords(q);
  try {
    if (c) { const tz = await zoneAt(c.lat, c.lon); if (tz) places = [{ label: fmtCoords(c), ...c, tz }]; }
    else places = await openMeteo(q);
  } catch { failed = true; }
  if (!c && !places.length && q.length >= 3) {
    try { places = await nominatim(q); failed = false; } catch { failed = true; }
  }
  if (failed && !places.length) return NextResponse.json({ error: "place_search_unavailable", message: "Place search is not reachable right now. Try again in a moment." }, { status: 502 });

  const seen = new Set<string>();
  places = places.filter((p) => { const k = `${p.label}|${p.lat.toFixed(2)}|${p.lon.toFixed(2)}`; return seen.has(k) ? false : (seen.add(k), true); }).slice(0, 12);
  if (cache.size > 2000) cache.clear();
  cache.set(key, { at: Date.now(), places });
  return NextResponse.json({ ok: true, places });
}
