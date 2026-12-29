/*
 * The ID card. It lives in the clear window sewn into the lining of the lid, and slides out of the side of it when you take it. In your
 * hands it turns over: who I am on the front, awards and certificates on the back.
 * Local axes match the case: x right, y towards the reader, z down the page. The card is W by H of its own units (U metres each).
 */
import * as THREE from "three";
import { redrawn, type Held, type Mark } from "./book";
import { AWARDS, CERTIFICATES, ID } from "@/lib/badges";
import { PROFILE } from "@/lib/portfolio";

const W = 332, H = 455, U = 0.072 / W, CARD = { x: 17, y: 17, w: 298, h: 421 }, SHARP = 4;
const PAPER = "#fff8e6", INK = "#0b2560", RED = "#b33a24", SKY = "#a9bcc0", QUIET = "#25325a";
/** Where its middle lies in the lid. The window in lid.glb is built round the same point. */
export const CARD_AT = [-0.2235, 0.1236, -0.2585] as const;

type IdCard = Held & {
  packed: THREE.Object3D;
  ready: Promise<unknown>;
  /** Which side is up when it is picked up. */
  start(back: boolean): void;
};

const mix = THREE.MathUtils.lerp;

/** Turning something over, slowly enough to follow. */
export function turner(pose: (angle: number) => void) {
  let back = false, angle = 0, move: { t: number; from: number; to: number } | null = null;
  const set = (a: number) => { angle = a; pose(a); }, ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return {
    back: () => back,
    go() { back = !back; move = { t: 0, from: angle, to: back ? Math.PI : 0 }; },
    start(b: boolean) { back = b; move = null; set(b ? Math.PI : 0); },
    live(dt: number) {
      if (!move) return false;
      move.t = Math.min(1, move.t + dt / 0.9);
      set(mix(move.from, move.to, ease(move.t)));
      if (move.t >= 1) move = null;
      return true;
    },
  };
}

