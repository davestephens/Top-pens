// The playing surface: a shaded ground plane, real grass blades near the action, ball and markings.
import * as THREE from 'three';
import {canvas, canvasTexture, normalFromHeight} from './assets.js';
import {rng} from './sim.js';

// Shared by the ground and the blades, so stripes, wear and paint always line up.
const MACRO = `
uniform float uWet;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vnoise(p)*.5 + vnoise(p*2.1+7.3)*.27 + vnoise(p*4.3+1.7)*.15 + vnoise(p*9.1+3.1)*.08; }
float band(float v, float a, float b, float s){ return smoothstep(a - s, a + s, v) * (1. - smoothstep(b - s, b + s, v)); }
float boxLine(vec2 p, float hw, float d, float s){ float x = abs(p.x);
  return max(band(x, hw - .12, hw, s) * band(p.y, -.12, d, s), band(p.y, d - .12, d, s) * (1. - smoothstep(hw - s, hw + s, x))); }
float markings(vec2 p, float s){
  float m = band(p.y, -.12, 0., s) * (1. - smoothstep(34. - s, 34. + s, abs(p.x)));
  m = max(m, band(abs(p.x), 33.88, 34., s) * step(-.12, p.y) * step(p.y, 105.12));
  float z = p.y > 52.5 ? 105. - p.y : p.y; vec2 q = vec2(p.x, z);
  m = max(m, boxLine(q, 20.16, 16.5, s)); m = max(m, boxLine(q, 9.16, 5.5, s));
  m = max(m, band(p.y, 104.88, 105.12, s) * step(abs(p.x), 34.)); m = max(m, band(p.y, 52.44, 52.56, s) * step(abs(p.x), 34.));
  float r = length(q - vec2(0., 11.)); m = max(m, 1. - smoothstep(.11 - s, .11 + s, r)); m = max(m, band(r, 9.03, 9.15, s) * step(16.5, z));
  m = max(m, band(length(p - vec2(0., 52.5)), 9.03, 9.15, s)); return m; }
// rgb tint and paint amount for a point on the pitch.
vec4 turf(vec2 p, float soft){
  float n = fbm(p * .55), fine = fbm(p * 3.7);
  float stripe = smoothstep(-.06, .06, sin((p.y + .0) * 3.14159265 / 5.5)) ; float cross_ = smoothstep(-.05,.05, sin(p.x * 3.14159265 / 6.1));
  vec3 g = mix(vec3(.050,.112,.024), vec3(.092,.178,.040), stripe * .74 + cross_ * .26);
  g *= .80 + .42 * n; g = mix(g, g * vec3(1.35, 1.12, .75), smoothstep(.45, .8, fine) * .35);
  float mouth = exp(-pow(abs(p.x) / 2.6, 2.)) * exp(-pow((p.y - .7) / 1.15, 2.)), spot = exp(-dot(p - vec2(-.25, 11.5), p - vec2(-.25, 11.5)) * .85);
  float wear = smoothstep(.40, .86, (mouth * .95 + spot * .74) * (.45 + fine * 1.05));
  g = mix(g, mix(vec3(.150,.112,.058), vec3(.095,.068,.038), n), wear * .72);
  float paint = markings(p, soft) * smoothstep(.10, .42, fine + .18 - wear * .10);
  g *= 1. - .30 * uWet; return vec4(g, paint * .93); }
`;

