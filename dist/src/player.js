// Skinned footballers: geometry, materials and kit artwork.
import * as THREE from 'three';
import {loadPack, loadTexture, canvas, canvasTexture, normalFromHeight} from './assets.js';

// Each entry is a body with its own face, build, hair and skin.
export const CAST = {
  f1: {skin: 'young_lightskinned_male_diffuse3', hair: 'short04', buzz: true, eye: 'brown', brow: 'eyebrow010', hairColor: 0x3a281c},
  f2: {skin: 'young_darkskinned_male_diffuse', hair: 'short01', eye: 'brown', brow: 'eyebrow006', hairColor: 0x15110f, tone: [1.5, 1.42, 1.38]},
  f3: {skin: 'young_lightskinned_male_diffuse2', hair: 'short04', eye: 'brownlight', brow: 'eyebrow009', hairColor: 0x1c1512},
  k1: {skin: 'middleage_lightskinned_male_diffuse2', hair: 'short04', eye: 'grey', brow: 'eyebrow001', hairColor: 0x5b432c, keeper: true},
  k2: {skin: 'middleage_darkskinned_male_diffuse', hair: 'short01', buzz: true, eye: 'brown', brow: 'eyebrow006', hairColor: 0x120f0e, keeper: true}
};

export const FACES = ['shout', 'grit', 'sad', 'blink'];

const textures = new Map();
const tex = (path, o) => { if (!textures.has(path)) textures.set(path, loadTexture(path, o)); return textures.get(path); };

let shared;
function sharedMaps() {
  if (shared) return shared;
  // A birdseye football knit, skin pores and brushed latex, all tiling.
  const knit = normalFromHeight(128, (u, v) => {
    const a = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16), b = Math.sin((u + v) * Math.PI * 32) * .25;
    return Math.max(-.25, a) + b;
  }, 1.1);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = Array.from({length: 420}, () => [rnd(), rnd(), .6 + rnd() * .8]);
  const cell = pts.reduce((g, p) => { const k = (p[0] * 16 | 0) + (p[1] * 16 | 0) * 16; (g[k] ||= []).push(p); return g; }, {});
  const pores = normalFromHeight(256, (u, v) => {
    let d = 1, ci = u * 16 | 0, cj = v * 16 | 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const p of cell[((ci + i + 16) % 16) + ((cj + j + 16) % 16) * 16] || []) {
      let x = Math.abs(u - p[0]), y = Math.abs(v - p[1]); x = Math.min(x, 1 - x); y = Math.min(y, 1 - y);
      d = Math.min(d, Math.hypot(x, y) * 26 * p[2]);
    }
    return Math.min(1, d) * .9;
  }, 1.0);
  const rib = normalFromHeight(64, u => Math.sin(u * Math.PI * 8), .9);
  return shared = {knit, pores, rib};
}

