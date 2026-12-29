/*
 * A small bound book that opens and turns its pages: two covers, a block of paper and some loose leaves.
 * Local axes match the case: x right, y towards the reader, z down the page. The spine is at x = 0.
 *
 * Pages count from 0. Page 0 is inside the front cover, the last one tops the block,
 * and leaf k carries page 2k+1 on its front and 2k+2 on its back.
 */
import * as THREE from "three";

export type Mark = THREE.Vector3[]; // corners of something you can click, in the world
/** What the case needs to know about a book to put it in someone's hands. */
export type Held = {
  group: THREE.Group;
  w: number;
  h: number;
  room: number; // width to leave for one page on a phone, tabs included
  thick: number;
  leaves: number;
  /** open: 0 shut, 1 open. turned: per leaf, 0 on the right, 1 on the left. way: 1 turning on, -1 turning back. */
  set(open: number, turned: number[], way: number): void;
  page(n: number): Mark;
  marks(n: number, single: boolean): Record<string, Mark>;
  materials: THREE.Material[];
  solid?: boolean; // one piece, nothing to open: its group sits at its middle, not at a spine
  /* for solid things only */
  tilt?: number; // how far it leans back when held, in degrees
  words?: [number, number]; // on an upright screen, pixels kept free above and below it, or a share of the height
  fill?: [number, number]; // on a wide one, how much of the width and height it may take
  tallest?: number; // on a phone held sideways, its share of the width: it hangs off the bottom instead of shrinking
  /* for pages you can tap: what is chosen on a spread, and which pages are in view */
  pick?(spread: number, n: number): void;
  picked?: (spread: number) => number;
  seen?(page: number, single: boolean): void;
  first?: number; // where it starts, if that isn't page 0: a paper has no cover to turn first
  answer?(page: number): number; // on a phone, the page that shows what a tap on this one did
  /** Small movements of its own. Returns true while something still moves. */
  live?(dt: number, hovered: string | null): boolean;
};
type Spec = {
  w: number; h: number; // covers
  pw: number; ph: number; // pages
  cover: number; block: number; corner: number;
  tilt: number; // how far each half leans in, in degrees
  gap: number; // room between leaves when open
  fold: number; // reach of the shade by the spine
  bend: number;
  loose?: boolean; // sheets on their own: no spine, and all four corners rounded
  /** The very pieces that lie in the case: what stays under the pages, the cover that opens, and the spine. */
  pieces?: { base: THREE.Object3D[]; cover: THREE.Object3D[]; spine: THREE.Object3D };
  front?: THREE.Material; skin?: THREE.Material; edge?: THREE.Material; // or, for plain sheets of paper, just what they are made of
  pages: THREE.MeshStandardMaterial[];
};

/** Hands out another copy of one of the pieces in hand.glb. */
export type Piece = (name: string) => THREE.Mesh;

/** A flat board with its two outer corners rounded, or all four. */
export function board(w: number, h: number, t: number, r: number, all = false) {
  const q = all ? r : 0, s = new THREE.Shape().moveTo(q, -h / 2).lineTo(w - r, -h / 2).absarc(w - r, -h / 2 + r, r, -Math.PI / 2, 0, false).lineTo(w, h / 2 - r).absarc(w - r, h / 2 - r, r, 0, Math.PI / 2, false).lineTo(q, h / 2);
  if (all) s.absarc(r, h / 2 - r, r, Math.PI / 2, Math.PI, false).lineTo(0, -h / 2 + r).absarc(r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w, p.getZ(i) / h + 0.5);
  return g;
}

/**
 * For pages that are drawn again while you watch. Sending a picture to the graphics card as sRGB takes about 75 ms here and
 * as plain numbers 3 ms, so these go plain and the shader turns the colours back, the way three.js does it for video.
 */
export function redrawn(m: THREE.MeshStandardMaterial) {
  m.map!.colorSpace = THREE.NoColorSpace;
  m.defines = { ...m.defines, DECODE_VIDEO_TEXTURE: "" };
}

