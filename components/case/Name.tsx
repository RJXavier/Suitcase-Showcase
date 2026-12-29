"use client";

/* The name, large in the corner. Pressing it opens a plain list: every section, and how you like to read. It steps back when something is out. */

import { useEffect, useRef, useState } from "react";
import { PROFILE } from "@/lib/portfolio";

export type Section = "closed" | "open" | "projects" | "papers" | "skills" | "about" | "awards" | "contact";
export const out = (href: string) => (/^(http|\/)/.test(href) ? { target: "_blank", rel: "noreferrer" } : {});
const NAV: [Section | "resume", string, string][] = [["projects", "Projects", "#library"], ["papers", "Papers", "#papers"], ["skills", "Skills", "#notebook"], ["about", "About", "#passport"], ["awards", "Awards", "#awards"], ["resume", "Résumé", PROFILE.resume], ["contact", "Contact", "#controller"]];

/** Points back to where you came from. */
export const Arrow = ({ on }: { on?: boolean }) => <svg className={on ? "arrow on" : "arrow"} viewBox="0 0 12 18" aria-hidden><path d="M9.5 2.5L3 9l6.5 6.5" /></svg>;

type Props = { section: Section; small: boolean; big: boolean; still: boolean; onHover(section: string | null): void; onBig(on: boolean): void; onStill(on: boolean): void; onText(): void };
export default function Name({ section, small, big, still, onHover, onBig, onStill, onText }: Props) {
  const [open, setOpen] = useState(false), box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setOpen(false); box.current?.querySelector<HTMLElement>("h1 button")?.focus(); } }, away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("keydown", key, true);
    addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", key, true); removeEventListener("pointerdown", away); };
  }, [open]);
  const [first, last] = PROFILE.name.split(" ");
  return (
    <header className="who" ref={box} data-small={small || undefined} data-open={open || undefined}>
      <h1 className={PROFILE.felt ? "felt" : undefined}><button type="button" aria-expanded={open} aria-controls="list" onClick={() => setOpen(!open)}><span>{first}</span> <span>{last}</span></button></h1>
      <div className="list" id="list" inert={!open}>
        <nav aria-label="Sections">{NAV.map(([k, word, href]) => <a key={k} href={href} {...out(href)} aria-current={k === section ? "page" : undefined} onClick={() => { onHover(null); setOpen(false); }} onPointerEnter={() => onHover(k)} onPointerLeave={() => onHover(null)} onFocus={() => onHover(k)} onBlur={() => onHover(null)}>{word}</a>)}</nav>
        <label><input type="checkbox" checked={big} onChange={(e) => onBig(e.target.checked)} />Bigger text</label>
        <label><input type="checkbox" checked={still} onChange={(e) => onStill(e.target.checked)} />Keep it still</label>
        <button type="button" className="cy" onClick={onText}>Just the text</button>
      </div>
    </header>
  );
}
