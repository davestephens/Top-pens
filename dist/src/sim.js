// The rules of the world: ball flight, woodwork, net, the goalkeeper's body and how hard each opponent is.
// Pure and deterministic (no rendering, no wall clock), so replays are exact and tests run headless.
// Metres and seconds. The goal line is z = 0, the pitch is z > 0, x points right as the taker sees it.
import {add, sub, scale, dot, cross, len, norm, mix3} from './rig.js';

export const GOAL = {w: 7.32, h: 2.44, post: .06, depth: 2.0, topDepth: .9}, SPOT = 11, R = .11, STEP = 1 / 240;
const HALF = GOAL.w / 2, G = 9.81, DRAG = .0105, MAGNUS = .0052;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- ball ---------- */
export const newBall = () => ({p: [0, R, SPOT], v: [0, 0, 0], w: [0, 0, 0], t: 0, live: false, held: null, events: []});

function air(b, dt) {
  const s = len(b.v), m = cross(b.w, b.v);
  const a = [-DRAG * s * b.v[0] + MAGNUS * m[0], -DRAG * s * b.v[1] + MAGNUS * m[1] - G, -DRAG * s * b.v[2] + MAGNUS * m[2]];
  b.v = add(b.v, a, dt); b.p = add(b.p, b.v, dt); b.t += dt;
}

// Find the launch velocity that sends the ball through (x, y) on the goal line, given pace and spin.
export function solveShot({x, y, speed, spin = 0, dip = 0}) {
  const w = [dip, spin, 0]; let ax = x, ay = y + .5 * G * (SPOT / speed) ** 2, travel = 0, v;
  for (let i = 0; i < 9; i++) {
    v = scale(norm([ax, ay - R, -SPOT]), speed);
    const b = {p: [0, R, SPOT], v: [...v], w, t: 0}; let last = b.p;
    while (b.p[2] > 0 && b.t < 3) { last = b.p; air(b, STEP); }
    const u = last[2] / (last[2] - b.p[2] || 1), hx = lerp(last[0], b.p[0], u), hy = lerp(last[1], b.p[1], u);
    travel = b.t; ax += x - hx; ay += y - hy; if (Math.hypot(x - hx, y - hy) < .003) break;
  }
  return {v, w, travel, x, y, speed};
}
// Points along the way to goal, for drawing the shot before it is hit.
export function flightPath(s, n = 24) { const b = {p: [0, R, SPOT], v: [...s.v], w: s.w, t: 0}, out = [[...b.p]], gap = s.travel / n; while (b.p[2] > 0 && b.t < 3) { air(b, STEP); if (b.t >= gap * out.length) out.push([...b.p]); } out.push([s.x, s.y, 0]); return out; }
export function launch(b, s) { Object.assign(b, {p: [0, R, SPOT], v: [...s.v], w: [...s.w], t: 0, live: true, held: null, events: []}); }

function closest(a, b, p) { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1); return add(a, d, t); }
// Bounce the ball off a capsule. Returns the closing speed, or 0 without contact.
function hit(b, a, c, r, bounce, grip, vel = [0, 0, 0]) {
  const q = closest(a, c, b.p), n = sub(b.p, q), d = len(n); if (d >= r + R || d < 1e-6) return 0;
  const u = scale(n, 1 / d), rel = sub(b.v, vel), vn = dot(rel, u); b.p = add(q, u, r + R + .001); if (vn >= 0) return 0;
  const tangent = sub(rel, scale(u, vn)); b.v = add(vel, add(scale(tangent, 1 - grip), u, -vn * bounce)); b.w = scale(b.w, .4); return -vn;
}

const POSTS = [[[-HALF - GOAL.post, 0, 0], [-HALF - GOAL.post, GOAL.h + GOAL.post, 0]], [[HALF + GOAL.post, 0, 0], [HALF + GOAL.post, GOAL.h + GOAL.post, 0]], [[-HALF - GOAL.post, GOAL.h + GOAL.post, 0], [HALF + GOAL.post, GOAL.h + GOAL.post, 0]]];
export const netDepth = y => lerp(GOAL.depth, GOAL.topDepth, clamp(y / GOAL.h, 0, 1));

