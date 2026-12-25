// Performance: turns the simulation into moving people.
import {Rig, LIMIT, within, qbasis, blend, turn, qmul, qinv, qrot, qaxis, qnlerp, qfromto, euler, add, sub, scale, dot, cross, norm, len, mix3, ARMS, UPPER} from './rig.js';
import {keeperBody, clamp, lerp, smooth, SPOT} from './sim.js';

const UPV = [0, 1, 0];
class Actor {
  constructor(player, motion) {
    this.p = player; this.M = motion; this.rig = new Rig(player.body.bones); const r = this.rig; this.hand = {};
    for (const s of ['l', 'r']) {
      const h = r.rest[r.at[`hand_${s}`]], fwd = norm(sub(r.rest[r.at[`middle_01_${s}`]], h)), ac = norm(sub(r.rest[r.at[`pinky_01_${s}`]], r.rest[r.at[`index_01_${s}`]]));
      this.hand[s] = {fwd, palm: scale(norm(cross(ac, fwd)), s === 'l' ? 1 : -1)};
    }
    this.blinkAt = 1; this.mood = {};
  }
  // Turn the head towards a point (or let it go, with null) at the speed a head turns.
  gaze(target, w, dt) {
    const g = this.eyes ||= {v: target ? this.rig.bearing(target) : [0, 0], w: target ? w : 0}, k = 1 - Math.exp(-dt * 11); if (target) { const b = this.rig.bearing(target); g.v = [lerp(g.v[0], b[0], k), lerp(g.v[1], b[1], k)]; } g.w = lerp(g.w, target ? w : 0, 1 - Math.exp(-dt * 7)); if (g.w > .002) this.rig.face(g.v, g.w);
  }
  // Point a hand: fingers along dir, palm facing n, as far as the wrist allows.
  aimHand(s, dir, n, w = 1) {
    const h = this.hand[s], r = this.rig, arm = norm(sub(r.pos(`hand_${s}`), r.pos(`lowerarm_${s}`))), {F} = r.hinge(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, [0, 0, -1]); dir = norm(dir);
    const off = Math.acos(clamp(dot(dir, arm), -1, 1)), most = .85; if (off > most) dir = qrot(qnlerp([0, 0, 0, 1], qfromto(arm, dir), most / off * clamp((Math.PI - off) / .8, 0, 1)), arm);
    n = norm(n); const facing = len(sub(n, scale(dir, dot(n, dir)))); if (facing < .5) n = norm(mix3(qrot(F, h.palm), n, smooth((facing - .12) / .38))); const q = qbasis(h.fwd, h.palm, dir, n); this.rig.setWorld(`hand_${s}`, w < 1 ? qnlerp(this.rig.world(`hand_${s}`), q, w) : q);
  }
  // Hold a hand in line with its forearm, palm facing n.
  flat(s, n, w = 1) { this.aimHand(s, sub(this.rig.pos(`hand_${s}`), this.rig.pos(`lowerarm_${s}`)), n, w); }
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
  load(A, a, B, b, t) { const q = this.rig.q; for (let i = 0; i < q.length; i++) { q[i] = qnlerp([A[a], A[a + 1], A[a + 2], A[a + 3]], [B[b], B[b + 1], B[b + 2], B[b + 3]], t); a += 4; b += 4; } this.rig.root = [0, 1, 2].map(k => lerp(A[a + k], B[b + k], t)); this.rig.fk(this.rig.at.pelvis); a += 3; b += 3; const e = this.p.root; e.position.x = lerp(A[a], B[b], t); e.position.z = lerp(A[a + 1], B[b + 1], t); e.rotation.y = B[b + 2]; this.rig.apply(this.p.bones); return a + 3; }
  get stride() { return this.rig.q.length * 4 + 6; }
}

/* ---------- the penalty taker ---------- */
const lift = (p, y) => ({root: [p.root[0], p.root[1] + y, p.root[2]], q: p.q});