export function makeBook(b: Spec) {
  const { pw, ph, corner, pages } = b, leaves = pages.length / 2 - 1, top = b.cover + b.block, tilt = THREE.MathUtils.degToRad(b.tilt);
  const group = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group();
  // columns across a page, closer together at the rounded corners
  const near = b.loose ? corner : 0;
  const cols = [...(near ? [0, 0.03, 0.1, 0.25, 0.45, 0.7].map((k) => k * near) : []), ...Array.from({ length: 23 }, (_, i) => near + (i / 22) * (pw - corner - near)), ...[0.3, 0.55, 0.75, 0.9, 0.97, 1].map((k) => pw - corner + corner * k)];
  const reach = (s: number) => ph / 2 - (s < near ? near - Math.sqrt(near ** 2 - (near - s) ** 2) : s > pw - corner ? corner - Math.sqrt(Math.max(0, corner ** 2 - (s - pw + corner) ** 2)) : 0);

  /** One side of a page. `back` is the side you see after it has been turned. */
  function side(back: boolean) {
    const g = new THREE.BufferGeometry(), n = cols.length;
    const pos = new Float32Array(n * 6), nor = new Float32Array(n * 6), uv = new Float32Array(n * 4), col = new Float32Array(n * 6), idx: number[] = [];
    cols.forEach((s, i) => {
      const dim = 1 - 0.42 * Math.exp(-s / b.fold);
      for (const j of [0, 1]) {
        const z = (j ? 1 : -1) * reach(s), k = i * 2 + j;
        pos.set([s, 0, z], k * 3);
        nor.set([0, back ? -1 : 1, 0], k * 3);
        uv.set([back ? 1 - s / pw : s / pw, z / ph + 0.5], k * 2);
        col.set([dim, dim, dim], k * 3);
      }
      if (i) { const a = i * 2 - 2; idx.push(...(back ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 1, a + 2, a + 1, a + 3, a + 2])); }
    });
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }
  const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; to.add(o); return o; };

  const own = b.pieces, front = b.front!, skin = b.skin!, edge = b.edge!;
  if (own) {
    right.add(...own.base);
    for (const o of own.base) { // the block was pressed by hand, so its top is a little uneven: keep it under the last page
      const p = o instanceof THREE.Mesh ? (o.geometry.attributes.position as THREE.BufferAttribute) : null;
      if (p) { for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), top - 0.0005)); p.needsUpdate = true; }
    }
  }
  else {
    add(right, board(b.w, b.h, b.cover, corner, b.loose), [skin, skin]);
    add(right, board(pw, ph, b.block - 0.0002, corner, b.loose), [edge, edge], b.cover);
  }
  add(right, side(false), pages[pages.length - 1], top - 0.00015);
  if (own) for (const o of own.cover) { o.position.y = 0.0004; left.add(o); }
  else add(left, board(b.w, b.h, b.cover, corner, b.loose), [front, skin]);
  add(left, side(true), pages[0], -0.0001);
  if (own) group.add(own.spine);
  else if (!b.loose) add(group, new THREE.BoxGeometry(0.0009, top, b.h).translate(-0.0004, top / 2, 0), skin);
  left.position.y = top;
  group.add(left, right);
  const leaf = Array.from({ length: leaves }, (_, k) => {
    const faces = [add(group, side(false), pages[k * 2 + 1]), add(group, side(true), pages[k * 2 + 2])];
    for (const f of faces) f.frustumCulled = false;
    return { faces, x: new Float32Array(cols.length), y: new Float32Array(cols.length), a: new Float32Array(cols.length) };
  });

  let cover = 0, rest = 0;
  function set(open: number, turned: number[], way: number) {
    cover = (Math.PI - tilt) * open;
    rest = tilt * open;
    left.rotation.z = cover;
    right.rotation.z = rest;
    if (own) own.spine.scale.y = 1 - 0.55 * THREE.MathUtils.smoothstep(open, 0, 0.28); // pressed flat, so it doesn't come up between the pages
    let busy = 0;
    leaf.forEach((l, k) => {
      const t = turned[k], arc = Math.sin(Math.PI * t) * b.bend * way, onR = (leaves - k) * b.gap * (b.loose ? 1 : open) + 0.00006, onL = (k + 1) * b.gap * open + 0.00012;
      busy = Math.max(busy, Math.sin(Math.PI * t));
      let x = THREE.MathUtils.lerp(-Math.sin(rest) * onR, Math.sin(cover) * onL, t), y = top + THREE.MathUtils.lerp(Math.cos(rest) * onR, -Math.cos(cover) * onL, t), s0 = 0;
      const p = l.faces.map((f) => f.geometry.attributes.position as THREE.BufferAttribute), n = l.faces.map((f) => f.geometry.attributes.normal as THREE.BufferAttribute);
      cols.forEach((s, i) => {
        const a = THREE.MathUtils.lerp(rest, cover, t) - arc * (s / pw) ** 1.3; // the free edge trails behind your finger
        x += Math.cos(a) * (s - s0);
        y += Math.sin(a) * (s - s0);
        s0 = s;
        l.x[i] = x; l.y[i] = y; l.a[i] = a;
        for (const j of [0, 1]) for (const f of [0, 1]) {
          const lift = f ? 0 : 0.00006;
          p[f].setXYZ(i * 2 + j, x - Math.sin(a) * lift, y + Math.cos(a) * lift, p[f].getZ(i * 2 + j));
          n[f].setXYZ(i * 2 + j, f ? Math.sin(a) : -Math.sin(a), f ? -Math.cos(a) : Math.cos(a), 0);
        }
      });
      for (const q of [...p, ...n]) q.needsUpdate = true;
    });
    // a page in the air keeps the light off the ones under it
    for (const p of pages) p.color.setScalar(0.94 - 0.2 * busy);
  }

  /** A spot on a page, in the book's own space: x from the page's left edge, z from its top, h above the paper. It follows the paper as it bends. */
  function point(n: number, x: number, z: number, h: number, out: THREE.Vector3) {
    const back = n % 2 === 0, s = back ? pw - x : x, up = back ? -1 : 1;
    if (n === 0) return out.set(Math.cos(cover) * s + Math.sin(cover) * h, top + Math.sin(cover) * s - Math.cos(cover) * h, z - ph / 2);
    if (n === pages.length - 1) return out.set(Math.cos(rest) * s - Math.sin(rest) * (top + h), Math.sin(rest) * s + Math.cos(rest) * (top + h), z - ph / 2);
    const l = leaf[(n - 1) >> 1];
    let i = 1;
    while (i < cols.length - 1 && cols[i] < s) i++;
    const k = (s - cols[i - 1]) / (cols[i] - cols[i - 1]), a = THREE.MathUtils.lerp(l.a[i - 1], l.a[i], Math.min(k, 1));
    const px = s > pw ? l.x[i] + Math.cos(a) * (s - pw) : THREE.MathUtils.lerp(l.x[i - 1], l.x[i], k), py = s > pw ? l.y[i] + Math.sin(a) * (s - pw) : THREE.MathUtils.lerp(l.y[i - 1], l.y[i], k);
    return out.set(px - Math.sin(a) * h * up, py + Math.cos(a) * h * up, z - ph / 2);
  }
  /** The corners of an area on a page, in the world. Sizes in metres. */
  const area = (n: number, x0: number, z0: number, x1: number, z1: number): Mark => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => group.localToWorld(point(n, x, z, 0, new THREE.Vector3())));
  set(0, Array(leaves).fill(0), 1);
  return { group, left, right, add, set, point, area, page: (n: number) => area(n, 0, 0, pw, ph), leaves, top };
}
