// Plays real penalties without a screen and checks that every body stays anatomically possible.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Motion, add, dot, len, norm, qinv, qmul, qrot, scale, sub} from '../dist/src/rig.js';
import {Keeper, Striker} from '../dist/src/actors.js';
import {Penalty, newKeeper, opposition, rng} from '../dist/src/sim.js';
import {TAKERS} from '../dist/src/teams.js';

const TYPES = {uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array};
function pack(path) { const raw = gunzipSync(readFileSync(new URL(`../dist/assets/${path}`, import.meta.url))), buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), n = new DataView(buffer).getUint32(0, true); return {head: JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))), array: r => new TYPES[r.t](buffer, 4 + n + r.o, r.n)}; }
const motion = new Motion(pack('motion.pack')), bodies = Object.fromEntries(['f1', 'f2', 'f3', 'k1', 'k2'].map(id => [id, pack(`players/${id}.pack`).head.bones]));
// Stands in for the visible model: it only has to accept a pose.
function model(id) { const slot = () => ({set() {}, fromArray() {}}), bones = new Proxy({}, {get: (o, k) => o[k] ??= {quaternion: slot(), position: slot()}}), position = {x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, {x, y, z}); }}; return {body: {bones: bodies[id]}, bones, root: {position, rotation: {y: 0}}, face() {}}; }

