/*
 * The 3D suitcase on its bed: loads the models, runs the opening, and hands the laptop, passport, notebook or a paper to the visitor.
 * It draws only when something moves. The models are a film miniature; the soft light inside the case
 * is baked into pictures and the sun through the window is live. film.ts holds the cloths, woods and paints, and the lens it is seen through.
 * Light is in real units, the same as in Blender: the sun, the sky and the lamp have the numbers of the scene they were designed in.
 *
 * Axes: x right, y up off the ground, -z towards the top of the screen.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Held, Mark, Piece } from "./book";
import { PAPERS } from "@/lib/papers";
import { SIZE, makePaper } from "./paper";
import { makePad, type PadPart } from "./pad";
import { CARD_AT, makeCard } from "./card";
import { TAG_SIZE, makeTag } from "./tag";
import { makeNotebook } from "./notebook";
import { makePassport } from "./passport";
import { HEAD, OPEN, isTall, layout } from "./layout";
import { getPicture } from "./pictures";
import { GROUND, aged, dress, keepable, makeLens, type Dress, type Stuff } from "./film";

export type Stage = "closed" | "opening" | "closing" | "open" | "nearing" | "near" | "lifting" | "screen" | "reading" | "returning";
export type Rect = { x: number; y: number; w: number; h: number };
export type BookName = "passport" | "notebook" | (typeof PAPERS)[number]["part"] | "pad" | "card" | "tag";
/** Where the laptop's screen is in the window: its four corners, clockwise from the top left. `on` is how far it has woken up. */
export type Screen = { w: number; h: number; round: number; corners: [number, number][]; still: boolean; on: number };
export type Zone = "papers"; // the part of the lid you can look at up close
export type Look = { first: number; last: number; note: number }; // the pages in view, and what is picked on them: a sticky note, a bar, a skill
export type Spots = Partial<Record<`note${number}` | `tab${number}` | `bar${number}` | `city${number}` | `skill${number}` | `place${number}` | `do${number}` | `on${number}` | "badge" | "folder" | "whole" | "chart" | "chartB" | "link" | "latchL" | "latchR" | "laptop" | "pass" | BookName | PadPart | "padBox" | "case" | "next" | "prev" | "mail", Rect>>;
export type Engine = {
  popLatch(side: 0 | 1): void;
  open(): void;
  close(): void; // folds the lid over and snaps the latches
  hover(what: string | null): void;
  lift(): void;
  read(which: BookName): void;
  turn(way: 1 | -1): void;
  section(n: number): void;
  pick(note: number): void;
  putBack(): void;
  press(part: PadPart, on: boolean): void; // the controller's own controls
  lean(part: "ls" | "rs" | "dpad", x: number, y: number): void;
  rumble(): void;
  near(zone: Zone | null): void; // moves in on part of the lid, or back out
  calm(on: boolean): void; // keeps everything still, or lets it move again
  side(back: boolean): void; // which side of the ID card or the luggage tag is up when it is picked up
  keys(a: string, b: string): void;
  glass(): { w: number; h: number; round: number }; // how big the laptop's page will be
  dispose(): void;
};
type Options = {
  host: HTMLElement;
  startOpen: boolean;
  still: boolean; // the visitor asked for less motion
  onStage(s: Stage): void;
  onSpots(s: Spots): void;
  onScreen(s: Screen | null): void; // every frame while the laptop is out
  onLook(l: Look): void;
  onFail(e: unknown): void; // something inside the case didn't load
  onLost(): void; // the graphics card was taken away for a while: everything on it is gone
};

const HALF = 0.14605; // height of one half
const BASE_X = 0.22398; // centre of the base when the case lies open
const CASE_L = 0.6985;
const PORTRAIT_GAP = 0.03;
const FOV = 27.6;
const LID_W = 0.374, SCREEN = { x: 0.1772, z0: 0.0125, z1: 0.216, y: -0.0021, round: 0.0135 }; // the laptop, and its screen on the inside of the lid, an even strip in from the edge
const FOLDER = { at: [0, 0.14, -0.082], shift: 0.052, step: 0.0032, open: 163 }; // the papers' folder: the middle of the bundle in it, how far the outer two stick out, one paper's thickness, and how far its front swings down
const ROW = { z: -0.0587, w: 0.396, d: 0.168 }; // the papers laid out side by side, in the lid
const SUN = 8.5;
/** How bright each picture of soft light is at its brightest. */
const LIGHT: Record<string, number> = { "lid-light1": 0.9175, "base-light0": 0.8052, "base-light1": 0.8018, "items-light1": 0.832, "room-soft": 0.4971, "room-wood": 2.6, "room-floor": 0.8581 };
const WINDOW = { x: 0.78, y: 0.62, away: 1.25 }; // half its size, and how far it is from the bed
const OPEN_ANGLE = 108; // degrees between keyboard and screen
const rad = THREE.MathUtils.degToRad;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = THREE.MathUtils.lerp;
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Sets off gently and takes its time to arrive. */
const glide = (t: number) => 1 - (1 - smooth(t)) ** 1.7;
const outCubic = (t: number) => 1 - (1 - t) ** 3;
/** Starts and stops without a jolt: neither its speed nor its push ever jumps. Everything that travels uses this. */
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** A heavy lid: slow over the top of its swing, quicker on the way down, and set down softly. */
const fall = (t: number) => ease(t ** 1.12);

type Tween = { t: number; time: number; run(k: number): void; done?: () => void };
type Spring = { obj: THREE.Object3D; base: THREE.Vector3; y: number; v: number; to: number; along: THREE.Vector3 }; // along: the way it moves when you point at it

/** Nine looks at the shadow instead of seventeen: the soft edge is the same to the eye. */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment
  .replace(/[^\n]*vec2\( (dx0|0\.0|dx1), dy[01] \), shadowCoord\.z \) ?\+?\n|[^\n]*vec2\( dx[01], 0\.0 \), shadowCoord\.z \) \+\n/g, "")
  .replace(/dx2 = dx0 \/ 2\.0;\s*float dy2 = dy0 \/ 2\.0;\s*float dx3 = dx1 \/ 2\.0;\s*float dy3 = dy1 \/ 2\.0;/, "dx2 = dx0 * .8, dy2 = dy0 * .8, dx3 = dx1 * .8, dy3 = dy1 * .8;")
  .replace(/(vec2\( dx3, dy3 \), shadowCoord\.z \)) \+(\s*\) \* \( 1\.0 \/ )17\.0/, "$1$29.0")
  .replace("float shadow = 1.0;", "float shadow = 0.0;"); // the sun comes in through a window, so past its edges there is none (the first one only: that is getShadow)

