// Performance: turns the simulation into moving people.
import {Rig, blend, turn, qmul, qinv, qrot, qaxis, qnlerp, qfromto, euler, add, sub, scale, dot, cross, norm, len, mix3, ARMS, UPPER} from './rig.js';
import {keeperBody, clamp, lerp, smooth, SPOT} from './sim.js';

const UPV = [0, 1, 0];
// Rotation taking the orthonormal pair (a, b) onto (c, d).
function qbasis(a, b, c, d) { const q = qfromto(a, c); let e = qrot(q, b); e = norm(sub(e, scale(c, dot(e, c)))); const f = norm(sub(d, scale(c, dot(d, c)))); const s = dot(cross(e, f), c), w = clamp(dot(e, f), -1, 1); return qmul(qaxis(...c, Math.atan2(s, w)), q); }

class Actor {
  constructor(player, motion) {
    this.p = player; this.M = motion; this.rig = new Rig(player.body.bones); const r = this.rig; this.hand = {};
    for (const s of ['l', 'r']) {
      const h = r.rest[r.at[`hand_${s}`]], fwd = norm(sub(r.rest[r.at[`middle_01_${s}`]], h)), ac = norm(sub(r.rest[r.at[`pinky_01_${s}`]], r.rest[r.at[`index_01_${s}`]]));
      this.hand[s] = {fwd, palm: scale(norm(cross(ac, fwd)), s === 'l' ? 1 : -1)};
    }
    this.blinkAt = 1; this.mood = {};
  }
  // Point a hand: fingers along dir, palm facing n.
  aimHand(s, dir, n, w = 1) { const h = this.hand[s], q = qbasis(h.fwd, h.palm, norm(dir), norm(n)); this.rig.setWorld(`hand_${s}`, w < 1 ? qnlerp(this.rig.world(`hand_${s}`), q, w) : q); }
  // Let the hands hang, palms towards the thighs.
  relax(w) { const f = qrot(this.rig.world('pelvis'), [0, 0, 1]), side = qrot(this.rig.world('pelvis'), [1, 0, 0]); for (const [s, g] of [['l', 1], ['r', -1]]) this.aimHand(s, norm(add(add([0, -1, 0], f, .22), side, g * .06)), norm(add(scale(side, -g), f, -.25)), w); }
  // Hands on hips, weight on one leg, breathing: how players wait.
  stance(w, time) {
    const r = this.rig, b = Math.sin(time * 1.7), sway = Math.sin(time * .43) * .5 + .5; r.nudge('spine_01', qaxis(0, 0, 1, (.05 - .07 * sway) * w)); r.nudge('spine_03', qaxis(1, 0, 0, -.018 * b * w));
    const P = r.pos('pelvis'), Q = r.world('pelvis'); for (const [s, g] of [['l', 1], ['r', -1]]) { r.arm(s, add(P, qrot(Q, [g * .232, .11 + .004 * b, .02])), qrot(Q, [g, -.05, -.42]), w); this.aimHand(s, qrot(Q, [-g * .62, -.35, .70]), qrot(Q, [-g * .75, -.1, -.62]), w); }
  }
  expression(dt, goal, time) {
    for (const k of ['shout', 'grit', 'sad']) this.mood[k] = lerp(this.mood[k] || 0, goal[k] || 0, 1 - Math.exp(-dt * 7));
    if (time > this.blinkAt + .16) this.blinkAt = time + 1.6 + (Math.sin(time * 77) + 1) * 1.6; const b = (time - this.blinkAt) / .16; this.p.face({...this.mood, blink: b > 0 && b < 1 ? Math.sin(b * Math.PI) : 0});
  }
  commit() { this.rig.apply(this.p.bones); }
  save(out, o) { const q = this.rig.q; for (let i = 0; i < q.length; i++) { out[o++] = q[i][0]; out[o++] = q[i][1]; out[o++] = q[i][2]; out[o++] = q[i][3]; } out[o++] = this.rig.root[0]; out[o++] = this.rig.root[1]; out[o++] = this.rig.root[2]; const e = this.p.root; out[o++] = e.position.x; out[o++] = e.position.z; out[o++] = e.rotation.y; return o; }
  load(A, a, B, b, t) { const q = this.rig.q; for (let i = 0; i < q.length; i++) { q[i] = qnlerp([A[a], A[a + 1], A[a + 2], A[a + 3]], [B[b], B[b + 1], B[b + 2], B[b + 3]], t); a += 4; b += 4; } this.rig.root = [0, 1, 2].map(k => lerp(A[a + k], B[b + k], t)); a += 3; b += 3; const e = this.p.root; e.position.x = lerp(A[a], B[b], t); e.position.z = lerp(A[a + 1], B[b + 1], t); e.rotation.y = B[b + 2]; this.rig.apply(this.p.bones); return a + 3; }
  get stride() { return this.rig.q.length * 4 + 6; }
}