export class Striker extends Actor {
  // Runs in a frame centred on the ball, facing the goal; the group is turned to face down the pitch.
  begin(clip, end = 'slide', pre = 2.05) { this.clip = clip; this.c = this.M.clips[clip]; this.t0 = Math.max(0, this.c.hit - pre); this.after = null; this.end = end; this.p.root.position.set(0, 0, SPOT); this.p.root.rotation.y = Math.PI; this.mood = {}; this.eyes = null; }
  local(w) { return [-w[0], w[1], SPOT - w[2]]; }
  #kick(t) { return this.M.sample(this.clip, t); }
  #idle(time) { const i = this.M.sample('idle2', Math.abs((time * .5) % 4 - 2), {}), s = this.#kick(this.t0), d = i.root; const base = this.M.sample('idle2', 0); return {root: [s.root[0] + (d[0] - base.root[0]) * .5, d[1], s.root[2] + (d[2] - base.root[2]) * .5], q: turn(i, Math.atan2(-s.root[0], -s.root[2])).q}; }
  update(pen, dt, time, ball) {
    const tc = pen.toContact, hit = this.c.hit, t = hit - tc, r = this.rig, res = pen.result, since = res ? pen.t - pen.resultAt : 0;
    const go = t - this.t0; let pose = go <= 0 ? this.#idle(time) : this.#kick(Math.min(t, this.c.dur - .02)); if (go > 0 && go < .45) pose = blend(this.#idle(time), pose, smooth(go / .45));
    let fingers = .34, spread = 0, look = this.local(ball), lookW = go < 0 ? .85 : .75, face = {grit: smooth((.5 - Math.abs(tc)) / .3) * .8}, arms = null;
    // Breathing room before the run-up: look up at goal, then back at the ball.
    if (go < -.5) look = Math.sin(time * .9) > .1 ? this.local([Math.sin(time * .4) * 2.4, 1, 0]) : look;
    const start = hit + .62;
    if (t > start && res) {
      const a = this.after ||= {t: pen.t, x: pose.root[0], z: pose.root[2]}, u = pen.t - a.t, won = res === 'goal', g = won ? this.#celebrate(u, a) : this.#despair(u, a, time); arms = g.arms; look = null; face = won ? {shout: .95} : {sad: 1}; fingers = lerp(.34, g.curl ?? .34, smooth(u / .3)); spread = g.spread || 0;
      pose = blend(pose, g.pose, smooth(u / .45)); // the kick keeps following through underneath
    }
    r.set(pose, this.M.ref); this.gaze(look, lookW * (tc < .25 && tc > -.35 ? 1 : .8), dt);
    if (go < .38) this.stance(1 - smooth(go / .38), time);
    if (this.after) { const w = smooth((pen.t - this.after.t) / .45); for (const s of ['l', 'r']) r.calm(s, w * .8); arms?.(r, w); }
    r.fingers('l', fingers, spread); r.fingers('r', fingers, spread); this.expression(dt, face, time); this.commit();
  }
  // A celebration is a run of beats. Each keeps playing under the next while they cross-fade, so nothing snaps.
  #beats(u, list) {
    let k = list.length - 1; while (k > 0 && u < list[k].at) k--; const b = list[k], g = b.play(u - b.at), w = k ? smooth((u - b.at) / b.fade) : 1; if (w >= 1) return g;
    const f = list[k - 1].play(u - list[k - 1].at);
    return {pose: blend(f.pose, g.pose, w), curl: lerp(f.curl ?? .34, g.curl ?? .34, w), spread: lerp(f.spread || 0, g.spread || 0, w), arms: (r, q) => { f.arms?.(r, q * (1 - w)); g.arms?.(r, q * w); }};
  }
  #celebrate(u, a) {
    const bend = this.end === 'plane' ? 1.0 : 1.35, run = this.M.clips.run, speed = q => 4.5 * (1 - Math.exp(-3.2 * q));
    // The stride is driven by the ground covered, so boots grip the turf.
    const path = q => { let x = a.x, z = a.z, d = 0; const n = Math.max(1, Math.ceil(q * 40)), dt = q / n; for (let i = 0; i < n; i++) { const t = (i + .5) * dt, h = bend * smooth(t / 1.2), v = speed(t); x += Math.sin(h) * v * dt; z += Math.cos(h) * v * dt; d += Math.max(v, 2) * dt; } return [x, z, bend * smooth(q / 1.2), d]; };
    const jog = q => { const [x, z, h, d] = path(q), s = this.M.sample('run', d / run.stride * run.dur, {loop: true}), p = turn({root: [0, s.root[1], 0], q: s.q}, h); p.root = [x, s.root[1], z]; return p; };
    // Fists pumping at the crowd, from a recorded performance. drift lets the last of the run bleed off.
    const pump = (x, z, h, drift) => k => { const s = this.M.sample('jumparound', .1 + k), o = this.M.sample('jumparound', .1).root, p = turn({root: [s.root[0] - o[0], s.root[1], s.root[2] - o[2]], q: s.q}, h), d = drift * (1 - Math.exp(-5 * k)) / 5; p.root = [p.root[0] + x + Math.sin(h) * d, s.root[1], p.root[2] + z + Math.cos(h) * d]; return {pose: p, curl: 1}; };
    // Arms out like wings, tipping from side to side.
    const wings = k => ({pose: jog(k), curl: .12, spread: .3, arms: (r, w) => {
      const T = r.world('spine_03'), side = qrot(r.world('pelvis'), [1, 0, 0]), up = smooth((k - .15) / .4), roll = Math.sin(k * 3.2) * .16;
      for (const [s, g] of [['l', 1], ['r', -1]]) { const sh = r.pos(`upperarm_${s}`); r.arm(s, add(add(add(sh, side, g * .52), qrot(T, [0, 0, 1]), -.06), UPV, .06 + g * roll), qrot(T, [0, -.35, -1]), w * up); this.flat(s, [0, -1, .15], w * up); }
    }});
    if (this.end === 'plane') { const [x, z, h] = path(2.7); return this.#beats(u, [{at: 0, play: wings}, {at: 2.7, fade: .45, play: pump(x, z, h, 2.6)}]); }
    if (this.end === 'leap') {
      const at = .75, [x, z, h] = path(at), C = this.M.clips.flying, fly = k => { const s = this.M.sample('flying', .35 + k), o = this.M.sample('flying', .35).root, p = turn({root: [s.root[0] - o[0], s.root[1], s.root[2] - o[2]], q: s.q}, h); p.root[0] += x; p.root[2] += z; return p; }, T = C.dur - .37, e = fly(T).root;
      return this.#beats(u, [{at: 0, play: k => ({pose: jog(k)})}, {at, fade: .25, play: k => ({pose: fly(Math.min(k, T)), curl: .7})}, {at: at + T - .02, fade: .35, play: pump(e[0], e[2], h, 2.4)}]);
    }
    // Knee slide: drop, slide with friction, arms thrown wide, roar at the crowd.
    const at = 1.45, [x, z, h] = path(at), fwd = [Math.sin(h), 0, Math.cos(h)], face = qaxis(0, 1, 0, h);
    const slide = k => {
      const d = 3.1 * (1 - Math.exp(-k * 1.35)), lean = -.36 + .26 * smooth((k - 1.5) / .8), b = Math.sin(k * 2.1) * .02;
      const pose = {root: [x + fwd[0] * d, .47, z + fwd[2] * d], q: {...this.M.sample('run', .1).q, pelvis: qmul(face, qaxis(1, 0, 0, lean)), spine_01: qaxis(1, 0, 0, -.08), spine_02: qaxis(1, 0, 0, -.10 + b), spine_03: qaxis(1, 0, 0, -.08 + b), neck_01: qaxis(1, 0, 0, -.06), head: qaxis(1, 0, 0, .02), thigh_l: qmul(qaxis(0, 0, 1, .20), qaxis(1, 0, 0, -.25 - lean)), thigh_r: qmul(qaxis(0, 0, 1, -.20), qaxis(1, 0, 0, -.25 - lean)), calf_l: qaxis(1, 0, 0, 1.78), calf_r: qaxis(1, 0, 0, 1.78), foot_l: qaxis(1, 0, 0, .75), foot_r: qaxis(1, 0, 0, .75), ball_l: [0, 0, 0, 1], ball_r: [0, 0, 0, 1]}};
      // Arms wide and low with open palms, then both fists clenched in front of the chest.
      const f = smooth((k - 1.5) / .4), beat = Math.sin(k * 7) * .03 * f;
      return {pose, curl: lerp(.12, 1.2, f), spread: .5 * (1 - f), arms: (r, w) => { const T = r.world('spine_03'); for (const [s, g] of [['l', 1], ['r', -1]]) { const sh = r.pos(`upperarm_${s}`); r.arm(s, add(sh, qrot(T, mix3([g * .47, .02, .12], [g * .16, -.27 + beat, .33], f))), qrot(T, norm([g * .7 * f, -.9, -.5])), w); this.flat(s, qrot(T, norm(mix3([0, .25, 1], [-g * .8, .6, .1], f))), w); } }};
    };
    return this.#beats(u, [{at: 0, play: k => ({pose: jog(k)})}, {at, fade: .38, play: slide}]);
  }
  // Hands to the head in disbelief, then down onto the hips with the head bowed.
  #despair(u, a, time) {
    const s = this.M.sample('upset', .6 - Math.abs((u * .3) % 1.1 - .55)), o = this.M.sample('upset', .05).root, drop = smooth((u - 2.4) / 1), up = smooth((u - .1) / .75) * (1 - drop), q = {...s.q}, tip = (n, v) => { q[n] = qmul(q[n], qaxis(1, 0, 0, v)); }, breath = Math.sin(u * 2.6) * .015;
    tip('spine_01', .04 * up); tip('spine_02', -.08 * up + .08 * drop + breath); tip('spine_03', -.07 * up + .07 * drop + breath); tip('neck_01', -.05 * up + .18 * drop); tip('head', -.06 * up + .26 * drop); q.head = qmul(q.head, qaxis(0, 1, 0, Math.sin(u * 1.1) * .10));
    return {pose: {root: [a.x + s.root[0] - o[0], s.root[1], a.z + s.root[2] - o[2]], q}, curl: lerp(.34, .22, up), arms: (r, w) => {
      this.stance(smooth((u - 2.2) / .3), time); if (up <= 0) return; const T = r.world('spine_03'), h = r.pos('head'), H = r.world('head');
      // The hands swing up in front and out, never through the chest or face.
      for (const [k, g] of [['l', 1], ['r', -1]]) {
        const from = r.pos(`hand_${k}`), sh = r.pos(`upperarm_${k}`), top = add(h, qrot(H, [g * .125, .125, .03])), via = add(sh, qrot(T, [g * .20, -.02, .46])), path = mix3(mix3(from, via, up), mix3(via, top, up), up);
        r.arm(k, path, qrot(T, norm(mix3([g * .25, -.8, -.5], [g, -.05, .30], up))), smooth(up / .2)); this.aimHand(k, qrot(H, [-g * .42, .66, -.62]), qrot(H, [-g * .85, -.45, -.1]), smooth((up - .45) / .5));
      }
    }};
  }
}