export async function createCase(o: Options): Promise<Engine> {
  const { host } = o;
  let frame = 0, last = 0, dead = false, dirty = false, live = false; // live: everything needed for a first picture is here
  let resized = false, rough = false; // the last picture is of no use, or was a small one
  let backdrop = false; // the room behind whatever is in your hands is drawn and still right
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }) /* the picture behind the lens is the smooth one */;
  renderer.toneMapping = THREE.NoToneMapping; // the lens does that
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; // asking holds everything up while it answers
  renderer.setClearColor(GROUND, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // render() says when
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);
  renderer.domElement.addEventListener("webglcontextrestored", () => { if (!dead) o.onLost(); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.02, 12);
  const sky = (scene.environment = studio(renderer));

  /* ---------------- pictures and materials ---------------- */
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pics: THREE.Texture[] = [], waits: Promise<unknown>[] = [], sent = new Set<THREE.Texture>();
  const had = new Map<string, THREE.Texture>();
  const pic = (file: string, data = false) => {
    const old = had.get(file);
    if (old) return old;
    const t = new THREE.Texture();
    waits.push(getPicture(file).then((got) => {
      if (!got || dead) return;
      t.image = got;
      t.needsUpdate = true;
      if ("close" in got) t.onUpdate = () => { t.onUpdate = () => {}; got.close(); }; // the graphics card has its own copy now
      draw();
    }));
    pics.push(t);
    had.set(file, t);
    t.flipY = false;
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const filmStock = pic("lut.png", true);
  filmStock.generateMipmaps = false;
  filmStock.minFilter = THREE.LinearFilter;
  filmStock.anisotropy = 1;
  const shared = { glow: { value: 0 }, held: { value: 0 } };
  const keep = { rest: { value: 1 }, papers: { value: 1 } }; // what stays clean of dots when you look closer
  const tiles = {} as Record<Stuff, THREE.Texture>; // each one is loaded when something is first made of it
  for (const k of ["wool", "leather", "paint"] as const) Object.defineProperty(tiles, k, { get() {
    const t = pic(`t-${k}.webp`, true);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2; // three of these for every point: more is not seen, and slow on a small graphics chip
    return t;
  } });

  // red and green are the slope, blue is how rough it is
  const SLOPE = THREE.ShaderChunk.normal_fragment_maps.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;", "vec3 mapS=texture2D(normalMap,vNormalMapUv).xyz;vec3 mapN=vec3(mapS.xy*2.-1.,0.);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));roughnessFactor=clamp(mapS.z,.2,1.);");
  const skinned = (name: string, extra: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ map: pic(`${name}-color.webp`), normalMap: pic(`${name}-normal.webp`, true), normalScale: new THREE.Vector2(1, -1), envMap: sky, shadowSide: THREE.DoubleSide, ...extra });

  /** Colour, threads and soft light from pictures. `away` is the light with the laptop out of the case. */
  function baked(name: string, away = false) {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.95, 0.89, 0.8), map: pic(`${name}-color.webp`), normalMap: pic(`${name}-normal.webp`, true), normalScale: new THREE.Vector2(1, -1), roughness: 0.68, lightMap: pic(`${name}-light1.webp`), lightMapIntensity: Math.PI * LIGHT[`${name}-light1`], side: name === "items" ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide });
    const second = away ? pic(`${name}-light0.webp`) : null;
    const k = away ? LIGHT[`${name}-light0`] / LIGHT[`${name}-light1`] : 1;
    m.onBeforeCompile = (s) => {
      s.uniforms.uGlow = shared.glow;
      s.uniforms.uHeld = shared.held;
      if (second) s.uniforms.lightMap0 = { value: second };
      s.fragmentShader = `uniform float uGlow;uniform float uHeld;${second ? "uniform sampler2D lightMap0;" : ""}\n` + s.fragmentShader.replace(
        "#include <lights_fragment_maps>",
        THREE.ShaderChunk.lights_fragment_maps
          .replace("texture2D( lightMap, vLightMapUv );", second ? `mix(texture2D( lightMap, vLightMapUv ), texture2D( lightMap0, vLightMapUv ) * ${k.toFixed(4)}, uHeld * .6) * uGlow;` : "texture2D( lightMap, vLightMapUv ) * uGlow;")
          .replace("iblIrradiance += getIBLIrradiance( geometryNormal );", ""),
      ).replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb=max(mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,1.1),0.)*vec3(.91);").replace("#include <normal_fragment_maps>", SLOPE).replace("#include <aomap_fragment>", "reflectedLight.directSpecular*=.25;reflectedLight.indirectSpecular*=.5;"); // cloth hardly shines
    };
    m.customProgramCacheKey = () => name + (second ? "2" : "1");
    return keepable(m, keep.rest);
  }
  const plain = (color: string, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const halves = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]; // x, z, half width, half depth
  const soft = [new THREE.Vector2(1, 0), new THREE.Vector2(1, 0), new THREE.Vector2(1, 0)]; // strength, turn
  type Finish = [colour: string, stuff: Stuff, roughness: number, extra?: Partial<Omit<Dress, "stuff" | "tiles">> & { metal?: number; glow?: number }];
  function finish({ metal = 0, glow = 0, ...extra }: NonNullable<Finish[3]>, color: string, stuff: Stuff, roughness: number, params: THREE.MeshStandardMaterialParameters = {}) {
    return dress(plain(color, roughness, metal, { vertexColors: true, envMap: sky, shadowSide: THREE.DoubleSide, emissive: "#ff8426", emissiveIntensity: glow, ...params }), { stuff, tiles, ...extra });
  }
  /** The bed and its room: everything but the sun is painted on. The case's own shade is added here. */
  function soften(name: string) {
    const lit = `room-${name}`, m = skinned(lit, { envMapIntensity: 0.7, lightMap: pic(`${lit}-light.webp`), lightMapIntensity: Math.PI * LIGHT[lit] });
    m.onBeforeCompile = (s) => {
      s.uniforms.uHalf = { value: halves };
      s.uniforms.uSoft = { value: soft };
      s.vertexShader = "varying vec3 vBed;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvBed=(modelMatrix*vec4(transformed,1.)).xyz;");
      s.fragmentShader = `varying vec3 vBed;uniform vec4 uHalf[3];uniform vec2 uSoft[3];
      float shade(){float a=1.;for(int i=0;i<3;i++){vec2 p=vBed.xz-uHalf[i].xy;float c=cos(uSoft[i].y),n=sin(uSoft[i].y);p=vec2(c*p.x-n*p.y,n*p.x+c*p.y);vec2 q=abs(p)-uHalf[i].zw+.07;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.07;a*=1.-uSoft[i].x*(.52*exp(-max(d,0.)/.03)+.30*exp(-max(d,0.)/.14));}return mix(a,1.,smoothstep(-.06,-.3,vBed.y));}\n` +
        s.fragmentShader
          .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace("#if ( NUM_POINT_LIGHTS > 0 )", "#if ( 0 > 0 )")) // the lamp's light is in the picture already
          .replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", ""))
          .replace("#include <normal_fragment_maps>", SLOPE)
          .replace("#include <aomap_fragment>", "float sh=shade();reflectedLight.indirectDiffuse*=sh;reflectedLight.indirectSpecular*=sh*min(1.,dot(reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.02)),vec3(1.2)));");
    };
    if (name === "soft") { // loose fibres catch the light along the outline
      const before = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight*=1.+.55*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2);\n#include <opaque_fragment>"); };
    }
    m.customProgramCacheKey = () => (name === "soft" ? "soft" : "room");
    return keepable(m, { value: 0 });
  }
  /** The outside of the case. It moves about, so its light is live. The points bring along, in red, the light that is left in the corners. */
  function skin(name: string, metal: boolean) {
    const m = skinned(`skin-${name}`, { vertexColors: true, metalness: metal ? 1 : 0, side: THREE.DoubleSide }); // seen from the inside too, past the edge of the lining
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "").replace("#include <normal_fragment_maps>", SLOPE).replace("#include <aomap_fragment>", "#if NUM_DIR_LIGHTS > 0\nfloat toSun=saturate(dot(normal,directionalLights[0].direction)),tame=min(1.,(.6+(toSun-.6)*.12)/max(toSun,.001));reflectedLight.directDiffuse*=tame;reflectedLight.directSpecular*=tame*tame*tame;\n#endif\nreflectedLight.indirectDiffuse*=mix(.2,1.,vColor.r);reflectedLight.indirectSpecular*=vColor.r*vColor.r;").replace("#include <opaque_fragment>", name === "hand" ? "#include <opaque_fragment>" : "if(!gl_FrontFacing)outgoingLight=dot(outgoingLight,vec3(.5))*vec3(.62,.36,.12);\n#include <opaque_fragment>"); // it is dark in there, and full sun on its back as it turns would bleach the blue
    };
    m.customProgramCacheKey = () => (name === "hand" ? "skin-hand" : "skin");
    return keepable(m, keep.rest);
  }

  /** The case and what is on it. */
  const make = (color: string, stuff: Stuff, roughness: number, extra: NonNullable<Finish[3]> = {}, params: THREE.MeshStandardMaterialParameters = {}) => finish({ keep: keep.rest, ...extra }, color, stuff, roughness, params);
  const MAT: Record<string, () => THREE.Material> = {
    base: () => baked("base", true),
    lid: () => baked("lid"),
    items: () => baked("items"),
    brass: () => keepable(plain("#b98a3c", 0.32, 1, { envMap: sky }), { value: 0 }), // knobs, and the bells of the clock
    lampshade: () => keepable(skinned("room-wood", { emissive: "#ffd3a0", emissiveIntensity: 7, emissiveMap: pic("room-wood-color.webp"), side: THREE.DoubleSide }), { value: 0 }), // lit from within
    steel: () => make("#b68a42", "paint", 0.36, { metal: 1 }),
    black: () => make("#2a2130", "leather", 0.46, { chips: "#76606a" }),
    bezel: () => make("#1c2852", "leather", 0.55, { fine: 3.4, depth: 0.16, tone: 0.22 }), // round the laptop's screen
    lidm: () => make("#1c3a6c", "paint", 0.42, { chips: "#5c7396", fine: 2.4, depth: 0.08, tone: 0.3 }),
    pad: () => make("#16305c", "paint", 0.5, { fine: 2.4, depth: 0.06, tone: 0.25 }), // the touchpad, smooth like the rest of the laptop
    lidart: () => make("#ffffff", "paint", 0.5, { tone: 0, fine: 2.4, depth: 0.05 }, { map: pic("laptop-lid.webp") }),
    hot: () => make("#c9592a", "leather", 0.5, { fine: 3.4, depth: 0.1, tone: 0.2 }), // the three little lights
    keys: () => { keyMat.emissiveMap = pic("keys.webp"); return keyMat; },
    screen: () => screenMat,
  };
  const keyMat = plain("#16224a", 0.6, 0, { vertexColors: true, emissive: "#ffffff", emissiveIntensity: 0 });
  const keyA = { value: new THREE.Color("#ffd23c") }, keyB = { value: new THREE.Color("#3ddc84") };
  keyMat.onBeforeCompile = (s) => {
    s.uniforms.uA = keyA;
    s.uniforms.uB = keyB;
    s.fragmentShader = "uniform vec3 uA,uB;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(uA,uB,smoothstep(.1,.9,vEmissiveMapUv.x));");
  };
  const screenMat = new THREE.MeshBasicMaterial({ color: "#070b18", toneMapped: false }); // asleep. The page itself is laid over it
  const made: Record<string, THREE.Material> = {};
  const material = (n: string) => (made[n] ??= n.startsWith("room-") ? soften(n.slice(5)) : /^(skin|metal)-/.test(n) ? skin(n.slice(n.indexOf("-") + 1), n[0] === "m") : n.startsWith("label-") ? plain("#ffffff", 0.66, 0, { map: pic(`${n.slice(6)}.webp`), alphaTest: 0.5, alphaToCoverage: true }) : (MAT[n] ?? MAT.black)());

  /* ---------------- models ---------------- */
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const parts: Record<string, THREE.Object3D> = {};
  async function load(file: string) {
    const g = await gltf.loadAsync(`/case/${file}.glb`);
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const n = (m.material as THREE.Material).name.replace(/^w:/, "").replace(/\.\d+$/, "");
      m.material = material(file === "laptop" && n === "black" ? "bezel" : n);
      if (m.geometry.attributes.uv && !m.geometry.attributes.uv1) m.geometry.setAttribute("uv1", m.geometry.attributes.uv);
      m.castShadow = n !== "screen" && !n.startsWith("label-") && !/^(steel|black|metal-.*)$/.test(n) && !/^bed-(floor|rug|brass|lamp|.*-flat)/.test(m.name); // rivets and the like lie too close to what they are on to show a shadow
      m.receiveShadow = n !== "screen";
      m.renderOrder = n === "room-floor" ? 3 : n.startsWith("room-") ? 2 : file === "shell" && !n.startsWith("label-") ? 1 : 0; // front to back, so what is covered isn't painted first
    });
    for (const c of [...g.scene.children]) parts[c.name.replace(/\.?\d{3}$/, "")] = c;
  }

  const bed = new THREE.Group(), root = new THREE.Group(), pivot = new THREE.Group(), lidIn = new THREE.Group(), base = new THREE.Group(), laptop = new THREE.Group(), hinge = new THREE.Group();
  const outer = new THREE.Group(); // labels and shell of the lid
  scene.add(bed, root, laptop);
  root.add(base, pivot);
  pivot.add(lidIn, outer);

  /* ---------------- light ---------------- */
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.66, 0.36), SUN), sunWay = new THREE.Vector3(-2.5, 2.05, -1).normalize(); // late in the day
  sun.target.position.set(0.05, 0.1, -0.06);
  sun.position.copy(sun.target.position).addScaledVector(sunWay, 3.4);
  Object.assign(sun.shadow.camera, { left: -WINDOW.x, right: WINDOW.x, top: WINDOW.y, bottom: -WINDOW.y - 0.1, near: 0.6, far: 5.2 });
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.004;
  sun.shadow.radius = 3.2;
  const pane = windowPane();
  pane.position.copy(sun.target.position).addScaledVector(sunWay, WINDOW.away);
  pane.lookAt(sun.position);
  scene.add(pane);
  const bulb = new THREE.PointLight(new THREE.Color(1, 0.6, 0.28), 1.5, 1.8); // in the lamp on the table
  scene.add(bulb); // not in the bed: that is hidden at times, and one light less means every material has to be made again
  const lamp = new THREE.DirectionalLight(new THREE.Color(1, 0.76, 0.5), 0); // lights whatever is in your hands
  scene.add(sun, sun.target, lamp, lamp.target);

  /* ---------------- loading: the closed case first ---------------- */
  let seen = () => {};
  const shown = new Promise<void>((ok) => (seen = ok)); // the first picture is up
  if (o.startOpen) seen();
  const inside = shown.then(() => Promise.all(["base", "lid", "items", "laptop", "hand"].map(load))); // so what you can't see yet doesn't hold up what you can
  inside.catch(() => {}); // open() says so, once it matters
  await Promise.all(["shell", "room-soft", "room-wood", "room-floor", "extras"].map(load));

  for (const n in parts) if (n.startsWith("bed-")) bed.add(parts[n]);
  for (const n of ["bed-wall", "bed-floor"]) parts[n]?.traverse((m) => { // pulled out sideways past the edge of an ordinary screen, so a very wide one doesn't see where they end
    if (!(m instanceof THREE.Mesh)) return;
    const from = m.geometry.attributes.position, to = new Float32Array(from.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < from.count; i++) {
      v.fromBufferAttribute(from, i).applyMatrix4(m.matrixWorld);
      if (Math.abs(v.x) > 1.5) v.x = Math.sign(v.x) * (1.5 + (Math.abs(v.x) - 1.5) * 4);
      v.toArray(to, i * 3);
    }
    m.geometry.setAttribute("position", new THREE.BufferAttribute(to, 3));
    m.geometry.computeBoundingSphere();
    m.geometry.computeBoundingBox();
    (m.parent === bed ? m : parts[n]).traverse((o) => { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); o.updateMatrix(); });
  });
  { // the shade is open at the top: close it with the lit inside
    const b = new THREE.Box3().setFromObject(parts["bed-lamp"]), r = (b.max.x - b.min.x) * 0.315;
    const lit = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), keepable(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.75, 1.15) }), { value: 0 }));
    lit.position.set((b.min.x + b.max.x) / 2, b.max.y + 0.0006, (b.min.z + b.max.z) / 2);
    bed.add(lit);
  }
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.38, 2.0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); // a plain box throws the covers' shadow on the floor
  block.position.set(0, -0.27, 0.12);
  block.castShadow = true;
  bed.add(block);
  base.add(parts.shellBase);
  outer.add(parts.shellLid);
  const latch = (["L", "R"] as const).map((s) => { const plate = parts[`latch${s}`], flap = parts[`latch${s}Flap`]; base.add(plate, flap); return { plate, flap, home: flap.position.clone(), at: plate.position.clone(), popped: 0, hover: 0 }; });
  const labels = Object.keys(parts).filter((n) => n.startsWith("r-")).map((n) => parts[n]);
  const tall = Object.keys(parts).filter((n) => n.startsWith("m-")).map((n) => parts[n]);
  for (const l of [...labels, ...tall]) outer.add(l);

  const dark = new THREE.Mesh(new THREE.BoxGeometry(0.36, HALF * 1.4, CASE_L - 0.12), new THREE.MeshBasicMaterial({ color: "#16224a" })); // so no light shows through the seam
  dark.position.set(BASE_X, HALF, 0);
  root.add(dark);

  const strapMat = make("#a8701c", "leather", 0.5, { depth: 0.55, fine: 1.9, keep: { value: 1 } }, { vertexColors: false });
  // the luggage tag, slipped under the case so that its lower edge shows, and the ring its strap goes through
  const tag = handled(makeTag(parts.tag, strapMat, () => { backdrop = false; draw(); }), [0.19, 0.11]);
  for (const m of tag.materials) keepable(m, keep.rest);
  parts.tag = tag.packed;
  const anchor = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0026, 10, 28), material("steel")), patch = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.014, 6, 16).scale(1, 1, 0.42), material("black"));
  for (const m of [ring, patch]) { const n = m.geometry.attributes.position.count; m.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); m.castShadow = m.receiveShadow = true; }
  ring.position.set(0, -0.006, 0.007);
  ring.rotation.x = -0.35;
  patch.position.y = 0.009;
  anchor.add(ring, patch);
  root.add(parts.tag, anchor);

  /* ---------------- layout: the case adapts to a wide or a tall window ---------------- */
  let W = 1, H = 1, VH = 1, portrait = false, ready = false; // VH: the height left below the name, where it stands above the case
  let swing = o.startOpen ? 1 : 0; // 0 closed, 1 open
  let turn = swing; // the quarter turn before the lid swings
  let blur = 0;
  let nearK = 0; // how far in you are, looking at the papers
  let flap = 0, fan = 0; // how far the folder's front is open, and how far the papers have come out of it
  const rows: { obj: THREE.Object3D; spring: string; home: THREE.Vector3; c: THREE.Vector3 }[] = []; // where each paper lies in the row, and its middle
  const springs: Record<string, Spring> = {};
  const laptopHome = new THREE.Matrix4();
  const laptopAt = { from: new THREE.Vector3(), quat: new THREE.Quaternion() };
  let lift = 0, bootK = 0, wake = 0; // how far the laptop has come up, how far it is open, and how far its screen is on

  const PORTRAIT_LID = CASE_L / 2 + PORTRAIT_GAP / 2;
  const centre = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), TAG_OUT = new THREE.Vector3(0, 0, 1), CARD_OUT = new THREE.Vector3(1, 0.05, 0), PASS_OUT = new THREE.Vector3(0.035, 0.02, -1); // up, out of the pocket

  /** Aims the middle of the picture at the middle of the room the name leaves. */
  function lens() {
    const { top } = layout(W, H);
    VH = H - top;
    camera.aspect = W / VH;
    camera.setViewOffset(W, VH, 0, -top, W, H);
    camera.updateProjectionMatrix();
  }

  function arrange() {
    portrait = isTall(W, H);
    lens();
    bed.position.z = portrait ? -0.5 : -0.04; // the case comes a little towards you as it turns, so it doesn't touch the pillows; a tall case lies further up still
    bulb.position.set(1.044, 0.205, -0.711 + bed.position.z);
    pivot.position.set(0, HALF, 0);
    outer.position.set(0, -HALF, 0);
    outer.rotation.set(0, 0, 0);
    lidIn.position.set(0, -HALF, 0);
    for (const l of labels) l.visible = !portrait;
    for (const l of tall) l.visible = portrait;
    if (portrait) {
      // On a phone the lid folds up, so the shell is turned end for end and the inside is moved above the base.
      pivot.position.set(BASE_X, HALF, -PORTRAIT_LID);
      lidIn.position.set(BASE_X, -HALF, -PORTRAIT_LID);
      outer.rotation.y = Math.PI;
      outer.position.set(-BASE_X, -HALF, -PORTRAIT_LID);
    }
    // the tag peeks out along the side that faces you while the case is shut: a long side, or on a phone the end, between the wheels
    if (portrait) { parts.tag.position.set(BASE_X, 0.005, CASE_L / 2 + 0.0265); parts.tag.rotation.y = 0; anchor.position.set(BASE_X - 0.092, 0.074, CASE_L / 2 - 0.001); anchor.rotation.y = 0; }
    else { parts.tag.position.set(BASE_X + 0.2495, 0.005, -0.03); parts.tag.rotation.y = Math.PI / 2; anchor.position.set(BASE_X + 0.2205, 0.074, 0.062); anchor.rotation.y = Math.PI / 2; }
    TAG_OUT.set(0, 0.25, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, parts.tag.rotation.y);
    if (springs.tag) springs.tag.base.copy(parts.tag.position);
    if (books.tag) { books.tag.home.copy(parts.tag.position); books.tag.askew.copy(parts.tag.quaternion); }
    latch.forEach((l, i) => {
      const x = portrait ? (i ? 0.085 : -0.085) : 0;
      for (const [n, home] of [[l.plate, l.at], [l.flap, l.home]] as const) {
        n.rotation.set(0, portrait ? -Math.PI / 2 : 0, 0);
        n.position.copy(home);
        if (portrait) n.position.set(BASE_X + x, home.y, CASE_L / 2 + (home.x - BASE_X - 0.22098) + 0.0015);
      }
    });
  }

  const tv = Math.tan(rad(FOV / 2));
  const fit = (w: number, h: number) => Math.max((w * VH) / (2 * tv * W), h / (2 * tv));
  const eye = { aim: new THREE.Vector3(), dist: 2, tilt: 0 };

  function view(open: number) {
    const a = portrait ? { aim: [0, 0.02, -0.05], tilt: 30, dist: fit(1.0, 1.62) } : { aim: [0.05, 0.05, -0.12], tilt: 41, dist: fit(2.15, 1.36) };
    const b = portrait ? { aim: [0, 0, 0], tilt: 0, dist: fit(0.58, 1.6) } : { aim: [0, 0, -0.012], tilt: 0, dist: fit(OPEN.w, OPEN.h) };
    eye.aim.set(mix(a.aim[0], b.aim[0], open), mix(a.aim[1], b.aim[1], open), mix(a.aim[2], b.aim[2], open));
    eye.dist = mix(a.dist, b.dist, open);
    eye.tilt = rad(mix(a.tilt, b.tilt, open));
    if (nearK > 0) {
      const e = nearK, c = zoneBox();
      eye.aim.lerp(v.set(c.x, 0.1, c.z), e);
      eye.dist = mix(eye.dist, fit(c.w, c.d), e);
      eye.tilt = rad(mix(0, portrait ? 4 : 13, e));
    }
    camera.position.set(eye.aim.x, eye.aim.y + Math.cos(eye.tilt) * eye.dist, eye.aim.z + Math.sin(eye.tilt) * eye.dist);
    camera.up.set(0, 0, -1);
    camera.lookAt(eye.aim);
    camera.updateMatrixWorld(true);
    backdrop = false;
  }

  /** The middle and the size of the row of papers, once they are out of their folder. */
  function zoneBox() {
    lidIn.updateWorldMatrix(true, false);
    const c = lidIn.localToWorld(new THREE.Vector3(-BASE_X, 0, ROW.z));
    return { x: c.x, z: c.z, w: ROW.w * 1.16, d: ROW.d * (portrait ? 1.3 : 1.7) };
  }
  /** The papers, from a bundle in the folder to a row. The top one leaves first and stays on top, so they never cut through each other. */
  function poseFolder() {
    if (!rows.length) return;
    parts.folderFront.rotation.x = rad(FOLDER.open * flap) + springs.folder.y * 22;
    rows.forEach((p, i) => {
      const out = ease(part(fan, 0, 0.84)), down = ease(part(fan, 0.84, 1)), lay = 1 - out, turnBy = rad([2.6, -0.6, -2.4][i] * lay);
      p.obj.rotation.y = turnBy;
      p.obj.scale.y = mix(0.72, 1, out);
      v.copy(p.home).sub(p.c).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turnBy); // turns about its middle
      v2.set(mix(-BASE_X + (i - 1) * FOLDER.shift, p.c.x, out), p.c.y + 0.0008 + i * FOLDER.step * (1 - down) + Math.sin(Math.PI * out) * (0.012 + 0.007 * i), mix(FOLDER.at[2], p.c.z, out));
      springs[p.spring].base.copy(v2).add(v);
    });
  }

  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), box = new THREE.Box3(), Xaxis = new THREE.Vector3(1, 0, 0);
  function pose() {
    lens();
    const theta = portrait ? 0 : -Math.PI / 2 * (1 - turn);
    root.rotation.y = theta;
    // where the middle of the base belongs
    if (portrait) centre.set(0, 0, mix(0, PORTRAIT_LID, swing));
    else centre.set(mix(0, BASE_X, swing), 0, 0.11 * Math.sin(Math.PI * turn));
    v.set(BASE_X, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, theta);
    root.position.copy(centre).sub(v);
    pivot.rotation.set(portrait ? Math.PI * (1 - swing) : 0, 0, portrait ? 0 : -Math.PI * (1 - swing));
    shared.glow.value = mix(0.12, 1, smooth(part(swing, 0.05, 0.7)));
    shared.held.value = 0;
    latch.forEach((l) => (l.flap.rotation.z = rad(l.popped * mix(128, 24, smooth(turn)) + l.hover * 7)));

    // shade under the case halves
    const w = 0.198, len = 0.325; // the shell curves in where it meets the bed
    halves[0].set(centre.x, centre.z, w, len);
    soft[0].set(1, theta);
    const over = Math.cos(Math.PI * (1 - swing)); // -1 folded over the base, 1 flat on the bed
    if (portrait) halves[1].set(0, centre.z - PORTRAIT_LID + -PORTRAIT_LID * over, w, len * Math.max(0.15, Math.abs(over)));
    else { v.set(-BASE_X * over, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, theta).add(root.position); halves[1].set(v.x, v.z, w * Math.max(0.15, Math.abs(over)), len); }
    soft[1].set(clamp(over), theta);
    root.updateMatrixWorld(true);
    parts.tag.getWorldPosition(v);
    halves[2].set(v.x, v.z, 0.1 * TAG_SIZE, 0.061 * TAG_SIZE);
    soft[2].set(0.5 * (held === "tag" ? 1 - smooth(part(raise, 0, SLIDE)) : 1), theta + (portrait ? 0 : Math.PI / 2));

    poseFolder();
    for (const k in springs) { if (k === "folder") continue; const p = springs[k]; p.obj.position.copy(p.base).addScaledVector(p.along, p.y); }
    dark.visible = swing === 0;
    if (ready) parts.lid.visible = parts.base.visible = swing > 0; // shut, the lining would show through the seams
    root.updateMatrixWorld(true);
    if (ready) poseLaptop();
    poseBook();
    lamp.position.copy(camera.position).add(v.set(-0.9, 0.5, -0.8));
    lamp.target.position.copy(inHand().position);
    lamp.target.updateMatrixWorld();
  }

  /* The laptop: from its place in the case, to lid-first in front of you, to open on your lap. */
  const lidCentre = new THREE.Vector3(), screenCentre = new THREE.Vector3();
  function hold(beta: number, open: number, frac: number, up: number, out: THREE.Vector3, outQ: THREE.Quaternion, target: "lid" | "screen") {
    hinge.rotation.x = -rad(open);
    q.setFromAxisAngle(Xaxis, rad(beta));
    outQ.copy(camera.quaternion).multiply(q);
    const th = tv * (W / VH);
    const dist = (target === "lid" ? LID_W : SCREEN.x * 2) / (2 * th * frac);
    // put the middle of the lid (or the screen) where it should be, straight ahead
    if (target === "lid") v2.copy(lidCentre);
    else v2.copy(screenCentre).applyAxisAngle(Xaxis, -rad(open)).add(hinge.position);
    v2.applyQuaternion(q);
    out.set(0, up * tv * dist, -dist).sub(v2).applyQuaternion(camera.quaternion).add(camera.position);
  }
  const WIDE = (SCREEN.x * 2) / (SCREEN.z1 - SCREEN.z0); // the shape of the screen
  /** How wide the screen is in the window, and how far up it sits. On a phone it takes all of it. */
  function screenShare() {
    if (portrait) return { f: (H / W) * WIDE * 1.02, up: 1 - (H - 2 * (H - VH)) / VH };
    const wide = Math.min(0.86 * W, (VH - Math.max(HEAD + 50, VH * 0.19)) * WIDE);
    return { f: wide / W, up: 1 - (2 * HEAD + wide / WIDE) / VH };
  }
  /** Up first, until it is clear of everything packed round it, and only then across to you. Both ways are one long curve. `t` runs evenly. */
  function rise(out: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3, t: number, up = 0.1) {
    const s = ease(part(t, up, 1)), y = ease(part(t, 0, 0.9));
    out.set(mix(from.x, to.x, s), mix(from.y, to.y, y), mix(from.z, to.z, s));
  }
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
  function poseLaptop() {
    const p = springs.laptop;
    base.localToWorld(laptopAt.from.setFromMatrixPosition(laptopHome));
    laptopAt.from.y += p.y;
    laptopAt.quat.setFromRotationMatrix(laptopHome).premultiply(root.quaternion);
    if (lift <= 0) {
      laptop.position.copy(laptopAt.from);
      laptop.quaternion.copy(laptopAt.quat).multiply(q2.setFromAxisAngle(Xaxis, p.y * 3));
      hinge.rotation.x = 0;
    } else {
      const b = ease(bootK);
      hold(mix(80, 88, b), 0, portrait ? 0.84 : Math.min(0.56, (0.62 * VH * 1.57) / W), 0.02, pA, qA, "lid");
      if (b > 0) {
        const s = screenShare();
        hold(OPEN_ANGLE - 90, OPEN_ANGLE, s.f, s.up, pB, qB, "screen");
        pA.lerp(pB, b);
        pA.addScaledVector(v.set(0, 0, -1).applyQuaternion(camera.quaternion), Math.sin(b * Math.PI) * 0.12);
        qA.slerp(qB, b);
        hinge.rotation.x = -rad(OPEN_ANGLE * ease(part(bootK, 0.05, 1)));
      }
      rise(laptop.position, laptopAt.from, pA, lift, 0.3); // straight up until it is clear of the strap's buckle
      laptop.quaternion.copy(laptopAt.quat).slerp(qA, ease(part(lift, 0.3, 1)));
    }
    laptop.scale.setScalar(mix(0.985, 1, smooth(part(lift, 0.3, 0.7)))); // a snug fit in the case: it comes out past the strap and the padded corners without touching them
    laptop.updateMatrixWorld(true);
    tellScreen();
  }
  const glass = () => { const w = portrait ? W : Math.round(screenShare().f * W); return { w, h: portrait ? H : Math.round(w / WIDE), round: portrait ? 0 : (SCREEN.round / (SCREEN.x * 2)) * w }; };
  let told = false;
  /** Says where the screen is, so the real page can be laid on it and travel with it. On a phone the page is the middle of the screen, as tall as the window. */
  function tellScreen() {
    if (lift <= 0 || wake <= 0) { if (told) { told = false; o.onScreen(null); } return; }
    told = true;
    lens();
    const { w, h, round } = glass(), part_ = portrait ? W / (H * WIDE * 1.02) : 1, tall_ = portrait ? 1 / 1.02 : 1;
    const x = SCREEN.x * part_, z = (SCREEN.z0 + SCREEN.z1) / 2, d = ((SCREEN.z1 - SCREEN.z0) / 2) * tall_;
    const corners = ([[-x, z + d], [x, z + d], [x, z - d], [-x, z - d]] as const).map(([a, b]): [number, number] => { hinge.localToWorld(v.set(a, SCREEN.y, b)).project(camera); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; });
    o.onScreen({ w, h, round, corners, still: lift >= 1 && bootK >= 1, on: wake });
  }

  /* The passport, the notebook and the papers: up out of the case, then open in front of you. A phone shows one page at a time. */
  const books: Partial<Record<BookName, { held: Held; home: THREE.Vector3; askew: THREE.Quaternion; art(): Promise<unknown> }>> = {};
  /** Paper gets its fibres and worn edges, and the covers their leather. */
  function handled<T extends { materials: THREE.Material[] }>(held: T, size: [number, number], worn = 1): T {
    for (const m of new Set(held.materials)) {
      if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent) continue;
      if (m.map || m.vertexColors) aged(m, tiles, size, worn);
      else dress(m, { stuff: "leather", tiles, fine: 2, depth: 0.5, tone: 0.5 });
    }
    return held;
  }
  let pad: ReturnType<typeof makePad> | null = null;
  let card: ReturnType<typeof makeCard> | null = null;
  let notebook: Awaited<ReturnType<typeof makeNotebook>> | null = null, packing: Promise<void> | null = null;
  let held: "laptop" | BookName = "laptop";
  let raise = 0, spread = 0, turned: number[] = [], way: 1 | -1 = 1, pan = -1, leafAt = 0, turning = false, peek = 0;
  const HOMES: Record<BookName, number> = { passport: -3, notebook: 2, tides: 1.2, bees: -0.8, walks: 1.2, pad: -3, card: 0, tag: 0 }; // how far askew they are packed, in degrees
  const NAMES = Object.keys(HOMES) as BookName[];
  const SLIDE = 0.3; // the tag and the card first slide out, of the case and of the window. This is the part of the way that takes
  const slides = () => held === "tag" || held === "card";
  const upright = new THREE.Quaternion().setFromAxisAngle(Xaxis, Math.PI / 2);
  const book = () => (held === "laptop" ? undefined : books[held]);
  const inHand = () => book()?.held.group ?? laptop;
  /** Where a packed thing lies: the middle of its underside, in the half of the case it belongs to. */
  function homeOf(name: BookName) {
    const o = parts[name], half = o.parent!;
    half.updateWorldMatrix(true, true);
    const lie = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rad(HOMES[name])), back = new THREE.Matrix4().makeRotationFromQuaternion(lie).premultiply(half.matrixWorld).invert(), all = new THREE.Box3();
    o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.computeBoundingBox(); all.union(box.copy(m.geometry.boundingBox!).applyMatrix4(back.clone().multiply(m.matrixWorld))); } });
    const c = all.getCenter(new THREE.Vector3());
    c.y = all.min.y + 0.003;
    return c.applyQuaternion(lie);
  }
  /** Loads pictures for a book. They reach the graphics card as they arrive, not when they are first seen. */
  function pictures(names: string[]) {
    const art = names.map((f) => {
      let done = () => {};
      const ready = new Promise<void>((ok) => (done = ok));
      const t = new THREE.Texture();
      const load = () => getPicture(`${f}.webp`).then((got) => { if (got && !dead) { t.image = got; t.needsUpdate = true; renderer.initTexture(t); } done(); });
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      return { t, ready, load };
    });
    let asked: Promise<unknown> | null = null;
    return { maps: art.map((a) => a.t), get: () => (asked ??= (art.forEach((a) => a.load()), Promise.all(art.map((a) => a.ready)))) };
  }
  /** Where a paper is taken from: its place in the row. */
  function rowHome(name: BookName) {
    const now = fan;
    fan = 1;
    poseFolder();
    const s = springs[name];
    s.obj.position.copy(s.base);
    const c = homeOf(name);
    fan = now;
    poseFolder();
    s.obj.position.copy(s.base).addScaledVector(s.along, s.y);
    return c;
  }
  /** The middle of the underside of each, in the open case. */
  const PACKED = { notebook: [-0.1255, 0.0929, 0.217], passport: [0.0445, 0.0922, 0.029], pad: [0.032, 0.0832, 0.227] } as const;
  const piece: Piece = (n) => { const o = parts[n] as THREE.Mesh, m = new THREE.Mesh(o.geometry, o.material); m.position.copy(o.position); m.castShadow = true; m.receiveShadow = true; return m; };
  function pack(name: BookName, b: Held, art: () => Promise<unknown>) {
    books[name] = { held: b, home: rows.some((p) => p.spring === name) ? rowHome(name) : name in PACKED ? parts[name].position.clone() : homeOf(name), askew: new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rad(HOMES[name])), art };
    b.materials.forEach((m, i) => (made[`${name}${i}`] = m));
    b.group.visible = false;
    b.group.traverse((m) => { m.receiveShadow = false; }); // the shadows it could catch are those of the place it left
    scene.add(b.group);
  }
  /** Made once the case is open, so they don't hold up the first picture. */
  function packBooks() {
    return (packing ??= (async () => {
      const pass = pictures(["p-1", "p-2", "p-far", "p-move", "p-3", "p-4"]), trip = handled(makePassport(pass.maps, () => o.still, piece), [0.088, 0.125]), stamped = () => pass.get().then(() => trip.ready());
      pack("passport", trip, stamped);
      stamped();
      for (const p of PAPERS) { // big pictures, so they load when you reach for one
        const art = pictures([`w-${p.part}-1`, ...p.notes.flatMap((_, i) => ["w-back", `w-${p.part}-${i + 2}`])]), paper = handled(makePaper(p, art.maps, () => o.still), [SIZE.w, SIZE.h], 0.25); // as clean as they lie in the folder
        pack(p.part, paper, () => art.get().then(() => paper.ready()));
      }
      pack("pad", pad!, () => Promise.resolve());
      pack("card", card!, () => card!.ready);
      books.card!.home.copy(parts.card.position);
      warm();
      notebook = handled(await makeNotebook(() => o.still, piece), [0.1, 0.15]);
      if (dead) return;
      pack("notebook", notebook, () => Promise.resolve());
      warm();
      for (const m of notebook.materials) {
        const map = (m as THREE.MeshStandardMaterial).map;
        if (!map) continue;
        await rest();
        if (dead) return;
        renderer.initTexture(map);
      }
    })());
  }
  function poseBook() {
    for (const n of NAMES) {
      if (!parts[n]) continue;
      parts[n].visible = !(held === n && raise > 0);
      if (books[n]) books[n]!.held.group.visible = held === n && raise > 0;
    }
    const k = book();
    if (!k || raise <= 0) return;
    const b = k.held, on = leafAt >> 1;
    b.set(spread, turned.map((t, i) => clamp(t + (peek > 0 && i === on ? peek : peek < 0 && i === on - 1 ? peek : 0))), way);
    const th = tv * (W / VH), o = spread, low = !portrait && H < 500;
    const [top, under] = b.words ?? [60, 84], [fw, fh] = b.fill ?? [0.4, 0.62], free = Math.max(120, VH - top - under); // upright, words go above and below something solid: this is what is left between them
    const hang = low && b.tallest; // too short a screen for all of it: show the top
    const dist = hang ? b.w / (2 * th * hang) : b.solid ? Math.max(b.w / (2 * th * (portrait ? 0.9 : fw)), b.h / (2 * tv * (portrait ? free / VH : fh))) : portrait ? Math.max(b.room / (2 * th * 0.94), b.h / (2 * tv * Math.max(0.6, 1 - 150 / VH))) : Math.max((b.room * 2) / (2 * th * 0.88), b.h / (2 * tv * (low ? 0.84 : clamp(1 - 130 / VH, 0.56, 0.84))));
    qA.copy(camera.quaternion).multiply(q.setFromAxisAngle(Xaxis, rad(b.solid ? (b.tilt ?? -10) : portrait ? 0 : -5))).multiply(q2.setFromAxisAngle(v.set(0, 0, 1), rad(portrait || b.solid ? 0 : mix(-3, -1.2, o)))).multiply(upright);
    // the middle of what you are looking at: the cover, the spread, or one page
    if (b.solid) v.set(0, b.thick * 0.77, 0).applyQuaternion(qA);
    else v.set(mix(b.w / 2, portrait ? (pan * b.room) / 2 : b.first ? (1 - turned[0]) * b.w / 2 : 0, o), b.thick * 0.77, 0).applyQuaternion(qA);
    pA.set(0, hang ? 0.94 * tv * dist - b.h / 2 : b.solid ? (1 - (2 * top + free) / VH) * tv * dist * (portrait ? 1 : 0.6) : (portrait ? 0.02 : 0.004) * dist, -dist).applyQuaternion(camera.quaternion).add(camera.position).sub(v);
    parts[held].parent!.localToWorld(v.copy(k.home).addScaledVector(springs[held].along, springs[held].y));
    qB.copy(root.quaternion).multiply(k.askew);
    if (!b.solid) v.add(v2.set(-b.w / 2, 0, 0).applyQuaternion(qB)); // the group turns about its spine
    let up = raise;
    if (slides()) { // out from under the case, or out of the window, first
      v.addScaledVector(v2.copy(held === "tag" ? TAG_OUT : CARD_OUT).applyQuaternion(root.quaternion), (held === "tag" ? 0.1 : 0.084) * ease(part(raise, 0, SLIDE * 1.5)));
      up = part(raise, SLIDE * 0.85, 1);
    }
    rise(b.group.position, v, pA, up);
    b.group.quaternion.copy(qB).slerp(qA, ease(part(up, 0.08, 1)));
    b.group.updateMatrixWorld(true);
  }

  /* ---------------- drawing ---------------- */
  const film = makeLens(renderer, filmStock), { rt, pass, flat, flatCam, quad } = film;
  const showMat = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 } }, vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}", toneMapped: false, depthTest: false, depthWrite: false, fragmentShader: "varying vec2 vUv;uniform sampler2D a,b;uniform float k;void main(){vec4 c=mix(texture2D(a,vUv),texture2D(b,vUv),smoothstep(0.,.5,k)*.8);gl_FragColor=vec4(c.rgb,c.a*mix(1.,.5,k));}" });
  const picture = rt(4), sharp = rt(4), ping = rt(), pong = rt();
  const quick = rt(2); // smaller, for the few big movements where everything changes at once, on a computer that can't keep up
  let slow = false, pace = 0; // pace: how long a frame has been taking, in ms
  let was: THREE.WebGLRenderTarget | null = null, since = 1, over = 0.3; // an earlier picture still fading out from under the new one, how far that is, and how long it takes
  const fade = (from: THREE.WebGLRenderTarget, time: number) => { was = from; since = 0; over = time; };
  const rest = () => new Promise((ok) => setTimeout(ok, 12)); // lets the page breathe between two jobs
  /** Prepares every material for the screen and for the blurred backdrop, so picking something up doesn't freeze. The graphics driver works on it in the background. */
  function warm() {
    renderer.setRenderTarget(picture);
    renderer.compile(scene, camera);
    quad.material = showMat;
    renderer.compile(flat, flatCam);
    renderer.setRenderTarget(null);
  }
  /** Waits until the graphics driver is done, four seconds at most. */
  async function warmed() {
    for (const t = performance.now(); !dead && performance.now() - t < 4000 && !renderer.info.programs?.every((p) => (p as unknown as { isReady(): boolean }).isReady()); ) await rest();
  }
  const sunMatrices = sun.shadow.updateMatrices.bind(sun.shadow);
  let ghost: THREE.Object3D | null = null; // throws its shadow without being seen itself
  sun.shadow.updateMatrices = (l) => { sunMatrices(l); if (ghost) ghost.visible = true; };
  function shadows() { renderer.shadowMap.needsUpdate = true; }
  /** Everything but what is in your hands, twice: as it was, and out of focus with the light of the emptier case. The room stays put while something comes up, so this is drawn once. */
  function capture(hand: THREE.Object3D) {
    lens();
    sun.intensity = SUN;
    lamp.intensity = 0;
    hand.visible = false;
    shared.held.value = 1;
    shadows();
    renderer.setRenderTarget(sharp);
    renderer.render(scene, camera);
    film.soften(sharp.texture, ping, pong, [0.35, 0.5]);
    shared.held.value = 0;
    ghost = hand; // it still shades the place it is leaving
    shadows();
    renderer.setRenderTarget(sharp);
    renderer.render(scene, camera);
    ghost = null;
    hand.visible = true;
    lens();
    backdrop = true;
  }
  /** `same`: nothing has moved since the last picture, so there is only a fade to finish. */
  function render(moving = false, dt = 0, same = false) {
    if (dead) return;
    keep.rest.value = mix(1, 0.5, nearK);
    since = was ? Math.min(1, since + dt / over) : 1;
    if (since >= 1) { if (was === picture) same = false; was = null; }
    if ((lift <= 0 && raise <= 0) || (slides() && raise < SLIDE)) {
      const low = slow && moving && /^(opening|closing|nearing)$/.test(stage);
      if (backdrop && raise <= 0) fade(picture, 0.2); // just landed: the real thing takes over from the one that was in your hands
      if (raise <= 0) backdrop = false;
      if (low) { if (!rough && !was) fade(picture, 0.12); else if (was === quick) was = null; }
      else if (rough) fade(quick, 0.3); // the full picture comes through once a big movement is over
      const seen = low ? quick : was === picture ? sharp : picture;
      if (!same || rough) {
        sun.intensity = SUN;
        lamp.intensity = 0;
        shadows();
        renderer.setRenderTarget(seen);
        renderer.render(scene, camera);
      }
      rough = low;
      film.show(seen, nearK, portrait, was, smooth(since));
      return;
    }
    const hand = inHand();
    if (!backdrop) {
      if (!resized) { showMat.uniforms.a.value = showMat.uniforms.b.value = picture.texture; showMat.uniforms.k.value = 0; pass(showMat, quick); fade(quick, 0.14); }
      capture(hand);
    }
    resized = false;
    showMat.uniforms.a.value = sharp.texture; showMat.uniforms.b.value = pong.texture; showMat.uniforms.k.value = blur;
    pass(showMat, picture);
    // then only the thing in your hands
    const others = scene.children.filter((c) => c !== hand && !(c as THREE.Light).isLight && c.visible);
    for (const c of others) c.visible = false;
    sun.intensity = SUN * (1 - blur);
    lamp.intensity = 6.2 * blur;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.autoClear = true;
    for (const c of others) c.visible = true;
    film.show(picture, Math.max(blur, nearK), portrait, was, smooth(since));
  }

  /* ---------------- the clock: runs only while something moves ---------------- */
  const tweens = new Set<Tween>();
  function tween(time: number, run: (k: number) => void, done?: () => void) {
    if (o.still) { run(1); done?.(); draw(); return; }
    tweens.add({ t: 0, time, run, done });
    draw();
  }
  function draw() { dirty = true; if (!frame && !dead && live) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now: number) {
    frame = 0;
    const raw = last ? now - last : 0, dt = last ? Math.min(0.05, raw / 1000) : 1 / 60;
    last = now;
    for (const t of [...tweens]) {
      t.t += dt;
      const k = clamp(t.t / t.time);
      t.run(k);
      if (k >= 1) { tweens.delete(t); t.done?.(); }
    }
    let moving = tweens.size > 0;
    for (const k in springs) {
      const s = springs[k];
      for (let i = 0; i < 4; i++) { s.v += ((s.to - s.y) * 260 - s.v * 24) * (dt / 4); s.y += s.v * (dt / 4); }
      if (Math.abs(s.v) > 0.0004 || Math.abs(s.to - s.y) > 0.00005) moving = true;
      else { s.y = s.to; s.v = 0; }
    }
    for (const l of latch) { const to = ((hovered === "case" && stage === "closed") || hovered === (l === latch[0] ? "latchL" : "latchR") || (coax === "latch" && stage === "closed")) && (!l.popped || stage === "open") ? 1 : 0; if (Math.abs(to - l.hover) > 0.004) { l.hover += (to - l.hover) * Math.min(1, dt * 16); moving = true; } else l.hover = to; }
    const lean = stage === "reading" && !turning ? (hovered === "next" || coax === "page" ? 0.055 : hovered === "prev" ? -0.055 : 0) : 0;
    if (Math.abs(lean - peek) > 0.0005) { peek += (lean - peek) * Math.min(1, dt * 12); moving = true; } else peek = lean;
    if (raise > 0 && book()?.held.live?.(dt, hovered)) moving = true;
    if (moving && raw > 4 && raw < 90) pace += (raw - pace) * 0.12;
    if (!moving && pace > 20) slow = true; // never half way through a movement: a change of sharpness would show
    const same = !moving && !dirty;
    if (!moving && (rough || was)) moving = true; // still fading
    if (moving || dirty) { dirty = false; if (!same) pose(); render(tweens.size > 0, dt, same); if (was) moving = true; }
    if (moving && !dead) frame = requestAnimationFrame(tick);
    else spots();
  }

  /* ---------------- where things are on the page ---------------- */
  function rectOf(obj: THREE.Object3D, pad = 0): Rect {
    box.setFromObject(obj, true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  }
  /** The box on screen round some corners. */
  function boxOf(m: Mark): Rect {
    const p = m.map((c) => c.project(camera)), x = p.map((c) => ((c.x + 1) / 2) * W), y = p.map((c) => ((1 - c.y) / 2) * H);
    return { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) };
  }
  function spots() {
    const s: Spots = {}, b = book()?.held;
    if (stage === "reading" && b && !turning) {
      const last = b.leaves * 2 + 1, at = boxOf(b.page(leafAt));
      if (!b.solid && portrait) {
        if (leafAt < last) s.next = { ...at, x: at.x + at.w * 0.4, w: at.w * 0.6 };
        if (leafAt > (b.first ?? 0)) s.prev = { ...at, w: at.w * 0.4 };
      } else if (!b.solid) {
        if (leafAt + 2 <= last) s.next = boxOf(b.page(leafAt | 1));
        if (leafAt >= 2) s.prev = boxOf(b.page(leafAt & ~1));
      }
      const m = b.marks(leafAt, portrait);
      for (const k in m) s[k as keyof Spots] = boxOf(m[k]);
    }
    if (stage === "closed") s.case = rectOf(root, 0);
    if (stage === "closed" || stage === "open") latch.forEach((l, i) => { if (!l.popped || stage === "open") s[i ? "latchR" : "latchL"] = rectOf(l.plate, 14); });
    if (stage === "open") for (const k in springs) if (!rows.some((p) => p.spring === k)) s[k as keyof Spots] = rectOf(k === "folder" ? parts.folderBack : springs[k].obj, 0); // the papers are in their folder
    if (stage === "open" || stage === "closed") { // only the part that shows
      const out = (portrait ? [[-0.11, -0.03], [0.11, -0.03], [-0.11, 0.075], [0.11, 0.075]] : [[-0.115, -0.03], [0.11, -0.03], [-0.115, 0.075], [0.11, 0.075]]).map(([x, z]) => parts.tag.localToWorld(new THREE.Vector3(x * TAG_SIZE, 0.006, z * TAG_SIZE)));
      s.tag = boxOf(out);
    }
    if (stage === "near") for (const p of PAPERS) s[p.part] = rectOf(parts[p.part], 0);
    o.onSpots(s);
  }

  /* ---------------- what the visitor can do ---------------- */
  let from: Stage = "open"; // where to go back to when a thing is put away
  let stage: Stage = o.startOpen ? "open" : "closed";
  let hovered: string | null = null;
  let coax: "latch" | "page" | null = null; // what is stirring by itself, once, to show that it can move
  const coaxed = new Set<string>();
  function stir(what: "latch" | "page", when: Stage) {
    if (o.still || coaxed.has(what)) return;
    setTimeout(() => {
      if (dead || stage !== when || hovered || coaxed.has(what)) return;
      coaxed.add(what);
      coax = what;
      draw();
      setTimeout(() => { coax = null; draw(); }, 420);
    }, 1500);
  }
  const go = (s: Stage) => { if (dead) return; stage = s; if (s === "open" && ready) setTimeout(() => { if (!dead) packBooks(); }, o.still ? 0 : 900); /* once everything has settled */ o.onStage(s); spots(); draw(); };
  const inView = () => {
    const b = book()?.held;
    b?.seen?.(leafAt, portrait);
    o.onLook({ first: portrait ? leafAt : leafAt & ~1, last: portrait ? leafAt : leafAt | 1, note: b?.picked?.(leafAt >> 1) ?? -1 });
    draw();
  };

  /** Small print is too fine for the shared picture, so these wear their own art laid flat across them. `askew` is how they lie. */
  function crisp(part: string, w: number, h: number, askew: number, file = part) {
    const shared = material("items") as THREE.MeshStandardMaterial, c = Math.cos(rad(askew)), n = Math.sin(rad(askew));
    const own = shared.clone();
    own.onBeforeCompile = (s, r) => { shared.onBeforeCompile(s, r); if (part !== "pass") s.uniforms.uKeep = keep.papers; };
    own.customProgramCacheKey = () => "pass";
    own.map = pic(`${file}.webp`);
    own.map.channel = 2;
    made[`${part}-packed`] = own;
    parts[part].traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const at = m.geometry.attributes.position as THREE.BufferAttribute, uv = new Float32Array(at.count * 2);
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), z = at.getZ(i), u = (x * c - z * n) / w, t = (x * n + z * c) / h;
        uv[i * 2] = u + 0.5;
        uv[i * 2 + 1] = t + 0.5;
      }
      m.geometry.setAttribute("uv2", new THREE.BufferAttribute(uv, 2));
      m.material = own;
    });
  }

  function moveIn() {
    if (ready) return;
    base.add(parts.base);
    lidIn.add(parts.lid);
    // the notebook, the passport and the pad lie here as the very pieces you pick up
    pad = makePad(tiles, piece, keep.rest);
    const packed = (name: keyof typeof PACKED, ...things: THREE.Object3D[]) => {
      const g = (parts[name] = new THREE.Group()), [x, y, z] = PACKED[name];
      g.add(...things);
      g.position.set(BASE_X + x, y, z);
      g.rotation.y = rad(HOMES[name]);
      g.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true; });
    };
    const shut = (w: number, ...names: string[]) => names.map((n) => { const o = piece(n); o.position.x -= w / 2; return o; });
    packed("notebook", ...shut(0.114, "nbBase", "nbCover", "nbSpine", "nbBand", "nbTop", "nbSide"));
    packed("passport", ...shut(0.09, "ppBase", "ppCover", "ppSpine"));
    packed("pad", pad.group.clone());
    for (const n of ["notebook", "pad", "passport", "phone"]) base.add(parts[n]); // the phone is only there to look at
    card = handled(makeCard(() => { backdrop = false; draw(); }), [0.06, 0.085]);
    waits.push(card.ready);
    lidIn.add(parts.window, parts.folderBack, parts.folderFront);
    for (const n of ["folderBack", "folderFront"]) parts[n].position.x -= BASE_X; // they are modelled in the middle
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.158, 0.0702).rotateX(-Math.PI / 2), keepable(plain("#fff4de", 0.8, 0, { map: pic("r-folder.webp"), envMap: sky }), keep.rest)); // what it says on the front
    label.geometry.attributes.uv.array.forEach((_, i, a) => { if (i % 2) (a as Float32Array)[i] = 1 - a[i]; });
    label.position.set(-BASE_X, 0.1389, -0.0215).sub(parts.folderFront.position);
    label.rotation.y = rad(-1.2);
    label.receiveShadow = true;
    parts.folderFront.add(label);
    for (const m of card.materials) if (!m.transparent) keepable(m, keep.rest);
    parts.card = card.packed;
    parts.card.position.fromArray(CARD_AT);
    for (const p of PAPERS) parts[p.part] = parts[p.slot];
    for (const n of ["pass", ...PAPERS.map((p) => p.part), "card"]) lidIn.add(parts[n]);
    crisp("pass", 0.205, 0.0787, 2);
    for (const p of PAPERS) crisp(p.part, SIZE.w, SIZE.h, HOMES[p.part], `w-${p.part}-lid`);
    laptop.add(parts.laptopBase, parts.laptopKeys, hinge);
    hinge.position.copy(parts.laptopLid.position);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.33, 14).rotateZ(Math.PI / 2), make("#1c2852", "leather", 0.55, { fine: 3.4, depth: 0.16, tone: 0.22 }, { vertexColors: false })); // so you can't see the bed between the lid and the keys
    rod.position.copy(hinge.position);
    laptop.add(rod);
    for (const n of ["laptopLid", "laptopScreen"]) { parts[n].position.set(0, 0, 0); hinge.add(parts[n]); }
    parts.laptopScreen.traverse((m) => { // rounded like the lid it sits in, the same distance from every edge
      if (!(m instanceof THREE.Mesh)) return;
      const { x, z0, z1, round: r } = SCREEN, s = new THREE.Shape().moveTo(-x + r, z0).lineTo(x - r, z0).absarc(x - r, z0 + r, r, -Math.PI / 2, 0, false).lineTo(x, z1 - r).absarc(x - r, z1 - r, r, 0, Math.PI / 2, false).lineTo(-x + r, z1).absarc(-x + r, z1 - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, z0 + r).absarc(-x + r, z0 + r, r, Math.PI, Math.PI * 1.5, false);
      m.geometry.dispose();
      m.geometry = new THREE.ShapeGeometry(s, 10).rotateX(Math.PI / 2).translate(0, SCREEN.y, 0);
      m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1);
    });
    laptopHome.makeRotationY(rad(0.6)).setPosition(BASE_X, 0.0905, -0.2012);
    laptop.updateMatrixWorld(true);
    box.setFromObject(parts.laptopScreen, true).getCenter(screenCentre);
    laptop.worldToLocal(screenCentre).sub(hinge.position);
    box.setFromObject(laptop, true).getCenter(lidCentre);
    laptop.worldToLocal(lidCentre);
    for (const n of ["pass", ...NAMES]) if (n !== "tag") springs[n] = { obj: parts[n], base: parts[n].position.clone(), y: 0, v: 0, to: 0, along: UP };
    springs.card.along = CARD_OUT;
    springs.pass.along = PASS_OUT;
    springs.folder = { obj: parts.folderFront, base: parts.folderFront.position.clone(), y: 0, v: 0, to: 0, along: UP };
    for (const p of PAPERS) { const c = new THREE.Box3().setFromObject(parts[p.part], true).getCenter(new THREE.Vector3()); lidIn.worldToLocal(c); c.y = parts[p.part].position.y; rows.push({ obj: parts[p.part], spring: p.part, home: parts[p.part].position.clone(), c }); }
    springs.laptop = { obj: laptop, base: new THREE.Vector3(), y: 0, v: 0, to: 0, along: UP };
    ready = true;
  }
  laptop.visible = false;
  inside.then(() => { if (dead) return; moveIn(); laptop.visible = swing > 0; warm(); draw(); return ahead(); }).catch(() => {});

  /** Waits for every picture asked for so far, and hands them to the graphics card one at a time. */
  async function prepare() {
    for (let n = -1; n !== waits.length; ) { n = waits.length; await Promise.all(waits); }
    for (const t of pics) { if (dead) return; if (!t.image || sent.has(t)) continue; sent.add(t); renderer.initTexture(t); if (live) await rest(); }
    await warmed();
  }
  /** Hands the graphics card everything inside the case before it is needed, so the lid opens without a hitch. */
  async function ahead() {
    /** Waits for a quiet moment, and says whether there is no point any more. */
    const busy = async () => { while (!dead && swing <= 0 && (frame || tweens.size)) await rest(); return dead || swing > 0; };
    await prepare();
    if (await busy()) return;
    parts.lid.visible = parts.base.visible = laptop.visible = true;
    // the first drawing gets it all onto the graphics card, the next ones say how fast this computer is, so the first move is already the right size
    const gl = renderer.getContext(), dot = new Uint16Array(4), took = () => { const t = performance.now(); renderer.setRenderTarget(sharp); renderer.render(scene, camera); renderer.readRenderTargetPixels(sharp, 0, 0, 1, 1, dot); gl.finish(); return performance.now() - t; };
    took();
    await rest();
    if (await busy()) { laptop.visible = swing > 0; return; }
    slow = Math.min(took(), took(), took()) > 9;
    renderer.setRenderTarget(quick);
    renderer.render(scene, camera);
    laptop.visible = false;
    backdrop = false; // its picture was borrowed for the measuring
    if (slow) { // a smaller picture of the shadows too: at full size it takes as long as the whole room. It blends in, so nobody sees the change
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      showMat.uniforms.a.value = showMat.uniforms.b.value = picture.texture;
      showMat.uniforms.k.value = 0;
      pass(showMat, quick);
      fade(quick, 0.4);
    }
    draw();
  }

  /** Turns to page n, and on a phone slides across to it. */
  function leaf(n: number) {
    const b = book()?.held;
    if (n < (b?.first ?? 0)) n = b!.first!;
    if (stage !== "reading" || turning || !b || b.solid || n === leafAt || n < 0 || n > b.leaves * 2 + 1) return;
    const on = leafAt >> 1, from = turned.map((t, i) => t + (peek > 0 && i === on ? peek : peek < 0 && i === on - 1 ? peek : 0)), to = turned.map((_, i) => (n >= i * 2 + 2 ? 1 : 0));
    const moving = to.map((t, i) => (t === turned[i] ? -1 : i)).filter((i) => i >= 0), p0 = pan, p1 = n & 1 ? 1 : -1;
    way = n > leafAt ? 1 : -1;
    if (way < 0) moving.reverse();
    peek = 0;
    turning = true;
    hovered = null;
    leafAt = n;
    spots();
    const wait = 0.16, time = moving.length ? 0.95 + wait * (moving.length - 1) : 0.55;
    tween(time, (k) => {
      moving.forEach((i, j) => { const t = clamp((k * time - j * wait) / 0.95); turned[i] = mix(from[i], to[i], glide(t)); });
      pan = mix(p0, p1, glide(k));
    }, () => { turned = to; turning = false; inView(); spots(); });
  }

  /** The laptop's way up and the books', told from 0 to 1. Putting them back plays the same thing the other way round. */
  function carry(k: number) {
    lift = Math.max(0.0001, part(k, 0, 0.72));
    bootK = part(k, 0.28, 0.96);
    blur = smooth(part(k, 0.04, 0.6));
    wake = smooth(part(k, 0.66, 0.92));
    keyMat.emissiveIntensity = wake * 1.6;
  }
  function bring(k: number, solid: boolean) {
    raise = Math.max(0.0001, solid ? k : part(k, 0, 0.74));
    blur = smooth(slides() ? part(k, SLIDE, 0.9) : part(k, 0.04, solid ? 0.8 : 0.6));
    spread = ease(part(k, solid ? 0.3 : 0.36, 1));
  }

  const engine: Engine = {
    popLatch(side) {
      const l = latch[side];
      if (stage !== "closed" || l.popped) return;
      l.popped = 0.001;
      const both = latch.every((x) => x.popped);
      if (both) setTimeout(() => engine.open(), o.still ? 0 : 200); // the lid sets off as the second one springs up
      tween(0.42, (k) => { l.popped = Math.max(0.001, outCubic(k)); }, () => draw());
      spots();
    },
    open() {
      if (stage !== "closed") return;
      go("opening");
      inside.then(async () => {
        if (!ready) moveIn();
        await prepare();
        if (dead) return;
        laptop.visible = true;
        tween(portrait ? 1.8 : 2.4, (k) => {
          turn = portrait ? 1 : ease(part(k, 0, 0.56));
          swing = fall(part(k, portrait ? 0 : 0.26, 1));
          view(ease(part(k, 0, 0.94)));
        }, () => { swing = turn = 1; view(1); go("open"); });
      }).catch(o.onFail);
    },
    close() {
      if (stage !== "open") return;
      engine.hover(null);
      go("closing");
      const time = portrait ? 1.7 : 2.3;
      tween(time, (k) => {
        swing = 1 - ease(part(k, 0, portrait ? 1 : 0.74));
        turn = portrait ? 1 : 1 - ease(part(k, 0.44, 1));
        view(1 - ease(part(k, 0.06, 1)));
      }, () => {
        swing = 0;
        turn = portrait ? 1 : 0;
        view(0);
        laptop.visible = false;
        tween(0.5, (k) => latch.forEach((l, i) => { l.popped = 1 - outCubic(part(k, i * 0.45, i * 0.45 + 0.5)); }), () => { for (const l of latch) l.popped = 0; go("closed"); });
      });
    },
    hover(what) {
      if (hovered === what) return;
      hovered = what;
      if (what && stage === "open") books[what as BookName]?.art();
      for (const k in springs) springs[k].to = !o.still && (stage === "open" || (k === "tag" && stage === "closed")) && k === what ? (k === "laptop" ? 0.014 : k === "tag" ? 0.026 : 0.01) : 0;
      draw();
    },
    async lift() {
      if (stage !== "open") return;
      engine.hover(null);
      held = "laptop";
      go("lifting");
      await warmed();
      if (dead) return;
      tween(1.9, carry, () => { carry(1); go("screen"); });
    },
    async read(which) {
      if (stage !== "open" && stage !== "near" && !(which === "tag" && stage === "closed")) return;
      from = stage;
      hovered = null;
      go("lifting");
      if (which !== "tag") await packBooks();
      await books[which]?.art();
      await warmed();
      if (dead || !books[which]) return;
      held = which;
      spread = 0;
      leafAt = books[which]!.held.first ?? 0;
      turned = Array(books[which]!.held.leaves).fill(0);
      pan = leafAt & 1 ? 1 : -1;
      pad?.light(which === "pad");
      const solid = !!books[which]!.held.solid, show = (k: number) => bring(k, solid);
      tween(slides() ? 1.6 : solid ? 1.25 : 1.8, show, () => { show(1); go("reading"); inView(); if (!solid) stir("page", "reading"); });
    },
    turn(to) { if (held === "card" || held === "tag") engine.pick(0); else leaf(portrait ? leafAt + to : (leafAt & ~1) + to * 2); },
    section(n) { leaf(n * 2); },
    pick(note) {
      const b = book()?.held;
      if (stage !== "reading" || turning || !b?.pick) return;
      hovered = null;
      b.pick(leafAt >> 1, note);
      if (o.still) for (let i = 0; i < 4; i++) b.live!(1, null);
      if (portrait && held === "notebook" && !(leafAt & 1)) leaf(leafAt + 1); // the answer is on the facing page
      else if (portrait && b.answer && b.answer(leafAt) !== leafAt) leaf(b.answer(leafAt));
      else inView();
    },
    putBack() {
      if (stage === "reading") {
        go("returning");
        pad?.light(false);
        const solid = !!book()?.held.solid, loose = book()?.held.first, open = turned; // solid: nothing to close first. loose: no cover, so its sheets fall back in order
        way = -1;
        tween(slides() ? 1.45 : solid ? 1.1 : 1.55, (k) => { bring(1 - k, solid); if (loose) turned = open.map((t) => t * (1 - ease(part(k, 0, 0.6)))); }, () => { raise = blur = spread = 0; turned = turned.map(() => 0); go(from); });
        return;
      }
      if (stage !== "screen") return;
      go("returning");
      tween(1.6, (k) => carry(1 - k), () => { carry(0); lift = 0; go("open"); });
    },
    press(p, on) { pad?.press(p, on); draw(); },
    lean(p, x, y) { pad?.lean(p, x, y); draw(); },
    rumble() { pad?.rumble(); draw(); },
    near(to) {
      if (to ? stage !== "open" : stage !== "near") return;
      engine.hover(null);
      go("nearing");
      const move = (t: number) => { const k = to ? t : 1 - t; nearK = ease(part(k, 0, 0.7)); flap = ease(part(k, 0.06, 0.6)); fan = part(k, 0.34, 1); view(1); };
      tween(to ? 1.9 : 1.6, move, () => { move(1); go(to ? "near" : "open"); });
    },
    calm(on) { o.still = on; draw(); },
    side(back) { card?.start(back); tag.start(back); draw(); },
    keys(a, b) {
      const a0 = keyA.value.clone(), b0 = keyB.value.clone(), a1 = new THREE.Color(a), b1 = new THREE.Color(b);
      tween(0.5, (k) => { keyA.value.lerpColors(a0, a1, k); keyB.value.lerpColors(b0, b1, k); });
    },
    glass,
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      scene.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
      for (const m of Object.values(made)) m.dispose();
      for (const t of [picture, sharp, ping, pong, quick]) t.dispose();
      film.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };

  function size() {
    W = host.clientWidth || 1;
    H = host.clientHeight || 1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H);
    film.size(W, H, isTall(W, H));
    picture.setSize(W * dpr, H * dpr);
    sharp.setSize(W * dpr, H * dpr);
    quick.setSize(Math.round(W * dpr * 0.66), Math.round(H * dpr * 0.66));
    ping.setSize(Math.ceil(W / 3), Math.ceil(H / 3));
    pong.setSize(Math.ceil(W / 3), Math.ceil(H / 3));
    backdrop = rough = false;
    resized = true;
    was = null;
    arrange();
    if (stage === "reading") inView();
    view(swing);
    pose();
    spots();
    draw();
  }
  const watch = new ResizeObserver(size);
  watch.observe(host);
  springs.tag = { obj: parts.tag, base: parts.tag.position.clone(), y: 0, v: 0, to: 0, along: TAG_OUT };
  books.tag = { held: tag, home: new THREE.Vector3(), askew: new THREE.Quaternion(), art: () => tag.ready };
  tag.group.visible = false;
  tag.group.traverse((m) => { m.receiveShadow = false; });
  scene.add(tag.group);
  if (o.startOpen) { await inside; moveIn(); laptop.visible = true; }
  arrange();
  warm();
  await prepare(); // nothing is shown until all of it can be
  live = true;
  seen();
  o.onStage(stage);
  size();
  stir("latch", "closed");
  if (o.startOpen) setTimeout(() => { if (!dead) packBooks(); }, 400); // nobody popped the latches, so get things ready to pick up now
  return engine;
}

