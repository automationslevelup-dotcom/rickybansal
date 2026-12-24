"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cityByName, fmtCoords, searchPlaces, type Place } from "@/lib/place";
import { fmtOffset, offsetAtInstant, offsetForLocal } from "@/lib/timezone";

/**
 * Worldwide place box: type a city, town, village or "lat, lon" and choose from the list.
 * `place` is null until an exact location is known, so a chart can never be made for the wrong town.
 */
export function PlaceSearch({
  value, place, onChange, className, id, ariaLabel = "Birth place", placeholder = "City, town or village — anywhere in the world",
  date, dark = false, showInfo = true, required,
}: {
  value: string; place: Place | null; onChange: (text: string, place: Place | null) => void;
  className: string; id?: string; ariaLabel?: string; placeholder?: string;
  /** birth date/time: the shown UTC offset is the one in force then (summer time included) */
  date?: { dob: string; tob: string }; dark?: boolean; showInfo?: boolean; required?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Place[]>([]);
  const [active, setActive] = useState(0);
  const [state, setState] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 2) { setItems([]); setState("idle"); return; }
    const ctl = new AbortController();
    setState("loading");
    const t = setTimeout(() => {
      searchPlaces(q, ctl.signal)
        .then((l) => { setItems(l); setActive(0); setState(l.length ? "idle" : "empty"); })
        .catch(() => {
          if (ctl.signal.aborted) return;
          const c = cityByName(q); // offline: the built-in list still works
          setItems(c ? [c] : []); setActive(0); setState(c ? "idle" : "error");
        });
    }, 300);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [value]);

  const pick = (p: Place) => { typed.current = false; setOpen(false); setItems([]); onChange(p.label, p); };

  let offset = "";
  if (place) {
    try {
      const [y, m, d] = (date?.dob || "").split("-").map(Number);
      const [hh, mm] = (date?.tob || "12:00").split(":").map(Number);
      offset = fmtOffset(y && m && d ? offsetForLocal(place.tz, y, m, d, hh || 0, mm || 0) : offsetAtInstant(place.tz, new Date()));
    } catch { offset = ""; }
  }
  const showList = open && value.trim().length >= 2 && (items.length > 0 || state !== "idle");

  return (
    <div className="relative">
      <input
        id={id} type="text" role="combobox" aria-label={ariaLabel} aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={showList && items[active] ? `${listId}-${active}` : undefined}
        autoComplete="off" spellCheck={false} required={required} placeholder={placeholder} className={className} value={value}
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value, null); }}
        onFocus={(e) => { if (place) e.target.select(); if (typed.current) setOpen(true); }}
        onBlur={() => {
          setOpen(false);
          if (!place) { const c = cityByName(value); if (c) { typed.current = false; onChange(c.label, c); } }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setOpen(false); return; }
          if (!showList || !items.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + items.length) % items.length); }
          else if (e.key === "Enter") { e.preventDefault(); pick(items[active]); }
        }}
      />
      {showList && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border border-[#c8902c]/40 bg-white py-1 text-left text-[#3b1d12] shadow-xl">
          {items.map((p, i) => (
            <li
              key={`${p.label}-${p.lat}-${p.lon}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 ${i === active ? "bg-[#fdf3d6]" : ""}`}
            >
              <span className="block text-sm font-semibold">{p.label}</span>
              <span className="block text-xs text-[#6b5446]">{fmtCoords(p)} · {p.tz}</span>
            </li>
          ))}
          {!items.length && (
            <li className="px-3 py-2 text-sm text-[#6b5446]">
              {state === "loading" ? "Searching…" : state === "error" ? "Search is not reachable. Check the internet, or type latitude, longitude." : "No place found. Try another spelling, or type latitude, longitude (30.81, 75.17)."}
            </li>
          )}
        </ul>
      )}
      {showInfo && place && <p className={`mt-1 text-[11px] leading-snug ${dark ? "text-white/80" : "text-ink/60"}`}>{fmtCoords(place)} · {offset}</p>}
      {showInfo && !place && value.trim().length >= 2 && !open && <p className={`mt-1 text-[11px] font-semibold ${dark ? "text-[#ffd98a]" : "text-amber-800"}`}>Choose the place from the list</p>}
    </div>
  );
}
