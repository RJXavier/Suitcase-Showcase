/*
 * The controller: a scanned Xbox pad, thumbed smooth, with new buttons, sticks and d-pad
 * standing in its wells, so each can move. Local axes match the case: x right, y out of the face, z towards the reader.
 */
import * as THREE from "three";
import type { Held, Mark, Piece } from "./book";
import { dress, type Stuff } from "./film";

const MM = 0.153 / 155.817;
/** Where each control sits on the scan, and which way its patch of the face points. */
const SPOT = {
  y: { at: [0.03888, 0.05166, -0.03105], n: [0.1375, 0.9905, 0.0031], r: 5.2 },
  b: { at: [0.049, 0.04933, -0.02064], n: [0.3052, 0.9523, -0.0032], r: 5.2 },
  a: { at: [0.03869, 0.05123, -0.01053], n: [0.1082, 0.9931, 0.0445], r: 5.2 },
  x: { at: [0.02838, 0.05228, -0.02074], n: [0.0265, 0.999, 0.0349], r: 5.2 },
  guide: { at: [0.0001, 0.05172, -0.03655], n: [0.0007, 0.9928, -0.12], r: 6.1 },
  view: { at: [-0.01076, 0.05244, -0.02074], n: [0.0007, 0.9994, 0.0359], r: 2.9 },
  menu: { at: [0.011, 0.05245, -0.02074], n: [-0.001, 0.9994, 0.0359], r: 2.9 },
  ls: { at: [-0.03849, 0.05301, -0.02104], n: [-0.0134, 0.9993, -0.0359], r: 9 },
  rs: { at: [0.01964, 0.05361, 0.00194], n: [-0.0053, 0.9989, -0.0476], r: 9 },
  dpad: { at: [-0.01964, 0.05064, 0.00371], n: [-0.0049, 0.9952, 0.0979], r: 11.8 },
} as const;
export type PadPart = keyof typeof SPOT;
type Pad = Held & {
  press(p: PadPart, on: boolean): void;
  lean(p: "ls" | "rs" | "dpad", x: number, y: number): void;
  light(on: boolean): void;
  rumble(): void;
};

function face(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** A turned shape from [radius, height] pairs in mm, with its picture laid flat on top. */
function turned(profile: [number, number][], r: number, around = 48, tooth = 0) {
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * MM, y * MM)).reverse(), around);
  const p = g.attributes.position, uv = g.attributes.uv, row = profile.length;
  for (let i = 0; i < p.count; i++) {
    if (tooth && profile[row - 1 - (i % row)][0] > r - 0.5 && Math.floor(i / row) % 2) { p.setX(i, p.getX(i) * (1 - tooth)); p.setZ(i, p.getZ(i) * (1 - tooth)); }
    uv.setXY(i, p.getX(i) / (r * 2 * MM) + 0.5, 0.5 - p.getZ(i) / (r * 2 * MM));
  }
  g.computeVertexNormals();
  return g;
}
const dome = (r: number, h: number): [number, number][] => [...Array.from({ length: 9 }, (_, i): [number, number] => { const k = i / 8; return [r * 0.93 * k, h - (h - 1.35) * k ** 2.4 * 0.9]; }), [r * 0.985, 1.1], [r, 0.75], [r, -0.9]];