/* ---------- the penalty taker ---------- */
export const KICKS = {ROCKET: 'kick_power', KNUCKLEBALL: 'kick_power', DRIVEN: 'kick_drive', CURLER: 'kick_place', PLACED: 'kick_place', PANENKA: 'kick_place', SCUFFED: 'kick_place'};
const lift = (p, y) => ({root: [p.root[0], p.root[1] + y, p.root[2]], q: p.q});

export class Striker extends Actor {
  // Runs in a frame centred on the ball, facing the goal; the group is turned to face down the pitch.
  begin(clip, end = 'slide', pre = 2.05) { this.clip = clip; this.c = this.M.clips[clip]; this.t0 = Math.max(0, this.c.hit - pre); this.after = null; this.end = end; this.p.root.position.set(0, 0, SPOT); this.p.root.rotation.y = Math.PI; this.mood = {}; }
  local(w) { return [-w[0], w[1], SPOT - w[2]]; }
  #kick(t) { return this.M.sample(this.clip, t); }
  #idle(time) { const i = this.M.sample('idle2', Math.abs((time * .5) % 4 - 2), {}), s = this.#kick(this.t0), d = i.root; const base = this.M.sample('idle2', 0); return {root: [s.root[0] + (d[0] - base.root[0]) * .5, d[1], s.root[2] + (d[2] - base.root[2]) * .5], q: turn(i, Math.atan2(-s.root[0], -s.root[2])).q}; }
  update(pen, dt, time, ball) {
    const tc = pen.toContact, hit = this.c.hit, t = hit - tc, r = this.rig, res = pen.result, since = res ? pen.t - pen.resultAt : 0;
    const go = t - this.t0; let pose = go <= 0 ? this.#idle(time) : this.#kick(Math.min(t, this.c.dur - .02)); if (go > 0 && go < .45) pose = blend(this.#idle(time), pose, smooth(go / .45));
    let fingers = .55, spread = 0, look = this.local(ball), lookW = go < 0 ? .85 : .75, face = {grit: smooth((.5 - Math.abs(tc)) / .3) * .8}, arms = null;
    // Breathing room before the run-up: look up at goal, then back at the ball.
    if (go < -.5) look = Math.sin(time * .9) > .1 ? this.local([Math.sin(time * .4) * 2.4, 1, 0]) : look;
    const start = hit + .62;
    if (t > start && res) {
      if (!this.after) this.after = {t: pen.t, from: pose, x: pose.root[0], z: pose.root[2], won: res === 'goal'};
      const a = this.after, u = pen.t - a.t; let g;
      if (a.won !== (res === 'goal')) a.won = res === 'goal';
      if (a.won) { g = this.#celebrate(u, a); arms = g.arms; face = {shout: .95}; fingers = g.fist ? 1.25 : .15; spread = g.fist ? 0 : .6; look = null; }
      else { g = this.#despair(u, a); arms = g.arms; face = {sad: 1}; look = null; }
      pose = blend(a.from, g.pose, smooth(u / .42));
    }
    r.set(pose, this.M.ref); if (look) r.look(look, lookW * (tc < .25 && tc > -.35 ? 1 : .8));
    if (go < .38) this.stance(1 - smooth(go / .38), time);
    if (arms) arms(r, smooth((pen.t - this.after.t) / .5));
    r.fingers('l', fingers, spread); r.fingers('r', fingers, spread); this.expression(dt, face, time); this.commit();
  }
  #celebrate(u, a) {
    const run = this.M.clips.run, sp = 4.6, head = this.end === 'plane' ? 1.0 : 1.35, runT = this.end === 'leap' ? 1.05 : 1.75;
    const path = q => { const s = sp * (q + .35 * (Math.exp(-3 * q) - 1)), h = head * smooth(q / 1.2); return [a.x + Math.sin(h * .75) * s, a.z + Math.cos(h * .75) * s * .55 , h]; };
    const run_ = q => { const [x, z, h] = path(q), c = ((q * .98) % 1) * (run.dur - .06), s = this.M.sample('run', c), p = turn({root: [0, s.root[1], 0], q: s.q}, h); p.root = [x, s.root[1], z]; return p; };
    const wide = w0 => (r, w) => { const y = r.pos('spine_03'), f = r.world('pelvis'), side = qrot(f, [1, 0, 0]), roll = Math.sin(u * 4.2) * .22; for (const [s, g] of [['l', 1], ['r', -1]]) { const T = add(add(y, side, g * .72), UPV, .22 + g * roll); r.arm(s, T, [0, -1, 0], w * w0); this.aimHand(s, scale(side, g), [0, -1, 0], w * w0); } };
    if (u < runT) return {pose: run_(u), arms: wide(1)};
    const k = u - runT, [x, z, h] = path(runT), fwd = [Math.sin(h), 0, Math.cos(h)];
    if (this.end === 'leap') { const s = this.M.sample('leap', 1.05 + k * 1.05), p = turn(s, h); p.root = [x + fwd[0] * k * .9, s.root[1], z + fwd[2] * k * .9]; return {pose: blend(run_(runT), p, smooth(k / .25)), fist: true, arms: (r, w) => { const y = r.pos('neck_01'), up = smooth(k / .3) * (1 - .4 * smooth((k - 1.2) / .5)), side = qrot(r.world('pelvis'), [1, 0, 0]); r.arm('r', add(add(y, side, -.16), [0, 1, 0], .62 * up), [0, 0, -1], w); r.arm('l', add(add(y, side, .34), fwd, .18), [0, -1, 0], w * .8); }}; }
    if (this.end === 'plane') return {pose: run_(Math.min(u, 6)), arms: wide(1)};
    // Knee slide: drop, slide with friction, arms thrown wide, roar at the crowd.
    const d = 3.1 * (1 - Math.exp(-k * 1.35)), low = smooth(k / .34), base = run_(runT); const pose = {root: [x + fwd[0] * d, lerp(base.root[1], .47, low), z + fwd[2] * d], q: {...base.q}}; const lean = -.42 * low + .30 * smooth((k - 1.5) / .8), face = qaxis(0, 1, 0, h);
    pose.q = blend({root: pose.root, q: base.q}, {root: pose.root, q: {pelvis: qmul(face, qaxis(1, 0, 0, lean)), spine_01: qaxis(1, 0, 0, -.10), spine_02: qaxis(1, 0, 0, -.12), spine_03: qaxis(1, 0, 0, -.10), neck_01: qaxis(1, 0, 0, -.12), head: qaxis(1, 0, 0, -.05), thigh_l: qmul(qaxis(0, 0, 1, .20), qaxis(1, 0, 0, -.25 - lean)), thigh_r: qmul(qaxis(0, 0, 1, -.20), qaxis(1, 0, 0, -.25 - lean)), calf_l: qaxis(1, 0, 0, 1.78), calf_r: qaxis(1, 0, 0, 1.78), foot_l: qaxis(1, 0, 0, .75), foot_r: qaxis(1, 0, 0, .75)}}, low).q;
    return {pose, fist: k > .6, arms: (r, w) => { const y = r.pos('spine_03'), side = qrot(face, [1, 0, 0]), pump = Math.max(0, Math.sin(k * 9)) * .10 * smooth((k - .6) / .4); for (const [s, g] of [['l', 1], ['r', -1]]) { const T = add(add(add(y, side, g * .55), UPV, .30 + pump), fwd, .06); r.arm(s, T, [0, -1, -.3], w); } }};
  }
  #despair(u, a) {
    const s = this.M.sample('upset', clamp(1 + u * .8, 0, 7.5)), p = {root: [a.x + (s.root[0]) * .3, s.root[1], a.z + s.root[2] * .3], q: s.q}; const bow = smooth((u - .8) / 1.4);
    p.q = {...p.q, spine_02: qmul(p.q.spine_02, qaxis(1, 0, 0, .22 * bow)), head: qmul(p.q.head, qaxis(1, 0, 0, .42 * bow))};
    return {pose: p, arms: (r, w) => { const h = r.pos('head'), q = r.world('head'); for (const [k, g] of [['l', 1], ['r', -1]]) { r.arm(k, add(h, qrot(q, [g * .115, .13, .03])), [g, .15, .25], w); this.aimHand(k, qrot(q, [-g * .75, .5, -.25]), qrot(q, [-g * .5, -.9, 0]), w); } }};
  }
}

