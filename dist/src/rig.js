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

// How far joints go, in radians.
export const LIMIT = {hand: {bend: .95, roll: 1.45}, foot: {bend: .85, roll: .5}, fold: 2.55};
const clamp01 = v => Math.max(0, Math.min(1, v)), perp = (v, n) => sub(v, scale(n, dot(v, n))), angle = q => 2 * Math.acos(Math.min(1, Math.abs(q[3])));
// Rotation taking the pair (a, b) onto (c, d); b and d only need to be roughly square to a and c.
export function qbasis(a, b, c, d) { const q = qfromto(a, c); let e = qrot(q, b); e = norm(sub(e, scale(c, dot(e, c)))); const f = norm(sub(d, scale(c, dot(d, c)))); return qmul(qaxis(...c, Math.atan2(dot(cross(e, f), c), Math.max(-1, Math.min(1, dot(e, f))))), q); }
// Split a rotation into roll about an axis and everything else.
export function swingTwist(q, axis) { const d = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2]; let a = 2 * Math.atan2(d, q[3]); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return [qmul(q, qaxis(...axis, -a)), a]; }
const limitAngle = (q, max) => { const a = angle(q); return a <= max ? q : qnlerp([0, 0, 0, 1], q, Math.tan(max / 2) / (Math.tan(max / 2) + Math.sin((a - max) / 2) / Math.cos(max / 2))); };
// Bring the rotation of a hand or foot inside what a joint allows. Asked for the impossible, it relaxes instead of flipping.
export function within(q, axis, max) {
  const [swing, roll] = swingTwist(q, axis), r = Math.max(-max.roll, Math.min(max.roll, roll)) * clamp01((Math.PI - Math.abs(roll)) / .8); return {swing, roll, r, q: qmul(limitAngle(swing, max.bend), qaxis(...axis, r))};
}

