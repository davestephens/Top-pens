// The rendered match: scene, lights, weather, cameras and quality levels.
import * as THREE from 'three';
import {Pitch, Contacts, makeBall} from './pitch.js';
import {Goal} from './net.js';
import {Stadium, CONDITIONS} from './stadium.js';
import {Post} from './post.js';
import {Player, loadBody} from './player.js';
import {Striker, Keeper} from './actors.js';
import {Motion} from './rig.js';
import {loadPack} from './assets.js';
import {clamp, lerp, smooth, SPOT, GOAL, R} from './sim.js';

export const QUALITY = {
  low:    {label: 'Low', scale: .8, shadow: 1024, shadows: 1, grass: 0, crowd: .45, samples: 0, bloom: false},
  medium: {label: 'Medium', scale: 1.35, shadow: 2048, shadows: 1, grass: 16000, crowd: .75, samples: 4, bloom: true},
  high:   {label: 'High', scale: 1.5, shadow: 2048, shadows: 2, grass: 42000, crowd: 1, samples: 4, bloom: true},
  ultra:  {label: 'Ultra', scale: 2, shadow: 4096, shadows: 2, grass: 85000, crowd: 1, samples: 4, bloom: true}
};

export class World {
  constructor(el, quality = 'high') {
    const r = this.renderer = new THREE.WebGLRenderer({canvas: el, antialias: false, powerPreference: 'high-performance', stencil: false}); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = true;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, .004); this.camera = new THREE.PerspectiveCamera(40, 1, .08, 600); this.post = new Post(r); this.time = 0; this.mood = {}; this.q = QUALITY[quality]; this.qname = quality; this.shake = 0; this.focus = 8; this.dof = 0;
    const light = (size) => { const l = new THREE.DirectionalLight(0xffffff, 1), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(size, size); c.left = -9; c.right = 9; c.top = 13; c.bottom = -10; c.near = 2; c.far = 80; l.shadow.bias = -.0004; l.shadow.normalBias = .018; l.target.position.set(0, 0, 7.5); this.scene.add(l, l.target); return l; };
    this.key = light(this.q.shadow); this.fill = light(this.q.shadow >> 1); this.fill.castShadow = this.q.shadows > 1; this.back = new THREE.DirectionalLight(0xffffff, .6); this.back.position.set(10, 20, -26); this.scene.add(this.back); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.hemi); this.bodies = {}; this.players = {};
  }
  async load(progress = () => {}) {
    let done = 0; const total = 9, tick = p => p.then(v => { progress(++done / total); return v; });
    this.pitch = new Pitch(); this.pitch.grass(this.q.grass); this.goal = new Goal(); this.ball = makeBall(); this.ball.position.set(0, R, SPOT); this.scene.add(this.pitch.group, this.goal.group, this.ball); progress(++done / total);
    this.stadium = new Stadium(); const [motion] = await Promise.all([tick(loadPack('motion.pack')), tick(this.stadium.load(this.q.crowd)), ...['f1', 'f2', 'f3', 'k1', 'k2'].map(id => tick(loadBody(id)).then(b => { this.bodies[id] = b; }))]);
    this.motion = new Motion(motion); this.contacts = new Contacts(this.scene, 9); this.scene.add(this.stadium.group); this.#trail(); this.#rain(); this.setCondition('night'); progress(1);
  }
  #actor(kind, id, kit, number, name) {
    const key = kind + id; let a = this.players[key]; if (!a) { const p = new Player(this.bodies[id]); a = this.players[key] = new (kind === 's' ? Striker : Keeper)(p, this.motion); this.scene.add(p.root); }
    const sig = JSON.stringify([kit, number, name]); if (a.sig !== sig) { a.p.wear(kit, number, name); a.sig = sig; } for (const [k, o] of Object.entries(this.players)) if (k[0] === kind) o.p.root.visible = o === a; return a;
  }
  setStriker(id, kit, number, name) { return this.striker = this.#actor('s', id, kit, number, name); }
  setKeeper(id, kit, number, name) { return this.keeper = this.#actor('k', id, kit, number, name); }
  setCondition(id) {
    const c = CONDITIONS[id] ?? CONDITIONS.night; this.cond = c; this.condId = id; this.stadium.condition(c); this.scene.fog.color.set(c.haze); this.scene.fog.density = c.fog; this.key.color.set(c.key[0]); this.key.intensity = c.key[1]; this.key.position.set(...c.keyPos); this.fill.color.set(c.fill[0]); this.fill.intensity = c.fill[1]; this.fill.position.set(18, 26, 26); this.back.intensity = c.lamps ? 1.5 * c.lamps : .3; this.back.color.set(c.fill[0]); this.hemi.color.set(c.hemi[0]); this.hemi.groundColor.set(c.hemi[1]); this.hemi.intensity = c.hemi[2]; this.pitch.uniforms.uWet.value = c.wet; this.rain.visible = !!c.rain; const g = this.post.final.uniforms; g.exposure.value = c.exposure; g.tint.value.set(...c.tint); g.sat.value = c.sat;
    // Reflections come from the stadium itself.
    const hide = [this.ball, this.rain, this.trail, this.pitch.blades, ...Object.values(this.players).map(a => a.p.root)].filter(o => o?.visible); hide.forEach(o => { o.visible = false; }); this.pmrem ||= new THREE.PMREMGenerator(this.renderer); const old = this.env; this.env = this.pmrem.fromScene(this.scene, .02, .5, 500, {size: 128, position: new THREE.Vector3(0, 1.6, 9)}); old?.dispose(); hide.forEach(o => { o.visible = true; }); this.scene.environment = this.env.texture; this.scene.environmentIntensity = c.env;
  }
  setQuality(name) { const q = QUALITY[name] ?? QUALITY.high; const grass = q.grass !== this.q.grass; this.q = q; this.qname = name; if (grass) this.pitch.grass(q.grass); this.stadium.crowd.geometry.instanceCount = Math.floor(this.stadium.count * Math.min(1, q.crowd / 1)); for (const [l, s] of [[this.key, q.shadow], [this.fill, q.shadow >> 1]]) { l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null; } this.fill.castShadow = q.shadows > 1; this.resize(); }
  resize() {
    const el = this.renderer.domElement, w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight), s = Math.min(this.q.scale, Math.max(1, devicePixelRatio)) * (this.adapt ?? 1); this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(w * s), Math.round(h * s), false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post.size(Math.round(w * s), Math.round(h * s), this.q); this.portrait = w / h < .9;
  }
  #trail() {
    const N = 26, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(N * 2).map((_, i) => 1 - (i >> 1) / (N - 1)), 1)); const I = []; for (let i = 0; i < N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I);
    this.trailU = {c: {value: new THREE.Color(1, 1, 1)}, o: {value: 0}}; const m = new THREE.ShaderMaterial({uniforms: this.trailU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float a; varying float v; void main(){ v = a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; uniform float o; varying float v; void main(){ gl_FragColor = vec4(c * v * v * o, 1.); }'});
    this.trail = new THREE.Mesh(g, m); this.trail.frustumCulled = false; this.scene.add(this.trail); this.trailP = [];
  }
  setTrail(color, opacity) { this.trailU.c.value.set(color); this.trailGoal = opacity; if (!opacity) { this.trailP.length = 0; this.trailU.o.value = 0; } }
  #rain() {
    const N = 3600, P = new Float32Array(N * 6), S = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = (Math.random() - .5) * 26, y = Math.random() * 14, z = Math.random() * 30 - 4; P.set([x, y, z, x, y, z], i * 6); S[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('e', new THREE.BufferAttribute(S, 1)); this.rainU = {t: {value: 0}};
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({uniforms: this.rainU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float e; uniform float t; varying float v; void main(){ v = e; vec3 p = position; p.y = mod(p.y - t * 11. - fract(p.x * 7.) * 3., 14.); p.x += p.y * .06; p.y += e * .34; p.x += e * .02; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(vec3(.55,.62,.72) * .55 * v, 1.); }'})); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  placeBall(p, w, dt) {
    this.ball.position.set(...p); const s = Math.hypot(...w); if (s > .01 && dt) this.ball.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...w).divideScalar(s), s * dt));
    const T = this.trailP, last = T[0]; if (this.trailGoal && (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > .14)) { T.unshift([...p]); if (T.length > 26) T.pop(); }
  }
  #drawTrail(dt) {
    const u = this.trailU.o; u.value += ((this.trailGoal || 0) - u.value) * (1 - Math.exp(-dt * 5)); this.trail.visible = u.value > .01 && this.trailP.length > 1; if (!this.trail.visible) return; const a = this.trail.geometry.attributes.position, T = this.trailP, c = this.camera.position, v = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < 26; i++) { const p = T[Math.min(i, T.length - 1)], n = T[Math.min(i + 1, T.length - 1)], m = T[Math.max(0, Math.min(i, T.length - 1) - 1)]; d.set(m[0] - n[0], m[1] - n[1], m[2] - n[2]); v.set(c.x - p[0], c.y - p[1], c.z - p[2]).cross(d).normalize().multiplyScalar(.085 * (1 - i / 30)); a.setXYZ(i * 2, p[0] + v.x, p[1] + v.y, p[2] + v.z); a.setXYZ(i * 2 + 1, p[0] - v.x, p[1] - v.y, p[2] - v.z); } a.needsUpdate = true;
  }
  // Screen position to a point on the goal plane, and back.
  toGoal(nx, ny) { const c = this.camera, p = new THREE.Vector3(nx, ny, .5).unproject(c), o = c.position, d = p.sub(o); if (Math.abs(d.z) < 1e-5) return null; const t = -o.z / d.z; return t > 0 ? [o.x + d.x * t, o.y + d.y * t] : null; }
  toScreen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.camera); return [v.x, v.y]; }
  view(pos, look, fov) {
    const s = this.shake, t = this.time * 31, c = this.camera; c.position.set(pos[0] + Math.sin(t * 1.3) * s * .05, pos[1] + Math.sin(t * 1.7 + 1) * s * .05, pos[2]); c.lookAt(look[0], look[1], look[2]); if (s) c.rotateZ(Math.sin(t) * s * .008); if (Math.abs(c.fov - fov) > .001) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  #ground() {
    const c = this.contacts, b = this.ball.position; c.set(0, b.x, b.y - R, b.z, .34, .6); let i = 1;
    for (const a of [this.striker, this.keeper]) for (const n of ['ball_l', 'ball_r', 'foot_l', 'foot_r']) { if (!a?.p.root.visible) { c.set(i++, 0, 9, 0, 1); continue; } const p = a.rig.pos(n), e = a.p.root, k = Math.cos(e.rotation.y), s = Math.sin(e.rotation.y); c.set(i++, e.position.x + p[0] * k + p[2] * s, Math.max(0, p[1] - (n[0] === 'b' ? .03 : .09)), e.position.z - p[0] * s + p[2] * k, .34, .35); }
  }
  render(dt, real = dt) {
    this.#ground();
    this.time += dt; this.shake *= Math.exp(-real * 7); this.pitch.uniforms.uTime.value = this.time; this.rainU.t.value += dt; this.stadium.update(real, this.mood); this.#drawTrail(dt); this.post.render(this.scene, this.camera, {dof: this.q.bloom ? this.dof : 0, focus: this.focus, front: this.front ?? 1, time: this.time});
  }
}
