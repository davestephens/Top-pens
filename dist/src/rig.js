// A small skeletal animation toolkit: clip sampling, blending, forward kinematics and IK.
// Every bone's rest orientation is the identity, so world rotations are rotations away from the rest pose.
// No rendering dependency: poses are plain arrays and are copied onto the visible skeleton at the end.

export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = q => [-q[0], -q[1], -q[2], q[3]];
export const qrot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const qaxis = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const qnorm = q => { const l = 1 / (Math.hypot(q[0], q[1], q[2], q[3]) || 1); return [q[0] * l, q[1] * l, q[2] * l, q[3] * l]; };
export const qnlerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, u = 1 - t; return qnorm([a[0] * u + b[0] * s, a[1] * u + b[1] * s, a[2] * u + b[2] * s, a[3] * u + b[3] * s]); };
export const euler = (x, y, z) => qmul(qaxis(0, 1, 0, y), qmul(qaxis(1, 0, 0, x), qaxis(0, 0, 1, z)));
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => scale(a, 1 / (len(a) || 1));
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function qfromto(a, b) {
  a = norm(a); b = norm(b); const d = dot(a, b);
  if (d < -.9999) { const p = Math.abs(a[0]) < .8 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]); return qaxis(...p, Math.PI); }
  const c = cross(a, b); return qnorm([c[0], c[1], c[2], 1 + d]);
}

const mirrorName = n => n.endsWith('_l') ? n.slice(0, -1) + 'r' : n.endsWith('_r') ? n.slice(0, -1) + 'l' : n;

export class Motion {
  constructor(pack) {
    this.bones = pack.head.bones; this.ref = pack.head.ref; this.clips = {};
    for (const [k, c] of Object.entries(pack.head.clips)) this.clips[k] = {...c, q: pack.array(c.q), r: pack.array(c.r), dur: (c.n - 1) / c.fps};
  }
  // Sample a clip into {root, q: {bone: quaternion}}.
  sample(name, t, {loop = false, mirror = false} = {}) {
    const c = this.clips[name], N = this.bones.length; let f = t * c.fps;
    if (loop) f = ((f % (c.n - 1)) + c.n - 1) % (c.n - 1); f = Math.max(0, Math.min(c.n - 1.001, f));
    const i = f | 0, u = f - i, q = {}, k = 1 / 32767;
    for (let b = 0; b < N; b++) {
      const o = (i * N + b) * 4, p = o + N * 4, r = [0, 1, 2, 3].map(a => (c.q[o + a] * (1 - u) + c.q[p + a] * u) * k);
      if (mirror) { r[1] = -r[1]; r[2] = -r[2]; q[mirrorName(this.bones[b])] = qnorm(r); } else q[this.bones[b]] = qnorm(r);
    }
    const root = [0, 1, 2].map(a => c.r[i * 3 + a] * (1 - u) + c.r[i * 3 + 3 + a] * u); if (mirror) root[0] = -root[0];
    return {root, q};
  }
}

export function blend(a, b, t, mask) {
  if (t <= 0) return a; if (t >= 1 && !mask) return b;
  const q = {...a.q}; for (const k in b.q) { const w = mask ? t * (mask[k] ?? 0) : t; q[k] = w > 0 ? qnlerp(a.q[k] || [0, 0, 0, 1], b.q[k], w) : q[k]; }
  return {root: mix3(a.root, b.root, mask ? t * (mask.root ?? 0) : t), q};
}
export function turn(p, yaw, pivot = [0, 0, 0]) {
  const r = qaxis(0, 1, 0, yaw); return {root: add(qrot(r, sub(p.root, pivot)), pivot), q: {...p.q, pelvis: qmul(r, p.q.pelvis)}};
}
export const SETTLE = {drop: .18, inward: .024, down: .005};
export const UPPER = {spine_01: .35, spine_02: .7, spine_03: 1, neck_01: 1, head: 1, clavicle_l: 1, clavicle_r: 1, upperarm_l: 1, upperarm_r: 1, lowerarm_l: 1, lowerarm_r: 1, hand_l: 1, hand_r: 1};
export const ARMS = {clavicle_l: 1, clavicle_r: 1, upperarm_l: 1, upperarm_r: 1, lowerarm_l: 1, lowerarm_r: 1, hand_l: 1, hand_r: 1};

const FINGERS = ['index', 'middle', 'ring', 'pinky'];

