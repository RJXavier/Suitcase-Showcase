/*
 * The skills notebook: dotted pages with sticky notes. The note you pick peels off, turns over in the air
 * and lands on the right-hand page, showing where I used that skill. All the writing is drawn here from lib/skills.ts.
 * The last spread is a tally: pick a skill and pen lines run across to every place I used it.
 */
import * as THREE from "three";
import { NOTEBOOK, PLACES, TABS, TAB_COLOURS, TALLY, placeKind, tallied, type Note } from "@/lib/skills";
import { makeBook, redrawn, type Held, type Mark, type Piece } from "./book";

const W = 0.114, H = 0.18, PW = 0.1085, PH = 0.172, INK = "#1d2748", BIG = 0.079, OUT = 0.0128; // OUT: how far the tabs stick out
const HOME = { x: PW / 2 - 0.001, z: 0.0475 }; // where a picked note lies on the right-hand page

/* ---------------- handwriting ---------------- */
type Pen = CanvasRenderingContext2D;
let hand = "cursive";
const seeded = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
function sheet(w: number, h: number, paint: (c: Pen) => void, tooth = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  paint(x);
  // a little tooth in the paper
  if (tooth) for (let i = 0; i < (w * h) / 260; i++) { x.fillStyle = seeded(i) > 0.5 ? "rgba(255,255,255,.10)" : "rgba(70,55,30,.07)"; x.fillRect(seeded(i + 0.3) * w, seeded(i + 0.6) * h, 1.6, 1.6); }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** One written line, never quite level. */
function write(c: Pen, s: string, x: number, y: number, size: number, colour = INK, max = 1e4) {
  c.font = `400 ${size}px ${hand}`;
  const w = c.measureText(s).width;
  if (w > max) c.font = `400 ${(size *= max / w)}px ${hand}`;
  c.save();
  c.translate(x, y);
  c.rotate((seeded(s.length + y) - 0.5) * 0.014);
  c.fillStyle = colour;
  c.fillText(s, 0, 0);
  c.restore();
  return Math.min(w, max);
}
function stroke(c: Pen, x: number, y: number, w: number, width = 5, colour = INK) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + w * 0.3, y - 9, x + w * 0.65, y + 8, x + w, y - 5);
  c.stroke();
}
const paper = (paint: (c: Pen) => void) => sheet(900, 1427, (c) => {
  c.fillStyle = "#f7f3e6";
  c.fillRect(0, 0, 900, 1427);
  c.fillStyle = "#b3bbc3";
  for (let y = 38; y < 1427; y += 42) for (let x = 40; x < 900; x += 42) { c.beginPath(); c.arc(x, y, 2.3, 0, 7); c.fill(); }
  paint(c);
});
const heading = (s: number) => paper((c) => {
  const w = write(c, NOTEBOOK[s].title, 66, 150, 138);
  stroke(c, 66, 178, w + 14);
});
const also = (s: number) => paper((c) => {
  const w = write(c, "also:", 70, 870, 104);
  stroke(c, 68, 893, w + 10);
  c.font = `400 60px ${hand}`;
  let line = "", y = 972;
  const put = () => { write(c, line, 72, y, 60, INK, 770); y += 68; };
  NOTEBOOK[s].also.join(", ").split(" ").forEach((w) => {
    const word = w + " ";
    c.font = `400 60px ${hand}`;
    if (c.measureText(line + word.trimEnd()).width > 760) { put(); line = ""; }
    line += word;
  });
  put();
});
function sticky(c: Pen, size: number, colour: string) {
  c.fillStyle = colour;
  c.fillRect(0, 0, size, size);
  const g = c.createLinearGradient(0, size * 0.7, 0, size); // the free end catches the light
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(255,255,255,.22)");
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
}
const frontOf = (n: Note, i: number) => sheet(300, 300, (c) => {
  sticky(c, 300, n.colour);
  c.textAlign = "center";
  const lines = n.title.length > 11 && n.title.includes(" ") ? [n.title.slice(0, n.title.indexOf(" ")), n.title.slice(n.title.indexOf(" ") + 1)] : [n.title];
  c.translate(150, 150);
  c.rotate((((i * 37) % 7) - 3) * 0.018);
  lines.forEach((l, k) => write(c, l, 0, 34 + (k - (lines.length - 1) / 2) * 84, lines.length > 1 ? 84 : 98, "#1b1c22", 262));
});
const backOf = (n: Note) => sheet(860, 860, (c) => {
  sticky(c, 860, n.colour);
  write(c, n.title, 62, 172, 160, "#a8211a", 730);
  write(c, n.used, 64, 270, 78, "#1b1c22", 738);
  n.lines.forEach((l, i) => { stroke(c, 68, 372 + i * 92, 26, 6, "#1b1c22"); write(c, l, 114, 392 + i * 92, 80, "#1b1c22", 690); });
  if (!n.link.href) return;
  const w = write(c, n.link.label, 64, 762, 86, "#1b1c22", 640);
  stroke(c, 62, 786, w + 6, 6, "#1b1c22");
  c.beginPath(); // an arrow
  c.moveTo(w + 92, 738); c.lineTo(w + 166, 734); c.moveTo(w + 140, 712); c.lineTo(w + 168, 734); c.lineTo(w + 144, 758);
  c.stroke();
});
const tabOf = (s: number) => sheet(420, 130, (c) => { c.fillStyle = TAB_COLOURS[s]; c.fillRect(0, 0, 420, 130); c.textAlign = "center"; write(c, TABS[s], 210, 74, 78, "#1b1c22", 380); });

