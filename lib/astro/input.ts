import { cityByName } from "../place";
import type { BirthInput } from "./core";
import { isTimeZone, offsetForLocal } from "../timezone";

/** Parse + validate the shared birth form body used by every /api/astro/* route. */
export function parseBirth(b: Record<string, unknown>): { ok: true; birth: BirthInput; place: string; tz?: string } | { ok: false; message: string } {
  const [y, m, d] = String(b.dob || "").split("-").map(Number);
  const [hh, mm] = String(b.tob || "12:00").split(":").map(Number);
  if (!y || !m || !d || m > 12 || d > 31 || y < 1800 || y > 2200) return { ok: false, message: "Valid date of birth (YYYY-MM-DD) is required." };
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return { ok: false, message: "Valid time of birth (HH:MM, 24h) is required." };

  let lat = Number(b.lat), lon = Number(b.lon), tzone = b.tzone === "" || b.tzone === undefined ? NaN : Number(b.tzone);
  let place = String(b.place || "");
  // An IANA zone always wins over a plain number: it gives the offset in force on the birth date.
  let tz = isTimeZone(b.tz) ? b.tz : undefined;
  if (!(Number.isFinite(lat) && Number.isFinite(lon) && (b.lat !== "" && b.lon !== "" && b.lat !== undefined && b.lon !== undefined && (lat !== 0 || lon !== 0)))) {
    const city = cityByName(place);
    if (!city) return { ok: false, message: "Choose the birth place from the list, or enter its latitude and longitude." };
    lat = city.lat; lon = city.lon; tz = city.tz; place = city.label;
  } else if (!tz && !Number.isFinite(tzone)) return { ok: false, message: "The time zone of the birth place is missing. Choose the place from the list again." };
  if (tz) tzone = offsetForLocal(tz, y, m, d, hh, mm);
  if (Math.abs(lat) > 89 || Math.abs(lon) > 180 || Math.abs(tzone) > 14) return { ok: false, message: "Latitude/longitude/timezone out of range." };
  return { ok: true, birth: { year: y, month: m, day: d, hour: hh, min: mm, lat, lon, tzone }, place, tz };
}