export function stepBall(b, dt, keeper) {
  if (b.held) { b.p = b.held(); return; }
  const before = b.p; air(b, dt);
  const say = (type, more) => b.events.push({type, t: b.t, p: [...b.p], ...more});
  if (b.p[1] < R) {
    const vy = b.v[1]; b.p[1] = R;
    if (vy < -.5) { b.v[1] = -vy * .58; b.v[0] *= .90; b.v[2] *= .90; if (vy < -1.5) say('bounce', {speed: -vy}); } else { b.v[1] = 0; const f = Math.exp(-.55 * dt); b.v[0] *= f; b.v[2] *= f; }
    b.w = scale(b.w, vy < -.5 ? .7 : 1);
  }
  if (Math.abs(b.p[2]) < .5) for (const [i, [p, q]] of POSTS.entries()) { const s = hit(b, p, q, GOAL.post, .72, .12); if (s > .6) say('post', {speed: s, bar: i === 2}); }
  if (keeper && b.p[2] < 2.6 && b.p[2] > -1.2) touchKeeper(b, keeper, say);
  // Crossing the line: the whole ball must be over.
  if (!b.scored && !b.wide && before[2] > -R && b.p[2] <= -R) { if (Math.abs(b.p[0]) < HALF && b.p[1] < GOAL.h) { b.scored = true; say('goal', {speed: len(b.v)}); } else { b.wide = true; say('wide'); } }
  if (b.scored) {
    // The net gives, then swallows the pace.
    const back = -netDepth(b.p[1]) + R; let give = 0;
    if (b.p[2] < back) { give = back - b.p[2]; b.v[2] += give * 420 * dt; b.v[2] *= Math.exp(-13 * dt); }
    for (const s of [-1, 1]) { const o = b.p[0] * s - (HALF - R); if (o > 0) { give = Math.max(give, o); b.v[0] -= s * o * 420 * dt; b.v[0] *= Math.exp(-13 * dt); } }
    const roof = b.p[1] - (GOAL.h - R); if (roof > 0) { give = Math.max(give, roof); b.v[1] -= roof * 420 * dt; b.v[1] *= Math.exp(-13 * dt); }
    if (give > .005) { if (!b.netted) { b.netted = true; say('net', {speed: len(b.v)}); } const f = Math.exp(-5.5 * dt); b.v[0] *= f; b.v[1] *= f; b.v[2] *= f; }
  } else if (b.wide && b.p[2] < -.2 && b.p[2] > -netDepth(b.p[1]) - R && Math.abs(b.p[0]) < HALF + R && b.p[1] < GOAL.h + R) {
    // Outside of the netting.
    const over = b.p[1] > GOAL.h - .1; if (!b.netted) { b.netted = true; say('sidenet'); }
    if (over) { b.p[1] = GOAL.h + R; b.v[1] = Math.abs(b.v[1]) * .15; } else { b.p[0] = Math.sign(b.p[0]) * (HALF + R); b.v[0] = Math.sign(b.p[0]) * Math.abs(b.v[0]) * .12; b.v[2] *= .4; }
  }
}

/* ---------- goalkeeper body ---------- */
// A keeper already in the air can still move his gloves towards the ball, but only so far.
export function adjust(k, shot, reach, dt) {
  const d = k.dive; if (!d || k.touched) return; const dx = shot.x - d.ax, dy = shot.y - d.ay, l = Math.hypot(dx, dy * .8) || 1;
  if (d.kind === 'dive' && Math.sign(shot.x - d.x0) !== d.dir) return;
  const m = Math.min(l, reach) / l, tx = d.ax + dx * m, ty = d.ay + dy * m, s = 1 - Math.exp(-dt * 16);
  d.x += (clamp(tx, -HALF - .1, HALF + .1) - d.x) * s; d.y += (clamp(ty, .1, 2.62) - d.y) * s; if (d.kind === 'dive') d.far = Math.max(.62, Math.abs(d.x - d.x0));
}
export const KEEPER_Z = .32;
export const newKeeper = (o = {}) => ({x: 0, z: KEEPER_Z, vx: 0, size: 1, spring: 1, shift: 0, crouch: .35, dive: null, touched: false, held: false, ...o});