/* ---------- the goalkeeper ---------- */
const pts = ['pelvis', 'up', 'l', 'r', 'fl', 'fr'];
export class Keeper extends Actor {
  begin(sim) { this.k = sim; this.p.root.position.set(0, 0, 0); this.p.root.rotation.y = 0; this.end = null; this.mood = {}; this.landed = false; }
  update(pen, dt, time, ball, yours) {
    const k = this.k, r = this.rig, tc = pen.toContact, res = pen.result; let B = keeperBody(k, pen.t); const D = B.dive, s = k.size; let feet = 0, spread = .7, curl = .22, face = {grit: D ? 1 : .35};
    if (!D) {
      // On his toes: a light bounce that settles into a split-step as the ball is struck.
      const set = smooth((.40 - Math.abs(tc - .05)) / .3), hz = 1.9, b = Math.abs(Math.sin(time * Math.PI * hz)), wide = lerp(1, 1.18, set); B.pelvis[1] += b * .035 * (1 - set) - .06 * set; feet = b * .03 * (1 - set); B.fl[0] = k.x + (B.fl[0] - k.x) * wide; B.fr[0] = k.x + (B.fr[0] - k.x) * wide; B.fl[1] += feet; B.fr[1] += feet * (Math.sin(time * 1.3) > 0 ? 1 : .2);
      const show = smooth((tc - .75) / .4) * smooth((Math.sin(time * 1.15 + k.x) - .1) / .4); if (show > 0) { const w = Math.sin(time * 7) * .12; B.l = mix3(B.l, [k.x + .74, 1.72 + w, k.z + .12], show); B.r = mix3(B.r, [k.x - .74, 1.72 - w, k.z + .12], show); }
    }
    if (res && D && B.after > 0 || (res && !D)) {
      const u = pen.t - Math.max(pen.resultAt, D ? D.t + D.time + .35 : 0), good = res !== 'goal'; const x = B.pelvis[0];
      const up = {pelvis: [x, .93 * s, k.z + .1], up: [0, 1, .04], l: [x + .42, 1.88 * s, k.z + .22], r: [x - .42, 1.88 * s, k.z + .22], fl: [x + .24, .09, k.z + .05], fr: [x - .24, .09, k.z + .05]}, kneel = {pelvis: [x, .50 * s, k.z], up: norm([0, 1, .35]), l: [x + .30, .62, k.z + .35], r: [x - .30, .62, k.z + .35], fl: [x + .16, .09, k.z + .22], fr: [x - .20, .10, k.z - .42]};
      const down = {...kneel, up: norm([0, .8, .62]), l: [x + .28, .16, k.z + .52], r: [x - .28, .16, k.z + .52]};
      const seq = (A, C, t) => { const o = {...A}; for (const n of pts) o[n] = mix3(A[n], C[n], t); o.up = norm(o.up); return o; };
      if (good) { const h = B.held; B = seq(seq(B, kneel, smooth((u - .35) / .55)), up, smooth((u - .85) / .5)); const pump = smooth((u - 1.2) / .3); B.l[1] += Math.sin(u * 11) * .10 * pump; B.r[1] += Math.sin(u * 11) * .10 * pump; face = {shout: smooth((u - .5) / .4)}; if (k.held) { const c = [B.pelvis[0], B.pelvis[1] + .34, B.pelvis[2] + .30]; const w = smooth((u - .1) / .5); B.l = mix3(B.l, add(c, [.12, 0, 0]), w); B.r = mix3(B.r, add(c, [-.12, 0, 0]), w); this.ballPoint = mix3(B.l, B.r, .5); } else curl = lerp(.22, 1.25, pump); }
      else { B = seq(B, D ? down : {...up, l: [x + .3, .95, k.z], r: [x - .3, .95, k.z], up: norm([0, 1, .22])}, smooth((u - .7) / .8)); face = {sad: 1}; spread = .2; }
    }
    this.pose(B, time, ball, {spread, curl, lookW: res === 'goal' ? .5 : 1}); this.expression(dt, face, time); this.commit();
    if (B.after > 0 && !this.landed) { this.landed = true; this.onland?.(B); } if (!D) this.landed = false; this.B = B;
  }
  pose(B, time, ball, {spread, curl, lookW}) {
    const r = this.rig, q0 = {pelvis: [0, 0, 0, 1]}; r.set({root: B.pelvis, q: q0}); const u = B.up, D = B.dive, e = B.e || 0, dir = D?.kind === 'dive' ? D.dir : 0;
    // Chest stays square to the ball, opening slightly into the dive.
    const f = norm([dir * .22 * e, 0, 1]), pel = qbasis([0, 1, 0], [0, 0, 1], u, f); r.setWorld('pelvis', dir ? qmul(qaxis(...f, dir * .20 * e), pel) : pel);
    if (dir) for (const b of ['spine_01', 'spine_02', 'spine_03']) r.nudge(b, qaxis(...f, -dir * .085 * e * (1 - (B.fall || 0)))); else { r.nudge('spine_02', qaxis(1, 0, 0, .10)); r.nudge('spine_03', qaxis(1, 0, 0, .08)); }
    if (D && dir) { const high = clamp((D.y - .9) / 1.2, 0, 1); for (const s of ['l', 'r']) r.nudge(`clavicle_${s}`, qaxis(...f, (s === 'l' ? 1 : -1) * .34 * e * (.5 + .5 * high))); }
    // Legs.
    for (const [s, t, g] of [['l', B.fl, 1], ['r', B.fr, -1]]) {
      const air = dir ? smooth(((B.tau ?? 0) - .15) / .2) : 0, pole = norm([g * .45 + dir * .2 * air, .10, 1]); r.limb(`thigh_${s}`, `calf_${s}`, `foot_${s}`, t, pole);
      const flat = euler(0, g * .38, 0), shin = qmul(r.world(`calf_${s}`), qaxis(1, 0, 0, .55)); r.setWorld(`foot_${s}`, qnlerp(flat, shin, air)); r.q[r.at[`ball_${s}`]] = [0, 0, 0, 1]; r.fk(r.at[`ball_${s}`]);
    }
    // Arms: the sim's glove point is the palm, a hand's length beyond the wrist.
    for (const [s, t, g] of [['l', B.l, 1], ['r', B.r, -1]]) {
      const sh = r.pos(`upperarm_${s}`), d = norm(sub(t, sh)), reach = dir ? e : 0, bend = norm(mix3([g * .15, .85, .45], d, .25 + .65 * reach)); r.limb(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, sub(t, scale(bend, .085)), norm([g * .9, -.55, -.35]));
      this.aimHand(s, bend, norm([-(dir || 0) * .1, -.05, 1])); r.fingers(s, curl, spread, curl * .5);
    }
    if (ball) r.look(ball, lookW);
  }
}