export class Pitch {
  constructor() {
    this.group = new THREE.Group(); this.uniforms = {uWet: {value: 0}, uTime: {value: 0}};
    const rand = rng(11), N = 512, col = canvas(N), hc = canvas(N), x = col.getContext('2d'), h = hc.getContext('2d');
    x.fillStyle = '#7f7f7f'; x.fillRect(0, 0, N, N); h.fillStyle = '#000'; h.fillRect(0, 0, N, N);
    for (let i = 0; i < 15000; i++) {
      const px = rand() * N, py = rand() * N, a = rand() * 6.28, l = 7 + rand() * 15, k = i / 15000, v = 45 + 165 * k * (.65 + .35 * rand()), dx = Math.cos(a) * l, dy = Math.sin(a) * l;
      for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
        if (px + ox < -24 || px + ox > N + 24 || py + oy < -24 || py + oy > N + 24) continue;
        x.strokeStyle = `rgb(${v * (.9 + rand() * .15)},${v},${v * .8})`; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + dx, py + oy + dy); x.stroke();
        h.strokeStyle = `rgb(${255 * k},0,0)`; h.lineWidth = 1.6; h.beginPath(); h.moveTo(px + ox, py + oy); h.lineTo(px + ox + dx, py + oy + dy); h.stroke();
      }
    }
    const hd = h.getImageData(0, 0, N, N).data;
    const map = canvasTexture(col, {srgb: false, repeat: true, aniso: 16}), normal = normalFromHeight(N, (u, v) => hd[((v * N | 0) * N + (u * N | 0)) * 4] / 255, 1.5);
    normal.anisotropy = 16;
    const mat = this.material = new THREE.MeshStandardMaterial({roughness: .93, normalMap: normal, normalScale: new THREE.Vector2(.55, .55)});
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.uniforms, {tGrass: {value: map}});
      s.vertexShader = 'varying vec2 vPitch;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPitch = vec2(position.x, -position.y);');
      s.fragmentShader = 'varying vec2 vPitch; uniform sampler2D tGrass;\n' + MACRO + s.fragmentShader.replace('#include <map_fragment>', `
        float px = length(fwidth(vPitch)); vec4 tf = turf(vPitch, max(.012, px * .5));
        vec3 g1 = texture2D(tGrass, vPitch * .62).rgb, g2 = texture2D(tGrass, vPitch.yx * .171 + .3).rgb;
        float detail = mix(dot(g1, vec3(.333)) * 1.9, dot(g2, vec3(.333)) * 1.9, .4);
        diffuseColor.rgb = mix(tf.rgb * detail, vec3(.74,.77,.72) * (.72 + .3 * detail), tf.a);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - uWet * (.30 + .28 * smoothstep(.45,.75,fbm(vPitch * .9)));')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, normalize(vNormal), uWet * .45));');
    };
    const geo = new THREE.PlaneGeometry(104, 150), uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * .62, pos.getY(i) * .62);
    const plane = new THREE.Mesh(geo, mat); geo.translate(0, -52, 0); plane.rotation.x = -Math.PI / 2; plane.receiveShadow = true;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * .62, pos.getY(i) * .62);
    this.group.add(plane);
  }
  // Instanced blades around the penalty area.
  grass(count) {
    if (this.blades) { this.group.remove(this.blades); this.blades.geometry.dispose(); this.blades = null; } if (!count) return;
    const P = [], T = [], I = [], B = 5, r = rng(3);
    for (let b = 0; b < B; b++) {
      const a = b / B * 6.283 + r() * .8, ox = Math.cos(a * 2.3) * .022, oz = Math.sin(a * 1.7) * .022, w = .0036 + r() * .002, H = .022 + r() * .016, lean = .010 + r() * .014, c = Math.cos(a), s = Math.sin(a), k = P.length / 3;
      for (const [t, ww] of [[0, 1], [.55, .8], [1, 0]]) for (const e of ww ? [-1, 1] : [0]) { P.push(ox + c * lean * t * t - s * w * ww * e, H * t, oz + s * lean * t * t + c * w * ww * e); T.push(t); }
      I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    }
    const g = new THREE.InstancedBufferGeometry(), off = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const near = r() < .5; off[i * 4] = near ? (r() - .5) * 8 : (r() - .5) * 17; off[i * 4 + 1] = near ? 8 + r() * 11 : -2.2 + r() * 20.5; off[i * 4 + 2] = r() * 6.283; off[i * 4 + 3] = .7 + r() * .65;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const m = new THREE.MeshStandardMaterial({roughness: .75, side: THREE.DoubleSide});
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = 'attribute float aTip; attribute vec4 aOff; varying float vTip; varying vec4 vTurf; uniform float uTime;\n' + MACRO + s.vertexShader.replace('#include <begin_vertex>', `
        float ca = cos(aOff.z), sa = sin(aOff.z); vec3 transformed = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * aOff.w;
        vTip = aTip; vTurf = turf(aOff.xy, .012); float bare = smoothstep(.06, .11, vTurf.r / max(vTurf.g, .01) - .55); transformed *= 1. - .65 * bare;
        transformed.x += sin(uTime * 1.7 + aOff.x * 1.3 + aOff.y) * .0035 * aTip; transformed.xz += aOff.xy;`);
      s.fragmentShader = 'varying float vTip; varying vec4 vTurf;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = mix(vTurf.rgb * mix(.62, 1.42, vTip), vec3(.78,.8,.74) * mix(.6, 1., vTip), vTurf.a);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const mesh = this.blades = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.group.add(mesh);
  }
}

// A 32-panel match ball. The panel layout is computed on the sphere, so there is no texture seam or pole pinch.
// Soft contact shadows that ground the ball and the players' boots.
export class Contacts {
  constructor(scene, n) {
    const c = canvas(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.45, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const map = canvasTexture(c); this.m = Array.from({length: n}, () => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4})); o.rotation.x = -Math.PI / 2; o.renderOrder = 1; scene.add(o); return o; });
  }
  set(i, x, y, z, size, reach = .5) { const o = this.m[i], k = Math.max(0, 1 - y / reach); o.visible = k > .02; o.position.set(x, .012, z); o.scale.setScalar(size * (1 + (1 - k) * .8)); o.material.opacity = .62 * k * k; }
}

export function makeBall() {
  const f = (1 + Math.sqrt(5)) / 2, pent = [], hex = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) pent.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) hex.push([a, b, c]); hex.push([0, a / f, b * f], [a / f, b * f, 0], [b * f, 0, a / f]); }
  const un = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, P = pent.map(un), H = hex.map(un);
  const W = 1024, D = 512, c = canvas(W, D), x = c.getContext('2d'), im = x.createImageData(W, D), nc = canvas(W, D), nx = nc.getContext('2d'), nm = nx.createImageData(W, D), ht = new Float32Array(W * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const v = (j + .5) / D * Math.PI, u = (i + .5) / W * 2 * Math.PI, d = [-Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    let a = -2, b = -2, pb = -2, k = 0; const test = (q, n, w) => { const t = Math.acos(Math.min(1, q[0] * d[0] + q[1] * d[1] + q[2] * d[2])) * w; if (-t > a) { b = a; a = -t; k = n; } else if (-t > b) b = -t; };
    P.forEach((q, n) => { const t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; pb = Math.max(pb, t); test(q, n, 1.13); }); H.forEach((q, n) => test(q, n + 12, 1));
    const seam = Math.min(1, (a - b) / .035), o = (j * W + i) * 4; let r = 238, g = 240, l = 243;
    const ang = Math.acos(Math.min(1, pb)); // swooping colour flashes around each pentagon
    if (k < 12) { r = 18; g = 24; l = 46; if (ang > .20 && ang < .245) { r = 212; g = 255; l = 48; } } else if (ang > .46 && ang < .50) { r = 38; g = 98; l = 235; }
    const s = .45 + .55 * seam; im.data[o] = r * s; im.data[o + 1] = g * s; im.data[o + 2] = l * s; im.data[o + 3] = 255; ht[j * W + i] = Math.sqrt(Math.max(0, seam)) + ((i * 7 + j * 13) % 5) * .012;
  }
  x.putImageData(im, 0, 0);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const A = (i2, j2) => ht[Math.max(0, Math.min(D - 1, j2)) * W + (i2 + W) % W], dx = (A(i - 1, j) - A(i + 1, j)) * 1.4, dy = (A(i, j + 1) - A(i, j - 1)) * 1.4, l = 1 / Math.hypot(dx, dy, 1), o = (j * W + i) * 4; nm.data[o] = (dx * l * .5 + .5) * 255; nm.data[o + 1] = (dy * l * .5 + .5) * 255; nm.data[o + 2] = (l * .5 + .5) * 255; nm.data[o + 3] = 255; }
  nx.putImageData(nm, 0, 0);
  const m = new THREE.Mesh(new THREE.SphereGeometry(.11, 48, 32), new THREE.MeshStandardMaterial({map: canvasTexture(c), normalMap: canvasTexture(nc, {srgb: false}), roughness: .36}));
  m.castShadow = m.receiveShadow = true; return m;
}
