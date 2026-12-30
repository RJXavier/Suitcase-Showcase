/*
 * The passport: six printed pages, public/case/p-*.webp. The stamps' facts are in STAMPS in lib/library.ts.
 * The timeline and the map (pages 2 and 3) are drawn on top here, from lib/timeline.ts, so you can tap them.
 */
import * as THREE from "three";
import { CITIES, CITY, MOVE, ROUTE, SO_FAR, STEPS, dates } from "@/lib/timeline";
import { makeBook, redrawn, type Held, type Mark, type Piece } from "./book";
import type { Picture } from "./pictures";

type Pen = CanvasRenderingContext2D;
const U = 880, V = 1250; // a page, in the units it is drawn in
const INKS = { Study: "#17694a", Work: "#24449a", Volunteering: "#a3262a" }, BLACK = "#1b2320", RED = "#a3262a", CREAM = "#f6f1df";
const LANES = [150, 276, 378, 524, 626, 728], LANE = 92, TOP = 178, TALL = 830;
const HEADS = [["Study", 150], ["Work", 276], ["Volunteering", 524]] as const;
const MAP = { x: 60, y: 130 };

// The years run to the end of this one, so the bars that say "now" stay right.
const today = new Date(), YEARS = Math.max(9, today.getFullYear() - SO_FAR.from + 1), MONTH = TALL / (YEARS * 12);
const down = (y: number, m: number) => TOP + ((y - SO_FAR.from) * 12 + m) * MONTH;
const BARS = STEPS.map((s) => {
  const y = down(s.from[0], s.from[1] - 1), [ty, tm] = s.to ?? [today.getFullYear(), today.getMonth() + 1];
  return { x: LANES[s.lane], y, h: down(ty, tm) - y - 3 };
});

function wrap(c: Pen, text: string, x: number, y: number, max: number, step: number) {
  let line = "";
  for (const w of text.split(" ")) {
    if (line && c.measureText(`${line} ${w}`).width > max) { c.fillText(line, x, y); y += step; line = w; } else line = line ? `${line} ${w}` : w;
  }
  c.fillText(line, x, y);
}