/** What stands between the sun and the bed: the bars of a window, and a branch outside. It is never seen, only its shadow. */
function windowPane() {
  const at: number[] = [], tri = (...p: number[][]) => { for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) at.push(q[0], q[1], q[2] ?? 0); };
  const bar = (x0: number, x1: number, y0: number, y1: number) => tri([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
  const { x: X, y: Y } = WINDOW;
  for (const x of [-0.27, 0.27]) bar(x - 0.022, x + 0.022, -Y, Y);
  bar(-X, X, -0.022, 0.022);
  let seed = 8;
  const any = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647; };
  for (let b = 0; b < 3; b++) {
    let x = -0.98 + b * 0.2, y = 0.8, a = -1.05 + any(-0.3, 0.3);
    for (let i = 0; i < 13; i++) {
      a += any(-0.28, 0.28);
      const x2 = x + 0.045 * Math.cos(a), y2 = y + 0.045 * Math.sin(a), z = 0.25;
      tri([x - 0.004, y, z], [x + 0.004, y, z], [x2 + 0.004, y2, z], [x2 - 0.004, y2, z]);
      x = x2; y = y2;
      for (const s of [-1, 1]) if (any(0, 1) < 0.72) {
        const t = a + s * any(0.6, 1.2), l = any(0.05, 0.085), w = any(0.012, 0.02);
        tri(...[[0, 0], [0.3, 1], [0.65, 0.8], [1, 0], [0.65, -0.8], [0.3, -1]].map(([u, e]) => [x + l * u * Math.cos(t) - w * e * Math.sin(t), y + l * u * Math.sin(t) + w * e * Math.cos(t), z]));
      }
    }
  }
  const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  o.castShadow = true;
  o.frustumCulled = false;
  return o;
}

/** The rest of the light in the room: a cool sky at the window, a little warmth coming back off the walls, and not much else. */
function studio(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.28, 0.42, 0.72).multiplyScalar(0.34);
  const panel = (size: number, p: [number, number, number], k: number, r: number, g: number, b: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(1.6, [-1.5, 2.3, 1.2], 4.6, 0.56, 0.7, 1);
  panel(1.2, [1.7, 1.2, 1.5], 3.1, 1, 0.74, 0.55);
  panel(9, [0, -4, 0], 0.2, 1, 0.5, 0.38); // off the covers and the floor
  const g = new THREE.PMREMGenerator(renderer);
  const t = g.fromScene(s, 0.02).texture;
  g.dispose();
  return t;
}
