"use client";

// pdf-lib / @pdf-lib/fontkit ship transpiled async code that references the
// global `regeneratorRuntime`; importing this polyfill defines it.
import "regenerator-runtime/runtime";

/**
 * Prescription Pad PDF generator (millimetre-accurate, A4, English).
 *
 *   variant "full"     → cover · client + planets + dasha · charts (2 × 2) · Vimshottari + remedies · notes
 *   variant "remedies" → ONE page: client line, remedies, gemstone + Rudraksha table, anushthan, notes
 *
 * Save, Print, Share and WhatsApp all use this file, so they always look identical.
 * Coordinates come from ./config.ts (mm from the top-left).
 */

import { PDFDocument, rgb, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "./fontkitSafe";
import { loadAsset, type Rgb } from "./pdfUtil";
import { loadReportText, type ReportText, type Style } from "./reportText";
import { layoutNotes, layoutRich, type RichLine } from "./richText";
import { ABBR_EN, signEn, toEnglish } from "./english";
import { HOUSE_NUMBER_POS, layoutHouse } from "../chartLayout";
export { preloadPdfAssets } from "./pdfUtil";
import {
  PAGE, CONTENT, BANNER, ABOUT_PAGE, CALIBRATION, KUNDALI_GRID, REPORT_BG, REPORT_COVER,
  DASHA_ORDER, SIGNATURE, CLOSING, ANUSHTHAN_PRINT_LIMIT, REMEDY_BLOCK, PLANET_COLORS, DEFAULT_TEXT_COLOR, MM_TO_PT, type PdfMode,
} from "./config";

const mm = (v: number) => v * MM_TO_PT;
const MAROON: Rgb = { r: 0.5, g: 0.07, b: 0.11 };
const BORDER: Rgb = { r: 0.8, g: 0.68, b: 0.42 };
const ROW_A: Rgb = { r: 1, g: 0.975, b: 0.9 };
const ROW_B: Rgb = { r: 0.99, g: 0.93, b: 0.8 };
const LABEL: Rgb = { r: 1, g: 0.93, b: 0.72 };
const CURRENT: Rgb = { r: 0.98, g: 0.84, b: 0.8 };
const WHITE: Rgb = { r: 1, g: 1, b: 1 };
const BOLD: Style = { bold: true };

export type PdfVariant = "full" | "remedies";
export type PdfPlanet = { name: string; abbr: string; house: number; degree: number; retro?: boolean };
export type PdfRemedyRow = { planet: string; remedyLines: string[]; notes: string };
export type PdfGemRow = { planet: string; stone: string; weight: string; metal: string; finger: string; day: string; rudraksha?: string; price?: string };
export type PdfSection = { id: string; title: string; enabled: boolean; col1?: string; col2?: string; col3?: string };
export type PdfAnushthanRow = { title: string; purpose: string; dakshina: string };

export interface SelectedGemstonePayload {
  gemstoneId: string;
  gemstoneName: string;
  selectedWeight: string;
  selectedPrice: number;
  quality?: string;
}

export type PdfPlanetRow = { name: string; sign: string; degree: string; nakshatra: string; house: number | string };
export type PdfChart = { title: string; ascSign: number; planets: PdfPlanet[] };
export type PdfDashaRow = { lord: string; from: string; to: string; years: number; current: boolean };

export interface PrescriptionPdfData {
  /** Lagna / Moon sign / nakshatra shown in the client-details table. */
  lagna?: string;
  moonSign?: string;
  nakshatra?: string;
  /** Planetary positions table (Ascendant row first). */
  planetTable?: PdfPlanetRow[];
  /** Charts drawn two per row, four per page. */
  charts?: PdfChart[];
  /** Full Vimshottari Mahadasha table. */
  dashaTable?: PdfDashaRow[];
  patientName: string;
  mobile: string;
  gender: string;
  dob: string; // DD/MM/YYYY
  tob: string;
  place: string;
  date: string; // DD/MM/YYYY
  astrologer: string;
  mahadasha: string;
  antardasha: string;
  pratyantar: string;
  dosha: string;
  yog: string;
  /** D1 planets — used only when `charts` is empty. */
  planets: PdfPlanet[];
  /** Ascendant (Lagna) rashi index (0 = Aries … 11 = Pisces), same value as the on-screen chart. */
  ascRashi?: number;
  remedyRows: PdfRemedyRow[];
  gemRows: PdfGemRow[];
  /** Admin-defined gemstone selected via RemedyPicker */
  selectedGemstone?: SelectedGemstonePayload;
  /** Admin-defined section order + on/off. */
  sections?: PdfSection[];
  anushthanRows?: PdfAnushthanRow[];
  /** Headings / labels the admin has changed from the built-in Hindi ones (these win over the English text). */
  labels?: Record<string, string>;
  notes: string;
}

function hexToRgb(h?: string): Rgb | null {
  const mt = h && /^#([0-9a-f]{6})$/i.exec(h);
  if (!mt) return null;
  const n = parseInt(mt[1], 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export async function generatePrescriptionPdf(data: PrescriptionPdfData, mode: PdfMode, variant: PdfVariant = "full"): Promise<Blob> {
  let made = await build(data, mode, variant, 1);
  if (variant === "remedies") {
    // everything must fit on ONE sheet: a little tighter first, then remedies in two or three columns, then smaller
    for (let k = 0.95; made.pages > 1 && k > 0.84; k -= 0.05) made = await build(data, mode, variant, k);
    for (let k = 1; made.pages > 1 && k > 0.79; k -= 0.05) made = await build(data, mode, variant, k, 2);
    for (let k = 0.95; made.pages > 1 && k > 0.44; k -= 0.05) made = await build(data, mode, variant, k, 3);
  }
  const bytes = await made.doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

async function build(data: PrescriptionPdfData, mode: PdfMode, variant: PdfVariant, k: number, remedyCols: 1 | 2 | 3 = 1): Promise<{ doc: PDFDocument; pages: number }> {
  const full = variant === "full";
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Vedic Divine Astro — ${data.patientName || "Client"}`);
  const hasItalic = /<(i|em)[\s>]|font-style:\s*italic/i.test([data.notes, ...data.remedyRows.map((r) => r.notes)].join(" "));
  const t: ReportText = await loadReportText(doc, { hasItalic });

  // ---- page artwork: each picture is embedded once, only when used ----
  const art: Partial<Record<keyof typeof REPORT_BG, PDFImage>> = {};
  const loadArt = async (key: keyof typeof REPORT_BG) => {
    const bytes = await loadAsset(REPORT_BG[key]);
    if (!bytes) throw new Error(`Report artwork is missing: ${REPORT_BG[key]}`);
    art[key] = await doc.embedJpg(bytes);
  };
  await Promise.all((full ? (["cover", "planets", "zodiac"] as const) : (["zodiac"] as const)).map(loadArt));
  const newSheet = (key: keyof typeof REPORT_BG) => {
    const pg = doc.addPage([PAGE.widthPt, PAGE.heightPt]);
    pg.drawImage(art[key]!, { x: 0, y: 0, width: PAGE.widthPt, height: PAGE.heightPt });
    return pg;
  };

  const ox = mode === "print" ? CALIBRATION.offsetXMm : 0, oy = mode === "print" ? CALIBRATION.offsetYMm : 0;
  const px = (xMm: number) => mm(xMm + ox), py = (yMm: number) => mm(PAGE.heightMm - yMm - oy);
  const col = (c: Rgb) => rgb(c.r, c.g, c.b);
  const text = (pg: PDFPage, s: string, x: number, y: number, size: number, color: Rgb = DEFAULT_TEXT_COLOR, st: Style = BOLD) => t.draw(pg, s, px(x), py(y), size, color, st);
  const textFit = (pg: PDFPage, s: string, x: number, y: number, maxW: number, size: number, color?: Rgb, st: Style = BOLD, min = 5.5) =>
    text(pg, s, x, y, t.fitSize(s, maxW, size, min, st), color, st);
  const rect = (pg: PDFPage, x: number, top: number, w: number, h: number, fill?: Rgb, border?: Rgb, bw = 0.5) =>
    pg.drawRectangle({ x: px(x), y: py(top + h), width: mm(w), height: mm(h), color: fill && col(fill), borderColor: border && col(border), borderWidth: border ? bw : 0 });

  /** English default; a heading the admin renamed (i.e. not the built-in Hindi one) is respected. */
  const L = (key: string, en: string) => { const v = (data.labels?.[key] ?? "").trim(); return v ? toEnglish(v) : en; };
  const planetColor = (name: string): Rgb => PLANET_COLORS[name] ?? DEFAULT_TEXT_COLOR;

  const X = REMEDY_BLOCK.startXMm, CW = REMEDY_BLOCK.widthMm, TOP = CONTENT.topMm, BOTTOM = CONTENT.bottomMm;
  let strip: "planets" | "zodiac" = "planets";
  let page!: PDFPage;
  let y = TOP;
  const nextPage = () => { page = newSheet(strip); y = TOP; };
  const need = (h: number) => { if (y + h > BOTTOM && y > TOP) nextPage(); };

  /* ---------------- building blocks ---------------- */
  const banner = (title: string, keepWith = 14) => {
    const h = BANNER.heightMm * k;
    need(h + 2.5 * k + keepWith);
    const n = BANNER.slices, sw = mm(CW) / n;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), a = BANNER.from, b = BANNER.to;
      page.drawRectangle({ x: px(X) + i * sw, y: py(y + h), width: sw + (i < n - 1 ? 0.6 : 0), height: mm(h), color: rgb(a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f) });
    }
    page.drawLine({ start: { x: px(X), y: py(y + h) }, end: { x: px(X + CW), y: py(y + h) }, thickness: 0.8, color: col(BANNER.lineColor) });
    text(page, title, X + BANNER.padXMm, y + h / 2 + 1.35 * k, BANNER.fontSize * k, WHITE);
    y += h + 2.5 * k;
  };
  const cell = (x: number, top: number, w: number, h: number, s: string, o: { fill?: Rgb; color?: Rgb; size?: number } = {}) => {
    rect(page, x, top, w, h, o.fill, BORDER);
    const size = o.size ?? 9;
    if (s) textFit(page, s, x + 1.8, top + h / 2 + size * 0.115, w - 3.4, size, o.color);
  };
  /** Table whose cells wrap instead of shrinking; the header repeats on a new page. */
  const table = (head: string[], fr: number[], rows: { v: string[]; colors?: (Rgb | undefined)[]; fill?: Rgb }[], o: { rowH: number; size: number; wrap?: boolean }) => {
    const sum = fr.reduce((a, b) => a + b, 0), ws = fr.map((f) => (f / sum) * CW);
    const rowH = o.rowH * k, size = o.size * k, lineMm = size * 0.44;
    const drawHead = () => {
      let x = X;
      head.forEach((h, i) => { cell(x, y, ws[i], rowH + 0.6 * k, h, { fill: MAROON, color: WHITE, size }); x += ws[i]; });
      y += rowH + 0.6 * k;
    };
    need(rowH * 3);
    drawHead();
    rows.forEach((r, ri) => {
      const lines = r.v.map((s, i) => (o.wrap ? t.wrap(s, ws[i] - 3.4, size, BOLD) : [s]));
      const h = Math.max(rowH, Math.max(...lines.map((l) => l.length)) * lineMm + 2 * k);
      if (y + h > BOTTOM) { nextPage(); drawHead(); }
      let x = X;
      lines.forEach((ls, i) => {
        const fill = r.fill ?? (ri % 2 ? ROW_B : ROW_A);
        if (ls.length <= 1) cell(x, y, ws[i], h, ls[0] ?? "", { fill, size, color: r.colors?.[i] });
        else {
          rect(page, x, y, ws[i], h, fill, BORDER);
          ls.forEach((s, li) => textFit(page, s, x + 1.8, y + h / 2 - ((ls.length - 1) * lineMm) / 2 + li * lineMm + size * 0.115, ws[i] - 3.4, size, r.colors?.[i]));
        }
        x += ws[i];
      });
      y += h;
    });
    y += 5 * k;
  };
  /** one wrapped rich-text line: bold / italic / underline / colour per word */
  const richLine = (line: RichLine, x0: number, yy: number, size: number, base: Style) => {
    const space = t.mm(" ", size);
    let x = x0;
    line.forEach((w, i) => {
      if (i > 0 && !w.glue) x += space;
      const st = { bold: base.bold || w.bold, italic: w.italic };
      const c = hexToRgb(w.color) ?? DEFAULT_TEXT_COLOR;
      text(page, w.text, x, yy, size, c, st);
      const wMm = t.mm(w.text, size, st);
      if (w.underline) {
        const nx = line[i + 1];
        const end = x + wMm + (nx && !nx.glue && nx.underline ? space : 0);
        page.drawLine({ start: { x: px(x), y: py(yy + size * 0.045) }, end: { x: px(end), y: py(yy + size * 0.045) }, thickness: Math.max(0.4, size * 0.05), color: col(c) });
      }
      x += wMm;
    });
  };
  /** measuring for text that is printed bold as a whole */
  const boldMeasure = { ...t, pt: (s: string, size: number, st?: Style) => t.pt(s, size, { ...st, bold: true }) };

  /* ---------------- sections ---------------- */
  const clientTable = () => {
    banner(L("heading_client", "Client Details"), 24);
    const pairs: [string, string][] = [
      [L("plabel_name", "Name"), data.patientName], [L("plabel_gender", "Gender"), toEnglish(data.gender)],
      [L("plabel_birth", "Date of Birth"), data.dob], ["Birth Time", data.tob],
      [L("plabel_place", "Birthplace"), data.place], [L("plabel_mobile", "Mobile"), data.mobile],
      ["Ascendant", signEn(data.lagna || "")], ["Moon Sign", signEn(data.moonSign || "")],
      ["Nakshatra", data.nakshatra || ""], [L("plabel_date", "Date"), data.date],
    ];
    const rowH = 5.5 * k, lw = 25, vw = CW / 2 - lw;
    for (let i = 0; i < pairs.length; i += 2) {
      for (let c = 0; c < 2; c++) {
        const [a, v] = pairs[i + c], x = X + c * (lw + vw);
        cell(x, y, lw, rowH, a, { fill: LABEL, color: MAROON, size: 8.5 * k });
        cell(x + lw, y, vw, rowH, v, { fill: i % 4 ? ROW_B : ROW_A, size: 9 * k });
      }
      y += rowH;
    }
    y += 4 * k;
  };

  const planetTable = () => {
    if (!data.planetTable?.length) return;
    banner(L("heading_planets", "Planetary Positions"));
    table(["Planet", "Sign", "Degree", "Nakshatra (Pada)", "House"], [20, 20, 18, 28, 14],
      data.planetTable.map((r) => { const n = toEnglish(r.name); return { v: [n, signEn(r.sign), r.degree, r.nakshatra, String(r.house)], colors: [planetColor(n)] }; }), { rowH: 5.2, size: 8.5 });
  };

  const dashaSummary = () => {
    const names: Record<string, string> = {
      mahadasha: L("label_mahadasha", "Mahadasha"), antardasha: L("label_antardasha", "Antardasha"), pratyantar: L("label_pratyantar", "Pratyantar Dasha"),
      dosha: L("label_dosha", "Doshas"), yog: L("label_yog", "Yogas"),
    };
    const items = DASHA_ORDER.map((key) => [names[key], toEnglish((data[key] || "").trim())]).filter(([, v]) => v);
    if (!items.length) return;
    banner(L("heading_dasha", "Dasha Details"));
    const lw = 32;
    items.forEach(([a, v], i) => {
      const lines = t.wrap(v, CW - lw - 3.6, 9, BOLD);
      const h = Math.max(6.2, lines.length * 4 + 2.2);
      need(h);
      cell(X, y, lw, h, a, { fill: LABEL, color: MAROON });
      rect(page, X + lw, y, CW - lw, h, i % 2 ? ROW_B : ROW_A, BORDER);
      lines.forEach((s, li) => text(page, s, X + lw + 1.8, y + h / 2 - ((lines.length - 1) * 4) / 2 + li * 4 + 1.05, 9));
      y += h;
    });
    y += 4;
  };

  const drawChart = (x: number, top: number, size: number, ch: PdfChart) => {
    const u = size / 400; // chart unit → mm
    const G = KUNDALI_GRID;
    const line = (a: number, b: number, c: number, d: number) => page.drawLine({ start: { x: px(x + a * u), y: py(top + b * u) }, end: { x: px(x + c * u), y: py(top + d * u) }, thickness: G.innerWidth, color: col(G.lineColor) });
    rect(page, x, top, size, size, G.fillColor);
    line(0, 0, 400, 400); line(400, 0, 0, 400); line(200, 0, 0, 200); line(0, 200, 200, 400); line(200, 400, 400, 200); line(400, 200, 200, 0);
    rect(page, x, top, size, size, undefined, G.lineColor, G.outerWidth);
    const base = 10 * Math.min(1.1, size / 72);
    for (let h = 1; h <= 12; h++) {
      const [nx, ny] = HOUSE_NUMBER_POS[h - 1];
      const num = String(((ch.ascSign + h - 1) % 12) + 1);
      text(page, num, x + nx * u - t.mm(num, 7.5, BOLD) / 2, top + ny * u + 0.9, 7.5, { r: 0.45, g: 0.45, b: 0.45 });
      const ps = ch.planets.filter((p) => p.house === h).map((p) => {
        const en = toEnglish(p.name), s = `${ABBR_EN[en] ?? p.abbr} ${p.degree}°`;
        return { s, retro: !!p.retro, color: planetColor(en), w: t.mm(s, base, BOLD) + (p.retro ? t.mm("R", base * 0.58, BOLD) + 0.3 : 0) };
      });
      if (!ps.length) continue;
      const lay = layoutHouse(h, ps.length, Math.max(...ps.map((p) => p.w)) / u, (base * 0.41) / u);
      const fs = base * lay.scale;
      ps.forEach((p, i) => {
        const [cx, cy] = lay.pos[i];
        const left = x + cx * u - (p.w * lay.scale) / 2, yy = top + cy * u + fs * 0.115;
        text(page, p.s, left, yy, fs, p.color);
        if (p.retro) text(page, "R", left + t.mm(p.s, fs, BOLD) + 0.3 * lay.scale, yy - fs * 0.13, fs * 0.58, p.color);
      });
    }
  };
  const chartPages = () => {
    const charts = data.charts?.length ? data.charts : data.planets.length ? [{ title: "D1 Birth Chart", ascSign: data.ascRashi ?? 0, planets: data.planets }] : [];
    if (!charts.length) return;
    // 2 × 2 on every page, all charts the same size
    const size = 74, titleH = 5.5, gapY = 5;
    charts.forEach((ch, i) => {
      const slot = i % 4;
      if (slot === 0) nextPage();
      const x = X + (slot % 2) * (CW - size), top = TOP + Math.floor(slot / 2) * (size + titleH + gapY);
      const ts = t.fitSize(ch.title, size, 10.5, 7, BOLD);
      text(page, ch.title, x + size / 2 - t.mm(ch.title, ts, BOLD) / 2, top + 3.4, ts, MAROON);
      drawChart(x, top + titleH, size, ch);
    });
    y = BOTTOM;
  };

  const vimshottari = () => {
    if (!data.dashaTable?.length) return;
    banner(L("heading_vimshottari", "Vimshottari Dasha"));
    table(["Mahadasha", "From", "To", "Years"], [28, 25, 25, 22],
      data.dashaTable.map((r) => ({ v: [toEnglish(r.lord), r.from, r.to, `${r.years}${r.current ? " (current)" : ""}`], fill: r.current ? CURRENT : undefined, colors: r.current ? [MAROON, MAROON, MAROON, MAROON] : undefined })), { rowH: 5.6, size: 8.5 });
  };

  const remedies = () => {
    const rows = data.remedyRows.filter((r) => r.remedyLines.length || r.notes);
    if (!rows.length) return;
    const size = REMEDY_BLOCK.bodyFontSize * k, lh = REMEDY_BLOCK.lineHeightMm * k, headH = 6.6 * k, ind = REMEDY_BLOCK.indentMm / remedyCols, bullet = 3.4 * k;
    const gutter = 6, colW = (CW - gutter * (remedyCols - 1)) / remedyCols;
    const prepared = rows.map((r) => ({
      name: toEnglish(r.planet) === "Miscellaneous" ? "Special Remedies" : toEnglish(r.planet),
      lines: r.remedyLines.map((l) => t.wrap(toEnglish(l), colW - ind - bullet, size, BOLD)),
      notes: r.notes ? layoutRich(boldMeasure, r.notes, "Note: ", colW - ind, size) : [],
    }));
    const height = (r: (typeof prepared)[number]) => headH + (r.lines.flat().length + r.notes.length) * lh;
    banner(L("heading_remedies", "Planetary Remedies"), Math.min(60, height(prepared[0])));
    for (let i = 0; i < prepared.length; i += remedyCols) {
      const row = prepared.slice(i, i + remedyCols);
      need(Math.min(60, Math.max(...row.map(height))));
      const top = y;
      let end = y;
      row.forEach((r, c) => {
        const bx = X + c * (colW + gutter);
        // side by side: both blocks start at the same height and stay on this sheet
        const room = () => { if (remedyCols === 1) need(lh); };
        y = top;
        text(page, r.name, bx, y + 3.9 * k, REMEDY_BLOCK.headingFontSize * k, planetColor(r.name));
        y += headH;
        r.lines.forEach((ls) => ls.forEach((s, li) => {
          room();
          if (li === 0) page.drawCircle({ x: px(bx + ind + 0.9 * k), y: py(y + 2.4 * k), size: 1.7 * k, color: col(DEFAULT_TEXT_COLOR) });
          text(page, s, bx + ind + bullet, y + 3.6 * k, size);
          y += lh;
        }));
        r.notes.forEach((l) => { room(); richLine(l, bx + ind, y + 3.6 * k, size, BOLD); y += lh; });
        end = remedyCols === 1 ? y : Math.max(end, y);
      });
      y = end + 3 * k;
    }
    y += 2 * k;
  };

  /** Gemstones with Rudraksha in its own column. */
  const gemstones = () => {
    const s = data.selectedGemstone;
    const rows: PdfGemRow[] = [
      ...(s ? [{ planet: "", stone: s.gemstoneName, weight: `${s.selectedWeight}${s.quality ? ` (${s.quality})` : ""}`, metal: "", finger: "", day: "", rudraksha: "", price: s.selectedPrice ? `₹${s.selectedPrice}` : "" }] : []),
      ...data.gemRows,
    ];
    if (!rows.length) return;
    const price = rows.some((r) => r.price), onlyRud = rows.every((r) => !r.stone);
    banner(onlyRud ? "Rudraksha" : L("heading_gemstones", rows.some((r) => r.rudraksha) ? "Gemstone & Rudraksha" : "Gemstone"), 18);
    const cols: [string, number, (r: PdfGemRow) => string][] = onlyRud
      ? [["Planet", 24, (r) => toEnglish(r.planet)], ["Rudraksha", 76, (r) => toEnglish(r.rudraksha || "—")]]
      : [
        ["Planet", 13, (r) => toEnglish(r.planet)], ["Gemstone", 21, (r) => toEnglish(r.stone || "—")], ["Weight", 12, (r) => (r.stone ? toEnglish(r.weight) : "—")],
        ["Metal", 15, (r) => (r.stone ? r.metal.replace(/\s*\/\s*/g, " / ") : "—")], ["Finger", 13, (r) => (r.stone ? r.finger.replace(/\s*finger$/i, "") : "—")],
        ["Day", 14, (r) => (r.stone ? r.day : "—")], ["Rudraksha", 21, (r) => toEnglish(r.rudraksha || "—")],
        ...(price ? [["Price", 14, (r: PdfGemRow) => r.price || "—"] as [string, number, (r: PdfGemRow) => string]] : []),
      ];
    table(cols.map((c) => c[0]), cols.map((c) => c[1]), rows.map((r) => ({ v: cols.map((c) => c[2](r)), colors: [planetColor(toEnglish(r.planet))] })), { rowH: 6.2, size: 8.8, wrap: true });
  };

  const anushthan = (sec: PdfSection) => {
    const rows = (data.anushthanRows ?? []).slice(0, ANUSHTHAN_PRINT_LIMIT);
    if (!rows.length) return;
    banner(toEnglish(sec.title || "Anushthan"), 14);
    const own = (v: string | undefined, hi: string, en: string) => (v && v.trim() && v.trim() !== hi ? v : en);
    table([own(sec.col1, "अनुष्ठान", "Anushthan"), own(sec.col2, "उद्देश्य", "Purpose"), own(sec.col3, "दक्षिणा", "Dakshina")], [36, 40, 24],
      rows.map((r) => ({ v: [toEnglish(r.title), toEnglish(r.purpose), r.dakshina] })), { rowH: 6.2, size: 9, wrap: true });
  };

  const notes = () => {
    if (!data.notes) return;
    const size = 10 * k, lh = 4.6 * k, gap = 3.1 * k, numW = 5;
    const paras = layoutNotes(t, data.notes, CW, numW, size).filter((p) => p.lines.some((l) => l.length));
    if (!paras.length) return;
    const total = 6.5 * k + paras.reduce((a, p) => a + p.lines.length * lh + gap, 0);
    if (y + total > BOTTOM && (full ? total <= BOTTOM - TOP : false)) need(total); // keep the whole list together
    need(6.5 * k + paras[0].lines.length * lh);
    text(page, "Notes:", X, y + 3.6 * k, 10.5 * k, MAROON);
    y += 6.5 * k;
    paras.forEach((p) => {
      need(Math.min(p.lines.length * lh, 40));
      if (p.num) text(page, p.num, X, y + 3.5 * k, size);
      p.lines.forEach((l) => { need(lh); richLine(l, X + (p.num ? numW : 0), y + 3.5 * k, size, {}); y += lh; });
      y += gap;
    });
  };

  const drawSections = () => {
    const order: PdfSection[] = data.sections?.length ? data.sections : [
      { id: "anushthan", title: "Anushthan", enabled: true }, { id: "remedies", title: "", enabled: true }, { id: "gemstones", title: "", enabled: true },
    ];
    for (const sec of order) {
      if (sec.enabled === false) continue;
      if (sec.id === "remedies") remedies();
      else if (sec.id === "gemstones") gemstones();
      else if (sec.id === "anushthan") anushthan(sec);
    }
    notes();
  };

  /* ---------------- pages ---------------- */
  if (full) {
    if (ABOUT_PAGE.inPrescription) await cover(doc, newSheet("cover"), t, data.patientName);
    nextPage();
    clientTable();
    planetTable();
    dashaSummary();
    chartPages();
    strip = "zodiac";
    if (data.dashaTable?.length || data.remedyRows.length || data.gemRows.length || data.selectedGemstone || data.anushthanRows?.length || data.notes) {
      nextPage();
      vimshottari();
      drawSections();
    }
  } else {
    strip = "zodiac";
    nextPage();
    clientTable();
    drawSections();
  }

  // ---- astrologer signature: right-aligned after the content (skipped when the file is absent) ----
  try {
    const sigBytes = await loadAsset(SIGNATURE.path, { optional: true, noStore: true });
    if (sigBytes) {
      const sig = await doc.embedPng(sigBytes);
      const w = SIGNATURE.widthMm * (full ? 1 : k), h = (sig.height / sig.width) * w;
      need(h + 2);
      page.drawImage(sig, { x: px(SIGNATURE.rightMm - w), y: py(y + 2 + h), width: mm(w), height: mm(h) });
    }
  } catch { /* bad signature file — leave it out */ }

  // ---- disclaimer and good wishes: at the foot of the last page ----
  {
    const s = full ? 1 : Math.max(k, 0.8), size = 8.5 * s, lh = 3.7 * s, wine: Rgb = { r: 0.431, g: 0.059, b: 0.11 };
    const lines = t.wrap(`${CLOSING.disclaimerLabel} ${CLOSING.disclaimer}`, CW - 6, size);
    const h = 3 + lines.length * lh + 15 * s;
    need(h);
    let yy = Math.max(y, BOTTOM - h);
    const centred = (str: string, dy: number, fs: number, c: Rgb, st: Style) => text(page, str, X + CW / 2 - t.mm(str, fs, st) / 2, yy + dy, fs, c, st);
    page.drawLine({ start: { x: px(X), y: py(yy) }, end: { x: px(X + CW), y: py(yy) }, thickness: 0.7, color: col(BANNER.lineColor) });
    yy += 3;
    lines.forEach((l, i) => {
      const label = i === 0 && l.startsWith(CLOSING.disclaimerLabel) ? CLOSING.disclaimerLabel : "", rest = l.slice(label.length), lw = t.mm(label, size, BOLD);
      const x0 = X + CW / 2 - (lw + t.mm(rest, size)) / 2;
      text(page, label, x0, yy + 2.4 * s, size, wine, BOLD);
      text(page, rest, x0 + lw, yy + 2.4 * s, size, DEFAULT_TEXT_COLOR, {});
      yy += lh;
    });
    centred(CLOSING.wish, 4.6 * s, 11.5 * s, wine, { serif: true });
    centred(CLOSING.name, 9.8 * s, 12.5 * s, wine, { serif: true });
    centred(CLOSING.title, 13.4 * s, 8 * s, DEFAULT_TEXT_COLOR, BOLD);
  }

  return { doc, pages: doc.getPageCount() };
}

/** Cover: "Prepared for", photo and the text about the astrologer (config.ts → ABOUT_PAGE / REPORT_COVER). */
async function cover(doc: PDFDocument, page: PDFPage, t: ReportText, name: string) {
  const C = REPORT_COVER, cx = PAGE.widthMm / 2, yPt = (v: number) => mm(PAGE.heightMm - v);
  const gold: Rgb = { r: 0.663, g: 0.455, b: 0.11 }, wine: Rgb = { r: 0.431, g: 0.059, b: 0.11 }, ink: Rgb = { r: 0.137, g: 0.094, b: 0.082 };
  const serif: Style = { serif: true };
  const centred = (s: string, y: number, size: number, c: Rgb) => {
    const fs = t.fitSize(s, 180, size, 10, serif);
    t.draw(page, s, mm(cx - t.mm(s, fs, serif) / 2), yPt(y), fs, c, serif);
  };
  if (name) { centred(ABOUT_PAGE.preparedForLabel, C.labelY, 13, gold); centred(name, C.nameY, 24, wine); }
  const { x, y, w, h, r } = C.box;
  const W = mm(w), H = mm(h), R = mm(r);
  page.drawSvgPath(`M ${R} 0 H ${W - R} Q ${W} 0 ${W} ${R} V ${H - R} Q ${W} ${H} ${W - R} ${H} H ${R} Q 0 ${H} 0 ${H - R} V ${R} Q 0 0 ${R} 0 Z`, { x: mm(x), y: yPt(y), borderColor: rgb(0.74, 0.55, 0.2), borderWidth: 1 });
  const photo = await loadAsset(ABOUT_PAGE.photoPath, { optional: true });
  if (photo) {
    try {
      const img = await doc.embedJpg(photo);
      const ph = (img.height / img.width) * C.photo.w;
      page.drawImage(img, { x: mm(C.photo.x), y: yPt(C.photo.y + ph), width: mm(C.photo.w), height: mm(ph) });
      page.drawRectangle({ x: mm(C.photo.x), y: yPt(C.photo.y + ph), width: mm(C.photo.w), height: mm(ph), borderColor: rgb(0.74, 0.55, 0.2), borderWidth: 1 });
    } catch { /* bad photo file — leave it out */ }
  }
  centred(C.heading, C.headingY, 21, wine);

  // justified paragraphs with **bold** runs
  let yy = C.firstLineY;
  const size = C.fontSize, maxW = C.textW, space = t.mm(" ", size);
  for (const para of ABOUT_PAGE.paragraphs) {
    type Bit = { s: string; b: boolean };
    const words: Bit[][] = [[]]; // a word can hold several bits: bold text + a regular comma
    para.split(/(\*\*[^*]+\*\*)/).forEach((seg) => {
      const b = /^\*\*.+\*\*$/.test(seg);
      (b ? seg.slice(2, -2) : seg).split(/(\s+)/).forEach((s) => { if (!s) return; if (/^\s+$/.test(s)) words.push([]); else words[words.length - 1].push({ s, b }); });
    });
    const list = words.filter((q) => q.length).map((bits) => ({ bits, w: bits.reduce((a, q) => a + t.mm(q.s, size, { bold: q.b }), 0) }));
    const flush = (line: typeof list, last: boolean) => {
      const used = line.reduce((a, q) => a + q.w, 0);
      const gap = last || line.length < 2 ? space : (maxW - used) / (line.length - 1);
      let xx = C.textX;
      line.forEach((q) => { q.bits.forEach((bit) => { t.draw(page, bit.s, mm(xx), yPt(yy), size, ink, { bold: bit.b }); xx += t.mm(bit.s, size, { bold: bit.b }); }); xx += gap; });
    };
    let line: typeof list = [], lw = 0;
    for (const q of list) {
      if (line.length && lw + space + q.w > maxW) { flush(line, false); yy += C.lineMm; line = []; lw = 0; }
      lw += (line.length ? space : 0) + q.w; line.push(q);
    }
    flush(line, true);
    yy += C.paraMm;
  }
}

/** Trigger a browser download of a generated PDF blob. */
export function downloadPdf(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Open a generated PDF blob in a new tab. */
export function openPdfInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
}