/* ---------------- the tally: one mark for each place ---------------- */
const RED = "#c8352c", GREY = "#4b526b", LAST = TABS.length - 1;
const skillY = (i: number) => 212 + i * 109, placeY = (i: number) => 74 + i * 98;
/** The two pages of the tally. Only the ink that changes is drawn again. */
function makeTally(still: () => boolean) {
  const left = paper((c) => { const w = write(c, "Where I used it", 66, 142, 118); stroke(c, 66, 168, w + 10); }), right = paper(() => {});
  let pick = 0, drawn = still() ? 1 : 0, seen = false, fresh = false;
  const sides = [left, right].map((t) => {
    const base = t.image as HTMLCanvasElement, c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    t.image = c;
    return { t, base, pen: c.getContext("2d")! };
  });
  const byPlace = () => pick >= TALLY.length, place = () => pick - TALLY.length;
  const skillOn = (i: number) => (byPlace() ? TALLY[i].at.includes(place()) : i === pick), placeOn = (i: number) => (byPlace() ? i === place() : TALLY[pick].at.includes(i));
  function lines(c: Pen) {
    c.strokeStyle = RED;
    c.lineWidth = 4.5;
    c.lineCap = c.lineJoin = "round";
    TALLY.forEach((t, i) => t.at.forEach((p) => {
      if (!skillOn(i) || !placeOn(p)) return;
      const y0 = skillY(i) + 46, y1 = placeY(p) + 48, x0 = 730, x1 = 1158, n = 40; // the right-hand page starts at 900
      c.beginPath();
      for (let k = 0; k <= n * drawn; k++) {
        const u = k / n, v = 1 - u, b = [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3];
        c.lineTo(b[0] * x0 + b[1] * (x0 + 150) + b[2] * (x1 - 170) + b[3] * x1, b[0] * y0 + b[1] * (y0 + 8) + b[2] * (y1 - 6) + b[3] * y1);
      }
      c.stroke();
    }));
  }
  function paint() {
    const [l, r] = sides;
    for (const s of sides) { s.pen.setTransform(1, 0, 0, 1, 0, 0); s.pen.drawImage(s.base, 0, 0); }
    TALLY.forEach(({ skill, at }, i) => {
      const c = l.pen, y = skillY(i), colour = skillOn(i) ? RED : INK;
      write(c, skill, 72, y + 74, 82, colour, 400);
      c.strokeStyle = colour;
      c.lineWidth = 7;
      c.lineCap = "round";
      c.beginPath();
      for (let k = 0; k < Math.min(4, at.length); k++) { const x = 530 + k * 33 + seeded(i * 5 + k) * 6, top = y + 14 + seeded(i + k * 3) * 8; c.moveTo(x, top); c.lineTo(x + (k % 2 ? -6 : 5), top + 64); }
      if (at.length > 4) { c.moveTo(510, y + 70); c.lineTo(660, y + 20); }
      c.stroke();
    });
    PLACES.forEach((p, i) => {
      const colour = placeOn(i) ? RED : GREY, w = write(r.pen, p, 276, placeY(i) + 70, 74, colour, 420);
      if (placeKind(i)) write(r.pen, placeKind(i), 276 + w + 24, placeY(i) + 68, 52, placeOn(i) ? RED : "#5a617a");
    });
    // the answer in a line or two
    const c = r.pen;
    c.font = `400 62px ${hand}`;
    let line = "", y = 1318;
    for (const w of tallied(pick).short.split(" ")) { c.font = `400 62px ${hand}`; if (line && c.measureText(`${line} ${w}`).width > 740) { write(c, line, 96, y, 62, RED); y += 62; line = w; } else line = line ? `${line} ${w}` : w; }
    write(c, line, 96, y, 62, RED);
    lines(l.pen);
    r.pen.save();
    r.pen.translate(-900, 0);
    lines(r.pen);
    r.pen.restore();
    for (const s of sides) s.t.needsUpdate = true;
  }
  paint();
  return {
    left, right,
    get pick() { return pick; },
    choose(n: number) { if (n === pick) return; pick = n; drawn = still() ? 1 : 0; fresh = true; },
    look() { seen = true; },
    step(dt: number) {
      if (!fresh && (!seen || drawn >= 1)) return false;
      fresh = false;
      drawn = Math.min(1, drawn + dt / 0.55);
      paint();
      return true;
    },
  };
}

