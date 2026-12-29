"use client";

/* The controller: its buttons are the ways to reach me, and its sticks move. The same links sit under it as words. */

import { useEffect, useRef } from "react";
import type { Engine, Spots } from "./engine";
import type { PadPart } from "./pad";
import { out } from "./Name";
import { PROFILE } from "@/lib/portfolio";

const KEYS = [
  { k: "a", word: "Email", href: `mailto:${PROFILE.email}` },
  { k: "x", word: "LinkedIn", href: PROFILE.linkedin },
  { k: "y", word: "Code", href: PROFILE.github },
] as const;
const tap = (engine: Engine, k: PadPart) => { engine.press(k, true); setTimeout(() => engine.press(k, false), 150); };

export default function Controller({ spots, engine, still, onBack }: { spots: Spots; engine: Engine; still: boolean; onBack(): void }) {
  const back = useRef(onBack);
  back.current = onBack;
  // the same letters on a keyboard, and the arrows are the d-pad
  useEffect(() => {
    const down = new Set<string>();
    const texted = () => document.documentElement.classList.contains("texted"); // the text lies over the case
    const arrow = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || (texted() && e.type === "keydown")) return;
      if (e.type === "keydown") down.add(e.key); else down.delete(e.key);
      engine.lean("dpad", +down.has("ArrowRight") - +down.has("ArrowLeft"), +down.has("ArrowDown") - +down.has("ArrowUp"));
    };
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (texted() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === "b") { tap(engine, k); setTimeout(() => back.current(), 160); }
      else if (KEYS.some((x) => x.k === k)) document.querySelector<HTMLAnchorElement>(`[data-key="${k}"]`)?.click();
    };
    addEventListener("keydown", key);
    addEventListener("keydown", arrow);
    addEventListener("keyup", arrow);
    return () => { removeEventListener("keydown", key); removeEventListener("keydown", arrow); removeEventListener("keyup", arrow); engine.lean("dpad", 0, 0); };
  }, [engine]);

  const box = spots.padBox;
  if (!box) return null;
  const press = (k: PadPart) => { tap(engine, k); if (k === "a" && !still) engine.rumble(); };
  const spot = (k: PadPart) => { const r = spots[k]!; return { style: { left: r.x, top: r.y, width: r.w, height: r.h }, onPointerDown: () => engine.press(k, true), onPointerUp: () => engine.press(k, false), onPointerEnter: () => engine.hover(k), onPointerLeave: () => { engine.press(k, false); engine.hover(null); } }; };
  const stick = (k: "ls" | "rs" | "dpad") => {
    const r = spots[k]!, drop = () => engine.lean(k, 0, 0);
    const move = (e: React.PointerEvent) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) engine.lean(k, (e.clientX - r.x - r.w / 2) / (r.w * 0.6), (e.clientY - r.y - r.h / 2) / (r.h * 0.6)); };
    return <div key={k} className="spot stick" aria-hidden style={{ left: r.x, top: r.y, width: r.w, height: r.h }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />;
  };
  return (
    <>
      {KEYS.map(({ k, href }) => spots[k] && <a key={k} className="spot round" {...spot(k)} href={href} {...out(href)} tabIndex={-1} aria-hidden onClick={() => press(k)} />)}
      {spots.b && <button type="button" className="spot round" {...spot("b")} tabIndex={-1} aria-hidden onClick={() => { tap(engine, "b"); onBack(); }} />}
      {(["ls", "rs", "dpad"] as const).map((k) => spots[k] && stick(k))}
      <p className="ways" style={{ top: box.y + box.h + 14 }}>{KEYS.map(({ k, word, href }) => <a key={k} data-key={k} className="cy" href={href} {...out(href)} onClick={() => press(k)} onPointerEnter={() => engine.hover(k)} onPointerLeave={() => engine.hover(null)}><b aria-hidden data-k={k}>{k.toUpperCase()}</b>{word}</a>)}</p>
    </>
  );
}
