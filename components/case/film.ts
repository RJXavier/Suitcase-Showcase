/*
 * The film miniature: what everything is made of, and the camera it is filmed with.
 * The scene is drawn into a picture first. Then it goes through the lens: whatever is far from the case falls out of focus, the film turns light into
 * colour (a table, lut.png), and a fine grain lies over it.
 *
 * The picture's alpha says what each point is: 0 the bed and its room, 1 what must stay sharp, and a half for the case behind something in your hands.
 */
import * as THREE from "three";

export const GROUND = "#5a2a2c";
const VERT = "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}";
const KEEP = "uniform float held;float kept(float a){return mix(clamp(a,0.,1.),smoothstep(.55,.97,a),step(.001,held));}";

const LENS = `
varying vec2 vUv; uniform sampler2D t,m,was,far,film; uniform vec2 size; uniform float phone,since;
${KEEP}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 develop(vec3 c){
  c=clamp((log2(max(c,1e-5))+13.)/18.,0.,1.)*32.;float b=min(floor(c.b),31.);
  vec2 p=vec2((c.r+.5)/1089.,(c.g+.5)/33.);
  return mix(texture2D(film,p+vec2(b*33./1089.,0.)).rgb,texture2D(film,p+vec2((b+1.)*33./1089.,0.)).rgb,c.b-b);
}
vec4 see(vec2 v){vec4 c=texture2D(t,v);return since<1.?mix(texture2D(was,v),c,since):c;}
void main(){
  vec4 c=see(vUv);
  float near=texture2D(m,vUv).r,keep=kept(c.a);
  float lost=smoothstep(.30,.02,near)*(1.-keep)*(1.-held)*mix(1.,.8,phone);
  vec3 im=mix(c.rgb,texture2D(far,vUv).rgb,lost);
  im=develop(im);
  float hand=keep*held; // what you are holding is there to be read: blacks go to black
  im=min(pow(max(im,0.),vec3(1.+.16*hand))*(1.+.03*hand),1.);
  vec2 u=(vUv-.5)*vec2(1.,mix(.92,.7,phone));
  im*=1.-smoothstep(.30,.86,length(u))*.20*(1.-keep*.7);
  im+=(h1(floor(vUv*size*1.25)+3.)-.5)*.024*(1.-keep*.55);
  gl_FragColor=vec4(im,1.);
}`;

