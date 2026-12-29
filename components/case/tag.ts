/*
 * The luggage tag: tucked under the case with its edge showing. In your hands it turns over: whose case this is, and what to do if you find it.
 * Its frame is a model; the words are drawn here. Local axes: x along the tag, y towards the reader, z down it.
 */
import * as THREE from "three";
import { redrawn, type Held, type Mark } from "./book";
import { TAG } from "@/lib/badges";
import { PROFILE } from "@/lib/portfolio";
import { turner } from "./card";

export const TAG_SIZE = 0.78; // of what it was modelled at: as big as fits beside the case
const W = 0.165, H = (0.165 * 560) / 900, PX = [1320, 821] as const, FACE = 0.0037;
const PAPER = "#fff8e6", INK = "#0b2560", RED = "#b33a24";
/** The loop of strap through its eyelet: tucked up by the case's side, and lying loose in your hands. */
const REST = [[-0.097, 0.003, 0], [-0.108, 0.009, 0.01], [-0.117, 0.036, 0.006], [-0.12, 0.066, -0.01], [-0.118, 0.0805, -0.0215], [-0.113, 0.068, -0.014], [-0.106, 0.036, 0.004], [-0.099, 0.012, 0.008]];
const HAND = [[-0.097, 0.004, 0], [-0.118, 0.007, -0.004], [-0.142, 0.003, -0.018], [-0.166, 0.002, -0.02], [-0.18, 0.002, -0.003], [-0.168, 0.002, 0.014], [-0.142, 0.003, 0.014], [-0.118, 0.004, 0.005]];

type Tag = Held & { packed: THREE.Group; ready: Promise<unknown>; start(back: boolean): void };

export function makeTag(model: THREE.Object3D, strap: THREE.Material, onDraw: () => void): Tag {
  const css = getComputedStyle(document.documentElement), say = css.getPropertyValue("--say") || "sans-serif", big = css.getPropertyValue("--big") || "serif";
  const sheet = (ink: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
    [canvas.width, canvas.height] = PX;
    const map = new THREE.CanvasTexture(canvas);
    map.flipY = false;
    map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.78, envMapIntensity: 0.8, shadowSide: THREE.DoubleSide });
    redrawn(m);
    const paint = () => { c.fillStyle = PAPER; c.fillRect(0, 0, ...PX); ink(c); map.needsUpdate = true; };
    return { m, paint };
  };
  const line = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, heavy = false, colour = INK) => { c.font = heavy ? `400 ${size}px ${big}` : `600 ${size}px ${say}`; c.fillStyle = colour; c.fillText(text, x, y); return c.measureText(text).width; };
  const band = (c: CanvasRenderingContext2D, colour: string, text: string) => { c.fillStyle = colour; c.fillRect(0, 0, PX[0], 196); line(c, text, 70, 128, 82, true, PAPER); };
  // the lower half is what shows while it is tucked away, so the name goes there
  const front = sheet((c) => { band(c, RED, TAG.front); c.font = `400 200px ${big}`; line(c, PROFILE.name, 70, 520, Math.min(230, (200 * (PX[0] - 150)) / c.measureText(PROFILE.name).width), true); line(c, TAG.home, 74, 690, 84); });
  let mailWide = 700;
  const back = sheet((c) => {
    band(c, "#7b46b5", TAG.back);
    TAG.lines.forEach((t, i) => line(c, t, 70, 334 + i * 96, 74));
    mailWide = line(c, PROFILE.email, 70, 690, 96, true);
    c.fillStyle = INK;
    c.fillRect(70, 712, mailWide, 8);
  });
  const paint = () => { front.paint(); back.paint(); onDraw(); };
  paint();
  const ready = Promise.all([document.fonts.load(`400 20px ${big.split(",")[0]}`), document.fonts.load(`600 20px ${say.split(",")[0]}`)]).then(paint, () => {});

  const face = (m: THREE.Material, up: boolean) => {
    const g = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const o = new THREE.Mesh(g, m);
    if (!up) o.rotation.x = Math.PI; // the same way the tag turns over, so it reads upright
    o.position.y = up ? FACE : -FACE - 0.0009; // clear of the lumps in the leather
    o.receiveShadow = true;
    return o;
  };
  const LONG = 40, ROUND = 8, THICK = 0.0032;
  function build() {
    const group = new THREE.Group(), turns = new THREE.Group(), body = model.clone();
    body.position.set(0, 0, 0);
    const g = new THREE.TorusGeometry(1, 0.1, ROUND, LONG), loop = new THREE.Mesh(g, strap); // only its grid is used: the points are set below
    loop.castShadow = true;
    loop.frustumCulled = false;
    turns.add(body, face(front.m, true), face(back.m, false), loop);
    turns.scale.setScalar(TAG_SIZE);
    group.add(turns);
    let was = -1;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(), up = new THREE.Vector3(0.3, 1, 0.2).normalize();
    function shape(k: number) {
      if (k === was) return;
      was = k;
      const curve = new THREE.CatmullRomCurve3(REST.map((r, i) => new THREE.Vector3(...(r as [number, number, number])).lerp(p.set(...(HAND[i] as [number, number, number])), k)), true), at = g.attributes.position, nm = g.attributes.normal;
      for (let i = 0; i <= LONG; i++) {
        const c = curve.getPoint((i % LONG) / LONG), d = curve.getTangent((i % LONG) / LONG);
        s.crossVectors(d, up).normalize();
        u.crossVectors(s, d);
        for (let j = 0; j <= ROUND; j++) {
          const a = (j / ROUND) * Math.PI * 2;
          n.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a));
          p.copy(c).addScaledVector(s, Math.cos(a) * THICK * 1.25).addScaledVector(u, Math.sin(a) * THICK * 0.7);
          const q = j * (LONG + 1) + i;
          at.setXYZ(q, p.x, p.y, p.z);
          nm.setXYZ(q, n.x, n.y, n.z);
        }
      }
      at.needsUpdate = nm.needsUpdate = true;
    }
    shape(0);
    return { group, turns, shape };
  }
  const lying = build(), mine = build(), flip = turner((a) => { mine.turns.rotation.x = a; });
  const corner = (x: number, y: number) => mine.turns.localToWorld(new THREE.Vector3((0.5 - x / PX[0]) * -W, -FACE, -(y / PX[1] - 0.5) * H)); // a point on its back
  return {
    group: mine.group, packed: lying.group, ready, w: 0.23 * TAG_SIZE, h: 0.13 * TAG_SIZE, room: 0.23 * TAG_SIZE, thick: 0, leaves: 0, solid: true, tilt: 0, words: [70, 60], fill: [0.52, 0.62],
    materials: [front.m, back.m],
    set(k) { mine.shape(k); },
    page: () => [],
    marks: () => {
      const all: Record<string, Mark> = { badge: [[-0.105, -0.064], [0.105, -0.064], [-0.105, 0.064], [0.105, 0.064]].map(([x, z]) => mine.turns.localToWorld(new THREE.Vector3(x, 0, z))) };
      if (flip.back()) all.mail = [corner(50, 590), corner(90 + mailWide, 590), corner(50, 740), corner(90 + mailWide, 740)];
      return all;
    },
    pick: () => flip.go(),
    picked: () => +flip.back(),
    live: flip.live,
    start: flip.start,
  };
}