export function makePad(tiles: Record<Stuff, THREE.Texture>, piece: Piece, keep: { value: number }): Pad {
  const mat = (color: string, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => dress(new THREE.MeshStandardMaterial({ color, roughness, ...extra }), { stuff: "paint", tiles, tone: 0.35, depth: 0.22, fine: 2, keep });
  const group = new THREE.Group(), all = new THREE.Group();
  group.add(all);
  const dark = mat("#a8946a", 0.8);
  all.add(piece("padBody"));
  const materials: THREE.Material[] = [dark];
  const font = getComputedStyle(document.documentElement).getPropertyValue("--big").trim() || "sans-serif";
  type Part = { move: THREE.Group; down: number; to: number; x: number; y: number; tx: number; ty: number; deep: number; swing: number };
  const parts = {} as Record<PadPart, Part>;
  const add = (k: PadPart, deep: number, swing = 0) => {
    const s = SPOT[k], seat = new THREE.Group(), move = new THREE.Group();
    seat.position.fromArray(s.at);
    seat.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, new THREE.Vector3().fromArray(s.n).normalize());
    seat.add(move);
    all.add(seat);
    parts[k] = { move, down: 0, to: 0, x: 0, y: 0, tx: 0, ty: 0, deep, swing };
    return { seat, move };
  };
  const put = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y * MM; to.add(o); return o; };
  const disc = (r: number) => new THREE.CircleGeometry(r * MM, 48).rotateX(-Math.PI / 2);

  for (const [k, colour, ink] of [["a", "#1d7a35", "#fff8e6"], ["b", "#c4202c", "#fff8e6"], ["x", "#1a57b8", "#fff8e6"], ["y", "#ffc21a", "#0b2560"]] as const) {
    const { seat, move } = add(k, 1.1), m = mat("#ffffff", 0.5, { map: face(256, (c) => {
      c.fillStyle = colour;
      c.fillRect(0, 0, 256, 256);
      c.font = `400 168px ${font}`;
      c.textAlign = "center";
      c.fillStyle = ink;
      c.fillText(k.toUpperCase(), 128, 187);
    }) });
    materials.push(m);
    put(seat, turned([[0, 0.5], [5.2, 0.5], [5.45, 0.4], [5.55, 0.2], [5.55, -1.5]], 5.55), dark);
    put(move, turned(dome(5.4, 4), 5.4), m);
  }
  for (const k of ["view", "menu"] as const) {
    const { seat, move } = add(k, 0.5), m = mat("#ffffff", 0.6, { map: face(128, (c) => {
      c.fillStyle = "#18203a";
      c.fillRect(0, 0, 128, 128);
      c.strokeStyle = "#fff8e6";
      c.lineWidth = 7;
      if (k === "menu") for (const y of [46, 64, 82]) { c.beginPath(); c.moveTo(40, y); c.lineTo(88, y); c.stroke(); }
      else { c.strokeRect(58, 56, 32, 28); c.beginPath(); c.moveTo(48, 70); c.lineTo(38, 70); c.lineTo(38, 42); c.lineTo(72, 42); c.lineTo(72, 48); c.stroke(); }
    }) });
    materials.push(m);
    put(seat, disc(3.15), dark, 0.1);
    put(move, turned(dome(3.1, 2.5), 3.1, 36), m);
  }
  // the home button, which lights up when the pad wakes
  const mark = face(256, (c) => {
    c.fillStyle = "#bb5a20";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#fff8e6";
    for (const s of [1, -1]) { c.beginPath(); c.moveTo(128 - s * 84, 34); c.quadraticCurveTo(128 - s * 20, 74, 128 + s * 82, 222); c.lineTo(128 + s * 60, 240); c.quadraticCurveTo(128 - s * 26, 112, 128 - s * 104, 62); c.fill(); }
  });
  const guide = mat("#ffffff", 0.55, { map: mark, emissive: "#ffffff", emissiveMap: mark, emissiveIntensity: 0 });
  materials.push(guide);
  { const { seat, move } = add("guide", 0.3); put(seat, disc(6.4), dark, 0.42); put(move, turned([[0, 2.4], [3, 2.2], [5.2, 1.5], [6, 0.8], [6.1, 0]], 6.1), guide); }
  // the sticks and the cross stand straight up in the scan, so they are turned back out of the tilt of their seats
  for (const [k, name, deep, swing] of [["ls", "padStick", 0.8, 17], ["rs", "padStick", 0.8, 17], ["dpad", "padDpad", 0.5, 5]] as const) {
    const { seat, move } = add(k, deep, swing), o = piece(name);
    o.position.set(0, 0, 0);
    o.quaternion.copy(seat.quaternion).invert();
    move.add(o);
  }

  let glow = 0, glowTo = 0, shake = 0;
  const ends = (k: PadPart, grow = 1): Mark => { const s = SPOT[k], r = s.r * MM * grow; return [[-r, -r], [r, -r], [-r, r], [r, r]].map(([x, z]) => all.localToWorld(new THREE.Vector3(s.at[0] + x, s.at[1] + 2.5 * MM, s.at[2] + z))); };
  const w = 0.153, h = 0.106;
  return {
    group, w, h, room: w, fill: [0.8, 0.6], words: [50, 0.56], thick: 0.05, leaves: 0, solid: true, materials,
    set() {},
    page: () => [],
    marks() {
      const m: Record<string, Mark> = { padBox: [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]].map(([x, z]) => all.localToWorld(new THREE.Vector3(x, 0.03, z))) };
      for (const k of Object.keys(SPOT) as PadPart[]) m[k] = ends(k, k.length === 1 ? 1 : 1.1);
      return m;
    },
    press(p, on) { parts[p].to = on ? 1 : 0; },
    lean(p, x, y) { const l = Math.max(1, Math.hypot(x, y)); parts[p].tx = x / l; parts[p].ty = y / l; },
    light(on) { glowTo = on ? 1 : 0; },
    rumble() { shake = 1; },
    live(dt, hovered) {
      let moving = false;
      const chase = (from: number, to: number, speed: number) => { if (Math.abs(to - from) < 0.004) return to; moving = true; return from + (to - from) * Math.min(1, dt * speed); };
      for (const k in parts) {
        const p = parts[k as PadPart];
        p.down = chase(p.down, Math.max(p.to, hovered === k ? 0.3 : 0), 32);
        p.x = chase(p.x, p.tx, 20);
        p.y = chase(p.y, p.ty, 20);
        p.move.position.y = -p.down * p.deep * MM;
        p.move.rotation.set(THREE.MathUtils.degToRad(p.y * p.swing), 0, THREE.MathUtils.degToRad(-p.x * p.swing));
      }
      guide.emissiveIntensity = (glow = chase(glow, glowTo, 5)) * 0.35;
      if (shake > 0) {
        shake = Math.max(0, shake - dt / 0.55);
        moving = true;
        all.position.set(Math.sin(shake * 95) * 0.0009 * shake, 0, Math.cos(shake * 81) * 0.0006 * shake);
        all.rotation.y = Math.sin(shake * 70) * 0.006 * shake;
      }
      return moving;
    },
  };
}
