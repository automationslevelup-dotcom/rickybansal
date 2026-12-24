import { CITIES } from "./calculators";
import { isTimeZone } from "./timezone";

/** A birth / panchang location: exact coordinates + IANA time zone. */
export interface Place { label: string; lat: number; lon: number; tz: string }

export const DEFAULT_PLACE: Place = { label: "Lucknow", lat: 26.8467, lon: 80.9462, tz: "Asia/Kolkata" };

/** lower-case, accents and extra punctuation removed ("São Paulo" = "sao paulo") */
export const normPlace = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** Built-in city list (all in India), exact name only. Works offline and instantly. */
export function cityByName(name: string): Place | null {
  const n = (name || "").trim().toLowerCase();
  if (!n) return null;
  const c = CITIES.find((x) => x.name.toLowerCase() === n);
  return c ? { label: c.name, lat: c.lat, lon: c.lon, tz: "Asia/Kolkata" } : null;
}

export function validPlace(p: unknown): Place | null {
  const o = p as Partial<Place> | null | undefined;
  if (!o || typeof o !== "object") return null;
  const lat = Number(o.lat), lon = Number(o.lon);
  if (o.lat === undefined || o.lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || !isTimeZone(o.tz)) return null;
  return { label: String(o.label || ""), lat, lon, tz: o.tz };
}

export const fmtCoords = (p: { lat: number; lon: number }) =>
  `${Math.abs(p.lat).toFixed(4)}°${p.lat < 0 ? "S" : "N"}, ${Math.abs(p.lon).toFixed(4)}°${p.lon < 0 ? "W" : "E"}`;

/* ---- browser helpers ---- */

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const r = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal });
  if (!r.ok) throw new Error(`Place search failed (${r.status})`);
  const j = await r.json();
  return Array.isArray(j.places) ? (j.places as unknown[]).map(validPlace).filter((p): p is Place => !!p) : [];
}

const resolved = new Map<string, Place | null>();
export const cachedPlace = (name: string): Place | null => cityByName(name) ?? resolved.get(normPlace(name)) ?? null;

/**
 * Turn a saved place NAME (old records only stored text) into coordinates.
 * Accepted only when the first part of the name really matches, so a typo never
 * silently becomes a different city. Returns null when the user has to choose.
 */
export async function resolvePlace(name: string): Promise<Place | null> {
  const hit = cachedPlace(name);
  if (hit) return hit;
  const key = normPlace(name);
  if (key.length < 2) return null;
  if (resolved.has(key)) return resolved.get(key) ?? null;
  try {
    const list = await searchPlaces(name);
    const want = normPlace(name.split(",")[0]);
    const found = list.find((p) => normPlace(p.label.split(",")[0]) === want) ?? null;
    resolved.set(key, found);
    return found;
  } catch { return null; } // network problem: do not remember it
}
