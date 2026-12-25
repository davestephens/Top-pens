// The bowl: stands, roof, floodlights, advertising boards, sky and a crowd that reacts.
import * as THREE from 'three';
import {canvas, canvasTexture, loadTexture} from './assets.js';
import {rng, clamp} from './sim.js';

const CX = 0, CZ = 52.5, HX = 44, HZ = 63.5, RAD = 22;
// Rounded rectangle path, walked by arc length; d pushes it outward.
function ring(n) {
  const pts = [], sx = HX - RAD, sz = HZ - RAD, seg = [[2 * sx, 0], [Math.PI / 2 * RAD, 1], [2 * sz, 2], [Math.PI / 2 * RAD, 3], [2 * sx, 4], [Math.PI / 2 * RAD, 5], [2 * sz, 6], [Math.PI / 2 * RAD, 7]], L = seg.reduce((a, s) => a + s[0], 0);
  for (let i = 0; i < n; i++) {
    let s = i / n * L, k = 0; while (s > seg[k][0]) s -= seg[k++][0]; const t = seg[k][1], q = t >> 1; let x, z, a;
    if (t % 2 === 0) { a = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][q]; if (q === 0) { x = -sx + s; z = -HZ; } if (q === 1) { x = HX; z = -sz + s; } if (q === 2) { x = sx - s; z = HZ; } if (q === 3) { x = -HX; z = sz - s; } }
    else { const cx = [sx, sx, -sx, -sx][q], cz = [-sz, sz, sz, -sz][q], a0 = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][q]; a = a0 + s / RAD; x = cx + Math.cos(a) * RAD; z = cz + Math.sin(a) * RAD; }
    pts.push({x: x + CX, z: z + CZ, nx: Math.cos(a), nz: Math.sin(a), s: i / n * L});
  } pts.L = L; return pts;
}
// Sweep a (distance out, height) profile around the bowl.
function sweep(path, profile, uvScale = 1) {
  const P = [], U = [], I = [], n = path.length, m = profile.length; let run = 0;
  profile.forEach(([d, y], j) => { if (j) run += Math.hypot(d - profile[j - 1][0], y - profile[j - 1][1]); for (let i = 0; i <= n; i++) { const p = path[i % n]; P.push(p.x + p.nx * d, y, p.z + p.nz * d); U.push((i === n ? path.L : p.s) * uvScale, run * uvScale); } });
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

const BRANDS = [['TOP PENS', '#d4ff30', '#0a0f1c'], ['VOLTARA', '#ffffff', '#e0242c'], ['NORDVIK AIR', '#ffffff', '#0b4fd6'], ['kestrel.', '#101010', '#ffb700'], ['ONE KICK', '#0a0f1c', '#d4ff30'], ['HALDEN WATCHES', '#e8d9b0', '#10231c'], ['PULSE+', '#ffffff', '#6a1be0'], ['MERIDIAN BANK', '#0d2a4d', '#dfe8f2']];

export const CONDITIONS = {
  night:  {label: 'Floodlit night', sky: [0x05070f, 0x141c30], haze: 0x1a2436, fog: .0042, key: [0xf4f7ff, 3.9], fill: [0xdfe9ff, 1.3], hemi: [0x9db4dc, 0x2b3d22, .42], env: .62, crowd: .46, lamps: 1, wet: 0, rain: 0, exposure: 1.10, tint: [1, 1, 1], sat: 1.02, keyPos: [-15, 27, 30]},
  dusk:   {label: 'Golden hour', sky: [0x274a86, 0xffa564], haze: 0xc98a68, fog: .0030, key: [0xffb36b, 4.6], fill: [0xb9cfff, .75], hemi: [0xa9bfe8, 0x4a4630, .75], env: .75, crowd: .72, lamps: .55, wet: 0, rain: 0, exposure: 1.24, tint: [1.12, .98, .82], sat: 1.08, keyPos: [-30, 15, 22]},
  rain:   {label: 'Rain', sky: [0x080b12, 0x1c232e], haze: 0x27313d, fog: .0085, key: [0xeaf1ff, 2.9], fill: [0xd3e0f5, 1.05], hemi: [0x93a6c2, 0x25331f, .45], env: .72, crowd: .40, lamps: 1.1, wet: 1, rain: 1, exposure: 1.02, tint: [.90, .98, 1.10], sat: .84, keyPos: [-15, 27, 30]},
  day:    {label: 'Afternoon', sky: [0x2f74c9, 0xb9d6ee], haze: 0xb4cde2, fog: .0022, key: [0xfff3df, 4.3], fill: [0xbfd6ff, .55], hemi: [0xbdd7ff, 0x54683a, 1.05], env: .85, crowd: 1.25, lamps: 0, wet: 0, rain: 0, exposure: 1.16, tint: [1.02, 1, .97], sat: 1.06, keyPos: [17, 30, 20]}
};

export class Stadium {
  constructor() { this.group = new THREE.Group(); this.u = {uTime: {value: 0}, uCheer: {value: 0}, uSad: {value: 0}, uClap: {value: 0}, uHush: {value: 0}, uLight: {value: .6}, uFlash: {value: 0}, uCut: {value: -1e4}, uHome: {value: new THREE.Color(0xc8102e)}, uAway: {value: new THREE.Color(0x2050b0)}}; }
  async load(density = 1) {
    const path = ring(176), G = this.group, std = o => new THREE.MeshStandardMaterial({roughness: .95, side: THREE.DoubleSide, ...o});
    // Concrete steps with seats painted in; the crowd covers most of it.
    const sc = canvas(128, 128), x = sc.getContext('2d'); x.fillStyle = '#4b5058'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#23272e'; x.fillRect(0, 96, 128, 32); x.fillStyle = '#8f1f2b'; for (let i = 0; i < 4; i++) { x.fillRect(i * 32 + 3, 30, 26, 44); x.fillStyle = i % 2 ? '#8f1f2b' : '#7c1a25'; }
    const seats = canvasTexture(sc, {repeat: true, aniso: 4}); seats.repeat.set(.5, 1.1); this.seatMat = std({map: seats});
    const wall = std({color: 0x161b24}), conc = std({color: 0x3a3f47}), under = std({color: 0x1d222b, roughness: .8});
    this.near = []; this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e4); const add = (g, m) => { if (!m.isShaderMaterial) m.clippingPlanes = [this.plane]; const o = new THREE.Mesh(g, m); G.add(o); return o; };
    add(sweep(path, [[0, 0], [0, 1.25], [1.2, 1.3]]), wall); add(sweep(path, [[1.2, 1.3], [17, 9.4]]), this.seatMat); add(sweep(path, [[17, 9.4], [17, 12.2], [14.5, 12.4], [14.5, 13.5]]), conc);
    add(sweep(path, [[14.5, 13.0], [34, 28]]), this.seatMat); add(sweep(path, [[34, 28], [34, 37]]), conc);
    add(sweep(path, [[35, 36], [9, 33.2]]), under); add(sweep(path, [[35, 38], [8.6, 34.6], [8.6, 33.0]]), std({color: 0xaab2bd, roughness: .5, metalness: .3}));
    // Roof trusses.
    const truss = new THREE.InstancedMesh(new THREE.BoxGeometry(.35, .7, 26), std({color: 0x59616d, metalness: .4, roughness: .6}), 44), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 44; i++) { const p = path[i * 4]; Q.setFromAxisAngle(UP, Math.atan2(p.nx, p.nz)); M.compose(new THREE.Vector3(p.x + p.nx * 22, 34.0, p.z + p.nz * 22), Q, new THREE.Vector3(1, 1, 1)); truss.setMatrixAt(i, M); } truss.material.clippingPlanes = [this.plane]; G.add(truss);
    // Floodlights along the roof edge.
    this.lampMat = new THREE.MeshBasicMaterial({color: 0xffffff}); const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, .5, .28), this.lampMat, 176); let li = 0;
    path.forEach((p, i) => { if (i % 8 > 4) return; Q.setFromAxisAngle(UP, Math.atan2(p.nx, p.nz)); M.compose(new THREE.Vector3(p.x + p.nx * 8.3, 33.1, p.z + p.nz * 8.3), Q, new THREE.Vector3(1, 1, 1)); lamps.setMatrixAt(li++, M); }); lamps.count = li; this.lampMat.clippingPlanes = [this.plane]; G.add(lamps); this.lamps = lamps;
    // Fascia ribbon board and pitch-side LED boards share one scrolling texture.
    const bw = 2048, bc = canvas(bw, 128), b = bc.getContext('2d'); let bx = 0; const cell = bw / BRANDS.length;
    for (const [t, fg, bg] of BRANDS) { b.fillStyle = bg; b.fillRect(bx, 0, cell + 1, 128); b.fillStyle = fg; b.font = '900 58px "Arial Black","Helvetica Neue",Arial,sans-serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText(t, bx + cell / 2, 68, cell - 34); bx += cell; }
    this.boardTex = canvasTexture(bc, {repeat: true, aniso: 16}); this.boardMat = new THREE.MeshBasicMaterial({map: this.boardTex, color: new THREE.Color(1.15, 1.15, 1.15)});
    this.boardMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n vec2 led = abs(fract(vMapUv * vec2(1024., 64.)) - .5); float ld = length(fwidth(vMapUv * vec2(1024., 64.))); diffuseColor.rgb *= mix(1.25 - 1.1 * smoothstep(.25, .5, max(led.x, led.y)), 1., smoothstep(.3, 1.2, ld));'); };
    const board = (len, x, z, ry) => { const g = new THREE.PlaneGeometry(len, .95), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len + (ry ? 0 : x - len / 2 + 64)) / 32); const o = add(g, this.boardMat); o.position.set(x, .5, z); o.rotation.y = ry; const k = add(new THREE.BoxGeometry(len, 1.0, .18), wall); k.position.set(x - Math.sin(ry) * .11, .5, z - Math.cos(ry) * .11); k.rotation.y = ry; if (z < 0) this.near.push(o, k); };
    board(70, 0, -5.4, 0); board(104, -38.4, 52, Math.PI / 2); board(104, 38.4, 52, -Math.PI / 2); board(74, 0, 110.4, Math.PI);
    const rib = sweep(path, [[14.42, 13.45], [14.42, 12.45]], 1 / 40), ru = rib.attributes.uv, half = ru.count / 2; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i), i < half ? 1 : 0); add(rib, this.boardMat);
    // Tunnel photographers' row and dugouts would sit outside the frame; stewards stand behind the goal instead.
    await this.#crowd(density); this.#sky(); this.#flags(); return this;
  }
  async #crowd(density) {
    const [map, mask] = await Promise.all([loadTexture('crowd.webp', {aniso: 4}), loadTexture('crowd_mask.webp', {srgb: false, aniso: 4})]), r = rng(9), P = [], S = [], path = ring(1200), aisle = 24;
    const row = (d, y, step, skip) => { const L = path.L + d * 6.283, n = Math.floor(L / step); for (let i = 0; i < n; i++) {
      const f = i / n, p = path[Math.floor(f * 1200)], far = p.z > 60; if (((f * 88) % 1) < .055 || r() > (far ? .55 : .955) * density + skip) continue;
      P.push(p.x + p.nx * d + (r() - .5) * .16, y + (r() - .5) * .07, p.z + p.nz * d + (r() - .5) * .16); const away = p.z < 6 && p.x > 26 ? 1 : 0; S.push(r(), r(), away, r()); } };
    for (let k = 0; k < 19; k++) row(1.7 + k * .82, 1.02 + k * .42, .56, 0); for (let k = 0; k < 22; k++) row(15 + k * .86, 12.95 + k * .66, .60, 0);
    const g = new THREE.InstancedBufferGeometry(), w = 1.416, h = 2.36; g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(P), 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.instanceCount = P.length / 3; this.count = g.instanceCount;
    const m = new THREE.ShaderMaterial({uniforms: {...this.u, map: {value: map}, mask: {value: mask}, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog)}, fog: true, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `attribute vec3 aPos; attribute vec4 aSeed; varying vec2 vUv; varying vec3 vTint; varying float vShade; varying vec3 vSeed; uniform float uTime,uCheer,uSad,uClap,uHush,uCut; uniform vec3 uHome,uAway;
      #include <common>
      #include <fog_pars_vertex>
      void main(){ float s = aSeed.x, t = uTime * (1.6 + s * .9) + s * 40.; float cheer = mix(uCheer, uSad, aSeed.z), sad = mix(uSad, uCheer, aSeed.z);
        float up = step(s * .92 + .04, cheer), down = step(aSeed.y * .85 + .1, sad) * (1. - up), clap = step(aSeed.w, uClap * .8) * (1. - up) * (1. - down);
        float pose = up > .5 ? 2. : down > .5 ? 3. : clap > .5 ? (sin(t * 6.) > 0. ? 1. : 0.) : 0.; if (up > .5 && sin(t * 5.) > .75) pose = 1.;
        float hop = up * abs(sin(t * 3.4)) * .26 + (1. - up) * sin(t * .9) * .015; float col = floor(aSeed.y * 9.999);
        vUv = (vec2(col, 3. - pose) + uv * vec2(aSeed.w > .5 ? 1. : 1., 1.) * .996 + .002) / vec2(10., 4.);
        vec3 p = aPos; p.y += hop; vec2 dir = normalize(cameraPosition.xz - p.xz); vec3 right = vec3(dir.y, 0., -dir.x); float lean = sin(t * .7) * .03; float flip = aSeed.w > .5 ? -1. : 1.;
        p += right * (position.x * flip + lean * position.y) * (.94 + .12 * s); p.y += position.y * (.94 + .12 * s);
        float f = fract(s * 17.3 + aSeed.y * 5.1); vec3 fan = mix(uHome, uAway, aSeed.z); vTint = f < .46 ? fan : f < .64 ? vec3(.75)  : f < .80 ? vec3(.05,.055,.07) : f < .90 ? vec3(.12,.16,.26) : vec3(.35,.30,.24); vTint = mix(vec3(dot(vTint, vec3(.33))), vTint, .76) * (.45 + .6 * fract(s * 91.7));
        vShade = (.45 + .55 * uv.y) * mix(1.08, .50, smoothstep(2., 27., aPos.y)) * (.86 + .28 * aSeed.y); vSeed = vec3(s, aSeed.y, aSeed.w); if (aPos.z < uCut) p = vec3(0., -99., 0.); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D map, mask; uniform float uLight, uFlash, uTime; varying vec2 vUv; varying vec3 vTint, vSeed; varying float vShade;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec4 c = texture2D(map, vUv); if (c.a < .35) discard; vec2 cell = fract(vUv * vec2(10., 4.)); float k = texture2D(mask, vUv).r; float round_ = 1.12 - .75 * smoothstep(.04, .30, abs(cell.x - .47)) ; vec3 rgb = mix(c.rgb, vTint * (.35 + .75 * c.r), k) * vShade * uLight * round_;
        gl_FragColor = vec4(rgb, smoothstep(.3, .7, c.a));
        float tick = floor(uTime * 9. + vSeed.y * 9.); float fl = step(1. - uFlash * .006, fract(sin(tick * 12.9898 + vSeed.x * 78.233) * 43758.5453)); gl_FragColor.rgb += fl * exp(-dot(cell - vec2(.5,.66), cell - vec2(.5,.66)) * 60.) * vec3(4., 4.3, 4.8);
        #include <fog_fragment>
      }`});
    const mesh = this.crowd = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh);
  }
  #flags() {
    const N = 26, r = rng(21), g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1.9, 1.2, 12, 6)); g.instanceCount = N; const A = [], C = [];
    for (let i = 0; i < N; i++) { const away = i % 6 === 5, u = r(); A.push(away ? 28 + u * 9 : (u - .5) * 46, 3.3 + r() * 5, -13 - r() * 9, r() * 10); C.push(away ? 1 : 0, r()); }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(C), 2));
    const m = new THREE.ShaderMaterial({uniforms: {...this.u, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog)}, fog: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aAt; attribute vec2 aKind; uniform float uTime,uCheer,uClap,uCut; varying vec2 vU,vK; varying float vS;
      #include <common>
      #include <fog_pars_vertex>
      void main(){ vU = uv; vK = aKind; float e = .35 + uCheer + uClap * .4, t = uTime * (2.2 + aKind.y) + aAt.w; vec3 p = position; float k = uv.x; p.z += sin(k * 6. - t * 2.4) * .16 * k; p.y += sin(k * 4. - t * 1.9) * .10 * k; float a = sin(t) * .45 * e; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * (p.xy + vec2(.95, 1.1)); vS = .8 + .3 * cos(k * 6. - t * 2.4);
        vec4 mvPosition = viewMatrix * vec4(aAt.z < uCut ? vec3(0., -99., 0.) : p + aAt.xyz, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform vec3 uHome,uAway; uniform float uLight; varying vec2 vU,vK; varying float vS;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ vec3 a = mix(uHome, uAway, vK.x), b = vec3(.85); float q = vK.y < .33 ? step(.5, vU.y) : vK.y < .66 ? step(.33, vU.x) * step(vU.x, .66) : step(abs(vU.x - .5) * .7 + abs(vU.y - .5), .28); gl_FragColor = vec4(mix(a, b, q) * vS * uLight * 1.1, 1.);
        #include <fog_fragment>
      }`});
    const f = this.flags = new THREE.Mesh(g, m); f.frustumCulled = false; this.group.add(f);
  }
  #sky() {
    this.skyU = {top: {value: new THREE.Color()}, low: {value: new THREE.Color()}, night: {value: 1}};
    const s = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 top, low; uniform float night; varying vec3 d; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(low, top, pow(y, .45)); vec2 q = v.xz / (y + .22) * 1.6; float cl = n(q)*.5+n(q*2.3)*.3+n(q*5.1)*.2; c = mix(c, mix(low * 1.15, vec3(dot(low, vec3(.4))), .3), smoothstep(.45,.85,cl) * .55 * smoothstep(0.,.25,y)); gl_FragColor = vec4(c, 1.); }`}));
    s.position.set(0, 0, 50); s.renderOrder = -1; this.group.add(s);
  }
  condition(c) {
    this.skyU.top.value.set(c.sky[0]); this.skyU.low.value.set(c.sky[1]); this.u.uLight.value = c.crowd; const l = c.lamps; this.lampMat.color.setRGB(.25 + 7.5 * l, .27 + 7.9 * l, .3 + 8.6 * l); this.seatMat.color.setScalar(.35 + c.crowd * .6);
  }
  // Lift out the stand behind the goal so a camera can sit where it would be.
  open(on) { this.plane.constant = on ? 9 : 1e4; this.u.uCut.value = on ? -9 : -1e4; for (const m of this.near) m.visible = !on; }
  colours(home, away) { this.u.uHome.value.set(home); this.u.uAway.value.set(away); }
  // Ease the crowd between moods set by the match.
  update(dt, mood) {
    this.u.uTime.value += dt; this.boardTex.offset.x = (this.boardTex.offset.x + dt * .008) % 1; const ease = (k, v, r) => { this.u[k].value += (clamp(v, 0, 1) - this.u[k].value) * (1 - Math.exp(-dt * r)); };
    ease('uCheer', mood.cheer || 0, mood.cheer ? 7 : 1.1); ease('uSad', mood.sad || 0, mood.sad ? 6 : 1.1); ease('uClap', mood.clap || 0, 2.5); this.u.uFlash.value = mood.flash ?? .3;
  }
}
