"use client";

import { useEffect, useRef } from "react";
import { sanitizeRich, richToSafeHtml } from "@/lib/prescriptionPad/richText";

const COLORS = ["#222222", "#b91c1c", "#1d4ed8", "#15803d", "#c2410c", "#7e22ce"];

/**
 * Small rich-text box: Bold / Italic / Underline / text colour. Enter = new line.
 * Value is a sanitised html string (see lib/prescriptionPad/richText.ts).
 */
export function RichNoteEditor({
  value, onChange, onBlur, placeholder = "Write a note…", minRows = 2, id,
}: { value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string; minRows?: number; id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");

  // push external changes (load saved record / reset) into the box, never while typing
  useEffect(() => {
    if (!ref.current) return;
    if (value !== last.current) {
      ref.current.innerHTML = richToSafeHtml(value);
      last.current = value;
    }
  }, [value]);

  const emit = () => {
    if (!ref.current) return;
    const clean = sanitizeRich(ref.current.innerHTML);
    last.current = clean;
    onChange(clean);
  };
  const cmd = (c: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(c, false, arg);
    emit();
  };
  const btn = "flex h-8 min-w-8 items-center justify-center rounded-md border border-[#8a2020]/20 bg-white px-2 text-sm text-[#3b1d12] hover:bg-[#f6e9dc]";

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <button type="button" title="Bold" className={`${btn} font-bold`} onMouseDown={(e) => { e.preventDefault(); cmd("bold"); }}>B</button>
        <button type="button" title="Italic" className={`${btn} italic`} onMouseDown={(e) => { e.preventDefault(); cmd("italic"); }}>I</button>
        <button type="button" title="Underline" className={`${btn} underline`} onMouseDown={(e) => { e.preventDefault(); cmd("underline"); }}>U</button>
        <span className="mx-1 h-5 w-px bg-[#8a2020]/20" />
        {COLORS.map((c) => (
          <button key={c} type="button" title="Text colour" aria-label={`Colour ${c}`}
            className="h-6 w-6 rounded-full border border-black/20" style={{ background: c }}
            onMouseDown={(e) => { e.preventDefault(); cmd("foreColor", c); }} />
        ))}
      </div>
      <div
        id={id}
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={() => { emit(); onBlur?.(); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertLineBreak"); emit(); }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const t = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, t);
        }}
        style={{ minHeight: `${minRows * 1.6 + 1}rem`, whiteSpace: "pre-wrap" }}
        className="rx-rich w-full rounded-lg border border-[#8a2020]/15 bg-[#fffdf8] px-3 py-2.5 text-base outline-none transition-colors focus:border-[#8a2020] focus:ring-2 focus:ring-[#8a2020]/15 sm:py-2 sm:text-sm"
      />
    </div>
  );
}