// Approximate light bleeding through skin: shadow edges stay warm rather than going grey.
// Skin scatters light, and carries a soft shadow of cropped hair so the hairline never looks stuck on.
function skinShader(m, hair) {
  m.onBeforeCompile = s => {
    s.uniforms.uHair = {value: new THREE.Color(hair)};
    s.vertexShader = 'attribute float aScalp; varying float vScalp; varying vec3 vRest;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vScalp = aScalp; vRest = position;');
    s.fragmentShader = 'uniform vec3 uHair; varying float vScalp; varying vec3 vRest;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  vec3 hc = floor(vRest * 1100.); float stub = fract(sin(dot(hc, vec3(12.9898, 78.233, 37.719))) * 43758.5453); float scalp = smoothstep(.08, .85, vScalp + (stub - .5) * .30);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHair * (.55 + .5 * stub), scalp * .90);`);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  vec3 wrap = clamp((vec3(nl) + vec3(.42,.16,.08)) / (1. + vec3(.42,.16,.08)), 0., 1.);
  reflectedLight.directDiffuse += max(wrap * wrap - vec3(saturate(nl)), 0.) * directLight.color * BRDF_Lambert(material.diffuseColor) * 1.1;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin`);
  };
  m.customProgramCacheKey = () => 'skin';
  return m;
}

// Fabric catches light at grazing angles.
function clothShader(m, key = 'cloth') {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  float fuzz = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.5);
  outgoingLight += fuzz * .55 * diffuseColor.rgb * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(.04));
  if (!gl_FrontFacing) outgoingLight *= .35;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const css = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;

// UV rectangles of the shirt panels, in canvas pixels for a 1024 sheet.
const FRONT = {x: 433, y: 35, w: 278, h: 354}, BACK = {x: 19, y: 19, w: 327, h: 370};
const SLEEVES = [{x: 749, y: 120, w: 224, h: 116}, {x: 749, y: 273, w: 224, h: 117}];

// Stroke the garment's real open edges (from the mesh) so trim always sits on collar, cuffs and hem.
function trimEdges(x, edges, size, pick) {
  x.lineCap = 'round';
  for (const [a, b, c, d] of edges) {
    const w = pick((a + c) / 2, (b + d) / 2); if (!w || Math.hypot(a - c, b - d) > .06) continue;
    x.lineWidth = w[0]; x.strokeStyle = w[1]; x.beginPath(); x.moveTo(a * size, (1 - b) * size); x.lineTo(c * size, (1 - d) * size); x.stroke();
  }
}

export function drawShirt(kit, number, name, keeper, edges = []) {
  const S = 2, c = canvas(1024 * S), x = c.getContext('2d'); x.scale(S, S);
  const {base, second, trim, ink} = {ink: '#fff', ...kit};
  x.fillStyle = css(base); x.fillRect(0, 0, 1024, 1024);
  for (const r of [FRONT, BACK]) {
    x.save(); x.beginPath(); x.rect(r.x - 12, r.y - 16, r.w + 24, r.h + 32); x.clip();
    const cx = r.x + r.w / 2; x.fillStyle = css(second);
    if (kit.style === 'stripes') { const w = r.w / 9; for (let i = -5; i < 6; i += 2) x.fillRect(cx + (i - .5) * w, r.y - 20, w, r.h + 40); }
    if (kit.style === 'hoops') { const h = r.h / 8; for (let i = 1; i < 9; i += 2) x.fillRect(r.x - 20, r.y + i * h, r.w + 40, h); }
    if (kit.style === 'band') x.fillRect(r.x - 20, r.y + r.h * .40, r.w + 40, r.h * .17);
    if (kit.style === 'sash') { x.translate(cx, r.y + r.h / 2); x.rotate(r === FRONT ? .62 : -.62); x.fillRect(-r.w, -30, r.w * 2, 60); }
    if (kit.style === 'halves') x.fillRect(r === FRONT ? cx : r.x - 20, r.y - 20, r.w / 2 + 20, r.h + 40);
    if (kit.style === 'fade') { const g = x.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(.25, css(base)); g.addColorStop(1, css(second)); x.fillStyle = g; x.fillRect(r.x - 20, r.y - 20, r.w + 40, r.h + 40); }
    if (kit.style === 'graphic') {
      x.globalAlpha = .55;
      for (let i = 0; i < 26; i++) { const y = r.y + i * r.h / 24; x.beginPath(); x.moveTo(r.x - 20, y); for (let k = 0; k <= 12; k++) x.lineTo(r.x - 20 + k * (r.w + 40) / 12, y + (k % 2 ? -9 : 7)); x.lineWidth = 1 + i * .22; x.strokeStyle = css(second); x.stroke(); }
    }
    x.restore();
  }
  // Collar, cuffs and side seams.
  trimEdges(x, edges, 1024, (u, v) => u > .72 ? [keeper ? 22 : 17, css(trim)] : v > .8 ? [20, css(trim)] : [5, css(trim)]);
  // Crest and maker's mark, both fictional.
  const bx = FRONT.x + FRONT.w * .69, by = FRONT.y + FRONT.h * .30;
  x.save(); x.translate(bx, by); x.fillStyle = css(ink); x.beginPath(); x.moveTo(-13, -15); x.lineTo(13, -15); x.lineTo(13, 3); x.quadraticCurveTo(11, 14, 0, 20); x.quadraticCurveTo(-11, 14, -13, 3); x.closePath(); x.fill();
  x.fillStyle = css(kit.crest || trim === ink ? base : trim); x.font = '900 15px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText((kit.code || 'TP')[0], 0, 6); x.restore();
  x.fillStyle = css(ink); x.beginPath(); const mx = FRONT.x + FRONT.w * .31; x.moveTo(mx - 12, by + 6); x.lineTo(mx, by - 9); x.lineTo(mx + 12, by + 6); x.lineTo(mx + 5, by + 6); x.lineTo(mx, by); x.lineTo(mx - 5, by + 6); x.fill();
  // Number and name.
  const type = (t, px, py, size, w) => {
    x.font = `900 ${size}px "Arial Narrow",Impact,"Helvetica Neue",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = size * .07; x.strokeStyle = css(kit.outline || base); x.strokeText(t, px, py, w); x.fillStyle = css(ink); x.fillText(t, px, py, w);
  };
  const bcx = BACK.x + BACK.w / 2;
  if (name) type(name.toUpperCase(), bcx, BACK.y + 78, 33, 178);
  type(String(number), bcx, BACK.y + 186, 150, 170);
  type(String(number), FRONT.x + FRONT.w / 2, FRONT.y + 178, 62, 80);
  return c;
}