const deg = r => r * 180 / Math.PI, segment = (p, a, b) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))); return len(sub(p, add(a, d, t))); };
const JOINTS = ['pelvis', 'spine_03', 'head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
function measure(actor, seen, dt, where) {
  const r = actor.rig, Q = r.anatomy(), R = r.report, note = (k, v, bone) => { if (v > (seen[k]?.v ?? -1)) seen[k] = {v: +v.toFixed(2), at: `${where} ${bone}`}; }, W = n => Q[n] ?? r.world(n);
  const head = add(r.pos('head'), qrot(r.world('head'), [0, .085, .02]));
  for (const s of ['l', 'r']) {
    note('wrist', deg(R[`hand_${s}`].bend), `hand_${s}`); note('forearm', deg(Math.abs(R[`hand_${s}`].roll)), `hand_${s}`); note('elbow', deg(R[`hand_${s}`].flex), s); note('knee', deg(R[`foot_${s}`].flex), s);
    // How far a forearm or upper arm sinks into the head.
    note('inHead', .11 - Math.min(segment(head, r.pos(`lowerarm_${s}`), r.pos(`hand_${s}`)), segment(head, r.pos(`upperarm_${s}`), r.pos(`lowerarm_${s}`))) + .035, s);
    // Knees and elbows bend one way only: compare the bend with the way the pelvis or chest faces.
    const hip = r.pos(`thigh_${s}`), knee = r.pos(`calf_${s}`), ankle = r.pos(`foot_${s}`), mid = scale(add(hip, ankle), .5), bow = sub(knee, mid); if (len(bow) > .08) note('kneeBack', -dot(norm(bow), qrot(r.world('pelvis'), [0, 0, 1])), s);
  }
  if (actor.was) for (const n of JOINTS) { const d = qmul(qinv(actor.was[n]), W(n)); note('snap', deg(2 * Math.acos(Math.min(1, Math.abs(d[3])))) / dt, n); }
  actor.was = Object.fromEntries(JOINTS.map(n => [n, [...W(n)]]));
  for (const p of r.wp) assert.ok(p.every(Number.isFinite), `${where}: lost a joint`);
}
function run({mode, body, clip = 'kick_power', end = 'slide', goal, seed = 1, target}) {
  const rand = rng(seed), foe = opposition(.4), shoot = mode === 'shoot', k = newKeeper({size: foe.size, spring: shoot ? foe.spring : 1.6, x: shoot ? foe.roam : 0}), dt = 1 / 60, seen = {}, S = new Striker(model(body ?? 'f1'), motion), K = new Keeper(model('k1'), motion), runup = shoot ? .7 : 1.6;
  const pen = new Penalty({mode, runup, keeper: k, foe, rand}), from = 1.5 + seed * .13;
  S.begin(clip, end, runup); K.begin(k); let after = 0; const both = {S: {}, K: {}};
  for (let i = 0; i < 60 * 14 && after < 6; i++) {
    for (let j = 0; j < 4; j++) {
      if (pen.waiting && i * dt > from) shoot ? pen.strike(goal ? {x: -(Math.sign(k.x) || 1) * 3.1, y: .6, power: .8, curve: 0} : {x: 2, y: 3.9, power: .7, curve: 0}) : pen.start();
      if (!shoot && pen.live && !k.dive && target !== null && pen.ball.t > .03) pen.save(...(target ?? [pen.shot.x, pen.shot.y])); pen.step(dt / 4);
    }
    if (pen.result) after += dt; const t = i * dt, tag = `${mode} ${clip} ${end} ${pen.result ?? 'play'} seed ${seed} ${t.toFixed(2)}s`; S.update(pen, dt, t, pen.ball.p); measure(S, both.S, dt, tag); K.update(pen, dt, t, pen.ball.p, false); measure(K, both.K, dt, tag);
  }
  return {...both, result: pen.result};
}
const worst = (a, b) => { for (const k in b) if (b[k].v > (a[k]?.v ?? -1)) a[k] = b[k]; return a; };
// Degrees, degrees per second, and metres. A kicking foot really does turn at over 2000 degrees a second.
const ALLOWED = {wrist: 60, forearm: 90, elbow: 150, knee: 142, inHead: .06, kneeBack: .15, snap: 2600};
function sound(seen) { for (const [k, max] of Object.entries(ALLOWED)) assert.ok(seen[k].v <= max, `${k} reached ${seen[k].v}, more than ${max}: ${seen[k].at}`); }

test('penalty takers move like people through every kick, celebration and miss', () => {
  const seen = {}; for (const clip of new Set(TAKERS.map(t => t.clip))) { for (const [end, body] of [['slide', 'f1'], ['leap', 'f2'], ['plane', 'f3']]) { const r = run({mode: 'shoot', clip, end, body, goal: true}); assert.equal(r.result, 'goal'); worst(seen, r.S); } worst(seen, run({mode: 'shoot', clip, goal: false}).S); } sound(seen);
});
test('goalkeepers move like people whether they save it, miss it or stand still', () => {
  const seen = {}, results = new Set(); for (let seed = 1; seed <= 8; seed++) { const r = run({mode: 'save', seed}); results.add(r.result); worst(seen, r.K); } for (const target of [[3.1, 2], [-3.1, 2], [3.1, .2], [-3.1, .2], [1.2, 1], [-1.2, 1], [0, 1.2], null]) { const r = run({mode: 'save', target, seed: 3}); results.add(r.result); worst(seen, r.K); } assert.ok(results.has('save') && results.has('goal')); sound(seen);
});
test('goalkeepers pace their line and dive from anywhere on it', () => { const seen = {}, results = new Set(); for (let seed = 1; seed <= 12; seed++) { const r = run({mode: 'shoot', goal: seed % 3 > 0, seed}); results.add(r.result); worst(seen, r.K); } assert.ok(results.has('goal')); sound(seen); });
test('the running stride loops without a jump', () => {
  const c = motion.clips.run, a = motion.sample('run', 0, {loop: true}), b = motion.sample('run', c.dur - 1e-3, {loop: true}); for (const k in a.q) assert.ok(2 * Math.acos(Math.min(1, Math.abs(a.q[k].reduce((s, v, i) => s + v * b.q[k][i], 0)))) < .06, k);
});
test('replays show the same movement that was played', () => {
  const S = new Striker(model('f1'), motion), rand = rng(2), pen = new Penalty({keeper: newKeeper(), foe: opposition(0), rand, runup: .7}), W = S.rig, frames = []; S.begin('kick_drive', 'slide', .7); pen.strike({x: 2, y: 1, power: .7}); const knees = [];
  for (let i = 0; i < 60; i++) { for (let j = 0; j < 4; j++) pen.step(1 / 240); S.update(pen, 1 / 60, i / 60, pen.ball.p); const f = new Float32Array(S.stride); S.save(f, 0); frames.push(f); knees.push([...W.pos('calf_r')]); }
  for (const i of [5, 30, 42, 55]) { S.load(frames[i], 0, frames[i], 0, 0); assert.ok(len(sub(W.pos('calf_r'), knees[i])) < .001, `frame ${i}`); }
});
