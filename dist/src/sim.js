// The rules of the world: ball flight, woodwork, net, goalkeeper body and the two AIs.
// Pure and deterministic (no rendering, no wall clock), so replays are exact and tests run headless.
// Metres and seconds. The goal line is z = 0, the pitch is z > 0, x points right as the taker sees it.
import {add, sub, scale, dot, cross, len, norm, mix3} from './rig.js';

export const GOAL = {w: 7.32, h: 2.44, post: .06, depth: 2.0, topDepth: .9}, SPOT = 11, R = .11, STEP = 1 / 240;
const HALF = GOAL.w / 2, G = 9.81, DRAG = .0105, MAGNUS = .0052;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const gauss = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

/* ---------- ball ---------- */
export const newBall = () => ({p: [0, R, SPOT], v: [0, 0, 0], w: [0, 0, 0], knuckle: 0, phase: 0, t: 0, live: false, held: null, events: []});

function air(b, dt) {
  const s = len(b.v), m = cross(b.w, b.v);
  let a = [-DRAG * s * b.v[0] + MAGNUS * m[0], -DRAG * s * b.v[1] + MAGNUS * m[1] - G, -DRAG * s * b.v[2] + MAGNUS * m[2]];
  if (b.knuckle) { const k = b.knuckle * smooth(b.t / .15); a[0] += k * Math.sin(b.t * 13 + b.phase); a[1] += k * .55 * Math.cos(b.t * 11 + b.phase * 1.7); }
  b.v = add(b.v, a, dt); b.p = add(b.p, b.v, dt); b.t += dt;
}

// Find the launch velocity that sends the ball through (x, y) on the goal line, given pace and spin.
export function solveShot({x, y, speed, spin = 0, dip = 0, knuckle = 0, phase = 0}) {
  const w = [dip, spin, 0]; let ax = x, ay = y + .5 * G * (SPOT / speed) ** 2, travel = 0, v;
  for (let i = 0; i < 9; i++) {
    v = scale(norm([ax, ay - R, -SPOT]), speed);
    const b = {p: [0, R, SPOT], v: [...v], w, knuckle, phase, t: 0}; let last = b.p;
    while (b.p[2] > 0 && b.t < 3) { last = b.p; air(b, STEP); }
    const u = last[2] / (last[2] - b.p[2] || 1), hx = lerp(last[0], b.p[0], u), hy = lerp(last[1], b.p[1], u);
    travel = b.t; ax += x - hx; ay += y - hy; if (Math.hypot(x - hx, y - hy) < .003) break;
  }
  return {v, w, knuckle, phase, travel, x, y, speed};
}
export function launch(b, s) { Object.assign(b, {p: [0, R, SPOT], v: [...s.v], w: [...s.w], knuckle: s.knuckle, phase: s.phase, t: 0, live: true, held: null, events: []}); }