// How long it takes him to get his gloves to a point: a push off, then flight.
export function diveTime(k, x, y) {
  const far = Math.abs(x - k.x), lateral = Math.max(0, far - .5), lift = Math.max(0, y - 1.55);
  return far < .62 ? .20 + .09 * Math.max(Math.abs(y - 1.1), far) / k.spring : Math.max(.32, .215 + (lateral * .116 + lift * .07 + Math.max(0, .5 - y) * .05) / k.spring);
}
// Commit to a save. target is where the gloves should be on the goal plane.
export function commit(k, t, target) {
  if (k.dive) return false;
  const x = clamp(target[0], -HALF - .1, HALF + .1), y = clamp(target[1], .1, 2.62), d = x - k.x, far = Math.abs(d);
  const kind = far < .62 ? (y > 1.75 ? 'jump' : y < .55 ? 'drop' : 'block') : 'dive';
  const time = diveTime(k, x, y);
  k.dive = {t, x, y, kind, dir: Math.sign(d) || 1, far, time, x0: k.x, ax: x, ay: y}; return true;
}

// Time a dive so the gloves arrive with the ball: stretch the flight a little, then hold the push-off back.
function meet(k, left) { const d = k.dive, spare = left - d.time; if (spare <= 0) return; const more = Math.min(spare, d.time * .3); d.time += more; d.t += spare - more; }