export function makeLens(renderer: THREE.WebGLRenderer, film: THREE.Texture) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene().add(quad), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rt = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
  const small = [rt(), rt()], soft = [rt(), rt()], held = { value: 0 };
  const base = { vertexShader: VERT, depthTest: false, depthWrite: false };
  const blur = new THREE.ShaderMaterial({ ...base, toneMapped: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, fragmentShader: "varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,vUv)*.196;c+=(texture2D(t,vUv+d*1.41)+texture2D(t,vUv-d*1.41))*.297;c+=(texture2D(t,vUv+d*3.29)+texture2D(t,vUv-d*3.29))*.0945;c+=(texture2D(t,vUv+d*5.18)+texture2D(t,vUv-d*5.18))*.0104;gl_FragColor=c;}" });
  const mask = new THREE.ShaderMaterial({ ...base, toneMapped: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, held }, fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 d;${KEEP}void main(){float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=kept(texture2D(t,vUv+(vec2(float(i),float(j))-1.5)*.25*d).a);gl_FragColor=vec4(a/16.);}` });
  const lens = new THREE.ShaderMaterial({ ...base, uniforms: { t: { value: null }, m: { value: small[0].texture }, far: { value: soft[1].texture }, film: { value: film }, size: { value: new THREE.Vector2(1, 1) }, phone: { value: 0 }, was: { value: null }, since: { value: 1 }, held }, fragmentShader: LENS });
  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(flat, cam); };
  /** Blurs a picture into b, by way of a. */
  function soften(from: THREE.Texture, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, steps: number[]) {
    let src = from;
    for (const r of steps) {
      blur.uniforms.t.value = src; blur.uniforms.d.value.set(r / a.width, 0); pass(blur, a);
      blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(0, r / a.height); pass(blur, b);
      src = b.texture;
    }
  }
  return {
    rt, pass, soften, flat, flatCam: cam, quad,
    size(W: number, H: number, phone: boolean) {
      lens.uniforms.size.value.set(W, H);
      lens.uniforms.phone.value = phone ? 1 : 0;
      for (const s of small) s.setSize(Math.ceil(W / 12), Math.ceil(H / 12));
      for (const s of soft) s.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    },
    /** `was` and `since` blend over from an earlier picture of the same view, so a change of sharpness doesn't show. */
    show(picture: THREE.WebGLRenderTarget, inHand: number, phone: boolean, was: THREE.WebGLRenderTarget | null = null, since = 1) {
      lens.uniforms.was.value = was?.texture ?? null;
      lens.uniforms.since.value = was ? since : 1;
      held.value = inHand;
      if (inHand < 1) {
        mask.uniforms.t.value = picture.texture;
        mask.uniforms.d.value.set(1 / small[0].width, 1 / small[0].height);
        pass(mask, small[0]);
        soften(small[0].texture, small[1], small[0], phone ? [1, 1.8, 2.6] : [1.4, 2.4, 3.6]);
        soften(picture.texture, soft[0], soft[1], phone ? [0.45] : [0.62]);
      }
      lens.uniforms.t.value = picture.texture;
      pass(lens, null);
    },
    dispose() { for (const s of [...small, ...soft]) s.dispose(); for (const m of [blur, mask, lens]) m.dispose(); quad.geometry.dispose(); },
  };
}

export type Stuff = "cloth" | "knit" | "wool" | "leather" | "wood" | "paint";
const TILE: Record<Stuff, number> = { cloth: 0.19, knit: 0.175, wool: 0.24, leather: 0.1, wood: 0.62, paint: 0.36 }; // metres
const DARK = "vec3(.30,.23,.22)";
export type Dress = {
  stuff: Stuff;
  tiles: Record<Stuff, THREE.Texture>;
  fine?: number; // for small things seen close up: how many times smaller the pattern is
  depth?: number; // how deep the threads, pores or brush marks are
  tone?: number; // how much they change the colour
  grain?: "y" | "z"; // which way the grain runs, if not along x
  chips?: string; // the colour under the paint, where the edges are rubbed
  fuzz?: number; // how far loose fibres catch the light along the outline
  from?: "above" | "front"; // look at it from one side only: plenty for big flat things, and much quicker
  keep?: { value: number };
};

/**
 * Dresses a material in cloth, wood, leather or paint, from three sides, so nothing needs its own picture.
 * The points of the models bring along: red, the light left in the corners; green, how sharp the edge is; blue, a number for each piece, so that no two boards match.
 */
export function dress<M extends THREE.MeshStandardMaterial>(m: M, { stuff, tiles, fine = 1, depth = 1, tone = 1, grain, chips, fuzz = 0, from, keep = { value: 1 } }: Dress): M {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), turn = grain === "y" ? "yxz" : grain === "z" ? "zyx" : "xyz";
  const side = from === "above" ? 1 : from === "front" ? 2 : 0;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uTile: { value: tiles[stuff] }, uWear: { value: tiles.paint }, uStuff: { value: new THREE.Vector4(depth, fine / TILE[stuff], tone, fuzz) }, uChips: { value: new THREE.Color(chips ?? "#000") } });
    s.vertexShader = "varying vec3 vAtP,vAtN;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAtP=position;vAtN=normal;");
    s.fragmentShader = "varying vec3 vAtP,vAtN;uniform sampler2D uTile,uWear;uniform vec4 uStuff;uniform vec3 uChips;uniform mat3 normalMatrix;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `
      vec3 piece=vec3(1.,0.,.5);
      #ifdef USE_COLOR
        piece=vColor.rgb;
      #endif
      vec3 atP=vAtP.${turn}*uStuff.y+piece.b*vec3(3.7,5.3,2.9),atN=abs(normalize(vAtN.${turn}));
      ${side ? `vec3 tA=texture2D(uTile,atP.${from === "above" ? "xz" : "xy"}).rgb;float stuffTone=tA.b;` : `vec3 tW=atN*atN*atN*atN;tW/=tW.x+tW.y+tW.z;
      vec3 tA=texture2D(uTile,atP.zy+.37).rgb,tB=texture2D(uTile,atP.xz).rgb,tC=texture2D(uTile,atP.xy+.71).rgb;float stuffTone=tA.b*tW.x+tB.b*tW.y+tC.b*tW.z;`}
      float old=texture2D(uWear,vAtP.xz*.83+vAtP.yy*vec2(.61,.47)+piece.b).b;
      diffuseColor.rgb*=max(.12,1.+(stuffTone-.5)*2.*uStuff.z)*(1.+(old-.5)*.5)*mix(.86,1.12,${stuff === "wood" ? "fract(piece.b*7.3)" : ".5"});
      float corner=smoothstep(.08,.92,piece.r+(old-.5)*.35);
      diffuseColor.rgb*=mix(${DARK},vec3(1.),corner);
      ${chips ? "diffuseColor.rgb=mix(diffuseColor.rgb,uChips,smoothstep(.40,.62,piece.g*.62+(stuffTone-.5)*.9+(old-.5)*.9)*.72);" : ""}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {${side ? `vec2 y=(tA.rg-.5)*2.;vec3 d=${from === "above" ? "vec3(y.x,0.,y.y)" : "vec3(y,0.)"};` : `vec2 x=(tA.rg-.5)*2.*tW.x,y=(tB.rg-.5)*2.*tW.y,z=(tC.rg-.5)*2.*tW.z;
      vec3 d=vec3(y.x+z.x,x.y+z.y,x.x+y.y);`}
      normal=normalize(normal-normalMatrix*d.${turn}*uStuff.x*faceDirection);
      roughnessFactor=clamp(roughnessFactor+(.5-stuffTone)*.45,.16,1.);}`)
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.25,1.,piece.r);reflectedLight.indirectSpecular*=piece.r*piece.r;")
      .replace("#include <opaque_fragment>", `${fuzz ? "outgoingLight*=1.+uStuff.w*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2);" : ""}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key()}dress${turn}${side}${chips ? "c" : ""}${fuzz ? "f" : ""}${stuff === "wood" ? "w" : ""}`;
  return keepable(m, keep);
}

/** Paper that has been handled: fibres, a few faint stains, and edges gone brown. `size` is one sheet, in metres. */
export function aged<M extends THREE.MeshStandardMaterial>(m: M, tiles: Record<Stuff, THREE.Texture>, size: [number, number], worn = 1): M {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uFibre: { value: tiles.wool }, uStain: { value: tiles.paint }, uSheet: { value: new THREE.Vector2(...size) }, uWorn: { value: worn } });
    s.vertexShader = "varying vec2 vOn;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvOn=position.xz;");
    s.fragmentShader = "varying vec2 vOn;uniform sampler2D uFibre,uStain;uniform vec2 uSheet;uniform float uWorn;uniform mat3 normalMatrix;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
      vec3 fibre=texture2D(uFibre,vOn*21.).rgb;float stain=texture2D(uStain,vOn*3.1+.37).b;
      diffuseColor.rgb*=(1.+(fibre.b-.5)*.16+(stain-.5)*.22)*vec3(1.,.95,.855);
      #ifdef USE_MAP
        vec2 rim=min(vMapUv,1.-vMapUv)*uSheet;
        diffuseColor.rgb*=mix(mix(vec3(1.),vec3(.72,.60,.46),uWorn),vec3(1.),smoothstep(-.0012,.0052,min(rim.x,rim.y)+(stain-.5)*.011+(fibre.b-.5)*.004));
      #endif`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal=normalize(normal-normalMatrix*vec3(fibre.r-.5,0.,fibre.g-.5)*.32*faceDirection);");
  };
  m.customProgramCacheKey = () => `${key()}aged`;
  return m;
}

/** Says how much of this must stay sharp: 1 all of it, a half when it is behind what you are looking at, 0 for the room. */
export function keepable<M extends THREE.Material>(m: M, keep: { value: number }): M {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.uKeep = keep;
    if (!s.fragmentShader.includes("uniform float uKeep;")) s.fragmentShader = "uniform float uKeep;\n" + s.fragmentShader.replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.a=uKeep;");
  };
  m.customProgramCacheKey = () => `${key()}keep`;
  return m;
}
