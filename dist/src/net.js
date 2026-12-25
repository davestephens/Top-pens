// Goal frame and a cloth net that is pushed around by the ball and the keeper.
import * as THREE from 'three';
import {GOAL, netDepth} from './sim.js';
import {canvas, canvasTexture} from './assets.js';

const HW = GOAL.w / 2 + GOAL.post, TOP = GOAL.h + GOAL.post;

function sheet(nx, ny, place, pinned) {
  const p = new Float32Array(nx * ny * 3), pin = new Uint8Array(nx * ny), uv = new Float32Array(nx * ny * 2), I = [], L = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, q = place(i / (nx - 1), j / (ny - 1)); p.set(q.p, k * 3); uv.set(q.uv, k * 2); pin[k] = pinned(i, j) ? 1 : 0;
    if (i < nx - 1) L.push(k, k + 1); if (j < ny - 1) L.push(k, k + nx); if (i < nx - 1 && j < ny - 1) I.push(k, k + 1, k + nx, k + 1, k + nx + 1, k + nx);
  }
  const slack = 1.012, rest = new Float32Array(L.length / 2); for (let e = 0; e < rest.length; e++) { const a = L[e * 2] * 3, b = L[e * 2 + 1] * 3; rest[e] = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]) * slack; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals();
  return {p, prev: p.slice(), home: p.slice(), pin, links: new Uint16Array(L), rest, g, nx, ny};
}

export class Goal {
  constructor() {
    this.group = new THREE.Group(); const white = new THREE.MeshStandardMaterial({color: 0xf4f6f7, roughness: .28}), dark = new THREE.MeshStandardMaterial({color: 0xc9cfd3, roughness: .4, metalness: .3});
    const bar = (a, b, r, m) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 20), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); o.castShadow = o.receiveShadow = true; this.group.add(o); };
    for (const s of [-1, 1]) {
      bar([s * HW, 0, 0], [s * HW, TOP + GOAL.post, 0], GOAL.post, white); bar([s * HW, TOP, 0], [s * HW, TOP, -GOAL.topDepth], .022, dark);
      bar([s * HW, TOP, -GOAL.topDepth], [s * HW, 0, -GOAL.depth], .022, dark); bar([s * HW, .02, 0], [s * HW, .02, -GOAL.depth], .02, dark);
    }
    bar([-HW, TOP, 0], [HW, TOP, 0], GOAL.post, white); bar([-HW, .02, -GOAL.depth], [HW, .02, -GOAL.depth], .02, dark);
    // Net texture: knotted square mesh, 12 cm cells.
    const c = canvas(128), x = c.getContext('2d'); x.clearRect(0, 0, 128, 128); x.strokeStyle = '#fff'; x.lineWidth = 11; x.strokeRect(0, 0, 128, 128); x.fillStyle = '#fff'; for (const a of [0, 128]) for (const b of [0, 128]) { x.beginPath(); x.arc(a, b, 13, 0, 7); x.fill(); }
    const map = canvasTexture(c, {repeat: true, aniso: 16});
    this.material = new THREE.MeshStandardMaterial({map, color: 0xf2f5f6, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .9, emissive: 0x222426});
    const cell = 1 / .12, back = Math.hypot(TOP, GOAL.depth - GOAL.topDepth), total = back + GOAL.topDepth;
    // Back and roof are one sheet, from the ground up and over to the crossbar.
    const B = sheet(48, 24, (u, v) => { const d = v * total, t = Math.min(1, d / back); const y = d < back ? t * TOP : TOP, z = d < back ? -(GOAL.depth + (GOAL.topDepth - GOAL.depth) * t) : -(GOAL.topDepth - (d - back)); return {p: [(u * 2 - 1) * HW, y, z], uv: [u * HW * 2 * cell, d * cell]}; }, (i, j) => i === 0 || i === 47 || j === 0 || j === 23);
    const side = s => sheet(14, 16, (u, v) => { const y = v * TOP, d = netDepth(y); return {p: [s * HW, y, -u * d], uv: [u * d * cell, y * cell]}; }, (i, j) => i === 0 || i === 13 || j === 0 || j === 15);
    this.sheets = [B, side(-1), side(1)];
    for (const s of this.sheets) { const m = new THREE.Mesh(s.g, this.material); m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); s.mesh = m; const cm = new THREE.Mesh(s.g, new THREE.MeshBasicMaterial()); cm.visible = false; }
    this.active = 0;
  }
  reset() { for (const s of this.sheets) { s.p.set(s.home); s.prev.set(s.home); s.g.attributes.position.needsUpdate = true; } this.active = 0; }
  wake(t = 3) { this.active = Math.max(this.active, t); }
  // colliders: [[x, y, z, radius], ...]
  step(dt, colliders) {
    if (this.active <= 0) return; this.active -= dt; const damp = Math.pow(.18, dt), g = -9.8 * dt * dt * .30;
    for (const s of this.sheets) {
      const {p, prev, home, pin, links, rest} = s, n = pin.length;
      for (let i = 0; i < n; i++) { if (pin[i]) continue; const k = i * 3; for (let a = 0; a < 3; a++) { const v = (p[k + a] - prev[k + a]) * damp; prev[k + a] = p[k + a]; p[k + a] += v + (home[k + a] - p[k + a]) * dt * 3.2; } p[k + 1] += g; }
      for (let it = 0; it < 5; it++) {
        for (let e = 0; e < rest.length; e++) {
          const i = links[e * 2], j = links[e * 2 + 1], a = i * 3, b = j * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d <= rest[e]) continue;
          const f = (d - rest[e]) / d * (pin[i] || pin[j] ? 1 : .5); if (!pin[i]) { p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; } if (!pin[j]) { p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f; }
        }
        for (const [cx, cy, cz, r] of colliders) for (let i = 0; i < n; i++) { if (pin[i]) continue; const k = i * 3, dx = p[k] - cx, dy = p[k + 1] - cy, dz = p[k + 2] - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 < r * r) { // always eject away from the pitch side
          const push = r - Math.sqrt(d2); if (s === this.sheets[0]) { if (p[k + 1] > TOP - .05) p[k + 1] += push; else p[k + 2] -= push * 1.1; } else p[k] += Math.sign(home[k]) * push * 1.1; } }
      }
      s.g.attributes.position.needsUpdate = true;
    }
    if (((this.tick = (this.tick || 0) + 1) & 1) === 0) for (const s of this.sheets) s.g.computeVertexNormals();
  }
}