// Where the whole body is at time t. The renderer poses the skeleton to these same points,
// so what you see touching the ball is what touched the ball.
export function keeperBody(k, t) {
  const s = k.size, d = k.dive, sway = k.shift, c = k.crouch;
  const ready = {
    pelvis: [k.x + sway * .10, (.94 - .16 * c) * s, k.z - .02], up: norm([sway * .10, 1, .30 * c + .05]),
    l: [k.x + .46 * s + sway * .16, (.98 + .06 * Math.sin(t * 5.1)) * s, k.z + .34], r: [k.x - .46 * s + sway * .16, (.98 + .06 * Math.sin(t * 5.1 + .5)) * s, k.z + .34],
    fl: [k.x + .27 * s, .09, k.z], fr: [k.x - .27 * s, .09, k.z], phase: 0, e: 0, tau: -1
  };
  if (!d) return ready;
  const tau = t - d.t; if (tau <= 0) return ready;
  const {dir, far, time: T, kind} = d, push = .13, tl = T + (kind === 'dive' ? .16 + .20 * clamp(d.y, 0, 2.4) : .2);
  // e: how much of the reach has happened. Loads up over the push, then travels at near constant speed.
  const e = tau < push ? .10 * smooth(tau / push) : Math.min(1, .10 + .90 * (1 - Math.pow(1 - clamp((tau - push) / (T - push), 0, 1), 1.35)));
  const goalZ = k.z + .16, H = [d.x, d.y, goalZ];
  const hand = (side, lead) => { // side: +1 for the keeper's left (world +x)
    const from = side > 0 ? ready.l : ready.r, gap = kind === 'dive' ? .115 : .13;
    let to = kind === 'dive' ? [H[0] - (lead ? 0 : dir * .05), H[1] + (lead ? -.02 : .16) * (d.y > .5 ? 1 : .9), H[2] + (lead ? 0 : .02)] : [H[0] + side * gap, H[1], H[2] + .10];
    const w = lead ? e : smooth(e * 1.02) * .94 + .06 * e; const p = mix3(from, to, w); p[1] += Math.sin(Math.PI * clamp(w, 0, 1)) * .10 * (d.y > .7 ? 1 : .2); return p;
  };
  let l = hand(1, dir > 0), r = hand(-1, dir < 0), pelvis, up, fl = [...ready.fl], fr = [...ready.fr];
  const fall = clamp((tau - T) / (tl - T), 0, 1), after = Math.max(0, tau - tl);
  if (kind === 'dive') {
    const reach = 1.17 * s, low = clamp(1 - d.y / 1.1, 0, 1), top = clamp((d.y - 1.2) / 1.2, 0, 1);
    // Body line points from hips to gloves; long dives are flatter.
    const flat = clamp((far - .5) / 1.6, 0, 1), rise = lerp(lerp(.50, .10, low), .98, top) * lerp(1.25, 1, flat);
    const line = norm([dir * lerp(.62, 1, flat), rise, .06]);
    const end = sub(H, scale(line, reach)); end[1] = clamp(end[1], .22 * s, 1.55); end[2] = k.z + .02;
    pelvis = mix3(ready.pelvis, end, e); pelvis[1] += Math.sin(Math.PI * e) * lerp(.16, .02, low) - (tau < push ? .10 * Math.sin(Math.PI * tau / push) : 0);
    up = norm(mix3(ready.up, line, smooth(e * 1.05)));
    // Take-off foot (far side trails, near side drives), then both legs stream behind the hips.
    const off = clamp((tau - push * .9) / .16, 0, 1), lead = dir > 0 ? fl : fr, trail = dir > 0 ? fr : fl;
    const plant = [k.x + dir * (.30 + .30 * smooth(tau / push)), .09, k.z + .05], back = scale(up, -1);
    const leadAir = add(add(pelvis, back, .70 * s), [dir * -.06, .10, .16]), trailAir = add(add(pelvis, back, .84 * s), [0, .26 * (1 - fall), -.10]);
    const L = mix3(mix3(lead, plant, smooth(tau / push)), leadAir, smooth(off)), Tr = mix3(trail, trailAir, smooth(clamp((tau - push * .6) / .22, 0, 1)));
    if (dir > 0) { fl = L; fr = Tr; } else { fr = L; fl = Tr; }
    if (fall > 0) {
      // Land on the side and slide a touch.
      const f = fall * fall, slide = dir * .30 * (1 - Math.exp(-after * 5)) + dir * .22 * fall, drop = (p, y) => { p[0] += slide; p[1] = lerp(p[1], Math.min(p[1], y), f); return p; };
      drop(pelvis, .19); drop(l, dir > 0 ? .10 : .22); drop(r, dir < 0 ? .10 : .22); drop(fl, .12); drop(fr, .16); up = norm(mix3(up, [dir, .10, .05], f));
    }
  } else {
    const jump = kind === 'jump' ? Math.max(0, Math.sin(Math.PI * clamp((tau - .08) / (T * 1.9), 0, 1))) * clamp(d.y - 1.75, 0, .7) * .75 : 0, sink = kind === 'drop' ? e * .46 : 0, ease = Math.max(0, 1 - Math.max(0, tau - T - .45) * 1.8);
    pelvis = [lerp(ready.pelvis[0], d.x * .75 + k.x * .25, e), ready.pelvis[1] + jump - sink + (kind === 'jump' ? .1 * e : 0), ready.pelvis[2]];
    up = norm(mix3(ready.up, kind === 'drop' ? [0, 1, .85] : [0, 1, .1], e)); fl[1] += jump; fr[1] += jump;
    if (kind === 'drop') { fl[0] += .06; fr[0] -= .06; }
    if (ease < 1 && !k.held) { l = mix3(ready.l, l, ease); r = mix3(ready.r, r, ease); }
  }
  return {pelvis, up, l, r, fl, fr, e, tau, fall, after, dive: d};
}

