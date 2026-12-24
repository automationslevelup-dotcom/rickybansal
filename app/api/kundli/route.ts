import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyToken, COOKIE_NAME } from "@/lib/auth";
import { cityByName } from "@/lib/place";
import { isTimeZone, offsetAtInstant, offsetForLocal } from "@/lib/timezone";
import { computeKundli, chartSvgDataUri, RASHIS, PLANET_COLORS, isPlanetRetrograde, ayanamsa } from "@/lib/vedic";
import * as A from "astronomy-engine";

export const dynamic = "force-dynamic";

const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

function degStr(lon: number): string {
  const d = ((lon % 30) + 30) % 30;
  const deg = Math.floor(d);
  const min = Math.floor((d - deg) * 60);
  return `${deg}°${String(min).padStart(2, "0")}'`;
}

const PLANET_BODY_MAP: Record<string, A.Body | null> = {
  "सूर्य": A.Body.Sun, "चंद्र": A.Body.Moon, "मंगल": A.Body.Mars,
  "बुध": A.Body.Mercury, "गुरु": A.Body.Jupiter, "शुक्र": A.Body.Venus,
  "शनि": A.Body.Saturn, "राहु": null, "केतु": null,
};


/**
 * Varshphal (annual / solar-return) chart: the chart cast for the exact moment the transiting
 * sidereal (Lahiri) Sun returns to its natal longitude, at the birth place. The latest return
 * that has already happened is used (i.e. the current Varshphal year).
 */
function computeVarshphalChart(
  natal: ReturnType<typeof computeKundli>,
  birth: { y: number; m: number; d: number; hh: number; mm: number },
  lat: number, lon: number, tzone: number,
  wantedAge?: number,
  tz?: string,
) {
  const natalSun = natal.planets.find((p) => p.name === "सूर्य")?.lon;
  if (natalSun === undefined) return null;
  const sunSid = (dt: Date) => (((A.SunPosition(dt).elon - ayanamsa(dt)) % 360) + 360) % 360;
  const returnIn = (year: number) => {
    let t = Date.UTC(year, birth.m - 1, birth.d, birth.hh, birth.mm) - tzone * 3600000;
    for (let i = 0; i < 8; i++) {
      const diff = ((natalSun - sunSid(new Date(t)) + 540) % 360) - 180; // signed, -180..180
      t += (diff / 0.9856) * 86400000;
    }
    return new Date(t);
  };
  let year: number;
  let at: Date;
  if (wantedAge !== undefined) {
    // astrologer picked an age: the solar return that completes `wantedAge` years
    year = birth.y + wantedAge;
    at = returnIn(year);
  } else {
    const now = new Date();
    year = now.getUTCFullYear();
    at = returnIn(year);
    if (at.getTime() > now.getTime()) { year -= 1; at = returnIn(year); }
  }
  const age = year - birth.y;
  if (age < 0) return null;
  if (tz) tzone = offsetAtInstant(tz, at); // the clock in force on the return date
  const local = new Date(at.getTime() + tzone * 3600000 + 30000); // round to nearest minute
  const k = computeKundli({
    day: local.getUTCDate(), month: local.getUTCMonth() + 1, year: local.getUTCFullYear(),
    hour: local.getUTCHours(), min: local.getUTCMinutes(), lat, lon, tzone,
  });
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year, age, kundali: k,
    date: `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`,
  };
}

/**
 * Generate an accurate Lagna Kundali for the prescription pad.
 * Body: { dob: "YYYY-MM-DD", tob: "HH:MM", place: string, lat?, lon?, tz? (IANA zone), tzone? (hours) }
 * Returns the full kundali JSON (lagna + every planet's house) and a red
 * North-Indian chart (data URI) to drop straight into the pad.
 */
