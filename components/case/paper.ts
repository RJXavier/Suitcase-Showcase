/*
 * A printed paper, stapled at the corner and marked up by hand. It has no cover, so page 1 (the front) lies on the right on its own.
 * After that the left page is the blank back of the sheet before, with my notes on it, and the right one is the print they are about.
 * Everything is drawn in points, 612 across and 792 down, like the paper itself.
 */
import * as THREE from "three";
import { CURVES, GROUPS, SCORES, type Notes, type Paper } from "@/lib/papers";
import { makeBook, redrawn, type Held, type Mark } from "./book";
import type { Picture } from "./pictures";

type Pen = CanvasRenderingContext2D;
type Pt = [number, number];
type Area = [number, number, number, number]; // x, y, width, height
export const SIZE = { w: 0.126, h: 0.163 };
const INK = "#22305e", RED = "#c4281f", BLACK = "#17171b", BLANK = "#f8f6ef";

/* ---------------- a pen in a real hand ---------------- */
const jig = (seed: number, by = 1) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x) - 0.5) * 2 * by; };
/** Draws a line through some points, up to a share of its length. */
function stroke(c: Pen, p: Pt[], colour: string, width: number, k = 1) {
  if (k <= 0) return;
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(...p[0]);
  let left = k >= 1 ? Infinity : k * p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
  for (let i = 1; i < p.length && left > 0; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), t = d > left ? left / d : 1;
    c.lineTo(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t);
    left -= d;
  }
  c.stroke();
}
const hatch = (x: number, y: number, w: number, h: number, gap: number, s: number) => { const p: Pt[] = [[x, y + h]]; for (let i = 0, k = 0; i < w; i += gap, k++) p.push([x + Math.min(w, i + gap), (k % 2 ? y + h : y) + jig(s + k, 1.2)]); return p; };
/** A loop round something, not quite closed. `q` near 0 is squarer. */
function ring([x, y, w, h]: Area, q = 0.35, pad = 5) {
  const a = w / 2 + pad, b = h / 2 + pad, p: Pt[] = [];
  for (let i = 0; i <= 44; i++) { const t = -2.3 + (i / 44) * 6.75, k = 1 + i * 0.0014, u = Math.cos(t), v = Math.sin(t); p.push([x + w / 2 + Math.sign(u) * Math.abs(u) ** q * a * k, y + h / 2 + Math.sign(v) * Math.abs(v) ** q * b * k]); }
  return p;
}

/* ---------------- what you can tap on the printed side ---------------- */
const PRINT: Record<string, Area[]> = {
  "tides-curves": [0, 1, 2].map((i): Area => [74 + i * 158, 322, 144, 160]),
  "tides-bars": [[238, 264, 144, 114], [388, 264, 150, 114]],
  "bees-groups": [0, 1, 2, 3].map((i): Area => [80, 266 + i * 30, 452, 26]),
  "bees-words": [0, 1, 2].map((i): Area => [80, 292 + i * 30, 452, 26]),
  "walks-groups": [0, 1, 2, 3].map((i): Area => [80, 266 + i * 30, 452, 26]),
  "walks-bars": [[238, 264, 144, 114], [388, 264, 150, 114]],
};

/** One of the hundred: a bee, or somebody walking. */
function figure(c: Pen, bee: boolean, x: number, y: number, on: boolean, n: number) {
  if (bee) {
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * 6.5, y + 12, 7, 4.4, s * -0.5, 0, 7); c.fillStyle = on ? "#dfeaf2" : BLANK; c.fill(); c.lineWidth = 1.2; c.strokeStyle = INK; c.stroke(); }
    c.beginPath(); c.ellipse(x, y + 22, 7.4, 11.5, jig(n, 0.16), 0, 7); c.fillStyle = on ? "#f2b21c" : BLANK; c.fill(); c.lineWidth = 1.5; c.stroke();
    for (const d of [18, 24]) stroke(c, [[x - 6.4, y + d], [x, y + d + 1.5], [x + 6.4, y + d]], INK, on ? 2.6 : 1.2);
    stroke(c, [[x - 1.5, y + 11], [x - 5, y + 3]], INK, 1.1); stroke(c, [[x + 1.5, y + 11], [x + 5, y + 3]], INK, 1.1);
    return;
  }
  const ink = on ? RED : INK, w = on ? 2.6 : 1.4, s = jig(n, 1.4);
  c.beginPath(); c.arc(x + 1, y + 6, 4.6, 0, 7); if (on) { c.fillStyle = RED; c.fill(); } c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
  stroke(c, [[x + 1, y + 11], [x, y + 26]], ink, w);
  stroke(c, [[x - 7, y + 20 + s], [x + 1, y + 14], [x + 8, y + 20 - s]], ink, w);
  stroke(c, [[x - 6, y + 41], [x - 3, y + 33], [x, y + 26], [x + 5, y + 33], [x + 8, y + 41]], ink, w);
}