function touchKeeper(b, k, say) {
  const now = k.now, B = keeperBody(k, now), P = keeperBody(k, now - STEP), s = k.size, vel = (a, c) => scale(sub(a, c), 1 / STEP * .55);
  const chest = add(B.pelvis, B.up, .46 * s), head = add(B.pelvis, B.up, .74 * s);
  const parts = [['glove', B.l, B.l, .125, vel(B.l, P.l)], ['glove', B.r, B.r, .125, vel(B.r, P.r)], ['arm', chest, B.l, .055], ['arm', chest, B.r, .055], ['body', B.pelvis, chest, .165 * s], ['head', head, head, .115 * s], ['leg', B.pelvis, B.fl, .075 * s], ['leg', B.pelvis, B.fr, .075 * s]];
  for (const [part, a, c, r, v] of parts) {
    const q = closest(a, c, b.p); if (len(sub(b.p, q)) >= r + R) continue;
    const pace = len(b.v), both = Math.max(len(sub(b.p, B.l)), len(sub(b.p, B.r))) < .40;
    if (part === 'glove' && both && pace < 23 * (k.hands ?? 1) && !b.scored) {
      k.held = true; k.touched = true; say('catch', {speed: pace}); b.v = [0, 0, 0]; b.w = [0, 0, 0];
      b.held = () => { const N = keeperBody(k, k.now); return add(mix3(N.l, N.r, .5), [0, 0, .07]); }; return;
    }
    const hard = hit(b, a, c, r, part === 'glove' ? .30 : .42, part === 'glove' ? .42 : .25, v);
    if (hard > .3) {
      // A strong glove turns the ball away from goal; a fingertip only takes some pace off it.
      if (part === 'glove') { const square = clamp(hard / pace, 0, 1); if (b.v[2] < 0 && square > .55) b.v[2] = Math.abs(b.v[2]) * .5 + 1.2; b.v[0] += (B.dive?.dir ?? 0) * 1.6 * square; b.v[1] += .8 * square; }
      if (!k.touched || part !== k.last) say('touch', {part, speed: hard}); k.touched = true; k.last = part;
    }
    return;
  }
}

/* ---------- the shot ---------- */
// aim: {x, y} on the goal plane, power 0..1, curve -1..1. No luck involved: the same swipe is always the same shot.
export function makeShot({x, y, power, curve = 0}) {
  const p = clamp(power, 0, 1), speed = lerp(15.5, 32, p), s = solveShot({x, y: Math.max(.12, y), speed, spin: clamp(curve, -1, 1) * lerp(74, 54, p), dip: -14 * p * p});
  return {...s, power: p, curve, kmh: Math.round(speed * 3.6)};
}

/* ---------- how good the opposition is ---------- */
// n runs from 0 (first match) to 1 (the final) and a little beyond.
// Their keeper: react is roughly how long he needs to see the shot, roam how far he strays from the middle, hold and pace how he moves along his line.
// Their takers: window is how many real seconds you get to tap the circle, ring how close the tap must be, in metres, hide how long the circle takes to show.
export function opposition(n) {
  const k = clamp(n, 0, 1.4);
  return {n: k, react: Math.max(.07, lerp(.25, .135, k)), spring: lerp(.95, 1.10, k), size: lerp(.98, 1.04, k), roam: Math.max(.45, lerp(1.35, .68, k)), hold: Math.max(.35, lerp(1.3, .55, k)), pace: lerp(1.5, 2.6, k),
    window: Math.max(.5, lerp(1.1, .64, k)), hide: .12 * k, ring: Math.max(.45, lerp(.85, .55, k)), speed: lerp(19, 24, k), bend: .55 * k, wide: lerp(.35, 1, k)};
}
// He shuffles along his line, stops, and shuffles back. The gap he leaves is where to shoot.
export function patrol(k, foe, dt, rand) {
  const w = k.walk ??= {wait: foe.hold, side: -Math.sign(k.x) || 1, to: -(Math.sign(k.x) || 1) * foe.roam};
  if (w.wait > 0) { w.wait -= dt; k.vx += (0 - k.vx) * (1 - Math.exp(-dt * 14)); }
  else { const d = w.to - k.x, want = Math.sign(d) * Math.min(foe.pace, Math.abs(d) * 6 + .15); k.vx += (want - k.vx) * (1 - Math.exp(-dt * 10)); if (Math.abs(d) < .05) { w.wait = foe.hold * (.7 + .6 * rand()); w.side = -w.side; w.to = w.side * foe.roam * (.7 + .3 * rand()); } }
  k.x += k.vx * dt; k.shift = clamp(k.vx / 2.6, -1, 1);
}
// Where their taker puts it.
export function planTaker(foe, rand) {
  const side = rand() < .5 ? -1 : 1, x = side * lerp(.9 + rand() * 1.5, 1.7 + rand() * 1.55, foe.wide), y = rand() < .5 ? .25 + rand() * .5 : 1.1 + rand() * .95;
  return {x, y, speed: foe.speed * (.94 + .12 * rand()), curve: rand() < foe.bend ? (rand() < .5 ? -1 : 1) * (.5 + .5 * rand()) : 0};
}

