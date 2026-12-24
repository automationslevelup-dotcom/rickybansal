import test from "node:test";
import assert from "node:assert/strict";
import { offsetForLocal, isTimeZone } from "../lib/timezone";
import { cityByName, validPlace } from "../lib/place";
import { computeKundli, computePanchang } from "../lib/vedic";
import { layoutHouse, HOUSE_NUMBER_POS } from "../lib/chartLayout";
import { toEnglish, signEn } from "../lib/prescriptionPad/english";
import { DEFAULT_PLANET_REMEDIES } from "../lib/cms";

test("UTC offset is the one in force on the birth date", () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
  near(offsetForLocal("Asia/Kolkata", 1997, 11, 30, 12, 29), 5.5);
  near(offsetForLocal("Asia/Kolkata", 1943, 6, 1), 6.5); // war time
  near(offsetForLocal("America/Toronto", 1990, 7, 10, 8), -4);
  near(offsetForLocal("America/Toronto", 1990, 1, 10, 8), -5);
  near(offsetForLocal("Asia/Kathmandu", 2000, 1, 1), 5.75);
  near(offsetForLocal("Europe/London", 1970, 1, 15), 1); // British Standard Time all year
  near(offsetForLocal("America/New_York", 2024, 3, 10, 1, 30), -5); // just before the change
  near(offsetForLocal("America/New_York", 2024, 3, 10, 3, 30), -4); // just after
  near(offsetForLocal("Australia/Lord_Howe", 2024, 1, 1), 11);
  assert.equal(isTimeZone("Mars/Base"), false);
});

test("same instant gives the same planets anywhere; unknown places are not guessed", () => {
  const a = computeKundli({ year: 1997, month: 11, day: 30, hour: 12, min: 30, lat: 30.81, lon: 75.17, tzone: 5.5 });
  const b = computeKundli({ year: 1997, month: 11, day: 30, hour: 2, min: 0, lat: 43.68, lon: -79.77, tzone: -5 });
  a.planets.forEach((p, i) => assert.ok(Math.abs(p.lon - b.planets[i].lon) < 1e-9));
  assert.notEqual(a.asc_rashi, b.asc_rashi);
  assert.equal(cityByName("Lucknw"), null);
  assert.equal(validPlace({ label: "x", lat: 10, lon: 200, tz: "Asia/Kolkata" }), null);
});

test("panchang sunrise worldwide, and no invented timings in polar night", () => {
  const mins = (s: string) => { const m = s.match(/(\d+):(\d+) (AM|PM)/)!; return ((+m[1] % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + +m[2]; };
  const at = (tz: string, lat: number, lon: number, y: number, m: number, d: number) => computePanchang({ year: y, month: m, day: d, lat, lon, tzone: offsetForLocal(tz, y, m, d, 12) });
  // published almanac times
  assert.ok(Math.abs(mins(at("America/New_York", 40.7143, -74.006, 2024, 6, 21).sunrise) - (5 * 60 + 25)) <= 2);
  assert.ok(Math.abs(mins(at("Australia/Sydney", -33.8678, 151.2073, 2024, 12, 21).sunrise) - (5 * 60 + 41)) <= 2);
  assert.ok(Math.abs(mins(at("Europe/London", 51.5085, -0.1257, 2024, 12, 21).sunset) - (15 * 60 + 53)) <= 2);
  const polar = at("Europe/Oslo", 69.6489, 18.9551, 2024, 12, 21);
  assert.equal(polar.sunrise, "—"); assert.equal(polar.rahukaal, "—");
});

test("chart labels never overlap each other, the house lines or the sign number (1-9 planets)", () => {
  const inside = (h: number, x: number, y: number) => { // point inside the house polygon
    const d1 = y - x, d2 = x + y - 400, E = 0.5; // the two diagonals
    const inner = Math.abs(x - 200) + Math.abs(y - 200) <= 200 + E; // inner diamond
    if (x < -E || y < -E || x > 400 + E || y > 400 + E) return false;
    const top = d1 <= E && d2 <= E, left = d1 >= -E && d2 <= E, bottom = d1 >= -E && d2 >= -E, right = d1 <= E && d2 >= -E;
    if (h === 1) return top && inner; if (h === 4) return left && inner; if (h === 7) return bottom && inner; if (h === 10) return right && inner;
    if (Math.abs(x - 200) + Math.abs(y - 200) < 200 - E) return false;
    return ({ 2: top && x <= 200, 12: top && x >= 200, 3: left && y <= 200, 5: left && y >= 200, 6: bottom && x <= 200, 8: bottom && x >= 200, 9: right && y >= 200, 11: right && y <= 200 } as Record<number, boolean>)[h];
  };
  for (const [W, H] of [[66, 21], [62, 22]]) for (let h = 1; h <= 12; h++) for (let n = 1; n <= 9; n++) {
    const { scale, pos } = layoutHouse(h, n, W, H), w = W * scale, hh = H * scale * 0.8;
    assert.equal(pos.length, n);
    const [nx, ny] = HOUSE_NUMBER_POS[h - 1];
    pos.forEach(([x, y], i) => {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) assert.ok(inside(h, x + (sx * w) / 2, y + (sy * hh) / 2), `house ${h}, ${n} planets, #${i} leaves the house (scale ${scale.toFixed(2)})`);
      assert.ok(Math.abs(x - nx) >= w / 2 + 6 || Math.abs(y - ny) >= hh / 2 + 5, `house ${h}, ${n} planets, #${i} covers the sign number`);
      pos.slice(i + 1).forEach(([a, b]) => assert.ok(Math.abs(a - x) >= w - 1e-6 || Math.abs(b - y) >= hh - 1e-6, `house ${h}, ${n}: overlap`));
    });
    if (n <= 5) assert.ok(scale >= 0.7, `house ${h}, ${n} planets: too small (${scale.toFixed(2)})`);
  }
});

test("report wording: every built-in remedy has English text, unknown Hindi is left alone", () => {
  for (const r of DEFAULT_PLANET_REMEDIES) assert.ok(!/[\u0900-\u097f]/.test(toEnglish(r.title)), r.title);
  assert.equal(toEnglish("शुक्र (till Dec 2041)"), "Venus (till Dec 2041)");
  assert.equal(toEnglish("मांगलिक दोष, काल सर्प दोष"), "Manglik Dosha, Kaal Sarp Dosha");
  assert.equal(toEnglish("शिव जी को जल चढ़ाएं (11)"), "Offer water to Lord Shiva (11)");
  assert.equal(toEnglish("शनि को कुछ अलग दें"), "शनि को कुछ अलग दें");
  assert.equal(signEn("Kumbha"), "Aquarius");
});