/* ---------- the goalkeeper ---------- */
const pts = ['pelvis', 'up', 'l', 'r', 'fl', 'fr'];
export class Keeper extends Actor {
  begin(sim) { this.k = sim; this.p.root.position.set(0, 0, 0); this.p.root.rotation.y = 0; this.end = null; this.arms = {l: {}, r: {}}; this.mood = {}; this.eyes = null; this.landed = false; this.feet = null; this.wave = 0; }
  // Side-steps along the line: each boot stays planted until the body has moved on, then the nearer one goes first.
  #shuffle(B, vx, dt) {
    const F = this.feet ??= {l: {x: B.fl[0], t: 1}, r: {x: B.fr[0], t: 1}}, want = {l: B.fl[0], r: B.fr[0]}, lead = vx > 0 ? 'l' : 'r';
    for (const n of [lead, lead === 'l' ? 'r' : 'l']) { const f = F[n], o = F[n === 'l' ? 'r' : 'l']; if (f.t >= 1 && o.t >= .75 && Math.abs(want[n] - f.x) > .13) { f.from = f.x; f.t = 0; } if (f.t < 1) { f.t = Math.min(1, f.t + dt / .17); f.x = lerp(f.from, want[n] + clamp(vx * .09, -.2, .2), smooth(f.t)); } }
    B.fl[0] = F.l.x; B.fr[0] = F.r.x; for (const [n, p] of [['l', B.fl], ['r', B.fr]]) if (F[n].t < 1) p[1] += Math.sin(Math.PI * F[n].t) * .075;
  }
  update(pen, dt, time, ball, yours) {
    const k = this.k, r = this.rig, tc = pen.toContact, res = pen.result; let B = keeperBody(k, pen.t); const D = B.dive, s = k.size; let feet = 0, spread = .7, curl = .22, face = {grit: D ? 1 : .35}, act = null, eyes = ball;
    if (!D) {
      // On his toes: a light bounce that settles into a split-step as the ball is struck.
      const set = smooth((.40 - Math.abs(tc - .05)) / .3), hz = 1.9, b = Math.abs(Math.sin(time * Math.PI * hz)), wide = lerp(1, 1.18, set); B.pelvis[1] += b * .035 * (1 - set) - .06 * set; feet = b * .03 * (1 - set); B.fl[0] = k.x + (B.fl[0] - k.x) * wide; B.fr[0] = k.x + (B.fr[0] - k.x) * wide; B.fl[1] += feet; B.fr[1] += feet * (Math.sin(time * 1.3) > 0 ? 1 : .2);
      this.#shuffle(B, k.vx, dt); // Making himself big while he stands still.
      const big = (pen.waiting || tc > .9) && Math.abs(k.vx) < .3 && Math.sin(time * 1.15 + k.x) > .1, show = this.wave = lerp(this.wave, big ? 1 : 0, 1 - Math.exp(-dt * (big ? 6 : 11))); if (show > .01) { const w = Math.sin(time * 7) * .12; B.l = mix3(B.l, [k.x + .74, 1.72 + w, k.z + .12], show); B.r = mix3(B.r, [k.x - .74, 1.72 - w, k.z + .12], show); }
    }
    else if (this.feet && B.tau < .16) { const w = 1 - smooth(B.tau / .16), n = keeperBody({...k, dive: null}, pen.t); B.fl[0] += (this.feet.l.x - n.fl[0]) * w; B.fr[0] += (this.feet.r.x - n.fr[0]) * w; }
    if (res && D && B.after > 0 || (res && !D)) {
      const u = pen.t - Math.max(pen.resultAt, D ? D.t + D.time + .35 : 0), good = res !== 'goal'; const x = B.pelvis[0];
      const up = {pelvis: [x, .93 * s, k.z + .1], up: [0, 1, .04], l: [x + .42, 1.88 * s, k.z + .22], r: [x - .42, 1.88 * s, k.z + .22], fl: [x + .24, .09, k.z + .05], fr: [x - .24, .09, k.z + .05]}, kneel = {pelvis: [x, .50 * s, k.z], up: norm([0, 1, .35]), l: [x + .30, .62, k.z + .35], r: [x - .30, .62, k.z + .35], fl: [x + .16, .09, k.z + .22], fr: [x - .20, .10, k.z - .42]};
      const down = {...kneel, up: norm([0, .8, .62]), l: [x + .28, .16, k.z + .52], r: [x - .28, .16, k.z + .52]};
      const seq = (A, C, t) => { const o = {...A}; for (const n of pts) o[n] = mix3(A[n], C[n], t); o.up = norm(o.up); return o; };
      B.e = (B.e || 0) * (1 - smooth((u - .3) / .5)); if (good) { B = seq(seq(B, kneel, smooth((u - .35) / .55)), up, smooth((u - .85) / .5)); const pump = smooth((u - 1.2) / .3); B.l[1] += Math.sin(u * 11) * .10 * pump; B.r[1] += Math.sin(u * 11) * .10 * pump; face = {shout: smooth((u - .5) / .4)}; if (k.held) { const c = [B.pelvis[0], B.pelvis[1] + .34, B.pelvis[2] + .30]; const w = smooth((u - .1) / .5); B.hug = w; B.l = mix3(B.l, add(c, [.12, 0, 0]), w); B.r = mix3(B.r, add(c, [-.12, 0, 0]), w); this.ballPoint = mix3(B.l, B.r, .5); } else curl = lerp(.22, 1, pump); act = {clip: k.held ? 'upset' : 'jumparound', t: k.held ? .6 - Math.abs((u * .3) % 1.1 - .55) : .1 + Math.max(0, u - 1.25), w: smooth((u - 1.2) / .45), arms: k.held}; }
      else { const L = B.l, R = B.r; B = seq(B, D ? down : {...up, l: [x + .3, .95, k.z], r: [x - .3, .95, k.z], up: norm([0, 1, .22])}, smooth((u - .7) / .8));
        // Hands lead: they come round in front to push up from the turf before the head rises.
        if (D) { const w = smooth((u - .4) / .6), arc = .36 * Math.sin(Math.PI * w); for (const [h, from] of [['l', L], ['r', R]]) { B[h] = mix3(from, down[h], w); B[h][2] += arc; } } face = {sad: 1}; spread = .2;
        // Beaten: head down, breathing hard, one thump of the turf.
        if (D) { const w = smooth((u - 1.2) / .5), b = Math.sin(u * 3.1), hit = Math.max(0, Math.sin(clamp((u - 1.9) / .5, 0, 1) * Math.PI)); B.up = norm(add(B.up, [Math.sin(u * .9) * .03, 0, .03 * b], w)); B.pelvis[1] += .008 * b * w; B.r[1] += .30 * hit; if (hit > 0) curl = .9 * smooth(hit * 3); eyes = mix3(ball, [x + Math.sin(u * 1.7) * .25, .1, k.z + 1.3], w); }
        if (!D) act = {clip: 'sad', t: Math.max(0, u - .3), w: smooth((u - .2) / .6)}; }
    }
    if (act) eyes = mix3(ball, [k.x * .5, 1.5, 14], smooth(act.w * 1.5)); this.pose(B, time, eyes, {spread, curl, act, dt, lookW: act && !act.arms ? 1 - act.w : res === 'goal' ? .5 : act ? .6 : 1}); this.expression(dt, face, time); this.commit();
    if (B.after > 0 && !this.landed) { this.landed = true; this.onland?.(B); } if (!D) this.landed = false; this.B = B;
  }
  pose(B, time, ball, {spread, curl, lookW, act, dt}) {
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
    if (dir && !this.k?.held && B.fall) { const n = dir > 0 ? 'r' : 'l'; B[n] = add(B[n], [0, .04, .20], smooth(B.fall) * e); } // the upper arm comes to rest in front of him
    this.#gloves(B, dir ? e : 0, dt, spread, curl);
    // Once back on his feet a recorded performance takes over, so he never stands like a statue.
    if (act?.w > 0) {
      const s = this.M.sample(act.clip, Math.min(act.t, this.M.clips[act.clip].dur - .05)), o = this.M.sample(act.clip, 0).root, q = s.q; r.set(blend(r.snapshot(), {root: [B.pelvis[0] + s.root[0] - o[0], s.root[1] * r.pelvisHeight / this.M.ref, B.pelvis[2] + s.root[2] - o[2]], q}, act.w)); if (act.arms) this.#gloves(B, 0, dt, spread, curl); else for (const k of ['l', 'r']) r.calm(k, act.w * .8);
    }
    this.gaze(ball, lookW, dt);
  }
  // The sim's glove point is the palm, a hand's length beyond the wrist.
  #gloves(B, reach, dt, spread, curl) {
    const r = this.rig, T = r.world('spine_03'), go = smooth(reach * 2.2), hug = B.hug || 0;
    for (const [s, t, g] of [['l', B.l, 1], ['r', B.r, -1]]) {
      // Palms: down and in when set, square to the ball when reaching, either side of it when it is caught.
      const d = norm(sub(t, r.pos(`upperarm_${s}`))), palm = norm(mix3(mix3([g * -.45, -.65, .5], [0, 0, 1], go), [-g, 0, -.25], hug)), m = this.arms[s];
      // An elbow points away from the thumb, so the palm decides where it goes. That keeps the forearm untwisted.
      const pole = norm(mix3([g * .6, -.72, -.36], add(add(scale(cross(d, [0, 0, 1]), g), qrot(T, [g, 0, 0]), 1.2), [0, 0, .2]), go * (1 - hug))); let bend = d, a;
      for (let k = 0; k < 2; k++) { a = r.around(s, sub(t, scale(bend, .085)), pole); const f = norm(sub(r.pos(`hand_${s}`), r.pos(`lowerarm_${s}`))); bend = norm(mix3(mix3([g * .10, .85, .45], d, .25 + .65 * reach), f, .62)); }
      // Arms have weight: ease into a new way round instead of jumping to it.
      m.shift = mix3(m.shift || a.shift, a.shift, 1 - Math.exp(-dt * (m.shift && len(a.shift) > len(m.shift) ? 45 : 13))); const wrist = add(sub(t, scale(bend, .085)), m.shift), axis = norm(sub(wrist, r.pos(`upperarm_${s}`))), flat = v => sub(v, scale(axis, dot(v, axis)));
      let want = norm(flat(a.way)); if (m.elbow && len(flat(m.elbow)) > .05) { const was = norm(flat(m.elbow)), turn = Math.atan2(dot(cross(was, want), axis), dot(was, want)), most = 9.5 * dt; want = qrot(qaxis(...axis, clamp(turn * (1 - Math.exp(-dt * 18)), -most, most)), was); }
      m.elbow = want; r.arm(s, wrist, want);
      this.aimHand(s, bend, palm); const {F, f0} = r.hinge(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, [0, 0, -1]), now = within(qmul(qinv(F), r.world(`hand_${s}`)), f0, LIMIT.hand).q; m.hand = m.hand ? qnlerp(m.hand, now, Math.min(1 - Math.exp(-dt * 16), 13 * dt / (2 * Math.acos(Math.min(1, Math.abs(m.hand.reduce((v, x, i) => v + x * now[i], 0)))) || 1e-6))) : now; r.setWorld(`hand_${s}`, qmul(F, m.hand)); r.fingers(s, curl, spread, curl * .5);
    }
  }
}