export async function POST(req: Request) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!verifyToken(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let b: Record<string, string | number> = {};
  try {
    b = await req.json();
  } catch {
    /* ignore */
  }

  const dob = String(b.dob || "");
  const tob = String(b.tob || "12:00");
  const [y, m, d] = dob.split("-").map(Number);
  const [hh, mm] = tob.split(":").map(Number);
  if (!y || !m || !d) {
    return NextResponse.json({ error: "invalid_birth", message: "Valid date of birth required." }, { status: 400 });
  }

  // Coordinates: explicit lat/lon win, else the built-in city with that exact name.
  // An unknown place is an error — never a silent chart for some other city.
  const num = (v: unknown) => (v === undefined || v === null || v === "" ? NaN : Number(v));
  let lat = num(b.lat), lon = num(b.lon), tzone = num(b.tzone);
  let tz: string | undefined = isTimeZone(b.tz) ? b.tz : undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const city = cityByName(String(b.place || ""));
    if (!city) return NextResponse.json({ error: "unknown_place", message: "Choose the birth place from the list." }, { status: 400 });
    lat = city.lat; lon = city.lon; tz = city.tz;
  }
  if (tz) tzone = offsetForLocal(tz, y, m, d, hh || 0, mm || 0);
  if (!Number.isFinite(tzone) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || Math.abs(tzone) > 16) {
    return NextResponse.json({ error: "invalid_place", message: "The location or its time zone is not valid." }, { status: 400 });
  }

  try {
    const k = computeKundli({ day: d, month: m, year: y, hour: hh || 0, min: mm || 0, lat, lon, tzone });

    // Gochar (current transit) — use true UTC→IST conversion so server TZ doesn't matter
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
    const g = computeKundli({
      day: ist.getUTCDate(), month: ist.getUTCMonth() + 1, year: ist.getUTCFullYear(),
      hour: ist.getUTCHours(), min: ist.getUTCMinutes(), lat, lon, tzone: 5.5,
    });

    // Gochar chart framed on NATAL lagna (house-1 = birth ascendant)
    const gocharForChart = { ...g, asc_rashi: k.asc_rashi, ascendant_lon: k.ascendant_lon };

    // Build gochar planet table with correct transit positions
    const gocharPlanets = g.planets.map((p) => {
      const nakIdx = Math.floor(p.lon / (360 / 27)) % 27;
      // House relative to natal lagna
      const houseRelNatal = ((p.rashi - k.asc_rashi + 12) % 12) + 1;
      const isNode = p.name === "राहु" ? "rahu" : p.name === "केतु" ? "ketu" : null;
      const retro = isPlanetRetrograde(PLANET_BODY_MAP[p.name], isNode, new Date());
      return {
        name: p.name,
        rashi: RASHIS[p.rashi],
        house: houseRelNatal,
        degree: degStr(p.lon),
        lon: p.lon,
        nakshatra: NAKSHATRAS[nakIdx],
        retrograde: retro,
        color: PLANET_COLORS[p.name] || "#2a1b0e",
      };
    });

    // Varshphal must never break the main kundali — fail soft.
    let varshphal: ReturnType<typeof computeVarshphalChart> = null;
    try {
      const reqAge = Math.round(Number(b.vpAge));
      varshphal = computeVarshphalChart(k, { y, m, d, hh: hh || 0, mm: mm || 0 }, lat, lon, tzone, Number.isFinite(reqAge) && reqAge >= 1 && reqAge <= 120 ? reqAge : undefined, tz);
    } catch { varshphal = null; }

    return NextResponse.json({
      ok: true,
      kundali: k,
      tzone, // offset used, hours
      varshphal,
      chart: chartSvgDataUri(k, "D1", "#a01414"),
      d9: chartSvgDataUri(k, "D9", "#a01414"),     // Navamsa — UI only
      gochar: chartSvgDataUri(gocharForChart, "D1", "#1a5276", new Set(gocharPlanets.filter((p) => p.retrograde && p.name !== "राहु" && p.name !== "केतु").map((p) => p.name))),
      gocharPlanets,
    });
  } catch (e) {
    return NextResponse.json({ error: "calc_error", message: (e as Error).message }, { status: 500 });
  }
}