function closest(a, b, p) { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1); return add(a, d, t); }
// Bounce the ball off a capsule. Returns the closing speed, or 0 without contact.
function hit(b, a, c, r, bounce, grip, vel = [0, 0, 0]) {
  const q = closest(a, c, b.p), n = sub(b.p, q), d = len(n); if (d >= r + R || d < 1e-6) return 0;
  const u = scale(n, 1 / d), rel = sub(b.v, vel), vn = dot(rel, u); b.p = add(q, u, r + R + .001); if (vn >= 0) return 0;
  const tangent = sub(rel, scale(u, vn)); b.v = add(vel, add(scale(tangent, 1 - grip), u, -vn * bounce)); b.w = scale(b.w, .4); b.knuckle = 0; return -vn;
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
    b.w = scale(b.w, vy < -.5 ? .7 : 1); b.knuckle = 0;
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

// Commit to a save. target is where the gloves should be on the goal plane.
export function commit(k, t, target) {
  if (k.dive) return false;
  const x = clamp(target[0], -HALF - .1, HALF + .1), y = clamp(target[1], .1, 2.62), d = x - k.x, far = Math.abs(d);
  const kind = far < .62 ? (y > 1.75 ? 'jump' : y < .55 ? 'drop' : 'block') : 'dive';
  const lateral = Math.max(0, far - .5), lift = Math.max(0, y - 1.55);
  const time = kind === 'dive' ? .215 + (lateral * .116 + lift * .07 + Math.max(0, .5 - y) * .05) / k.spring : .20 + .09 * Math.max(Math.abs(y - 1.1), far) / k.spring;
  k.dive = {t, x, y, kind, dir: Math.sign(d) || 1, far, time, x0: k.x, ax: x, ay: y}; return true;
}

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

/* ---------- turning a flick into a shot ---------- */
export const PERFECT = .13; // seconds before contact
// flick: {x, y} landing point on the goal plane, power 0..1, curve -1..1, lead = seconds before contact it was released.
export function makeShot(flick, {pressure = 0, rand = Math.random, steady = 1, pace = 1} = {}) {
  const p = clamp(flick.power, 0, 1), late = flick.lead <= PERFECT, perfect = late && !flick.rushed;
  const over = Math.max(0, p - .86) / .14, chip = p < .20 && flick.y > .8;
  let sigma = (.045 + .05 * p + .30 * over * over + .10 * pressure) / steady; if (perfect) sigma *= .45;
  const x = flick.x + gauss(rand) * sigma, y = Math.max(.11, flick.y + gauss(rand) * sigma * .7 + (over > 0 ? over * over * (perfect ? .10 : .34) * (.5 + rand()) : 0));
  const straight = Math.abs(flick.curve) < .10, knuckle = perfect && straight && p > .72 ? 9 : 0;
  const speed = (chip ? lerp(12.4, 13.6, p / .2) : lerp(14.5, 33.5, Math.pow(p, .9))) * (perfect ? 1.05 : 1) * pace;
  const spin = clamp(flick.curve, -1, 1) * lerp(70, 52, p);
  const s = solveShot({x, y, speed, spin, dip: chip ? 0 : p > .5 ? -14 * p : 0, knuckle, phase: rand() * 6.28});
  const name = chip ? 'PANENKA' : knuckle ? 'KNUCKLEBALL' : Math.abs(flick.curve) > .45 ? 'CURLER' : p > .86 ? 'ROCKET' : p < .42 ? 'PLACED' : 'DRIVEN';
  return {...s, aimX: flick.x, aimY: flick.y, power: p, curve: flick.curve, lead: flick.lead, perfect, chip, name, kmh: Math.round(speed * 3.6)};
}
// The taker never got a flick away: a nervous, scuffed effort.
export const scuff = rand => ({...solveShot({x: (rand() - .5) * 1.6, y: .15, speed: 13}), aimX: 0, aimY: .2, power: .1, curve: 0, lead: 0, perfect: false, name: 'SCUFFED', kmh: 47, scuffed: true});

/* ---------- the goalkeepers ---------- */
// early: when he commits relative to contact (negative is before). read: how well he sees a shot you give away.
// feint: how often the first lean lies. wait: chance he stands up and reacts. spring and size are physical.
export const KEEPERS = {
  rookie:   {name: 'Tomas Vell',      title: 'The Rookie',    note: 'Goes early and guesses. Watch him and go the other way.', body: 'k1', early: -0.26, read: 0.35, adapt: 0.3, tell: 1, feint: .05, wait: .05, spring: .92, size: .97, hands: .9},
  gambler:  {name: 'Remy Castellane', title: 'The Gambler',   note: 'Picks a side and flies. He leaves the middle wide open.', body: 'k1', early: -0.24, read: 0.4, adapt: 0.42, tell: 0.8, feint: .20, wait: 0, spring: 1.08, size: 1, hands: 1},
  statue:   {name: 'Bjarne Holt',     title: 'The Statue',    note: 'Never guesses. Find a corner with pace.', body: 'k1', early: 0.1, read: 0.45, adapt: 0.35, tell: 1, feint: .05, wait: .85, spring: 1.02, size: 1.03, hands: 1.15},
  showman:  {name: 'Dario Fontes',    title: 'The Showman',   note: 'His first move is usually a lie.', body: 'k2', early: -0.16, read: 0.55, adapt: 0.48, tell: 1, feint: .62, wait: .10, spring: 1.05, size: 1, hands: 1},
  giant:    {name: 'Idris Kone',      title: 'The Giant',     note: 'Covers the top corners. Slower getting down low.', body: 'k2', early: -0.13, read: 0.6, adapt: 0.55, tell: 0.6, feint: .15, wait: .25, spring: 1.02, size: 1.07, hands: 1.1, slowLow: .10},
  analyst:  {name: 'Marek Lindqvist', title: 'The Analyst',   note: 'Has studied where you like to go. Mix it up.', body: 'k1', early: -0.15, read: 0.68, adapt: 0.55, tell: 0.42, feint: .25, wait: .10, spring: 1.08, size: 1.02, hands: 1.05, memory: .62},
  legend:   {name: 'Sekou Diarra',    title: 'The Legend',    note: 'Reads early flicks, sells feints, remembers everything. Hide your shot until the last step.', body: 'k2', early: -0.13, read: 0.88, adapt: 0.66, tell: 0.3, feint: .38, wait: .15, spring: 1.15, size: 1.04, hands: 1.15, memory: .35}
};

export function habits(history) {
  const h = history.slice(-6); if (h.length < 2) return null; let w = 0, l = 0, c = 0, r = 0;
  h.forEach((s, i) => { const k = 1 + i * .5; w += k; if (s.x < -.9) l += k; else if (s.x > .9) r += k; else c += k; }); return {l: l / w, c: c / w, r: r / w};
}

// Decide the whole performance before the run-up: tells, feints and timing. Reads are resolved later, against the real flick.
export function planKeeper(type, {level = 0, history = [], rand}) {
  const T = KEEPERS[type], h = habits(history), n = clamp(level, 0, 1); let guess = rand() < .5 ? -1 : 1;
  if (h && T.memory && rand() < T.memory) guess = h.c > .5 ? 0 : h.l > h.r ? -1 : 1; else if (rand() < .07) guess = 0;
  const feint = rand() < T.feint, wait = rand() < T.wait;
  return {T, guess, feint, wait, at: wait ? .13 - .04 * n : T.early + (rand() - .5) * .07 + (T.early < -.12 ? .06 * n : 0), high: rand() < .42, read: clamp(T.read + .22 * n, 0, .95), noise: .42 - .20 * n, spring: T.spring * (.96 + .08 * n), adapt: T.adapt * (.8 + .5 * n), roll: [rand(), gauss(rand), gauss(rand), rand()]};
}
// Visible body lean during the run-up, -1..1. tc is time until contact (positive = before).
export function keeperShift(plan, tc) {
  const show = smooth((.62 - tc) / .22), side = plan.wait ? 0 : plan.guess, first = plan.feint ? -side || (plan.roll[3] < .5 ? 1 : -1) : side;
  const swap = plan.feint ? smooth((.26 - tc) / .12) : 0; return Math.sin(tc * 4.4) * .22 * (1 - show) + show * lerp(first, side, swap) * .85 * plan.T.tell;
}
// What he does when his moment comes. flick is null while the player is still hiding the shot.
export function keeperDecision(plan, flick, shot, contactIn) {
  const [r0, g1, g2, r3] = plan.roll;
  if (plan.wait && shot) return [shot.x + g1 * .22, shot.y + g2 * .16]; // saw the ball leave the foot
  // The longer the flick has been on show, the more likely he has read it.
  const seen = flick ? clamp((flick.lead - contactIn - .10) / .34, 0, 1) : 0;
  if (r0 < plan.read * seen) return [flick.x + g1 * plan.noise, clamp(flick.y + g2 * plan.noise * .5, .15, 2.5)];
  const y = plan.high ? 1.35 + r3 * .75 : .25 + r3 * .6; if (plan.guess === 0) return [g1 * .25, .9];
  return [plan.guess * (2.15 + r3 * .95), y];
}

/* ---------- the opposition takers (when you are in goal) ---------- */
export function planTaker({level = 0, rand, keeperX = 0, history = []}) {
  const n = clamp(level, 0, 1), r = rand(); let x, y, power, curve = 0;
  const openSide = Math.abs(keeperX) > .12 && rand() < .62 ? -Math.sign(keeperX) : 0, side = openSide || (rand() < .5 ? -1 : 1);
  if (r < .07 + .05 * n) { x = (rand() - .5) * .5; y = 1.5; power = .08; } // the cheeky one
  else if (r < .16) { x = (rand() - .5) * 1; y = .5 + rand(); power = .7; }
  else { x = side * lerp(1.7 + rand() * 1.3, 2.35 + rand() * .95, n); y = rand() < .60 - .12 * n ? .2 + rand() * .5 : 1.1 + rand() * 1.05; power = lerp(.26 + rand() * .30, .42 + rand() * .34, n); if (rand() < .4) curve = side * (.3 + rand() * .5); }
  const honest = rand() < .90 - .28 * n; // does the run-up give it away?
  return {x, y, power, curve, tell: Math.abs(x) < 1 ? 0 : Math.sign(x) * (honest ? 1 : -1), pressure: lerp(.55, .12, n)};
}

/* ---------- one penalty, start to finish ---------- */
export class Penalty {
  // runup: seconds until contact. mode: 'shoot' (player takes) or 'save' (player keeps).
  constructor({mode = 'shoot', runup = 2, keeper, plan, taker, rand, pressure = 0, mods = {}}) {
    Object.assign(this, {mode, runup, plan, taker, rand, pressure, mods}); this.t = 0; this.ball = newBall(); this.keeper = keeper; this.flick = null; this.shot = null; this.result = null; this.events = []; this.done = false; this.reach = 0;
  }
  get toContact() { return this.runup - this.t; }
  // Player input while shooting. Returns false when it is too late.
  strike(f) { if (this.mode !== 'shoot' || this.flick || this.shot) return false; this.flick = {...f, lead: Math.max(0, this.toContact), at: this.t}; return true; }
  // Player input while keeping.
  save(target) {
    if (this.mode !== 'save' || this.keeper.dive || this.result) return false; this.commitT = this.t - this.runup; return commit(this.keeper, this.t, target);
  }
  #contact() {
    if (this.mode === 'shoot') this.shot = this.flick ? makeShot(this.flick, {pressure: this.pressure, rand: this.rand, steady: this.mods.steady ?? 1, pace: this.mods.pace ?? 1}) : scuff(this.rand);
    else { const k = this.taker; this.shot = makeShot({x: k.x, y: k.y, power: k.power, curve: k.curve, lead: .3}, {pressure: k.pressure, rand: this.rand, pace: .92}); }
    launch(this.ball, this.shot); this.events.push({type: 'kick', t: this.t, shot: this.shot});
  }
  step(dt = STEP) {
    if (this.done) return; this.t += dt; const k = this.keeper, tc = this.toContact; k.now = this.t;
    if (this.mode === 'shoot' && !k.dive && this.plan) {
      k.shift = keeperShift(this.plan, tc);
      if (-tc >= this.plan.at) { const g = keeperDecision(this.plan, this.flick, this.shot, tc); commit(k, this.t, g); if (this.plan.T.slowLow && g[1] < .6) k.dive.time += this.plan.T.slowLow; }
    }
    if (!this.shot) { if (tc <= 0) this.#contact(); return; }
    const n = this.ball.events.length; stepBall(this.ball, dt, k);
    for (const e of this.ball.events.slice(n)) this.events.push({...e, t: this.t});
    const b = this.ball, live = b.t;
    if (live > .09 && !this.result) adjust(k, this.shot, this.mode === 'save' ? this.mods.gloves ?? .32 : this.plan?.adapt ?? 0, dt);
    if (!this.result) {
      const say = r => { this.result = r; this.resultAt = this.t; };
      const touched = k.touched, post = b.events.some(e => e.type === 'post');
      if (b.scored) say('goal'); else if (b.held) say('save'); else if (b.wide) say(touched ? 'save' : post ? 'post' : 'miss');
      else if (b.p[2] > 1.2 && b.v[2] > .3 && live > .2) say(touched ? 'save' : 'post');
      else if (live > .5 && len(b.v) < .5 || live > 3.2) say(touched ? 'save' : 'miss');
    }
    if (this.result && this.t - this.resultAt > 6) this.done = true;
  }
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
  if (y === 'win') return {level: 1, text: mine ? 'SCORE TO WIN' : 'SAVE TO WIN'}; if (n === 'lose') return {level: 1, text: mine ? 'SCORE OR YOU ARE OUT' : 'SAVE OR YOU ARE OUT'};
  if (you.length >= 5) return {level: .8, text: 'SUDDEN DEATH'}; return {level: clamp((you.length - 1) * .14, 0, .5), text: ''};
}
