/**
 * Real time-zone maths for any place on Earth (no dependency, works in Node and the browser).
 *
 * A birth chart needs the UTC offset that was in force AT THAT PLACE ON THAT DATE — not today's
 * offset. Intl carries the full IANA history, so summer time (Toronto -4 / -5), war time
 * (India 1942-45 = +6:30) and old local mean time are all handled.
 */
const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string): Intl.DateTimeFormat {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", era: "short",
      year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    });
    cache.set(tz, f);
  }
  return f;
}

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 60) return false;
  try { dtf(tz); return true; } catch { return false; }
}

/** Wall clock at an instant, returned as if it were UTC (ms). */
function wallMs(at: Date, tz: string): number {
  const p: Record<string, string> = {};
  for (const x of dtf(tz).formatToParts(at)) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
}

/** UTC offset in hours at a given instant. */
export function offsetAtInstant(tz: string, at: Date): number {
  return (wallMs(at, tz) - Math.floor(at.getTime() / 1000) * 1000) / 3600000;
}

/** UTC offset in hours for a LOCAL date-time at that zone (what a birth certificate shows).
 *  In the repeated hour when clocks go back, the first occurrence (summer time) is used. */
export function offsetForLocal(tz: string, y: number, m: number, d: number, hh = 0, mm = 0): number {
  const local = Date.UTC(y, m - 1, d, hh, mm);
  const before = offsetAtInstant(tz, new Date(local - 86400000));
  const after = offsetAtInstant(tz, new Date(local + 86400000));
  for (const off of [before, after]) {
    if (Math.abs(offsetAtInstant(tz, new Date(local - off * 3600000)) - off) < 1e-6) return off;
  }
  return before; // a clock time skipped by the change to summer time
}

/** Today's calendar date and time at a zone. */
export function zonedNow(tz: string, now = new Date()): { year: number; month: number; day: number; hour: number; min: number; offset: number } {
  const w = new Date(wallMs(now, tz));
  return { year: w.getUTCFullYear(), month: w.getUTCMonth() + 1, day: w.getUTCDate(), hour: w.getUTCHours(), min: w.getUTCMinutes(), offset: offsetAtInstant(tz, now) };
}

/** 5.5 -> "UTC+5:30" */
export function fmtOffset(h: number): string {
  const t = Math.round(Math.abs(h) * 60);
  return `UTC${h < 0 ? "−" : "+"}${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