export function makePassport(art: THREE.Texture[], still: () => boolean, piece: Piece): Held & { ready(): Promise<void> } {
  const pages = art.map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, envMapIntensity: 0.55, vertexColors: true }));
  redrawn(pages[2]);
  redrawn(pages[3]);
  const pw = 0.0862, ph = 0.1226;
  const book = makeBook({ w: 0.09, h: 0.127, pw, ph, cover: 0.004, block: 0.0071, corner: 0.0052, tilt: 5, gap: 0.00035, fold: 0.0055, bend: 0.95, pieces: { base: [piece("ppBase")], cover: [piece("ppCover")], spine: piece("ppSpine") }, pages });
  const area = (n: number, x: number, y: number, w: number, h: number) => book.area(n, (x / U) * pw, (y / V) * ph, ((x + w) / U) * pw, ((y + h) / V) * ph);

  /* ---------------- the two pages you can tap ---------------- */
  let narrow = "sans-serif", say = "sans-serif", drawn = false;
  let pick = -1, over = -1, trip = still() ? 1 : 0, seen = false;
  const shade = STEPS.map(() => 1); // how strongly each bar is inked
  /** Puts fresh ink on a printed page. */
  function onto(t: THREE.Texture) {
    const print = t.image as Picture | undefined, c = document.createElement("canvas");
    c.width = print?.width || 1232;
    c.height = print?.height || 1750;
    const pen = c.getContext("2d")!;
    t.image = c;
    return (paint: (c: Pen) => void) => {
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = "source-over";
      pen.globalAlpha = 1;
      if (print?.width) pen.drawImage(print, 0, 0); else { pen.fillStyle = CREAM; pen.fillRect(0, 0, c.width, c.height); }
      pen.setTransform(c.width / U, 0, 0, c.height / V, 0, 0);
      paint(pen);
      t.needsUpdate = true;
    };
  }
  let far = (_: (c: Pen) => void) => {}, move = far;

  function timeline(c: Pen) {
    c.globalCompositeOperation = "multiply"; // the printing shows through
    c.textAlign = "left";
    for (let i = 0; i < YEARS; i++) {
      const y = down(SO_FAR.from + i, 0);
      c.fillStyle = "#b9b396";
      c.fillRect(56, y, U - 112, 1.5);
      c.fillStyle = "#3f4a3f";
      c.font = `400 29px ${say}`;
      c.fillText(String(SO_FAR.from + i), 57, y + 29);
    }
    c.font = `800 42px ${narrow}`;
    for (const [t, x] of HEADS) { c.fillStyle = INKS[t]; c.fillText(t, x, TOP - 16); }
    STEPS.forEach((s, i) => {
      const b = BARS[i];
      c.globalAlpha = shade[i];
      c.fillStyle = INKS[s.kind];
      c.beginPath();
      c.roundRect(b.x, b.y, LANE, b.h, 3);
      c.fill();
      c.globalAlpha = 1;
    });
    // names up the bars that are long enough to hold them
    c.globalCompositeOperation = "source-over";
    c.font = `700 37px ${narrow}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#fbf6e6";
    STEPS.forEach((s, i) => {
      const b = BARS[i];
      if (c.measureText(s.what).width > b.h - 18) return;
      c.save();
      c.globalAlpha = Math.min(1, shade[i] + 0.25);
      c.translate(b.x + LANE / 2, b.y + b.h / 2);
      c.rotate(Math.PI / 2);
      c.fillText(s.what, 0, 2);
      c.restore();
    });
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    const n = over >= 0 ? over : pick, city = CITIES[n - CITY], s = STEPS[n];
    c.fillStyle = BLACK;
    c.font = `800 56px ${narrow}`;
    c.fillText(s ? s.what : city ? city.title : SO_FAR.title, 57, 1072);
    c.font = `400 32px ${say}`;
    if (s) { c.fillText(s.where, 57, 1118, U - 112); c.fillText(dates(s), 57, 1160); } else c.fillText(city ? city.busy : SO_FAR.line, 57, 1118, U - 112);
  }

  function map(c: Pen) {
    const at = ROUTE.map(([x, y]) => [x + MAP.x, y + MAP.y]), end = (at.length - 1) * trip, [d, w] = [at[0], at[at.length - 1]];
    c.lineJoin = c.lineCap = "round";
    for (const [colour, width, dash] of [[CREAM, 14, []], [RED, 6, [15, 14]]] as const) {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.setLineDash([...dash]);
      c.beginPath();
      c.moveTo(d[0], d[1]);
      for (let i = 1; i <= Math.ceil(end); i++) { const k = Math.min(1, end - i + 1); c.lineTo(at[i - 1][0] + (at[i][0] - at[i - 1][0]) * k, at[i - 1][1] + (at[i][1] - at[i - 1][1]) * k); }
      c.stroke();
    }
    c.setLineDash([]);
    [d, w].forEach(([x, y], i) => {
      if (i && trip < 1) return;
      const on = pick === CITY + i, name = CITIES[i].name;
      c.font = `800 54px ${narrow}`;
      const wide = c.measureText(name).width, left = i ? x - 42 - wide : x + 42;
      c.fillStyle = CREAM;
      c.beginPath(); c.arc(x, y, 30, 0, 7); c.fill();
      c.fillRect(left - 9, y - 27, wide + 18, 56);
      c.fillStyle = on ? RED : BLACK;
      c.fillText(name, left, y + 18);
      if (on) c.fillRect(left, y + 25, wide, 4);
      c.strokeStyle = c.fillStyle = RED;
      c.lineWidth = 9;
      c.beginPath(); c.arc(x, y, 20, 0, 7); if (on) c.fill(); c.stroke();
    });
    c.fillStyle = RED;
    c.font = `800 96px ${narrow}`;
    c.fillText(MOVE.headline, 58, 898);
    c.fillStyle = BLACK;
    c.font = `400 34px ${say}`;
    wrap(c, CITIES[pick - CITY]?.story ?? MOVE.story, 60, 960, U - 124, 47);
    if (pick < CITY) return;
    c.font = `700 32px ${say}`;
    c.fillText(MOVE.all, 60, 1142);
    c.fillRect(60, 1152, c.measureText(MOVE.all).width, 2.5);
  }

  const wanted = (i: number) => { const n = over >= 0 ? over : pick; return n < 0 || n === i ? 1 : n >= CITY ? (STEPS[i].city === n - CITY ? 1 : 0.16) : 0.42; };
  let fresh = true; // something to redraw even if no bar is fading
  return {
    ...book, w: 0.09, h: 0.127, room: 0.09, thick: book.top + 0.005, materials: pages,
    async ready() {
      if (drawn) return;
      drawn = true;
      const css = getComputedStyle(document.documentElement), font = (v: string) => css.getPropertyValue(v).split(",")[0].trim() || "sans-serif";
      narrow = font("--narrow");
      say = font("--say");
      await Promise.all([`800 40px ${narrow}`, `400 32px ${say}`, `700 32px ${say}`].map((f) => document.fonts.load(f))).catch(() => {});
      far = onto(art[2]);
      move = onto(art[3]);
      far(timeline);
      move(map);
      fresh = false;
    },
    pick(_, n) {
      pick = pick === n ? -1 : n;
      over = -1;
      fresh = true;
    },
    picked: (spread) => (spread === 1 ? pick : -1),
    seen(n, single) { if (single ? n === 3 : n >> 1 === 1) seen = true; },
    live(dt, hovered) {
      const now = hovered?.startsWith("bar") ? Number(hovered.slice(3)) : -1;
      if (now !== over) { over = now; fresh = true; }
      let fading = false;
      STEPS.forEach((_, i) => {
        const to = wanted(i);
        if (Math.abs(to - shade[i]) < 0.01) { shade[i] = to; return; }
        shade[i] += (to - shade[i]) * Math.min(1, dt * 13);
        fading = true;
      });
      const going = seen && trip < 1;
      if (going) trip = Math.min(1, trip + dt / 1.3);
      if (fading || fresh) far(timeline);
      if (going || fresh) move(map);
      const busy = fading || fresh || going;
      fresh = false;
      return busy;
    },
    marks(n, single) {
      const m: Record<string, Mark> = {}, on = (p: number) => (single ? n === p : n >> 1 === p >> 1);
      if (on(5)) m.mail = area(5, 0.16 * U, 0.735 * V, 0.68 * U, 0.105 * V);
      if (on(2)) {
        m.chart = area(2, 140, TOP - 50, 710, TALL + 60);
        BARS.forEach((b, i) => { const h = Math.max(b.h, 66); m[`bar${i}`] = area(2, b.x, b.y + (b.h - h) / 2, LANE, h); }); // short ones are still easy to hit
      }
      if (on(3)) {
        m.chartB = area(3, MAP.x, MAP.y, 760, 660);
        const [d, w] = [ROUTE[0], ROUTE[ROUTE.length - 1]].map(([x, y]) => [x + MAP.x, y + MAP.y]);
        m.city0 = area(3, d[0] - 44, d[1] - 58, 220, 116);
        m.city1 = area(3, w[0] - 290, w[1] - 58, 334, 116);
        if (pick >= CITY) m.whole = area(3, 40, 1076, 390, 112);
      }
      return m;
    },
  };
}
