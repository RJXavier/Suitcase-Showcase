"use client";

/* What you can do with the ID card and the luggage tag: turn them over, and write to the address on the tag. The words on them are drawn by card.ts and tag.ts. */

import { useRef } from "react";
import type { Engine, Rect, Spots } from "./engine";

const at = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
export default function Turner({ spots, engine, said, label, mail }: { spots: Spots; engine: Engine; said: string; label: string; mail?: string }) {
  const from = useRef(0), swiped = useRef(false), r = spots.badge;
  if (!r) return null;
  return (
    <>
      <p className="said" aria-live="polite">{said}</p>
      <button type="button" className="spot page" style={at(r)} aria-label={label}
        onPointerDown={(e) => { from.current = e.clientX; swiped.current = false; }}
        onPointerUp={(e) => { if (Math.abs(e.clientX - from.current) > 40) { swiped.current = true; engine.pick(0); } }}
        onClick={() => { if (!swiped.current) engine.pick(0); swiped.current = false; }} />
      {mail && spots.mail && <a className="spot" style={at(spots.mail)} href={`mailto:${mail}`} aria-label={`Email me at ${mail}`} />}
    </>
  );
}