/* ---------------- one bendable piece of paper, front and back ---------------- */
const N = 18; // enough to follow a page while it bends
function slip() {
  const g = new THREE.BufferGeometry(), n = (N + 1) ** 2, uv = new Float32Array(n * 4), idx: number[][] = [[], []];
  for (let f = 0; f < 2; f++) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) uv.set([f ? 1 - i / N : i / N, j / N], (f * n + j * (N + 1) + i) * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx[0].push(a, c, b, b, c, d);
    idx[1].push(n + a, n + b, n + c, n + b, n + d, n + c);
  }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex([...idx[0], ...idx[1]]);
  g.addGroup(0, idx[0].length, 0);
  g.addGroup(idx[0].length, idx[1].length, 1);
  return g;
}
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3();
function lay(m: THREE.Mesh, at: (a: number, b: number, out: THREE.Vector3) => void, normals = true) {
  const p = m.geometry.attributes.position as THREE.BufferAttribute, n = (N + 1) ** 2;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    at(i / N - 0.5, j / N - 0.5, v);
    const k = j * (N + 1) + i;
    p.setXYZ(k, v.x, v.y, v.z);
    p.setXYZ(k + n, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
  if (normals) m.geometry.computeVertexNormals();
}

export async function makeNotebook(still: () => boolean, piece: Piece): Promise<Held> {
  hand = getComputedStyle(document.documentElement).getPropertyValue("--hand").trim() || "cursive";
  await document.fonts.load(`400 60px ${hand.split(",")[0]}`).catch(() => {});

  const mat = (map: THREE.Texture | null, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.55, ...extra });
  const breath = () => new Promise((ok) => setTimeout(ok, 12)); // drawn a few at a time, so the page never stops answering
  const drawn: THREE.Texture[] = [];
  for (let s = 0; s < NOTEBOOK.length; s++) { drawn.push(heading(s)); await breath(); drawn.push(also(s)); await breath(); }
  const tally = makeTally(still);
  await breath();
  const pages = [...drawn, tally.left, tally.right].map((t) => mat(t, { vertexColors: true }));
  pages.slice(-2).forEach(redrawn);
  const book = makeBook({ w: W, h: H, pw: PW, ph: PH, cover: 0.0042, block: 0.0103, corner: 0.006, tilt: 5, gap: 0.0021, fold: 0.008, bend: 0.9, pieces: { base: [piece("nbBase")], cover: [piece("nbCover")], spine: piece("nbSpine") }, pages });
  const { group, point } = book;
  const materials: THREE.Material[] = [...pages];
  const own = <T extends THREE.Material>(m: T) => (materials.push(m), m);

  // a soft shadow for each note, since the lamp doesn't cast one up close
  const blot = sheet(64, 64, (c) => { c.shadowColor = c.fillStyle = "#000"; c.shadowBlur = 12; c.shadowOffsetX = 100; c.fillRect(-87, 13, 38, 38); }, false);
  const loose = (m: THREE.Material | THREE.Material[]) => { const o = book.add(group, slip(), m); o.frustumCulled = false; return o; };

  type Slip = { s: number; i: number; n: Note; k: number; from: number; to: number; t: number; x: number; z: number; size: number; r: number; lift: number; mesh: THREE.Mesh; shade: THREE.Mesh; dim: THREE.MeshBasicMaterial; back: THREE.MeshStandardMaterial };
  const slips: Slip[] = [];
  for (const [s, sec] of NOTEBOOK.entries()) {
    await breath();
    const rows = Math.ceil(sec.notes.length / 2), size = rows > 3 ? 0.0335 : 0.0405, step = (PH - 0.0275) / rows;
    slips.push(...sec.notes.map((n, i) => {
      const back = own(mat(null, { color: n.colour })), dim = own(new THREE.MeshBasicMaterial({ map: blot, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }));
      const mesh = loose([own(mat(frontOf(n, i))), back]), shade = loose([dim, dim]);
      return { s, i, n, k: 0, from: 0, to: 0, t: 1, x: PW * (i % 2 ? 0.735 : 0.275) + (seeded(i + s * 9) - 0.5) * 0.004, z: 0.0255 + step * (Math.floor(i / 2) + 0.5) + (seeded(i * 3 + s) - 0.5) * 0.002, size, r: (seeded(i * 7 + s * 3 + 1) - 0.5) * 0.13, lift: 0, mesh, shade, dim, back };
    }));
  }
  const inkBack = (p: Slip) => { if (!p.back.map) { p.back.map = backOf(p.n); p.back.color.set("#fff"); p.back.needsUpdate = true; } };
  const picked = NOTEBOOK.map(() => 0); // the note turned over in each section
  for (const p of slips) if (p.i === 0) { p.k = p.from = p.to = 1; inkBack(p); await breath(); }

  const tabs = TABS.map((_, s) => { const m = own(mat(tabOf(s))); return { s, z: PH / 2 + [-0.061, -0.0205, 0.02, 0.0605][s], mesh: loose([m, m]) }; });

  // what is stuck in the closed book: the notes and tabs slide in as it opens, and the band comes off to the right and goes round the back
  const band = piece("nbBand"), top = piece("nbTop"), side = piece("nbSide");
  group.add(band);
  book.right.add(top, side);

  let turnedNow = TABS.slice(1).map(() => 0), openNow = 0;
  const dirty = { on: true };
  /** Puts a slip where it belongs, wherever its page is. In the air it is a blend of both places, turning over. */
  function place(p: Slip) {
    const L = p.s * 2, R = L + 1, e = p.k, phi = Math.PI * e, c = Math.cos(phi), s = Math.sin(phi), size = THREE.MathUtils.lerp(p.size, BIG, e), turn = THREE.MathUtils.lerp(p.r, 0.055 * (p.i % 2 ? 1 : -1), e), ct = Math.cos(turn), st = Math.sin(turn);
    const curl = (0.0012 + p.lift * 0.007) * (1 - e * 0.5), high = s * 0.034;
    const at = (a: number, b: number, h: number, dx: number, dz: number, out: THREE.Vector3) => {
      const x = a * c * size, z = b * size, px = x * ct - z * st + dx, pz = x * st + z * ct + dz;
      if (e < 1) point(L, p.x + px, p.z + pz, h, out);
      if (e > 0) { point(R, HOME.x + px, HOME.z + pz, h, v2); if (e < 1) out.lerp(v2, e); else out.copy(v2); }
    };
    lay(p.mesh, (a, b, out) => {
      at(a, b, 0.0006 + curl * (b + 0.5) ** 2.2 + a * s * size, 0, 0, out);
      if (high) out.add(up.set(0, high, 0));
    });
    const off = 0.0009 + high * 0.35 + p.lift * 0.002;
    lay(p.shade, (a, b, out) => at(a * (1.6 + s * 0.3), b * (1.6 + s * 0.3), 0.0003, off * 0.8, off + size * 0.012, out), false);
    p.dim.opacity = 0.5 - s * 0.28;
  }
  function placeAll() {
    const seen = (s: number) => openNow > 0.04 && (s === 0 || turnedNow[s - 1] > 0) && turnedNow[s] < 1;
    for (const p of slips) { p.mesh.visible = p.shade.visible = seen(p.s); if (p.mesh.visible) place(p); }
    const k = Math.min(1, openNow / 0.3), slide = k * k * (3 - 2 * k), far = THREE.MathUtils.lerp(-0.003, OUT, slide);
    for (const t of tabs) {
      t.mesh.visible = k > 0;
      // a tab is stuck to its own section's page, so it crosses over with it
      const w = 0.0155, l = 0.038, back = t.s < LAST && turnedNow[t.s] > 0.5;
      lay(t.mesh, (a, b, out) => point(back ? t.s * 2 + 2 : t.s * 2 + 1, back ? -far + (0.5 + b) * w : PW + far - (b + 0.5) * w, t.z + a * l, 0.0001, out));
    }
    const off = Math.min(1, openNow / 0.42);
    band.position.set(0.034 * Math.min(1, off / 0.55) - 0.03 * Math.max(0, (off - 0.8) / 0.2), -0.03 * THREE.MathUtils.smoothstep(off, 0.5, 0.82), 0);
    band.visible = off < 1;
    top.position.z = 0.03 * slide;
    side.position.x = -0.022 * slide;
    top.visible = side.visible = k < 1;
  }

  const corners = (p: Slip): Mark => [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, b]) => { const j = (b + 0.5) * N, i = (a + 0.5) * N; return group.localToWorld(new THREE.Vector3().fromBufferAttribute(p.mesh.geometry.attributes.position as THREE.BufferAttribute, j * (N + 1) + i)); });

  return {
    ...book, w: W, h: H, room: W + 0.0135, thick: book.top + 0.005, materials,
    picked: (s) => (s === LAST ? tally.pick : picked[s]),
    seen(n, single) { if (single ? n === LAST * 2 + 1 : n >> 1 === LAST) tally.look(); },
    set(open, turned, way) {
      book.set(open, turned, way);
      openNow = open;
      turnedNow = turned;
      placeAll();
    },
    live(dt, hovered) {
      let moving = tally.step(dt) || dirty.on;
      dirty.on = false;
      for (const p of slips) {
        const want = hovered === `note${p.i}` && p.k === 0 && p.mesh.visible ? 1 : 0;
        if (Math.abs(want - p.lift) > 0.01) { p.lift += (want - p.lift) * Math.min(1, dt * 14); moving = true; } else p.lift = want;
        if (p.t < 1) {
          p.t = Math.min(1, p.t + dt / 0.85);
          p.k = THREE.MathUtils.lerp(p.from, p.to, p.t * p.t * (3 - 2 * p.t));
          if (p.t === 1) { p.k = p.to; if (!p.to && p.back.map) { p.back.map.dispose(); p.back.map = null; p.back.color.set(p.n.colour); p.back.needsUpdate = true; } }
          moving = true;
        }
      }
      return moving;
    },
    pick(section, note) {
      if (section === LAST) return tally.choose(note);
      if (picked[section] === note) return;
      for (const p of slips) if (p.s === section && (p.i === note || p.i === picked[section])) { if (p.i === note) inkBack(p); p.from = p.k; p.to = p.i === note ? 1 : 0; p.t = 0; }
      picked[section] = note;
      dirty.on = true;
    },
    marks(n, single) {
      const s = n >> 1, m: Record<string, Mark> = {};
      if (s === LAST) {
        const spot = (p: number, x: number, y: number, w: number, h: number) => book.area(p, (x / 900) * PW, (y / 1427) * PH, ((x + w) / 900) * PW, ((y + h) / 1427) * PH);
        if (!single || n % 2 === 0) { m.chart = spot(LAST * 2, 50, 190, 760, 1130); TALLY.forEach((_, i) => { m[`skill${i}`] = spot(LAST * 2, 56, skillY(i), 650, 104); }); }
        if (!single || n % 2 === 1) { m.chartB = spot(LAST * 2 + 1, 100, 60, 740, 1200); PLACES.forEach((_, i) => { m[`place${i}`] = spot(LAST * 2 + 1, 262, placeY(i), 560, 94); }); }
      }
      if (!single || n % 2 === 0) for (const p of slips) if (p.s === s && p.i !== picked[s]) m[`note${p.i}`] = corners(p);
      if (!single || n % 2 === 1) {
        if (s < LAST && NOTEBOOK[s].notes[picked[s]].link.href) m.link = book.area(n | 1, HOME.x - BIG * 0.45, HOME.z + BIG * 0.27, HOME.x + BIG * 0.36, HOME.z + BIG * 0.46);
        for (const t of tabs) if (t.s !== s) { const over = t.s < s; if (!single || !over) m[`tab${t.s}`] = book.area(over ? t.s * 2 + 2 : t.s * 2 + 1, over ? -OUT : PW, t.z - 0.019, over ? 0 : PW + OUT, t.z + 0.019); }
      }
      return m;
    },
  };
}
