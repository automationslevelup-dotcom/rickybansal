import type { Measure } from "./pdfUtil";

/**
 * Rich notes (bold / italic / underline / colour / line breaks).
 *
 * Stored as a tiny, SANITISED html string (only <b> <i> <u> <br> and
 * <span style="color:#rrggbb">). Old records saved as plain text still work:
 * anything without those tags is treated as plain text with line breaks.
 */

export type RichRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; color?: string };
export type RichPara = RichRun[]; // one paragraph = one line break boundary

const TAG_RE = /<(b|i|u|span|br|div|p|strong|em|font)[\s>/]/i;
export const isRich = (s: string) => TAG_RE.test(s || "");

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function normColor(c: string | null | undefined): string | undefined {
  if (!c) return undefined;
  c = c.trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]{6})$/);
  if (m) return "#" + m[1];
  m = c.match(/^#([0-9a-f]{3})$/);
  if (m) return "#" + m[1].split("").map((x) => x + x).join("");
  m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return "#" + [m[1], m[2], m[3]].map((n) => Math.min(255, +n).toString(16).padStart(2, "0")).join("");
  return undefined;
}

/** html (or legacy plain text) → paragraphs of styled runs. Browser-only (uses DOMParser). */
export function parseRich(src: string): RichPara[] {
  const paras: RichPara[] = [[]];
  const cur = () => paras[paras.length - 1];
  const newLine = () => { paras.push([]); };
  if (!src) return [[]];
  if (!isRich(src)) {
    src.replace(/\r/g, "").split("\n").forEach((ln, i) => { if (i) newLine(); if (ln) cur().push({ text: ln }); });
    return paras;
  }
  const doc = new DOMParser().parseFromString(`<body>${src}</body>`, "text/html");
  type St = { bold?: boolean; italic?: boolean; underline?: boolean; color?: string };
  const walk = (node: Node, st: St) => {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        // Chrome stores Enter as a literal "\n" inside the text when the box is pre-wrap → keep it as a line break
        const t = (n.textContent || "").replace(/\u00a0/g, " ").replace(/\r/g, "");
        t.split("\n").forEach((seg, i) => {
          if (i > 0) newLine();
          if (seg) cur().push({ text: seg, ...st });
        });
        return;
      }
      if (n.nodeType !== 1) return;
      const el = n as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") { newLine(); return; }
      const next: St = { ...st };
      if (tag === "b" || tag === "strong") next.bold = true;
      if (tag === "i" || tag === "em") next.italic = true;
      if (tag === "u") next.underline = true;
      if (tag === "font") next.color = normColor(el.getAttribute("color")) ?? next.color;
      const stl = el.style;
      if (stl) {
        const fw = stl.fontWeight; if (fw === "bold" || +fw >= 600) next.bold = true;
        else if (fw === "normal" || (fw && +fw < 600)) next.bold = false;
        // browsers write `font-style: normal` inside an <i> when part of an italic text is switched back
        if (/^(italic|oblique)/.test(stl.fontStyle)) next.italic = true;
        else if (stl.fontStyle === "normal") next.italic = false;
        if ((stl.textDecoration || "").includes("underline") || (stl.textDecorationLine || "").includes("underline")) next.underline = true;
        next.color = normColor(stl.color) ?? next.color;
      }
      const block = tag === "div" || tag === "p";
      if (block && cur().length) newLine();
      walk(el, next);
      if (block && cur().length) newLine();
    });
  };
  walk(doc.body, {});
  while (paras.length > 1 && paras[paras.length - 1].length === 0) paras.pop();
  return paras;
}

/** paragraphs → clean sanitised html (what we store) */
export function toHtml(paras: RichPara[]): string {
  return paras.map((p) => p.map((r) => {
    let h = esc(r.text);
    if (r.color) h = `<span style="color:${r.color}">${h}</span>`;
    if (r.underline) h = `<u>${h}</u>`;
    if (r.italic) h = `<i>${h}</i>`;
    if (r.bold) h = `<b>${h}</b>`;
    return h;
  }).join("")).join("<br>");
}

/** Clean whatever the editor produced into the stored format ("" when empty). */
export function sanitizeRich(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const paras = parseRich(html);
  if (!paras.some((p) => p.some((r) => r.text.trim()))) return "";
  return toHtml(paras);
}

/** plain text with line breaks (WhatsApp text, summaries). Works on the server too. */
export function richToPlain(src: string): string {
  if (!src) return "";
  if (!isRich(src)) return src;
  return src
    .replace(/<\s*(br|\/div|\/p)\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\n+$/g, "");
}

/** html safe to show with dangerouslySetInnerHTML (only our own tags survive sanitising). */
export function richToSafeHtml(src: string): string {
  if (!src) return "";
  if (!isRich(src)) return esc(src).replace(/\n/g, "<br>");
  return sanitizeRich(src);
}

/* ---------------- PDF layout ---------------- */

export type RichWord = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; color?: string; glue?: boolean };
export type RichLine = RichWord[];

/**
 * Word-wrap rich paragraphs. Every explicit line break the astrologer typed is kept
 * (so "1. … ↵ 2. …" prints on separate lines). `prefix` is added in front of the first line.
 */
export function layoutRich(m: Measure, src: string, prefix: string, maxWmm: number, size: number): RichLine[] {
  const paras = parseRich(src);
  if (prefix) paras[0] = [{ text: prefix }, ...paras[0]];
  const maxPt = maxWmm * 2.834645669;
  return paras.flatMap((para) => layoutPara(m, para, maxPt, size));
}

/** Notes with "1." "2." … lines: the number stands alone and wrapped lines align under the text. */
export function layoutNotes(m: Measure, src: string, maxWmm: number, numWmm: number, size: number): { num: string; lines: RichLine[] }[] {
  return parseRich(src).map((para) => {
    const lead = para.map((r) => r.text).join("").match(/^\s*(\d{1,2}[.)])\s*/);
    let runs = para;
    if (lead) {
      let cut = lead[0].length;
      runs = para.flatMap((r) => { const n = Math.min(cut, r.text.length); cut -= n; return n < r.text.length ? [{ ...r, text: r.text.slice(n) }] : []; });
    }
    return { num: lead ? lead[1].replace(")", ".") : "", lines: layoutPara(m, runs, (maxWmm - (lead ? numWmm : 0)) * 2.834645669, size) };
  });
}

function layoutPara(m: Measure, para: RichPara, maxPt: number, size: number): RichLine[] {
  const space = m.pt(" ", size);
  const out: RichLine[] = [];
  {
    let line: RichLine = [], lineW = 0;
    const flush = () => { out.push(line); line = []; lineW = 0; };
    // split runs into words; a word touching the previous run (no whitespace between) is "glued"
    let glueNext = false;
    for (const run of para) {
      const parts = run.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { glueNext = false; continue; }
        const ww = m.pt(part, size, run);
        const glue = glueNext && line.length > 0;
        const add = glue ? ww : (line.length ? space + ww : ww);
        if (line.length && lineW + add > maxPt && !glue) { flush(); }
        const g = glue && line.length > 0;
        lineW += g ? ww : (line.length ? space + ww : ww);
        line.push({ text: part, bold: run.bold, italic: run.italic, underline: run.underline, color: run.color, glue: g });
        glueNext = true;
      }
      // whitespace at the very start of the next run decides glue; text-end keeps glueNext true
    }
    flush();
  }
  return out;
}
