"use client";

/*
 * The page: the 3D case behind, and real buttons, links and text in front of it.
 * Everything you can pick up is an ordinary button placed over the drawing, so it also works
 * with a keyboard and a screen reader.
 */

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { BookName, Engine, Look, Rect, Screen, Spots, Stage, Zone } from "./engine";
import { GROUND, LIBRARY, ME, STAMPS } from "@/lib/library";
import { PROFILE } from "@/lib/portfolio";
import { NOTEBOOK, PLACES, TABS, TALLY, tallied } from "@/lib/skills";
import { CITIES, CITY, MOVE, STEPS, dates, told } from "@/lib/timeline";
import { PAPERS, aloud } from "@/lib/papers";
import { idSaid, tagSaid } from "@/lib/badges";
import Name, { Arrow, type Section } from "./Name";
import Controller from "./Controller";
import Turner from "./Turner";
import { layout } from "./layout";
import { watchGamepad } from "./gamepad";

/** Asked for as soon as the page runs, not when React is done with it. */
const engineCode = typeof window === "undefined" ? null : import("./engine");
engineCode?.catch(() => {}); // createCase below says so
const Library = dynamic(() => import("./Library"), { ssr: false });
const SEEN = "case-opened", BIG = "case-big", STILL = "case-still";
const at = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const keep = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
const kept = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