export class Rig {
  constructor(bones) {
    this.names = bones.map(b => b[0]); this.parent = bones.map(b => b[1]); this.at = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.rest = bones.map(b => [b[2], b[3], b[4]]);
    this.off = bones.map((b, i) => b[1] >= 0 ? sub(this.rest[i], this.rest[b[1]]) : [0, 0, 0]);
    this.q = this.names.map(() => [0, 0, 0, 1]); this.wq = this.q.map(q => [...q]); this.wp = this.rest.map(p => [...p]);
    this.kids = this.names.map((_, i) => this.parent.flatMap((p, j) => p === i ? [j] : [])); this.root = [0, 1, 0];
    this.knuckles = {}; this.pelvisHeight = this.rest[this.at.pelvis][1];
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
    if (w <= 0) return; const A = this.pos(a);
    if (w < 1) { const now = sub(this.pos(b), mix3(A, this.pos(c), .5)); if (pole && len(now) > .02) pole = mix3(norm(now), pole, w); target = mix3(this.pos(c), target, w); }
    const l1 = len(this.off[this.at[b]]), l2 = len(this.off[this.at[c]]); let d = sub(target, A), D = len(d) || 1e-5; const dir = scale(d, 1 / D);
    D = Math.min(D, (l1 + l2) * .9985); D = Math.max(D, Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(Math.PI - LIMIT.fold)));
    const cos = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), h = l1 * Math.sqrt(Math.max(0, 1 - cos * cos));
    let side = pole || sub(this.pos(b), A); side = sub(side, scale(dir, dot(side, dir))); if (len(side) < 1e-4) side = cross(dir, [1, 0, 0]);
    const E = add(add(A, dir, l1 * cos), norm(side), h), T = add(A, dir, D);
    // Set both halves from the bend itself, so a limb that straightens keeps knowing which way its joint points.
    const out = c[0] === 'h' ? [0, 0, -1] : [0, 0, 1], R = this.rest, I = this.at, u0 = norm(sub(R[I[b]], R[I[a]])), f0 = norm(sub(R[I[c]], R[I[b]])), u = norm(sub(E, A)), f = norm(sub(T, E)), way = norm(perp(norm(side), u));
    this.setWorld(a, qbasis(u0, perp(out, u0), u, way)); this.setWorld(b, qbasis(f0, perp(out, f0), f, qrot(qfromto(u, f), way)));
  }
  arm(s, target, pole, w = 1) {
    // The shoulder blade lifts with the arm. An arm that rises from a level shoulder looks dislocated.
    const c = `clavicle_${s}`, g = s === 'l' ? 1 : -1, d = norm(sub(target, this.pos(`upperarm_${s}`))), e = Math.asin(Math.max(-1, Math.min(1, dot(d, qrot(this.world('spine_03'), [0, 1, 0]))))), k = clamp01((e + .35) / 1.6), i = this.at[c]; this.q[i] = qnlerp(this.q[i], qaxis(0, 0, 1, g * .46 * k * k * (3 - 2 * k)), w); this.fk(i);
    this.limb(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, target, pole, w);
  }
  leg(s, target, pole, w = 1) {
    const f = this.world(`foot_${s}`), t = this.world(`ball_${s}`); this.limb(`thigh_${s}`, `calf_${s}`, `foot_${s}`, target, pole, w); this.setWorld(`foot_${s}`, f); this.setWorld(`ball_${s}`, t);
  }
  // How far the head must turn and tilt from the chest to face a point. Past what a neck can do it gives up and
  // comes back to the front, rather than whipping round to the other side.
  bearing(target, limit = 1.2) {
    const d = qrot(qinv(this.world('spine_03')), norm(sub(target, this.pos('head')))), yaw = Math.atan2(d[0], d[2]), pitch = -Math.asin(Math.max(-1, Math.min(1, d[1])));
    return [Math.max(-limit, Math.min(limit, yaw)) * clamp01((Math.PI - Math.abs(yaw)) / 1.1), Math.max(-.85, Math.min(.75, pitch))];
  }
  face([yaw, pitch], w = 1) {
    const q = this.world('spine_03'), goal = qmul(q, euler(pitch, yaw, 0)); this.setWorld('neck_01', qnlerp(this.world('neck_01'), qnlerp(q, goal, .45), w)); this.setWorld('head', qnlerp(this.world('head'), goal, w));
  }
  look(target, w = 1) { this.face(this.bearing(target), w); }
  // Centre of the skull.
  skull() { return add(this.pos('head'), qrot(this.world('head'), [0, .085, .02])); }
  // Where a wrist aiming at target should go instead so that the arm passes round the head, not through it.
  around(s, target, pole, room = .205) {
    const H = this.skull(); let t = target, way = pole; // a few small steps settle it
    for (let k = 0; k < 8; k++) {
      this.arm(s, t, way); const A = this.pos(`upperarm_${s}`), E = this.pos(`lowerarm_${s}`), W = this.pos(`hand_${s}`), tip = add(W, norm(sub(W, E)), .10); let best = 9, at, low;
      for (const [a, b, l] of [[A, E, 1], [E, tip, 0]]) { const d = sub(b, a), p = add(a, d, clamp01(dot(sub(H, a), d) / dot(d, d))), n = len(sub(p, H)); if (n < best) { best = n; at = p; low = l; } }
      if (best >= room) break; const out = norm(add(sub(at, H), qrot(this.world('head'), [0, 0, .04]))), push = room - best; t = add(t, out, push * (low ? .5 : 1.3)); way = norm(add(norm(way), out, push * 9));
    }
    return {shift: sub(t, target), way: norm(way)};
  }
  // Curl fingers: 0 flat, 1 fist. Every knuckle bends about its own axis, found from the hand's geometry.
  fingers(s, curl, spread = 0, thumb = curl * curl) {
    const H = this.knuckles[s] ??= this.#knuckles(s), c = Math.min(1, curl);
    H.fingers.forEach(({across, ids}, k) => {
      const lazy = c * (.94 + .06 * k) + (1 - c) * c * .12 * k; // little finger leads when the hand is loose
      ids.forEach((i, j) => { this.q[i] = qaxis(...across, lazy * [1.42, 1.62, .95][j]); if (!j && spread) this.q[i] = qmul(qaxis(...H.palm, (k - 1.4) * spread * H.g * -.13), this.q[i]); });
    });
    // The thumb folds across the front of the fingers, or opens away from them.
    const id = [0, 0, 0, 1], t = Math.min(1, thumb), W = H.thumb.fold.map(f => qnlerp(id, f, t)); W[0] = qmul(qaxis(...H.palm, H.g * .22 * spread), W[0]); if (t < .01) W[1] = W[2] = W[0];
    H.thumb.ids.forEach((i, j) => { this.q[i] = j ? qmul(qinv(W[j - 1]), W[j]) : W[0]; });
    this.fk(this.at[`hand_${s}`]);
  }
  #knuckles(s) {
    const R = n => this.rest[this.at[`${n}_${s}`]], g = s === 'l' ? 1 : -1, fwd = norm(sub(R('middle_01'), R('hand'))), wide = norm(sub(R('pinky_01'), R('index_01'))), palm = scale(norm(cross(wide, fwd)), g); // out of the palm
    const row = n => { const d = norm(sub(R(`${n}_03`), R(`${n}_01`))); return {across: norm(cross(d, palm)), ids: [1, 2, 3].map(j => this.at[`${n}_0${j}_${s}`])}; };
    const [a, b, d] = ['thumb_01', 'thumb_02', 'thumb_03'].map(R), first = norm(sub(b, a)), rest = norm(sub(d, b)), base = add(R('index_01'), palm, .034), mix = (x, y, z) => norm(add(add(scale(fwd, x), wide, y), palm, z));
    return {g, fwd, palm, fingers: FINGERS.map(row), thumb: {ids: [1, 2, 3].map(j => this.at[`thumb_0${j}_${s}`]), fold: [qfromto(first, norm(sub(base, a))), qfromto(rest, mix(.45, .7, .45)), qfromto(rest, mix(-.15, 1, .1))]}};
  }
  // Frames for the two halves of a limb when its middle joint is a pure hinge.
  hinge(a, b, c, out) {
    const R = this.rest, I = this.at, u0 = norm(sub(R[I[b]], R[I[a]])), f0 = norm(sub(R[I[c]], R[I[b]])), u = norm(sub(this.pos(b), this.pos(a))), f = norm(sub(this.pos(c), this.pos(b)));
    // Which way the joint points. A straight limb has no bend plane, so lean on the pose's own rotation there.
    const fold = perp(scale(f, -1), u), bent = len(fold), own = perp(qrot(this.world(a), perp(out, u0)), u), w = clamp01((bent - .06) / .22), side = norm(add(scale(norm(own), 1 - w), norm(fold), w * (dot(own, fold) < -.95 * bent ? 1.02 : 1)));
    return {u, f, u0, f0, U: qbasis(u0, perp(out, u0), u, side), F: qbasis(f0, perp(out, f0), f, qrot(qfromto(u, f), side))};
  }
  // Ease a hand towards lying straight along its forearm, the way an untroubled wrist sits.
  calm(s, w = 1) { const {F} = this.hinge(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, [0, 0, -1]); this.setWorld(`hand_${s}`, qnlerp(this.world(`hand_${s}`), F, w)); }
  // Everything the rig is doing now, as a pose that can be blended.
  snapshot() { return {root: [...this.root], q: Object.fromEntries(this.names.map((n, i) => [n, [...this.q[i]]]))}; }
  // Work out anatomically sound joint rotations for the limb positions this pose asks for. Elbows and knees become
  // true hinges, hands and feet stay inside human limits, and the forearm carries the roll of the hand.
  anatomy() {
    const Q = {}, twist = {};
    for (const s of ['l', 'r']) {
      for (const [a, b, c, out] of [[`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, [0, 0, -1]], [`thigh_${s}`, `calf_${s}`, `foot_${s}`, [0, 0, 1]]]) {
        const {U, F, u, f, u0, f0} = this.hinge(a, b, c, out); Q[a] = U; const arm = c[0] === 'h';
        const {swing, roll, q, r} = within(qmul(qinv(F), this.world(c)), f0, arm ? LIMIT.hand : LIMIT.foot);
        Q[b] = arm ? qmul(F, qaxis(...f0, r * .3)) : F; Q[c] = qmul(F, q); twist[c] = {roll, bend: angle(swing), flex: Math.acos(Math.max(-1, Math.min(1, dot(u, f))))};
        if (arm) {
          Q[`lowerarm_tw_${s}`] = qmul(F, qaxis(...f0, r * .92)); const T = this.world('spine_03'), [, turnU] = swingTwist(qmul(qinv(T), U), u0); Q[`upperarm_tw_${s}`] = qmul(U, qaxis(...u0, -turnU * .7)); twist[a] = {roll: turnU};
        }
      }
    }
    this.report = twist; return Q;
  }
  apply(bones) {
    bones.pelvis.position.set(...this.root); const Q = this.anatomy(), W = n => Q[n] ?? this.world(n), put = (n, parent, q) => bones[n].quaternion.set(...qmul(qinv(parent), q));
    for (let i = 1; i < this.names.length; i++) bones[this.names[i]].quaternion.set(...this.q[i]);
    const T = this.world('spine_03'), up = qrot(T, [0, 1, 0]);
    for (const [s, g] of [['l', 1], ['r', -1]]) {
      // Shoulders settle as the arms come down; skinning alone leaves them square and wide.
      const low = Math.max(0, -dot(norm(sub(this.pos(`lowerarm_${s}`), this.pos(`upperarm_${s}`))), up)), C = qmul(T, qmul(qaxis(0, 0, 1, -g * SETTLE.drop * low), this.q[this.at[`clavicle_${s}`]])), at = add(this.off[this.at[`upperarm_${s}`]], [-g * SETTLE.inward * low, -SETTLE.down * low, 0]);
      put(`clavicle_${s}`, T, C); for (const n of ['upperarm', 'upperarm_tw']) { put(`${n}_${s}`, C, Q[`${n}_${s}`]); bones[`${n}_${s}`].position.fromArray(at); }
      put(`lowerarm_${s}`, W(`upperarm_${s}`), W(`lowerarm_${s}`)); put(`lowerarm_tw_${s}`, W(`lowerarm_${s}`), Q[`lowerarm_tw_${s}`]); put(`hand_${s}`, W(`lowerarm_${s}`), W(`hand_${s}`));
      put(`thigh_${s}`, this.world('pelvis'), W(`thigh_${s}`)); put(`calf_${s}`, W(`thigh_${s}`), W(`calf_${s}`)); put(`foot_${s}`, W(`calf_${s}`), W(`foot_${s}`));
    }
  }
}
