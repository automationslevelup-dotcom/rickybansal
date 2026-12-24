"use client";

import "regenerator-runtime/runtime";
import { rgb, degrees, pushGraphicsState, popGraphicsState, setTextRenderingMode, TextRenderingMode, setLineWidth, setStrokingRgbColor, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";
import { MM_TO_PT, REPORT_FONTS } from "./config";
import { FONT_URL, loadAsset, type Rgb, type TextStyle } from "./pdfUtil";

/**
 * Text for the English report: Carlito with real bold / italic / bold-italic fonts. Anything Carlito
 * cannot write (Hindi remedies, Hindi names) automatically uses Noto Devanagari, in the same line.
 * Fonts that are not needed for a report are neither downloaded nor embedded.
 */
export type Style = TextStyle & { serif?: boolean };
type Face = { font: PDFFont; has: (cp: number) => boolean };
type Piece = { text: string; face: Face; slant: boolean; thick: boolean };

export type ReportText = {
  pt: (t: string, size: number, st?: Style) => number;
  mm: (t: string, size: number, st?: Style) => number;
  wrap: (t: string, maxWmm: number, size: number, st?: Style) => string[];
  fitSize: (t: string, maxWmm: number, maxSize: number, minSize: number, st?: Style) => number;
  draw: (page: PDFPage, text: string, xPt: number, yPt: number, size: number, color: Rgb, st?: Style) => void;
};

const isHindi = (cp: number) => (cp >= 0x900 && cp <= 0x97f) || cp === 0x200c || cp === 0x200d;

export async function loadReportText(doc: PDFDocument, sample: { hasItalic: boolean }): Promise<ReportText> {
  const embed = async (url: string, required: boolean): Promise<Face | null> => {
    const bytes = await loadAsset(url);
    if (!bytes) { if (required) throw new Error(`Font could not be loaded (${url}). Check the internet connection.`); return null; }
    // ligatures off: keeps the text in the PDF searchable and copyable
    const font = await doc.embedFont(bytes, { subset: true, features: url === FONT_URL ? undefined : { liga: false } });
    const set = new Set(font.getCharacterSet());
    return { font, has: (cp) => set.has(cp) };
  };
  const [reg, bold, serif, deva, ital, boldItal] = await Promise.all([
    embed(REPORT_FONTS.regular, true), embed(REPORT_FONTS.bold, true), embed(REPORT_FONTS.serif, true), embed(FONT_URL, true),
    sample.hasItalic ? embed(REPORT_FONTS.italic, false) : null, sample.hasItalic ? embed(REPORT_FONTS.boldItalic, false) : null,
  ]);

  const cut = (text: string, st: Style): Piece[] => {
    const want = st.serif ? serif! : st.italic ? (st.bold ? boldItal : ital) ?? (st.bold ? bold! : reg!) : st.bold ? bold! : reg!;
    const missingItalic = !!st.italic && want !== ital && want !== boldItal;
    const out: Piece[] = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      const last = out[out.length - 1];
      // a space stays with the script around it
      const face = cp === 32 && last ? last.face : isHindi(cp) || !want.has(cp) ? (deva!.has(cp) ? deva! : want) : want;
      if (last && last.face === face) last.text += ch;
      else out.push({ text: ch, face, slant: !!st.italic && (face === deva || missingItalic), thick: !!st.bold && face === deva });
    }
    return out;
  };
  const cache = new Map<string, { pieces: Piece[]; w: number[]; total: number }>();
  const shape = (text: string, st: Style = {}) => {
    const key = `${st.serif ? "s" : ""}${st.bold ? "b" : ""}${st.italic ? "i" : ""}|${text}`;
    let v = cache.get(key);
    if (!v) {
      const pieces = cut(text, st);
      const w = pieces.map((p) => p.face.font.widthOfTextAtSize(p.text, 100));
      v = { pieces, w, total: w.reduce((a, b) => a + b, 0) };
      cache.set(key, v);
    }
    return v;
  };

  const pt = (t: string, size: number, st?: Style) => (shape(t, st).total * size) / 100;
  const mm = (t: string, size: number, st?: Style) => pt(t, size, st) / MM_TO_PT;
  const wrap = (text: string, maxWmm: number, size: number, st?: Style) => {
    const maxPt = maxWmm * MM_TO_PT, space = pt(" ", size, st), lines: string[] = [];
    let line = "", w = 0;
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const ww = pt(word, size, st);
      if (line && w + space + ww > maxPt) { lines.push(line); line = word; w = ww; }
      else { w = line ? w + space + ww : ww; line = line ? `${line} ${word}` : word; }
    }
    if (line) lines.push(line);
    return lines;
  };
  const fitSize = (text: string, maxWmm: number, maxSize: number, minSize: number, st?: Style) => {
    const w100 = shape(text, st).total;
    return w100 ? Math.max(minSize, Math.min(maxSize, Math.floor(((maxWmm * MM_TO_PT) / w100) * 400) / 4)) : maxSize;
  };
  const draw: ReportText["draw"] = (page, text, xPt, yPt, size, color, st) => {
    if (!text) return;
    const { pieces, w } = shape(text, st);
    let x = xPt;
    pieces.forEach((p, i) => {
      if (p.text.trim()) {
        const opts = { x, y: yPt, size, font: p.face.font, color: rgb(color.r, color.g, color.b), ...(p.slant ? { ySkew: degrees(12) } : {}) };
        if (p.thick) {
          page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.FillAndOutline), setLineWidth(size * 0.035), setStrokingRgbColor(color.r, color.g, color.b));
          page.drawText(p.text, opts);
          page.pushOperators(popGraphicsState());
        } else page.drawText(p.text, opts);
      }
      x += (w[i] * size) / 100;
    });
  };
  return { pt, mm, wrap, fitSize, draw };
}