export function drawShorts(kit, number, edges = []) {
  const c = canvas(512), x = c.getContext('2d'); x.scale(.5, .5);
  x.fillStyle = css(kit.shorts); x.fillRect(0, 0, 1024, 1024);
  trimEdges(x, edges, 1024, (u, v) => v < .4 ? [14, css(kit.shortsTrim ?? kit.trim)] : null);
  x.fillStyle = css(kit.shortsInk ?? kit.ink ?? '#fff'); x.font = '900 60px "Arial Narrow",Arial,sans-serif'; x.textAlign = 'center';
  x.fillText(String(number), 130, 640);
  return c;
}

function drawSocks(kit) {
  const c = canvas(64, 256), x = c.getContext('2d');
  x.fillStyle = css(kit.socks); x.fillRect(0, 0, 64, 256);
  x.fillStyle = css(kit.sockTrim ?? kit.trim); x.fillRect(0, 40, 64, 9); x.fillRect(0, 56, 64, 9);
  return c;
}

// Arms need extra bones so that roll spreads along them. Without these the skin wrings like a wet towel.
function addTwist(geo, bones) {
  const at = Object.fromEntries(bones.map((b, i) => [b[0], i])), pos = n => bones[at[n]].slice(2, 5), extra = [];
  for (const s of ['l', 'r']) for (const [bone, next, parent, share] of [['upperarm', 'lowerarm', 'clavicle', t => 1 - THREE.MathUtils.smoothstep(t, .05, .8)], ['lowerarm', 'hand', 'lowerarm', t => THREE.MathUtils.smoothstep(t, .1, .95)]]) {
    const id = bones.length + extra.length, i = at[`${bone}_${s}`], a = pos(`${bone}_${s}`), d = pos(`${next}_${s}`).map((v, k) => v - a[k]), L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; extra.push([`${bone}_tw_${s}`, `${parent}_${s}`, ...a]);
    for (const g of Object.values(geo)) {
      const P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array;
      for (let v = 0; v < P.length / 3; v++) for (let k = 0; k < 4; k++) if (I[v * 4 + k] === i && W[v * 4 + k]) {
        const t = ((P[v * 3] - a[0]) * d[0] + (P[v * 3 + 1] - a[1]) * d[1] + (P[v * 3 + 2] - a[2]) * d[2]) / L, give = Math.round(W[v * 4 + k] * share(t)); if (!give) break;
        let low = -1; for (let m = 0; m < 4; m++) if (m !== k && (low < 0 || W[v * 4 + m] < W[v * 4 + low])) low = m; const spare = W[v * 4 + low]; W[v * 4 + k] += spare - give; I[v * 4 + low] = id; W[v * 4 + low] = give; break;
      }
    }
  }
  return extra;
}

export async function loadBody(id) {
  const c = CAST[id];
  const [pack, skin, hair, eye, brow, lash, boot, teeth] = await Promise.all([loadPack(`players/${id}.pack`), tex(`players/${c.skin}.webp`), tex(`players/hair_${c.hair}.webp`), tex(`players/eye_${c.eye}.webp`), tex(`players/brow_${c.brow}.webp`), tex('players/lash.webp'), tex('players/boot.webp', {srgb: false}), tex('players/teeth.webp')]);
  const geo = {};
  for (const [name, m] of Object.entries(pack.head.m)) {
    const q = pack.array(m.p), uvq = pack.array(m.uv), p = new Float32Array(q.length), uv = new Float32Array(uvq.length);
    for (let i = 0; i < q.length; i++) p[i] = q[i] * m.sc + m.lo[i % 3];
    for (let i = 0; i < uvq.length; i++) uv[i] = uvq[i] * m.us[i % 2] + m.ul[i % 2];
    const g = geo[name] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(pack.array(m.nr), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(pack.array(m.si), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(pack.array(m.sw), 4, true));
    g.setIndex(new THREE.BufferAttribute(pack.array(m.i), 1));
    if (m.scalp) g.setAttribute('aScalp', new THREE.BufferAttribute(pack.array(m.scalp), 1, true));
    if (m.mo) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = FACES.map(k => {
        const d = new Float32Array(p.length), s = m.mo[k];
        if (s) { const at = pack.array(s.i), v = pack.array(s.d); at.forEach((n, i) => { for (let a = 0; a < 3; a++) d[n * 3 + a] = v[i * 3 + a] * s.s; }); }
        return new THREE.BufferAttribute(d, 3);
      });
    }
  }
  const twist = addTwist(geo, pack.head.bones);
  return {id, cast: c, twist, bones: pack.head.bones, tails: pack.head.tails, geo, maps: {skin, hair, eye, brow, lash, boot, teeth}, edges: {shirt: pack.head.m.shirt.edge, shorts: pack.head.m.shorts.edge}};
}