/* ---------- one penalty, start to finish ---------- */
export class Penalty {
  // mode 'shoot': the player takes it against their keeper. mode 'save': the player is the keeper.
  // It waits, with the keeper on the move, until strike() or start(); runup is the time from there to contact.
  constructor({mode = 'shoot', runup = .7, keeper, foe, rand}) { Object.assign(this, {mode, runup, keeper, foe, rand}); this.t = 0; this.ball = newBall(); this.waiting = true; this.shot = null; this.live = false; this.result = null; this.events = []; this.done = false; this.gap = 9; this.dared = null; this.alert = (rand() - .5) * .12; }
  get toContact() { return this.runup - this.t; }
  // The player lets go of a swipe.
  strike(aim) { if (this.mode !== 'shoot' || !this.waiting) return false; this.shot = makeShot(aim); this.waiting = false; return true; }
  // Their taker sets off.
  start() {
    if (this.mode !== 'save' || !this.waiting) return false; const T = planTaker(this.foe, this.rand); this.shot = {...solveShot({x: T.x, y: T.y, speed: T.speed, spin: T.curve * 66}), power: .5, curve: T.curve, kmh: Math.round(T.speed * 3.6)}; this.waiting = false;
    // The last moment at which a dive still gets there.
    this.deadline = Math.max(.10, this.shot.travel - .02 - diveTime(this.keeper, T.x, T.y)); return true;
  }
  // The player taps the goal. Close enough to the ball and in time, the save is on.
  save(x, y) {
    const k = this.keeper; if (this.mode !== 'save' || !this.live || k.dive || this.result) return null; const s = this.shot, close = Math.hypot(x - s.x, y - s.y) <= this.foe.ring, late = this.ball.t > this.deadline; this.dared = {close, late, spare: this.deadline - this.ball.t};
    const left = s.travel - this.ball.t - .02; commit(k, this.t, close ? [s.x, s.y] : [x, y]); if (close && !late) { k.dive.time = Math.min(k.dive.time, Math.max(.16, left)); meet(k, left); } return this.dared;
  }
  // Bend fools him for a moment. A ball hit straight at him needs hardly any reading.
  #sees() { const s = this.shot; return (this.foe.react + this.alert + .06 * Math.abs(s.curve)) * lerp(.3, 1, smooth((Math.abs(s.x - this.keeper.x) - .5) / 1.1)); }
  // How far his gloves were from the ball as it went past him.
  #near() { const B = keeperBody(this.keeper, this.t), b = this.ball.p; if (Math.abs(b[2] - this.keeper.z) < .5) this.gap = Math.min(this.gap, len(sub(b, B.l)) - R - .12, len(sub(b, B.r)) - R - .12); }
  step(dt = STEP) {
    if (this.done) return; const k = this.keeper; if (this.waiting) { if (this.mode === 'shoot') patrol(k, this.foe, dt, this.rand); k.now = this.t; return; }
    this.t += dt; k.now = this.t; const tc = this.toContact;
    if (this.mode === 'shoot' && !k.dive) { // he stops, sets himself, sees it and goes
      k.vx *= Math.exp(-dt * 9); k.x += k.vx * dt; k.shift *= Math.exp(-dt * 9); k.crouch += (.5 - k.crouch) * (1 - Math.exp(-dt * 8));
      if (-tc >= this.#sees()) { const s = this.shot; if (Math.abs(s.x) < HALF + .5 && s.y < GOAL.h + .6 && commit(k, this.t, [s.x, s.y])) meet(k, s.travel - this.ball.t - .02); }
    }
    if (!this.live) { if (tc <= 0) { this.live = true; launch(this.ball, this.shot); this.events.push({type: 'kick', t: this.t, shot: this.shot}); } return; }
    const n = this.ball.events.length; stepBall(this.ball, dt, k); for (const e of this.ball.events.slice(n)) this.events.push({...e, t: this.t});
    const b = this.ball, live = b.t; this.#near(); if (this.dared?.close && !this.dared.late) adjust(k, {x: b.p[0] + b.v[0] / (Math.abs(b.v[2]) || 1) * (b.p[2] - k.z), y: b.p[1] + b.v[1] / (Math.abs(b.v[2]) || 1) * (b.p[2] - k.z)}, b.p[2] < 3 && b.v[2] < 0 ? .2 : 0, dt);
    if (this.result) { if (this.t - this.resultAt > 8) this.done = true; return; }
    const say = r => { this.result = r; this.resultAt = this.t; }, touched = k.touched, post = b.events.some(e => e.type === 'post');
    if (b.scored) say('goal'); else if (b.held) say('save'); else if (b.wide) say(touched ? 'save' : post ? 'post' : 'miss');
    else if (b.p[2] > 1.2 && b.v[2] > .3 && live > .2) say(touched ? 'save' : 'post'); else if (live > .5 && len(b.v) < .5 || live > 3.2) say(touched ? 'save' : 'miss');
  }
  // Would the same aim have beaten him with more pace? Used to tell the player what to change.
  get wasSoft() { const s = this.shot, k = this.keeper; return s.power < .6 && Math.abs(s.x - (k.dive?.x0 ?? k.x)) > .75 && makeShot({x: s.x, y: s.y, power: .8, curve: s.curve}).travel < this.foe.react + this.alert + .06 * Math.abs(s.curve) + diveTime({...k, x: k.dive?.x0 ?? k.x}, s.x, s.y) - .03; }
}

/* ---------- match rules ---------- */
export function shootoutState(you, them, first = 5) {
  const a = you.filter(Boolean).length, b = them.filter(Boolean).length, n = you.length, m = them.length;
  if (n <= first && m <= first) { if (a > b + (first - m)) return 'win'; if (b > a + (first - n)) return 'lose'; }
  if (n >= first && n === m && a !== b) return a > b ? 'win' : 'lose'; return null;
}
// How much is riding on this kick, 0..1.
export function stakes(you, them, mine) {
  const y = mine ? shootoutState([...you, true], them) : shootoutState(you, [...them, false]), n = mine ? shootoutState([...you, false], them) : shootoutState(you, [...them, true]);
  if (y === 'win') return {level: 1, text: mine ? 'SCORE TO WIN' : 'SAVE TO WIN'}; if (n === 'lose') return {level: 1, text: mine ? 'SCORE OR YOU’RE OUT' : 'SAVE OR YOU’RE OUT'};
  if (you.length >= 5) return {level: .8, text: 'NEXT MISS LOSES'}; return {level: clamp((you.length - 1) * .14, 0, .5), text: ''};
}