function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  return s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
}
const picture = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export function makeCard(onDraw: () => void): IdCard {
  const css = getComputedStyle(document.documentElement), say = css.getPropertyValue("--say") || "sans-serif", big = css.getPropertyValue("--big") || "serif";
  const sheet = (w: number, h: number) => {
    const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
    canvas.width = w * SHARP;
    canvas.height = h * SHARP;
    const map = new THREE.CanvasTexture(canvas);
    map.flipY = false;
    map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.78, envMapIntensity: 0.8, shadowSide: THREE.DoubleSide });
    redrawn(m);
    return { c, map, m };
  };
  const front = sheet(CARD.w, CARD.h), back = sheet(CARD.w, CARD.h);
  let face: HTMLImageElement | null = null;

  /* ---------------- drawing ---------------- */
  type Pen = CanvasRenderingContext2D;
  const type = (c: Pen, size: number, font: "big" | "say" | "bold" = "say", colour = INK) => { c.font = font === "big" ? `400 ${size}px ${big}` : `${font === "bold" ? 700 : 500} ${size}px ${say}`; c.fillStyle = colour; };
  function begin(s: ReturnType<typeof sheet>) {
    s.c.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    s.c.textBaseline = "alphabetic";
    s.c.textAlign = "left";
    s.c.fillStyle = PAPER;
    s.c.fillRect(0, 0, CARD.w, CARD.h);
    s.map.needsUpdate = true;
    return s.c;
  }
  /** The firm's mark: a small lantern. */
  function lantern(c: Pen, x: number, y: number, k: number) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    c.lineWidth = 2.4;
    c.strokeStyle = PAPER;
    c.beginPath(); c.arc(9, 5, 4, Math.PI, 0); c.stroke();
    c.fillStyle = PAPER;
    c.beginPath(); c.roundRect(2, 5, 14, 3.4, 1.4); c.roundRect(2, 21, 14, 3.4, 1.4); c.fill();
    c.fillStyle = "#fcc21f";
    c.beginPath(); c.roundRect(3.6, 9.6, 10.8, 10.2, 2); c.fill();
    c.restore();
  }
  function inkFront() {
    const c = begin(front), w = CARD.w, top = 46, foot = 262;
    c.fillStyle = INK;
    c.fillRect(0, 0, w, top);
    lantern(c, 16, 10, 1.05);
    type(c, 20, "big", PAPER);
    c.fillText(ID.firm, 43, 30);
    // the portrait, to the edges, with a stripe for the kind of pass
    c.fillStyle = SKY;
    c.fillRect(0, top, w, foot - top);
    if (face) { const tall = foot - top, k = Math.max((w - 38) / face.width, tall / face.height) * 1.02; c.save(); c.beginPath(); c.rect(0, top, w, tall); c.clip(); c.drawImage(face, 38 + (w - 38 - face.width * k) / 2, top, face.width * k, face.height * k); c.restore(); }
    c.fillStyle = RED;
    c.fillRect(0, top, 38, foot - top);
    c.save();
    c.translate(26.5, foot - 14);
    c.rotate(-Math.PI / 2);
    type(c, 21, "big", PAPER);
    c.fillText("Staff", 0, 0);
    c.restore();
    type(c, 41, "big");
    c.fillText(ID.name.join(" "), 17, 303);
    type(c, 18.5, "bold");
    c.fillText(ID.role, 18, 328);
    c.fillStyle = INK;
    c.fillRect(18, 341, w - 36, 1.5);
    [["No.", ID.number, 18], ["Since", ID.since, 124], ["Until", ID.till, 200]].forEach(([k, v, x]) => {
      type(c, 12, "say", QUIET); c.fillText(k as string, x as number, 357);
      type(c, 17, "bold"); c.fillText(v as string, x as number, 375);
    });
    let x = 18; // a barcode, always the same one
    for (let i = 0; x < w - 20; i++) { const n = Math.sin(i * 91.7 + 4.2) * 43758.5, r = n - Math.floor(n), wide = r < 0.42 ? 1.3 : r < 0.76 ? 2.4 : 3.9; c.fillStyle = INK; c.fillRect(x, 386, wide, 24); x += wide + (r * 7.7 % 1 < 0.5 ? 1.5 : 2.8); }
  }
  function inkBack() {
    const c = begin(back), w = CARD.w;
    c.fillStyle = "#17171b";
    c.fillRect(0, 18, w, 38);
    let y = 90;
    for (const [head, list] of [["Awards", AWARDS], ["Certificates", CERTIFICATES]] as const) {
      type(c, 23, "big");
      c.fillText(head, 18, y);
      y += 8;
      for (const b of list) {
        c.fillStyle = INK;
        c.fillRect(18, y, w - 36, 1.2);
        type(c, 17, "bold"); c.fillText(b.title, 18, y + 19);
        type(c, 14.5, "say", QUIET); c.fillText(b.from, 18, y + 36);
        type(c, 17, "bold"); c.textAlign = "right"; c.fillText(b.when, w - 18, y + 19); c.textAlign = "left";
        y += 44;
      }
      y += 25;
    }
    type(c, 13, "say", QUIET);
    c.fillText(`Found it? ${PROFILE.email}`, 18, CARD.h - 10);
  }

  /* ---------------- the parts ---------------- */
  const frame = new THREE.MeshStandardMaterial({ color: "#214a86", roughness: 0.6, envMapIntensity: 0.7 });
  const film = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.12, envMapIntensity: 1, transparent: true, opacity: 0.03, side: THREE.DoubleSide, depthWrite: false });
  const flat = (w: number, h: number, m: THREE.Material, up = true) => {
    const g = new THREE.PlaneGeometry(w * U, h * U).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const o = new THREE.Mesh(g, m);
    if (!up) o.rotation.z = Math.PI;
    return o;
  };
  const box = rounded(W * U, H * U, 24 * U);
  const pane = new THREE.Path(rounded((CARD.w - 6) * U, (CARD.h - 6) * U, 11 * U).getPoints(10).map((p) => new THREE.Vector2(p.x, p.y - (CARD.y + CARD.h / 2 - H / 2) * U)));
  box.holes.push(pane);
  const thick = 0.0032, sleeve = new THREE.ExtrudeGeometry(box, { depth: thick - 0.0016, bevelSize: 0.0009, bevelThickness: 0.0008, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -thick / 2 + 0.0008).rotateX(-Math.PI / 2);
  const cardZ = (CARD.y + CARD.h / 2 - H / 2) * U;

  function build(shadows: boolean) {
    const group = new THREE.Group(), badge = new THREE.Group();
    const a = flat(CARD.w, CARD.h, front.m), b = flat(CARD.w, CARD.h, back.m, false), gloss = [flat(CARD.w, CARD.h, film), flat(CARD.w, CARD.h, film, false)];
    a.position.set(0, 0.0003, cardZ);
    b.position.set(0, -0.0003, cardZ);
    gloss.forEach((g, i) => { g.position.set(0, i ? -0.0009 : 0.0009, cardZ); g.renderOrder = 3; });
    const case1 = new THREE.Mesh(sleeve, frame);
    badge.add(case1, a, b, ...gloss);
    group.add(badge);
    group.traverse((m) => { if (m instanceof THREE.Mesh) { m.castShadow = shadows && m.material !== film; m.receiveShadow = m.material !== film; } });
    return { group, badge };
  }
  const lid = build(true), mine = build(false);

  const ready = Promise.all([
    picture("/case/john.webp").then((i) => { face = i; }),
    ...[`700 20px ${say.split(",")[0]}`, `500 20px ${say.split(",")[0]}`, `400 20px ${big.split(",")[0]}`].map((f) => document.fonts.load(f)),
  ]).then(() => { inkFront(); inkBack(); onDraw(); }, () => {});
  inkFront();
  inkBack();

  const flip = turner((a) => { mine.badge.rotation.z = a; });
  const on = (o: THREE.Object3D): Mark => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => o.localToWorld(new THREE.Vector3((i - 0.5) * W * U, 0, (j - 0.5) * H * U)));

  const held: IdCard = {
    group: mine.group, packed: lid.group, ready, w: W * U, h: H * U, room: W * U, thick: 0, leaves: 0, solid: true, tilt: 0, words: [70, 60], fill: [0.7, 0.84],
    materials: [front.m, back.m, frame, film],
    set: () => {},
    page: () => [],
    marks: () => ({ badge: on(mine.badge) }),
    pick: () => flip.go(),
    picked: () => +flip.back(),
    live: flip.live,
    start: flip.start,
  };
  return held;
}