export function makePaper(it: Paper, art: THREE.Texture[], still: () => boolean): Held & { ready(): Promise<void> } {
  const { w, h } = SIZE, mat = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.94, envMapIntensity: 0.55, ...p });
  const skin = mat({ color: "#efece2" }), pages = [mat({ color: BLANK, vertexColors: true }), ...art.map((map) => mat({ map, vertexColors: true }))];
  const book = makeBook({ w, h, pw: w, ph: h, cover: 0.0002, block: 0.0009, corner: 0.006, loose: true, tilt: 4, gap: 0.00022, fold: 0.0035, bend: 0.75, front: skin, skin, edge: skin, pages });
  book.left.visible = false; // no cover to lie on the left
  const area = (n: number, [x, y, a, b]: Area) => book.area(n, (x / 612) * w, (y / 792) * h, ((x + a) / 612) * w, ((y + b) / 792) * h);

  const sides = it.notes.map((s, i) => {
    const print = PRINT[`${it.part}-${s.draw}`];
    redrawn(pages[i * 2 + 2]);
    if (print) redrawn(pages[i * 2 + 3]);
    return { s, print, at: s.start, grow: still() ? 1 : 0, waiting: true, fresh: true, words: {} as Record<number, Area>, left: null as null | Paint, right: null as null | Paint };
  });
  type Side = (typeof sides)[number];
  type Paint = (draw: (c: Pen) => void) => void;
  let hand = "cursive", drawn: Promise<void> | null = null, over = -1;

  /** Puts fresh ink on a printed page. */
  function onto(t: THREE.Texture): Paint {
    const print = t.image as Picture | undefined, canvas = document.createElement("canvas");
    canvas.width = print?.width || 1224;
    canvas.height = print?.height || 1584;
    const c = canvas.getContext("2d")!;
    t.image = canvas;
    return (draw) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (print?.width) c.drawImage(print, 0, 0); else { c.fillStyle = BLANK; c.fillRect(0, 0, canvas.width, canvas.height); }
      c.setTransform(canvas.width / 612, 0, 0, canvas.height / 792, 0, 0);
      c.lineCap = c.lineJoin = "round";
      draw(c);
      t.needsUpdate = true;
    };
  }

  /* ---------------- writing ---------------- */
  function write(c: Pen, text: string, x: number, y: number, max: number, size: number, colour = INK) {
    c.font = `400 ${size}px ${hand}`;
    c.fillStyle = colour;
    let line = "", at = y + size * 0.8;
    const put = () => { c.save(); c.translate(x, at); c.rotate(jig(line.length + at, 0.006)); c.fillText(line, 0, 0); c.restore(); at += size * 1.04; };
    for (const word of text.split(" ")) { if (line && c.measureText(`${line} ${word}`).width > max) { put(); line = word; } else line = line ? `${line} ${word}` : word; }
    put();
    return at - size * 0.8;
  }
  /** The underlined words you can tap, in as many rows as they need. */
  function words(c: Pen, side: Side, x0: number, y0: number, size = 29) {
    let x = x0, y = y0;
    c.font = `400 ${size}px ${hand}`;
    for (const { n, word } of side.s.picks) {
      const wide = c.measureText(word).width;
      if (x > x0 && x + wide > 572) { x = x0; y += size * 1.42; }
      const on = n === side.at, base = y + size * 0.8;
      c.fillStyle = on || n === over ? RED : INK;
      c.fillText(word, x, base);
      stroke(c, [[x - 1, base + 5 + jig(n, 0.8)], [x + wide * 0.5, base + 4 + jig(n + 3, 0.8)], [x + wide + 1, base + 5 + jig(n + 7, 0.8)]], on || n === over ? RED : INK, on ? 2.6 : 1.5);
      side.words[n] = [x - 6, y - 5, wide + 12, size * 1.42];
      x += wide + 25;
    }
    return y + size * 1.42;
  }
  /* ---------------- the notes, one drawing each ---------------- */
  const DRAW: Record<Notes["draw"], (c: Pen, side: Side, y: number) => void> = {
    bars(c, side, top) {
      const { names, sets, best, was: before } = SCORES[it.part], set = sets[side.at], was = side.at % 2 ? sets[side.at - 1] : null, x0 = 172, y0 = words(c, side, 48, top + 17, 29) + 28, step = 84, k = 3.9;
      stroke(c, [[x0 - 3, y0 - 14], [x0 - 5, y0 + step * 3 - 14]], INK, 2.2);
      set.forEach((v, i) => {
        const y = y0 + i * step, colour = i === best ? RED : INK;
        c.textAlign = "right"; c.font = `400 33px ${hand}`; c.fillStyle = INK; c.fillText(names[i], x0 - 16, y + 37); c.textAlign = "left";
        stroke(c, hatch(x0, y, v * k, 54, 5, i * 50), colour, 2.6, side.grow);
        if (was) { // where it stood before
          const x = x0 + was[i] * k;
          stroke(c, [[x, y - 9], [x + 1, y + 63]], BLANK, 8);
          stroke(c, [[x, y - 9], [x + 1, y + 63]], BLACK, 2.8);
        }
        c.font = `400 44px ${hand}`; c.fillStyle = colour; c.globalAlpha = Math.max(0, side.grow * 2 - 1); c.fillText(String(v), x0 + v * k + 13, y + 42); c.globalAlpha = 1;
      });
      if (was) { c.textAlign = "center"; c.font = `400 23px ${hand}`; c.fillStyle = BLACK; c.fillText(before, x0 + was[2] * k, y0 + step * 3 + 2); c.textAlign = "left"; }
      write(c, side.s.says(side.at), 48, y0 + step * 3 + 22, 516, 32, RED);
      write(c, side.s.after!, 48, 704, 516, 23);
    },
    words(c, side, top) {
      const kept = [700, 500, 200][side.at], y0 = words(c, side, 48, top + 19, 32) + 22;
      for (let i = 0; i < 700; i++) { // bundles of ten, fifty to a row
        const x = 52 + (i % 50) * 9.6 + Math.floor((i % 50) / 10) * 7, y = y0 + Math.floor(i / 50) * 19.5, out = i >= kept, k = out ? 1 : Math.min(1, side.grow * 3 - (i / 700) * 2);
        c.globalAlpha = out ? 0.2 : 1;
        stroke(c, [[x + jig(i), y + jig(i + 3)], [x + 1.4 + jig(i + 7), y + 13 + jig(i + 9)]], out ? BLACK : side.at === 2 ? RED : INK, 1.9, out ? 1 : k);
      }
      c.globalAlpha = 1;
      const y = write(c, side.s.says(side.at), 48, y0 + 290, 516, 34, RED);
      write(c, side.s.after!, 48, y + 14, 516, 27);
    },
    groups(c, side, top) {
      const all = GROUPS[it.part], y0 = words(c, side, 48, top + 19, 32) + 24, from = all.slice(0, side.at).reduce((a, g) => a + g[1], 0), to = from + all[side.at][1];
      for (let i = 0; i < 100; i++) {
        const on = i >= from && i < to && side.grow * 3 - ((i - from) / (to - from)) * 2 > 0.5;
        c.globalAlpha = on ? 1 : 0.42;
        figure(c, it.part === "bees", 62 + (i % 20) * 25.7, y0 + Math.floor(i / 20) * 60, on, i);
        c.globalAlpha = 1;
      }
      const y = write(c, side.s.says(side.at), 48, y0 + 316, 516, 38, RED);
      write(c, side.s.after!, 48, y + 14, 516, 27);
    },
    curves(c, side, top) {
      const { learned, fresh } = CURVES[side.at], y0 = words(c, side, 48, top + 19, 32) + 34, x0 = 88, wide = 400, high = 270, px = (i: number) => x0 + 8 + (i / 9) * (wide - 8), py = (v: number) => y0 + high - ((v - 10) / 70) * high;
      for (const v of [20, 40, 60, 80]) { c.globalAlpha = 0.25; stroke(c, [[x0, py(v)], [x0 + wide, py(v) + jig(v)]], INK, 1.2); c.globalAlpha = 1; c.font = `400 25px ${hand}`; c.fillStyle = INK; c.textAlign = "right"; c.fillText(String(v), x0 - 12, py(v) + 8); c.textAlign = "left"; }
      stroke(c, [[x0, y0 - 6], [x0 - 1, y0 + high], [x0 + wide, y0 + high + 1]], INK, 2.2);
      c.font = `400 23px ${hand}`; c.fillStyle = INK;
      c.fillText("week 1", x0 + 2, y0 + high + 25);
      c.textAlign = "right"; c.fillText("10th", x0 + wide + 4, y0 + high + 25); c.textAlign = "left";
      for (const [line, colour, name] of [[fresh, INK, "rough days"], [learned, RED, "calm days"]] as const) {
        stroke(c, line.map((v, i): Pt => [px(i), py(v)]), colour, 3.4, side.grow * 1.15);
        if (side.grow < 0.85) continue;
        const end = line[9], y = py(end);
        c.fillStyle = colour;
        c.beginPath(); c.arc(px(9), y, 5.5, 0, 7); c.fill();
        c.font = `400 38px ${hand}`; c.fillText(String(Math.round(end)), px(9) + 14, y + (colour === RED ? 2 : 14));
        c.font = `400 23px ${hand}`; c.fillText(name, px(9) + 14, y + (colour === RED ? -32 : 36));
      }
      const y = write(c, side.s.says(side.at), 48, y0 + high + 44, 516, 34, RED);
      write(c, side.s.after!, 48, y + 12, 516, 26);
    },
  };

  function paint(side: Side) {
    side.left?.((c) => {
      write(c, side.s.title, 48, 38, 524, 50);
      DRAW[side.s.draw](c, side, write(c, side.s.intro, 48, 100, 510, 27));
    });
    if (side.fresh || side.grow < 0.75) side.right?.((c) => { // its ring is done before the notes are
      if (side.print) stroke(c, ring(side.print[side.at]), RED, 2.3, side.grow * 1.6);
    });
    side.fresh = false;
  }

  const inView = (n: number) => sides[(n >> 1) - 1] as Side | undefined;
  let open: Side | undefined;
  return {
    ...book, w, h, room: w, thick: book.top + 0.0003, first: 1, materials: [skin, ...pages],
    ready: () => (drawn ??= (async () => {
      hand = getComputedStyle(document.documentElement).getPropertyValue("--hand").split(",")[0].trim() || "cursive";
      await document.fonts.load(`400 30px ${hand}`).catch(() => null);
      sides.forEach((s, i) => { s.left = onto(art[i * 2 + 1]); if (s.print) s.right = onto(art[i * 2 + 2]); paint(s); });
    })()),
    pick(spread, n) {
      const s = sides[spread - 1];
      if (!s) return;
      if (n === s.at) return;
      s.at = n;
      s.grow = 0;
      s.fresh = true;
    },
    picked: (spread) => sides[spread - 1]?.at ?? -1,
    answer: (n) => (n % 2 ? n - 1 : n),
    seen(n) { open = inView(n); if (open) open.waiting = false; },
    live(dt, hovered) {
      const s = open, now = hovered?.startsWith("do") ? Number(hovered.slice(2)) : -1;
      if (!s?.left) return false;
      if (now !== over) { over = now; s.fresh = true; }
      let busy = s.fresh;
      if (s.grow < 1) { s.grow = still() ? 1 : Math.min(1, s.grow + dt / 0.9); busy = true; }
      if (busy) paint(s);
      return busy;
    },
    marks(n, single) {
      const m: Record<string, Mark> = {}, s = inView(n), spread = n >> 1;
      if (!s) return m;
      if (!single || n % 2 === 0) {
        for (const i in s.words) m[`do${i}`] = area(spread * 2, s.words[i]);
      }
      if (!single || n % 2) {
        s.print?.forEach((p, i) => { const tall = Math.max(p[3], 17); m[`on${i}`] = area(spread * 2 + 1, [p[0], p[1] - (tall - p[3]) / 2, p[2], tall]); });
      }
      return m;
    },
  };
}