/** "#library/crumb" gives "crumb", "#library" gives "", anything else gives null. */
const pageOf = (hash: string) => { const m = hash.match(/^#library(?:\/([\w-]+))?(?:\/try)?$/); return m ? (m[1] ?? "") : null; };
const zoneOf = (hash: string): Zone | null => (hash === "#papers" ? "papers" : null);

/** Things that open in your hands, and their address. The ID card has two: its front, and the awards on its back. */
const BOOKS: { name: BookName; hash: string }[] = [
  { name: "passport", hash: "#passport" }, { name: "notebook", hash: "#notebook" }, { name: "pad", hash: "#controller" },
  ...PAPERS.map((p) => ({ name: p.part, hash: p.hash })), { name: "card", hash: "#card" }, { name: "card", hash: "#awards" }, { name: "tag", hash: "#tag" },
];
const bookOf = (hash: string): BookName | null => BOOKS.find((b) => hash === b.hash)?.name ?? null;

/** The things in the case as a list of links, for a keyboard or a screen reader: what each one is on, and which section it stands for. */
const THINGS: { on: (keyof Spots)[]; hash: string; word: string; section: string }[] = [
  { on: ["laptop"], hash: "#library", word: "Projects", section: "projects" },
  { on: ["card"], hash: "#card", word: "ID card", section: "awards" },
  { on: ["folder"], hash: "#papers", word: "Papers", section: "papers" },
  { on: ["pass"], hash: PROFILE.resume, word: "Résumé", section: "resume" },
  { on: ["passport"], hash: "#passport", word: "About", section: "about" },
  { on: ["notebook"], hash: "#notebook", word: "Skills", section: "skills" },
  { on: ["pad"], hash: "#controller", word: "Contact", section: "contact" },
  { on: ["tag"], hash: "#tag", word: "Luggage tag", section: "" },
];
const around = (r: Rect[]): Rect => { const x = Math.min(...r.map((a) => a.x)), y = Math.min(...r.map((a) => a.y)); return { x, y, w: Math.max(...r.map((a) => a.x + a.w)) - x, h: Math.max(...r.map((a) => a.y + a.h)) - y }; };

/** The transform that lays a flat box of w by h on four corners, however they lean. */
function lay({ w, h, corners: [[x0, y0], [x1, y1], [x2, y2], [x3, y3]], still }: Screen) {
  if (still) return `translate(${Math.round(x0)}px, ${Math.round(y0)}px)`; // whole pixels, so the words are sharp
  const ax = x1 - x2, bx = x3 - x2, sx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, sy = y0 - y1 + y2 - y3, k = ax * by - bx * ay, g = (sx * by - bx * sy) / k, j = (ax * sy - sx * ay) / k;
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + j * x3) / h, (y3 - y0 + j * y3) / h, 0, j / h, 0, 0, 1, 0, x0, y0, 0, 1].map((n) => n.toFixed(9)).join(",")})`;
}

/** What each passport page says, for screen readers. */
const stamps = (p: string) => `${p}. ${STAMPS.filter((s) => s.page === p).map((s) => `${s.what}, ${s.where}, ${s.when}`).join(". ")}.`;
const PAGES = [`${ME.lines.map((l) => l.join(": ")).join(". ")}.`, stamps(CITIES[0].name), `So far. A timeline of ${STEPS.length} things since 2018, each one a button.`, `The move. A map from ${CITIES[0].name} to ${CITIES[1].name}. ${MOVE.headline}. ${MOVE.story}`, stamps(CITIES[1].name), "An empty page, kept for your place."];
/** The same for the notebook: the sticky notes on the left, the one turned over and the rest on the right. */
const written = (page: number, note: number) => {
  const s = NOTEBOOK[page >> 1], n = s?.notes[note];
  if (!s) return page % 2 ? tallied(Math.max(0, note)).long : `Where I used it. ${TALLY.length} skills, with a mark for each place.`;
  return page % 2 ? `${n?.title}: ${n?.used}. ${n?.lines.join(", ")}. Also ${s.also.join(", ")}.` : `${s.title}. Notes: ${s.notes.map((x) => x.title).join(", ")}.`;
};

export default function Case({ children }: { children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null), engine = useRef<Engine | null>(null);
  const [stage, setStage] = useState<Stage | null>(null), [spots, setSpots] = useState<Spots>({});
  const glass = useRef<HTMLDivElement>(null), shown = useRef<{ page: string; trying: boolean } | null>(null); // the laptop's page, and what was on it last: it stays on while the lid closes
  const [warm, setWarm] = useState(false); // the laptop's pictures are here
  const [text, setText] = useState(false); // the same thing as text, laid over the case
  const [mode, setMode] = useState<"case" | "plain">("case"); // plain: just the text, where the case can't be drawn
  const [again, setAgain] = useState(0); // the graphics card was taken away and given back, so the case is made again
  const [page, setPage] = useState<string | null>(null), [trying, setTrying] = useState(false); // what is on the laptop, and whether you are using a piece of it
  const [book, setBook] = useState<BookName | null>(null), reading = useRef<BookName | null>(null); // the one the address asks for, and the one in hand
  const [zone, setZone] = useState<Zone | null>(null);
  const [look, setLook] = useState<Look>({ first: 0, last: 0, note: 0 });
  const [big, setBig] = useState(false), [calm, setCalm] = useState(false), still = useRef(false);
  const [win, setWin] = useState({ w: 0, h: 0 }), plan = layout(win.w || 1440, win.h || 900);
  const swipe = useRef(0), swiped = useRef(false);
  const now = useRef({ stage, page, book, zone });
  now.current = { stage, page, book, zone };

  /** Moves the case one step closer to what the address asks for. Runs again after each step. */
  const steer = useCallback(() => {
    const e = engine.current, { stage, page, book, zone } = now.current;
    if (!e) return;
    const take = (b: BookName) => { reading.current = b; e.side(location.hash === "#awards"); e.read(b); };
    if (stage === "closed" && book === "tag") take(book); // it hangs outside, so the case can stay shut
    else if (stage === "closed" && (page !== null || book || zone)) { e.popLatch(0); e.popLatch(1); }
    if (stage === "open") {
      if (page !== null) e.lift();
      else if (book && !PAPERS.some((p) => p.part === book)) take(book);
      else if (book || zone) e.near("papers"); // a paper has to come out of the folder first
    }
    if (stage === "near" && book && PAPERS.some((p) => p.part === book)) take(book); // straight from the row into your hands
    else if (stage === "near" && !zone) e.near(null);
    if (stage === "screen" && page === null) e.putBack();
    if (stage === "reading" && reading.current !== book) e.putBack();
  }, []);

  useEffect(() => {
    if (mode !== "case" || !host.current) return;
    let gone = false;
    const hash = location.hash, first = pageOf(hash), out = bookOf(hash), near = zoneOf(hash), seen = kept(SEEN) === "1";
    setPage(first);
    setBook(out);
    setZone(near);
    setTrying(hash.endsWith("/try"));
    still.current = kept(STILL) ? kept(STILL) === "1" : matchMedia("(prefers-reduced-motion: reduce)").matches;
    setBig(kept(BIG) === "1");
    setCalm(still.current);
    const onScreen = (s: Screen | null) => {
      const e = glass.current;
      if (!e) return;
      const [a, b, c] = s?.corners ?? [[0, 0], [0, 0], [0, 0]], facing = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 40;
      e.style.visibility = s && facing ? "visible" : "hidden";
      if (s && facing) Object.assign(e.style, { width: `${s.w}px`, height: `${s.h}px`, borderRadius: `${s.round}px`, opacity: String(s.on), transform: lay(s) });
    };
    const fail = (err: unknown) => { if (gone) return; console.error(err); setMode("plain"); };
    engineCode!
      .then((m) => m.createCase({ host: host.current!, startOpen: seen || (out !== null && out !== "tag") || first !== null || near !== null, still: still.current, onStage: setStage, onSpots: setSpots, onScreen, onLook: setLook, onFail: fail, onLost: () => { if (!gone) { setStage(null); setSpots({}); setAgain((n) => n + 1); } } }))
      .then((e) => { if (gone) e.dispose(); else { engine.current = e; steer(); } })
      .catch(fail);
    return () => { gone = true; engine.current?.dispose(); engine.current = null; };
  }, [mode, steer, again]);

  // The address decides what is out, so Back puts it away.
  const side = useRef(0);
  side.current = look.note;
  useEffect(() => {
    const read = () => {
      const h = location.hash, to = bookOf(h);
      if (to === "card" && now.current.stage === "reading" && reading.current === to && side.current !== +(h === "#awards")) engine.current?.pick(0);
      setPage(pageOf(h)); setBook(to); setZone(zoneOf(h)); setTrying(h.endsWith("/try"));
    };
    addEventListener("hashchange", read);
    addEventListener("popstate", read);
    return () => { removeEventListener("hashchange", read); removeEventListener("popstate", read); };
  }, []);
  useEffect(() => { steer(); }, [stage, page, book, zone, steer]);
  useEffect(() => {
    if (stage !== "open") return;
    keep(SEEN, "1");
    const t = setTimeout(() => { import("./Library"); Promise.all(LIBRARY.map((x) => { const i = new Image(); i.src = `/library/${x.id}.webp`; return i.decode().catch(() => {}); })).then(() => setWarm(true)); }, 1200); // so the laptop has its page ready before it is opened
    return () => clearTimeout(t);
  }, [stage]);
  useEffect(() => { const [a, b] = LIBRARY.find((x) => x.id === page)?.keys ?? ["#ffc21a", "#ff8a2a"]; engine.current?.keys(a, b); }, [page, stage === null]); // and once the case is there

  const putBack = useCallback(() => {
    if (now.current.page === null && !now.current.book && !now.current.zone) return;
    history.pushState(null, "", location.pathname + location.search);
    setPage(null); setBook(null); setZone(null); setTrying(false);
  }, []);
  const open = useCallback(() => { engine.current?.popLatch(0); setTimeout(() => engine.current?.popLatch(1), still.current ? 0 : 130); }, []);
  /** It stays closed for the next visit too. */
  const close = useCallback(() => {
    if (now.current.stage !== "open" || now.current.page !== null || now.current.book || now.current.zone) return;
    keep(SEEN, null);
    engine.current?.close();
  }, []);

  /** One step back: from a piece to its project, from a project to all of them, from a paper to the row, and only then back into the case. */
  const parent = page && trying ? { hash: `#library/${page}`, word: LIBRARY.find((x) => x.id === page)?.name ?? "Back" } : page ? { hash: "#library", word: "All projects" } : PAPERS.some((p) => p.part === book) ? { hash: "#papers", word: "All papers" } : null;
  const stepped = useRef(() => {});
  stepped.current = () => { if (parent) location.hash = parent.hash; else putBack(); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains("texted")) return; // the text lies over the case
      if (e.key === "Escape") stepped.current();
      if (now.current.stage !== "reading" || reading.current === "pad") return;
      if (e.key === "ArrowRight") engine.current?.turn(1);
      if (e.key === "ArrowLeft") engine.current?.turn(-1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [putBack]);

  // a real controller: A opens the case and picks up the one inside, B puts things back and then closes the case, left and right turn pages
  useEffect(() => watchGamepad({
    button(name, down, pad) {
      const e = engine.current, { stage, book } = now.current;
      if (!e) return;
      if (down && document.documentElement.classList.contains("texted")) { if (name === "b") setText(false); return; } // the text lies over the case
      if (stage === "reading" && book === "pad") {
        const way = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[name];
        if (way) e.lean("dpad", down ? way[0] : 0, down ? way[1] : 0);
        else e.press(name as Parameters<Engine["press"]>[0], down);
        if (!down) return;
        if (name === "b") putBack();
        const link = document.querySelector<HTMLAnchorElement>(`[data-key="${name}"]`);
        if (name === "a") { link?.click(); pad?.vibrationActuator?.playEffect("dual-rumble", { duration: 420, strongMagnitude: 0.7, weakMagnitude: 0.9 }).catch(() => {}); }
        else if (link && !window.open(link.href, "_blank")) location.href = link.href; // browsers may not count a pad's button as a click
      } else if (down) {
        if (name === "a" && stage === "closed") open();
        if (name === "a" && stage === "open") location.hash = "#controller";
        if (name === "b") { if (stage === "open") close(); else stepped.current(); }
        if (stage === "reading" && (name === "left" || name === "right")) e.turn(name === "right" ? 1 : -1);
      }
    },
    stick(which, x, y) { if (now.current.book === "pad" && now.current.stage === "reading") engine.current?.lean(which, x, y); },
  }), [putBack, close, open]);

  useLayoutEffect(() => { const fit = () => setWin({ w: innerWidth, h: innerHeight }); fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, []);
  useEffect(() => { document.documentElement.classList.toggle("big", big); document.documentElement.classList.toggle("still", calm); }, [big, calm]);
  // the laptop's page is painted ahead, too faint to see: doing it while the lid comes up would hold up the picture
  const ahead = warm && stage === "open";
  useEffect(() => {
    if (ahead && glass.current && engine.current) { const { w, h, round } = engine.current.glass(); Object.assign(glass.current.style, { width: `${w}px`, height: `${h}px`, borderRadius: `${round}px`, transform: "none", opacity: "0.003", visibility: "visible" }); }
  }, [ahead, win]);
  const reader = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("texted", text);
    if (!text) return;
    const rest = [...(reader.current?.parentElement?.children ?? [])].filter((e) => e !== reader.current && !e.hasAttribute("inert"));
    for (const e of rest) e.setAttribute("inert", "");
    reader.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setText(false); };
    addEventListener("keydown", key);
    return () => { removeEventListener("keydown", key); document.documentElement.classList.remove("texted"); for (const e of rest) e.removeAttribute("inert"); };
  }, [text]);

  if (mode === "plain") return (
    <main className="plain">
      {children}
    </main>
  );

  const hand = stage === "reading" ? reading.current : null, leafing = hand !== null && hand !== "pad" && hand !== "card" && hand !== "tag";
  const pages = look.first === look.last ? [look.first] : [look.first, look.last], leafed = NOTEBOOK[look.first >> 1] ?? NOTEBOOK[0], paper = PAPERS.find((p) => p.part === hand), notes = paper?.notes[(look.first >> 1) - 1];
  const turn = (way: 1 | -1) => { if (!swiped.current) engine.current?.turn(way); };
  const pick = (n: number) => { if (!swiped.current) engine.current?.pick(n); };
  const up = (name: string) => ({ onPointerEnter: () => engine.current?.hover(name), onPointerLeave: () => engine.current?.hover(null), onFocus: () => engine.current?.hover(name), onBlur: () => engine.current?.hover(null) });
  const section: Section = page !== null ? "projects" : zone || PAPERS.some((p) => p.part === book) ? "papers" : book === "card" ? "awards" : book === "notebook" ? "skills" : book === "passport" ? "about" : book === "pad" ? "contact" : stage === "closed" || stage === "opening" || stage === "closing" || stage === null ? "closed" : "open";
  const away = page !== null || book !== null || zone !== null;
  const shut = away ? putBack : stage === "open" ? close : null; // all the way: whatever is out goes back, and then the lid comes down
  if (page !== null) shown.current = { page, trying };
  else if (stage === "open" || stage === "closed") shown.current = null;
  const lap = stage === "lifting" || stage === "screen" || stage === "returning" ? shown.current : ahead ? { page: "", trying: false } : null;
  const things = THINGS.map((l) => ({ l, r: l.on.map((k) => spots[k]).filter(Boolean) as Rect[] })).filter((x) => x.r.length).map(({ l, r }) => ({ l, r: around(r) }));

  return (
    <main className="case" data-stage={stage ?? "loading"} data-tall={plan.tall || undefined} data-beside={plan.beside || undefined} style={{ "--n": `${plan.name}px`, "--pad": `${plan.pad}px`, "--top": `${plan.top}px`, "--z": plan.name, "--w": plan.wide, "--m": plan.small, "--e0": Math.min(plan.name, plan.beside ? 62 : 35), "--e": `${Math.min(plan.name, plan.beside ? 62 : 35)}px` } as React.CSSProperties}>
      <div ref={host} className="case-3d" />
      <noscript><style>{".case{position:static}.case>*{display:none!important}.case>.over{display:block!important;position:static;transform:none!important;visibility:visible!important}.over>button{display:none}"}</style></noscript>
      <p className="said" role="status">{stage === null ? "Loading" : ""}</p>

      {stage === "closed" && spots.case && <button type="button" className="spot" style={at(spots.case)} aria-label="Open the suitcase" onClick={open} {...up("case")} />}
      {stage === "closed" && spots.tag && <a className="spot" href="#tag" style={at(spots.tag)} aria-label="Luggage tag" {...up("tag")} />}

      {stage === "open" && <>
        {(["latchL", "latchR"] as const).map((l) => spots[l] && <button key={l} type="button" className="spot" style={at(spots[l]!)} tabIndex={-1} aria-hidden onClick={close} {...up(l)} />)}
        {spots.pass && <a className="spot" href={PROFILE.resume} target="_blank" rel="noreferrer" style={at(spots.pass)} tabIndex={-1} aria-hidden {...up("pass")} />}
        {spots.laptop && <a className="spot" href="#library" style={at(spots.laptop)} tabIndex={-1} aria-hidden {...up("laptop")} />}
        {spots.folder && <a className="spot" href="#papers" style={at(spots.folder)} tabIndex={-1} aria-hidden {...up("folder")} />}
        {BOOKS.filter((b) => b.hash !== "#awards").map(({ name, hash }) => spots[name] && <a key={hash} className="spot" href={hash} style={at(spots[name]!)} tabIndex={-1} aria-hidden {...up(name)} />)}
        <nav aria-label="In the suitcase">{things.map(({ l, r }) => <a key={l.word} className="reach" href={l.hash} {...(l.section === "resume" ? { target: "_blank", rel: "noreferrer" } : {})} style={at(r)} {...up(l.on[0])}><span>{l.word}</span></a>)}</nav>
      </>}

      {(stage === "screen" || stage === "reading" || stage === "near") && <button type="button" className="away" tabIndex={-1} aria-hidden onClick={() => stepped.current()} />}
      {stage === "near" && zone && PAPERS.map((p) => spots[p.part] && <a key={p.part} className="spot" href={p.hash} style={at(spots[p.part]!)} aria-label={p.title} />)}

      {hand === "pad" && engine.current && <Controller spots={spots} engine={engine.current} still={calm} onBack={putBack} />}
      {hand === "card" && engine.current && <Turner spots={spots} engine={engine.current} said={idSaid(look.note === 1)} label="Turn the card over" />}
      {hand === "tag" && engine.current && <Turner spots={spots} engine={engine.current} said={tagSaid(look.note === 1, PROFILE.name, PROFILE.email)} label="Turn the tag over" mail={PROFILE.email} />}
      {leafing && <div onPointerDown={(e) => (swipe.current = e.clientX)} onPointerUp={(e) => { const d = e.clientX - swipe.current; if (Math.abs(d) > 40) { swiped.current = true; engine.current?.turn(d < 0 ? 1 : -1); setTimeout(() => (swiped.current = false), 50); } }}>
        <p className="said" aria-live="polite">{hand === "passport" && look.note >= 0 && (look.first !== look.last || (look.first === 3) === look.note >= CITY) ? told(look.note) : pages.map((n) => (paper ? (n > 1 && n % 2 && look.first !== look.last ? "" : aloud(paper, n, look.note)) : hand === "notebook" ? written(n, look.note) : PAGES[n])).join(" ")}</p>
        {spots.prev && <button type="button" className="spot page" style={at(spots.prev)} aria-label="Back a page" onClick={() => turn(-1)} {...up("prev")} />}
        {spots.next && <button type="button" className="spot page" style={at(spots.next)} aria-label="Turn the page" onClick={() => turn(1)} {...up("next")} />}
        {(["chart", "chartB"] as const).map((k) => spots[k] && <div key={k} className="spot page" style={at(spots[k]!)} />) /* a near miss shouldn't turn the page */}
        {hand === "passport" && <>
          {STEPS.map((s, i) => { const r = spots[`bar${i}`]; return r && <button key={s.what} type="button" className="spot page" style={at(r)} aria-pressed={look.note === i} aria-label={`${s.kind}: ${s.what}, ${dates(s)}`} onClick={() => pick(i)} {...up(`bar${i}`)} />; })}
          {CITIES.map((c, i) => { const r = spots[`city${i}`]; return r && <button key={c.name} type="button" className="spot page" style={at(r)} aria-pressed={look.note === CITY + i} aria-label={`What I did in ${c.name}`} onClick={() => pick(CITY + i)} />; })}
          {spots.whole && <button type="button" className="spot page" style={at(spots.whole)} aria-label={MOVE.all} onClick={() => pick(look.note)} />}
          {spots.mail && <a className="spot" style={at(spots.mail)} href={`mailto:${PROFILE.email}`} aria-label={`Email me at ${PROFILE.email}`} />}
        </>}
        {notes?.picks.map(({ n, word }) => { // the same choice sits in the notes and on the printed page
          const a = spots[`do${n}`], b = spots[`on${n}`], props = { type: "button" as const, className: "spot page", "aria-pressed": look.note === n, "aria-label": word, onClick: () => pick(n) };
          return <Fragment key={n}>{b && <button {...props} style={at(b)} {...(a ? { tabIndex: -1, "aria-hidden": true } : {})} />}{a && <button {...props} style={at(a)} {...up(`do${n}`)} />}</Fragment>;
        })}
        {hand === "notebook" && <>
          {leafed.notes.map((n, i) => { const r = spots[`note${i}`]; return r && <button key={n.title} type="button" className="spot page" style={at(r)} aria-label={`${n.title}: ${n.used}`} onClick={() => pick(i)} {...up(`note${i}`)} />; })}
          {spots.link && look.note >= 0 && leafed.notes[look.note] && <a className="spot" style={at(spots.link)} href={leafed.notes[look.note].link.href} aria-label={`${leafed.notes[look.note].title}: ${leafed.notes[look.note].link.label}`} />}
          {TALLY.map((t, i) => { const r = spots[`skill${i}`]; return r && <button key={t.skill} type="button" className="spot page" style={at(r)} aria-pressed={look.note === i} aria-label={tallied(i).long} onClick={() => pick(i)} />; })}
          {PLACES.map((p, i) => { const r = spots[`place${i}`]; return r && <button key={p} type="button" className="spot page" style={at(r)} aria-pressed={look.note === TALLY.length + i} aria-label={tallied(TALLY.length + i).long} onClick={() => pick(TALLY.length + i)} />; })}
          {TABS.map((x, i) => { const r = spots[`tab${i}`]; return r && <button key={x} type="button" className="spot" style={at(r)} aria-label={`Go to ${x}`} onClick={() => engine.current?.section(i)} />; })}
        </>}
      </div>}

      {lap && <div ref={glass} className="screen" inert={stage !== "screen"} style={{ background: GROUND[lap.page] }}><Library page={lap.page} trying={lap.trying} /></div>}

      <Name section={section} small={away || stage === "returning"} big={big} still={calm}
        onHover={(s) => { const l = THINGS.find((x) => x.section === s); engine.current?.hover(l && stage === "open" ? l.on[0] : null); }}
        onBig={(on) => { setBig(on); keep(BIG, on ? "1" : "0"); }} onStill={(on) => { setCalm(on); still.current = on; engine.current?.calm(on); keep(STILL, on ? "1" : "0"); }} onText={() => setText(true)} />
      <div className="ways-out">
        {parent && <a className="cy back" href={parent.hash} aria-label={`Back to ${parent.word}`}><Arrow /><span>{parent.word}</span><span>Back</span></a>}
        {shut && <button type="button" className="cy shut" onClick={shut} aria-label={away ? "Close, and go back to the suitcase" : "Close the suitcase"}>Close</button>}
      </div>
      <div className="over" data-open={text || undefined} inert={!text} ref={reader} tabIndex={-1}>
        <button type="button" className="cy shut" onClick={() => setText(false)}><Arrow />Suitcase</button>
        <div className="case-text plain">{children}</div>
      </div>
    </main>
  );
}
