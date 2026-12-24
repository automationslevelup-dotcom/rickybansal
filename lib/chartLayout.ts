/**
 * One collision-free layout for every North-Indian chart (screen + PDF).
 * Works in a 400 × 400 box, y downwards. House 1 = top diamond, then anticlockwise.
 *
 * The sign number sits in the corner of the house that points at the chart centre and the planets
 * fill the widest part. When a house is crowded the labels go into two columns and shrink just
 * enough, so nothing crosses a line, the border or the number.
 */
export const HOUSE_NUMBER_POS: [number, number][] = [
  [200, 181], [100, 86], [87, 100], [181, 200], [87, 300], [100, 314],
  [200, 219], [300, 314], [313, 300], [219, 200], [313, 100], [300, 86],
];

export interface HouseLayout { scale: number; pos: [number, number][] }

const PAD = 5; // clear space between a label and any line

/**
 * @param house 1-12
 * @param labelW widest label of that house at scale 1 (box units)
 * @param lineH  line height at scale 1 (box units)
 * @returns centre point of each of the `n` labels, plus the scale to draw them at
 */
export function layoutHouse(house: number, n: number, labelW: number, lineH: number): HouseLayout {
  if (n <= 0) return { scale: 1, pos: [] };
  for (let s = 1; s > 0.4; s -= 0.04) {
    const pos = tryLayout(house, n, labelW * s, lineH * s);
    if (pos) return { scale: s, pos };
  }
  return { scale: 0.4, pos: tryLayout(house, n, labelW * 0.3, lineH * 0.4) ?? Array.from({ length: n }, () => HOUSE_NUMBER_POS[house - 1]) };
}

/** free width of a row of height h centred at local y */
type Shape = { y0: number; y1: number; width: (y: number, h: number) => number };
// diamond (local centre 0,0), top triangle (y = distance from the outer edge)
const DIAMOND: Shape = { y0: -84, y1: 68, width: (y, h) => 2 * (100 - Math.abs(y) - h / 2) - 2 * PAD };
const TRIANGLE: Shape = { y0: 4, y1: 74, width: (y, h) => 2 * (100 - y - h / 2) - 2 * PAD };

function rowsFor(n: number, w: number, h: number, shape: Shape, mid: number): { y: number; k: number }[] | null {
  const gap = 5;
  for (let rows = 1; rows <= n; rows++) {
    const total = rows * h;
    if (total > shape.y1 - shape.y0) return null;
    // centred on the visual middle of the house, but always inside the usable band
    const top = Math.max(shape.y0, Math.min(mid - total / 2, shape.y1 - total));
    const ys = Array.from({ length: rows }, (_, i) => top + h * (i + 0.5));
    const cap = ys.map((y) => Math.min(2, Math.floor((shape.width(y, h) + gap) / (w + gap))));
    if (cap.some((c) => c < 1) || cap.reduce((a, c) => a + c, 0) < n) continue;
    // spread evenly: one per row first, then a second one where there is most room
    const k = cap.map(() => 1);
    let left = n - rows;
    const byRoom = ys.map((y, i) => [shape.width(y, h), i] as const).sort((a, b) => b[0] - a[0]);
    for (const [, i] of byRoom) if (left > 0 && cap[i] > 1) { k[i] = 2; left--; }
    if (left === 0) return ys.map((y, i) => ({ y, k: k[i] }));
  }
  return null;
}

function tryLayout(house: number, n: number, w: number, h: number): [number, number][] | null {
  const gap = 5;
  const spread = (cx: number, y: number, k: number): [number, number][] => (k === 1 ? [[cx, y]] : [[cx - (w + gap) / 2, y], [cx + (w + gap) / 2, y]]);

  if (house % 3 === 1) {
    const [cx, cy] = ({ 1: [200, 100], 4: [100, 200], 7: [200, 300], 10: [300, 200] } as Record<number, [number, number]>)[house];
    // the number sits at the bottom (1), top (7) or the inner side (4, 10) of the diamond
    const flip = house === 7;
    const rows = rowsFor(n, w, h, house === 4 || house === 10 ? { ...DIAMOND, y1: 84, width: (y, hh) => DIAMOND.width(y, hh) - (Math.abs(y) < hh / 2 + 8 ? 24 : 0) } : DIAMOND, house === 1 || house === 7 ? -8 : 0);
    if (!rows) return null;
    const side = house === 4 ? -6 : house === 10 ? 6 : 0;
    const list = rows.map((r) => ({ y: cy + (flip ? -r.y : r.y), k: r.k }));
    if (flip) list.reverse();
    return list.flatMap((r) => spread(cx + side, r.y, r.k));
  }

  if ([2, 12, 6, 8].includes(house)) {
    const rows = rowsFor(n, w, h, TRIANGLE, 33);
    if (!rows) return null;
    const cx = house === 2 || house === 6 ? 100 : 300;
    const bottom = house === 6 || house === 8;
    const list = rows.map((r) => ({ y: bottom ? 400 - r.y : r.y, k: r.k }));
    if (bottom) list.reverse();
    return list.flatMap((r) => spread(cx, r.y, r.k));
  }

  // side triangles: one column along the outer edge, centred on the house
  const cy = house === 3 || house === 11 ? 100 : 300;
  const total = n * h;
  const room = 100 - total / 2; // width still free at the first / last row
  if (room < w + 2 * PAD - 2 || w > 74) return null;
  const cx = Math.max(PAD + w / 2, Math.min(38, room - PAD - w / 2 + 2));
  return Array.from({ length: n }, (_, i) => [house === 3 || house === 5 ? cx : 400 - cx, cy - total / 2 + h * (i + 0.5)]);
}