export class Rig {
  constructor(bones) {
    this.names = bones.map(b => b[0]); this.parent = bones.map(b => b[1]); this.at = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.rest = bones.map(b => [b[2], b[3], b[4]]);
    this.off = bones.map((b, i) => b[1] >= 0 ? sub(this.rest[i], this.rest[b[1]]) : [0, 0, 0]);
    this.q = this.names.map(() => [0, 0, 0, 1]); this.wq = this.q.map(q => [...q]); this.wp = this.rest.map(p => [...p]);
    this.kids = this.names.map((_, i) => this.parent.flatMap((p, j) => p === i ? [j] : [])); this.root = [0, 1, 0];
    this.pelvisHeight = this.rest[this.at.pelvis][1];
  }
  set(pose, ref) {
    this.q.forEach(q => { q[0] = q[1] = q[2] = 0; q[3] = 1; });
    for (const k in pose.q) this.q[this.at[k]] = [...pose.q[k]];
    const s = ref ? this.pelvisHeight / ref : 1; this.root = [pose.root[0], pose.root[1] * s, pose.root[2]];
    this.fk(this.at.pelvis); return this;
  }
  fk(i) {
    const p = this.parent[i];
    if (this.names[i] === 'pelvis') { this.wq[i] = [...this.q[i]]; this.wp[i] = [...this.root]; }
    else { this.wq[i] = qmul(this.wq[p], this.q[i]); this.wp[i] = add(this.wp[p], qrot(this.wq[p], this.off[i])); }
    for (const k of this.kids[i]) this.fk(k);
  }
  pos(n) { return this.wp[this.at[n]]; }
  world(n) { return this.wq[this.at[n]]; }
  setWorld(n, q) { const i = this.at[n]; this.q[i] = n === 'pelvis' ? q : qmul(qinv(this.wq[this.parent[i]]), q); this.fk(i); }
  // Rotate a bone in world space on top of whatever it is doing.
  nudge(n, q, w = 1) { this.setWorld(n, w >= 1 ? qmul(q, this.world(n)) : qmul(qnlerp([0, 0, 0, 1], q, w), this.world(n))); }
  aim(n, child, target, w = 1) {
    const p = this.pos(n), d = sub(this.pos(child), p); this.nudge(n, qfromto(d, sub(target, p)), w);
  }
  // Analytic two-bone IK. pole is the direction the joint should point towards.
  limb(a, b, c, target, pole, w = 1) {
    if (w <= 0) return; if (w < 1) target = mix3(this.pos(c), target, w);
    const A = this.pos(a), l1 = len(this.off[this.at[b]]), l2 = len(this.off[this.at[c]]); let d = sub(target, A), D = len(d) || 1e-5; const dir = scale(d, 1 / D);
    D = Math.min(D, (l1 + l2) * .9985); D = Math.max(D, Math.abs(l1 - l2) + .01);
    const cos = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), h = l1 * Math.sqrt(Math.max(0, 1 - cos * cos));
    let side = pole || sub(this.pos(b), A); side = sub(side, scale(dir, dot(side, dir))); if (len(side) < 1e-4) side = cross(dir, [1, 0, 0]);
    const E = add(add(A, dir, l1 * cos), norm(side), h), T = add(A, dir, D);
    this.nudge(a, qfromto(sub(this.pos(b), A), sub(E, A))); this.nudge(b, qfromto(sub(this.pos(c), this.pos(b)), sub(T, this.pos(b))));
  }
  arm(s, target, pole, w = 1) { this.limb(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, target, pole, w); }
  leg(s, target, pole, w = 1) {
    const f = this.world(`foot_${s}`), t = this.world(`ball_${s}`); this.limb(`thigh_${s}`, `calf_${s}`, `foot_${s}`, target, pole, w); this.setWorld(`foot_${s}`, f); this.setWorld(`ball_${s}`, t);
  }
  look(target, w = 1, limit = 1.25) {
    const h = this.pos('head'), q = this.world('spine_03'), d = norm(sub(target, h)), local = qrot(qinv(q), d);
    let yaw = Math.atan2(local[0], local[2]), pitch = -Math.asin(Math.max(-1, Math.min(1, local[1]))); yaw = Math.max(-limit, Math.min(limit, yaw)); pitch = Math.max(-.9, Math.min(.8, pitch));
    const goal = qmul(q, euler(pitch, yaw, 0)); this.setWorld('neck_01', qnlerp(this.world('neck_01'), qnlerp(q, goal, .45), w)); this.setWorld('head', qnlerp(this.world('head'), goal, w));
  }
  // Curl fingers: 0 flat, 1 fist. Bend axis is found from the hand's own geometry.
  fingers(s, curl, spread = 0, thumb = curl * .6) {
    const sg = s === 'l' ? 1 : -1, hand = this.rest[this.at[`hand_${s}`]];
    const mid = this.rest[this.at[`middle_01_${s}`]], idx = this.rest[this.at[`index_01_${s}`]], pin = this.rest[this.at[`pinky_01_${s}`]];
    const fwd = norm(sub(mid, hand)), across = norm(sub(pin, idx)), palm = norm(cross(across, fwd)); // unused sign handled below
    FINGERS.forEach((f, k) => { for (let j = 1; j < 4; j++) {
      const a = curl * (j === 1 ? .95 : 1.25) * sg, i = this.at[`${f}_0${j}_${s}`]; let q = qaxis(...across, a);
      if (j === 1 && spread) q = qmul(qaxis(...palm, (k - 1.5) * spread * .16), q); this.q[i] = q;
    } });
    for (let j = 1; j < 4; j++) this.q[this.at[`thumb_0${j}_${s}`]] = qaxis(...across, thumb * .45 * sg);
    this.fk(this.at[`hand_${s}`]);
  }
  apply(bones) {
    bones.pelvis.position.set(...this.root);
    for (let i = 1; i < this.names.length; i++) bones[this.names[i]].quaternion.set(...this.q[i]);
    // Shoulders settle as the arms come down; skinning alone leaves them square and wide.
    const up = qrot(this.world('spine_03'), [0, 1, 0]);
    for (const [s, g] of [['l', 1], ['r', -1]]) {
      const low = Math.max(0, -dot(norm(sub(this.pos(`lowerarm_${s}`), this.pos(`upperarm_${s}`))), up)), a = this.at[`upperarm_${s}`], C = this.q[this.at[`clavicle_${s}`]], N = qaxis(0, 0, 1, -g * SETTLE.drop * low), arm = bones[`upperarm_${s}`];
      arm.userData.at ||= arm.position.toArray(); arm.position.fromArray(add(arm.userData.at, [-g * SETTLE.inward * low, -SETTLE.down * low, 0]));
      bones[`clavicle_${s}`].quaternion.set(...qmul(N, C)); arm.quaternion.set(...qmul(qmul(qinv(C), qmul(qinv(N), C)), this.q[a]));
    }
  }
}
