"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CITIES } from "@/lib/calculators";
import { PLANETS, MISC_REMEDY_CATEGORY, DEFAULT_PAD_SECTIONS, DEFAULT_PAD_LABELS, resolveLabel, type PadSection, type PadLabel, type Anushthan, type GemGrade, type CaratOption } from "@/lib/cms";
import { generatePrescriptionPdf, preloadPdfAssets, downloadPdf, type PrescriptionPdfData } from "@/lib/prescriptionPad/generatePdf";
import { toHindi } from "@/lib/prescriptionPad/hindi";
import { computeFullDasha, RASHIS, type MahaDasha } from "@/lib/vedic";
import { KundaliMilan } from "./KundaliMilan";
import { BirthChildKundali } from "./BirthChildKundali";
import { VargaCharts, PDF_ALWAYS } from "./VargaCharts";
import type { VargaCode } from "@/lib/varga";
import { buildVargaChart } from "@/lib/vargaChart";

/* ---------------- types ---------------- */
type Rem = { id: string; planet: string; title: string; enabled?: boolean };
type MiscRem = { id: string; title: string; enabled?: boolean };
type CountOpt = { id: string; title: string };
type GemRate = { id: string; label: string; price: number };
type Gem = { planet: string; stone: string; weight: string; metal: string; finger: string; day: string; rudraksha: string; carat?: string; grade?: string; rateA?: number; rateB?: number; rateC?: number; rates?: GemRate[]; rateLabel?: string; price?: number };
type AnuRow = { title: string; purpose: string; dakshina: string };
type Row = { planet: string; remedies: string[]; notes: string; remedyCounts?: Record<string, string> };
type KPlanet = { name: string; color?: string; retro?: boolean; abbr: string; lon: number; rashi: number; house: number; sign: string; nakshatra: string; nakshatra_lord?: string };
type Dasha = { mahadasha: string; antardasha: string };
type Consultation = {
  id: string; patientName: string; mobile: string; gender: string; dob: string; tob: string; place: string;
  astrologer: string; mahadasha: string; antardasha: string; pratyantar: string; dosha: string; yog: string;
  kundali: unknown; rows: Row[]; gemstones: Gem[]; anushthan?: AnuRow[]; notes: string; createdAt: string;
};

const emptyRow = (): Row => ({ planet: "", remedies: [], notes: "" });
const blankGem = (planet = ""): Gem => ({ planet, stone: "", weight: "", metal: "", finger: "", day: "", rudraksha: "", carat: "", grade: "" });

/** sidereal longitude -> "12°34'" */
function fmtDeg(lon: number): string {
  const d = ((lon % 30) + 30) % 30;
  const deg = Math.floor(d);
  const min = Math.floor((d - deg) * 60);
  return `${deg}°${String(min).padStart(2, "0")}'`;
}
/** YYYY-MM-DD -> DD/MM/YYYY */
const fmtDMY = (ymd: string) => {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-");
  return d && m && y ? `${d}/${m}/${y}` : ymd;
};
/** Local (not UTC) YYYY-MM-DD — toISOString() would show yesterday before 5:30 AM IST. */
function ymdLocal(d: Date): string { const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
/** As the user types digits, auto-insert "/" -> "DD/MM/YYYY" (max 8 digits). */
function maskDMY(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += "/" + digits.slice(2, 4);
  if (digits.length > 4) out += "/" + digits.slice(4, 8);
  return out;
}
/** "DD/MM/YYYY" -> "YYYY-MM-DD", or "" if incomplete/not a real calendar date. */
function parseDMY(str: string): string {
  const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return "";
  const [, d, mo, y] = m;
  const day = Number(d), month = Number(mo), year = Number(y);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return "";
  return `${y}-${mo}-${d}`;
}

/* ---------------- letterhead + footer (page banners + print) ----------------
   Every line is admin-editable via the padLabels collection (resolver `L`). */
type LabelFn = (key: string, fallback: string) => string;

/* The letterhead artwork is 1055×1491. Header = its top 314px (logo, name, phone / e-mail / social strip),
   footer = its bottom 236px (services strip + tagline).
   Both are cropped with exact aspect ratios, so the complete header and the complete
   footer + services + QR are always visible, on phones and desktops alike. */
function Letterhead({ L }: { L: LabelFn }) {
  void L;
  return (
    <div className="w-full max-w-none overflow-hidden bg-white" style={{ height: "17.85vw" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/prescription/header-vda.jpg" alt="Vedic Divine Astro header" className="block h-full w-full object-fill" />
    </div>
  );
}
function Footer({ L }: { L: LabelFn }) {
  void L;
  return (
    <div className="w-full max-w-none overflow-hidden bg-white" style={{ aspectRatio: "1055 / 236" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/prescription/letterhead-vda.jpg" alt="Letterhead footer" className="block h-full w-full object-cover object-bottom" />
    </div>
  );
}

/* ---------------- main ---------------- */