export class Player {
  constructor(body) {
    this.body = body; this.root = new THREE.Group(); this.root.name = body.id;
    this.bones = {}; this.rest = {}; const list = [];
    for (const [name, parent, x, y, z] of body.bones) {
      const b = new THREE.Bone(), pr = parent >= 0 ? body.bones[parent] : null; b.name = name;
      b.position.set(x - (pr ? pr[2] : 0), y - (pr ? pr[3] : 0), z - (pr ? pr[4] : 0));
      (pr ? list[parent] : this.root).add(b); list.push(b); this.bones[name] = b; this.rest[name] = new THREE.Vector3(x, y, z);
    }
    for (const [name, parent, x, y, z] of body.twist) { const b = new THREE.Bone(), o = this.rest[parent]; b.name = name; b.position.set(x - o.x, y - o.y, z - o.z); this.bones[parent].add(b); list.push(b); this.bones[name] = b; }
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);
    this.materials = this.#materials(); this.meshes = {};
    for (const [name, g] of Object.entries(body.geo)) {
      const m = new THREE.SkinnedMesh(g, this.materials[name]); m.name = name;
      m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false;
      m.castShadow = !['eyes', 'brows', 'lashes', 'teeth'].includes(name); m.receiveShadow = true;
      if (name === 'hair') { m.renderOrder = 2; if (body.cast.buzz) continue; }
      this.root.add(m); this.meshes[name] = m;
    }
  }
  #materials() {
    const {knit, pores, rib} = sharedMaps(), {maps, cast} = this.body, S = o => new THREE.MeshStandardMaterial(o), rep = (t, r, ry = r) => { const k = t.clone(); k.repeat.set(r, ry); k.needsUpdate = true; return k; };
    const cloth = o => clothShader(S({roughness: .82, side: THREE.DoubleSide, normalMap: rep(knit, 52), normalScale: new THREE.Vector2(.2, .2), ...o}));
    const skin = skinShader(S({map: maps.skin, roughness: .52, normalMap: rep(pores, 22), normalScale: new THREE.Vector2(.28, .28), }), cast.hairColor); if (cast.tone) skin.color.setRGB(...cast.tone);
    const boots = S({map: maps.boot, roughness: .38, metalness: 0});
    this.bootColors = {main: {value: new THREE.Color(0xff4a1c)}, accent: {value: new THREE.Color(0xffffff)}};
    boots.onBeforeCompile = s => {
      Object.assign(s.uniforms, {bootMain: this.bootColors.main, bootAccent: this.bootColors.accent});
      s.fragmentShader = 'uniform vec3 bootMain,bootAccent;\n' + s.fragmentShader.replace('#include <map_fragment>', `
        vec4 bt = texture2D(map, vMapUv); float sole = smoothstep(.735, .72, vMapUv.y);
        diffuseColor.rgb = mix(vec3(.05), mix(bootMain * bt.r * 2.6, bootAccent * (.35 + bt.r * .8), smoothstep(.25,.75,bt.g)), sole);`);
    };
    return {
      skin, boots,
      shirt: cloth({}), shorts: cloth({normalMap: rep(knit, 60)}),
      socks: clothShader(S({roughness: .95, normalMap: rep(rib, 14, 1), normalScale: new THREE.Vector2(.5, .5), side: THREE.DoubleSide})),
      gloves: S({color: 0xffffff, roughness: .62, normalMap: rep(pores, 40), normalScale: new THREE.Vector2(.35, .35)}),
      hair: S({map: maps.hair, color: cast.hairColor, roughness: .62, alphaTest: .3, side: THREE.DoubleSide, alphaToCoverage: true}),
      teeth: S({map: maps.teeth, roughness: .35, side: THREE.DoubleSide}),
      eyes: S({map: maps.eye, roughness: .12}),
      brows: S({map: maps.brow, color: cast.hairColor, roughness: .9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}),
      lashes: S({map: maps.lash, color: 0x120c0a, roughness: .9, transparent: true, depthWrite: false})
    };
  }
  // Blend facial expressions, e.g. face({shout: 1}).
  face(mix) {
    for (const m of Object.values(this.meshes)) if (m.morphTargetInfluences) FACES.forEach((k, i) => { m.morphTargetInfluences[i] = mix[k] ?? 0; });
  }
  wear(kit, number, name) {
    const set = (m, c) => { m.map?.dispose(); m.map = canvasTexture(c); m.needsUpdate = true; };
    set(this.materials.shirt, drawShirt(kit, number, name, this.body.cast.keeper, this.body.edges.shirt));
    set(this.materials.shorts, drawShorts(kit, number, this.body.edges.shorts));
    set(this.materials.socks, drawSocks(kit));
    this.bootColors.main.value.set(css(kit.boots ?? 0xe8ff3a)); this.bootColors.accent.value.set(css(kit.bootAccent ?? 0xffffff));
    if (this.materials.gloves) this.materials.gloves.color.set(css(kit.gloves ?? 0xf4f4f0));
    return this;
  }
}
