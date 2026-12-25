import test from 'node:test';
import assert from 'node:assert/strict';
import {GOAL, Penalty, SPOT, STEP, commit, flightPath, launch, makeShot, newBall, newKeeper, opposition, patrol, rng, shootoutState, solveShot, stakes, stepBall} from '../dist/src/sim.js';

const wobble = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r()), HW = GOAL.w / 2;
const rate = (n, f) => { let k = 0; for (let i = 0; i < n; i++) if (f(i * 7919 + 13)) k++; return k / n; };
// Waits a moment, then shoots. aim gets the keeper's position and a random source, and returns {x, y, power}.
function shoot({n = 0, seed = 1, aim, wait = .8}) {
  const rand = rng(seed), foe = opposition(n), k = newKeeper({size: foe.size, spring: foe.spring, x: (rand() < .5 ? -1 : 1) * foe.roam * .85}), p = new Penalty({keeper: k, foe, rand}); for (let t = 0; t < wait + rand(); t += STEP) p.step(); p.strike(aim(k.x, rand)); while (!p.result) p.step(); return p;
}
// Taps the circle after a real-time reaction, allowing for the slow motion.
function keep({n = 0, seed = 1, react, off = .1, wrong}) {
  const rand = rng(seed), foe = opposition(n), k = newKeeper({spring: 1.45, hands: .87}), p = new Penalty({mode: 'save', runup: 1, keeper: k, foe, rand}); p.start(); const t = react + wobble(rand) * .1;
  while (!p.result) { if (p.live && !k.dive && p.ball.t / p.deadline * foe.window >= t) p.save(wrong ? -Math.sign(p.shot.x) * 2.5 : p.shot.x + wobble(rand) * off, p.shot.y + wobble(rand) * off); p.step(); } return p;
}
const good = (x, r) => ({x: Math.max(-HW + .2, Math.min(HW - .2, -(Math.sign(x) || 1) * 2.9 + wobble(r) * .35)), y: r() < .5 ? .5 : 1.7, power: .7 + wobble(r) * .1}), lazy = (x, r) => ({...good(x, r), power: .1}), at = x => ({x, y: 1.1, power: .8});
const goals = (n, aim) => rate(120, seed => shoot({n, seed, aim}).result === 'goal'), saves = (n, react) => rate(120, seed => keep({n, seed, react}).result !== 'goal');

test('a shot goes exactly where it was aimed, whatever the pace and bend', () => {
  for (const [x, y, power, curve] of [[3.2, 2.1, 1, 0], [-3.2, .3, .3, 1], [0, 1.2, 0, -1], [3, .2, .8, -.6]]) {
    const s = makeShot({x, y, power, curve}), b = newBall(); launch(b, s); while (b.p[2] > 0) stepBall(b, STEP); assert.ok(Math.hypot(b.p[0] - x, b.p[1] - y) < .09, `${x},${y} landed ${b.p}`); assert.deepEqual(makeShot({x, y, power, curve}), s);
    const line = flightPath(s); assert.deepEqual(line.at(-1), [s.x, s.y, 0]); assert.ok(line.length > 15);
  }
});
test('the ball bends the way the swipe did', () => { const mid = curve => { const b = newBall(); launch(b, makeShot({x: 0, y: 1, power: .5, curve})); while (b.p[2] > SPOT / 2) stepBall(b, STEP); return b.p[0]; }; assert.ok(mid(1) > mid(0) + .1); assert.ok(mid(-1) < mid(0) - .1); });
test('nothing happens until the player acts, except the keeper pacing his line', () => { const r = rng(4), foe = opposition(0), k = newKeeper(), p = new Penalty({keeper: k, foe, rand: r}); let far = 0; for (let i = 0; i < 240 * 12; i++) { p.step(); far = Math.max(far, Math.abs(k.x)); } assert.equal(p.t, 0); assert.ok(far > .8 && far < 1.7); const x = k.x; patrol(k, foe, STEP, r); assert.ok(Math.abs(k.x - x) < .02); });
test('a firm shot into the gap scores, and a shot at the keeper never does', () => { for (const n of [0, .34, .66, 1]) { assert.equal(goals(n, at), 0, `straight at him, level ${n}`); assert.ok(goals(n, good) >= (n < 1 ? .95 : .8), `into the gap, level ${n}: ${goals(n, good)}`); } });
test('a gentle shot is easier to stop, and the player is told so', () => { assert.ok(goals(.66, lazy) < .35, `${goals(.66, lazy)}`); const said = rate(60, seed => { const p = shoot({n: .66, seed, aim: lazy}); return p.result === 'goal' || p.wasSoft; }); assert.ok(said > .9, `${said}`); assert.equal(shoot({aim: at}).wasSoft, false); });
test('keepers get better round by round', () => { const ok = (x, r) => ({x: -(Math.sign(x) || 1) * 2.4 + wobble(r) * .45, y: r() < .5 ? .5 : 1.6, power: .5}), g = [0, .34, .66, 1, 1.4].map(n => goals(n, ok)); for (let i = 1; i < g.length; i++) assert.ok(g[i] < g[i - 1] + .02, g.join(' ')); assert.ok(g[0] > .9 && g[3] > .2 && g[3] < .7, g.join(' ')); });
test('tapping the circle in time always keeps the ball out', () => { for (const n of [0, .34, .66, 1, 1.4]) for (let seed = 1; seed <= 120; seed++) { const p = keep({n, seed, react: opposition(n).window * .5, off: .05}); if (p.dared?.close && !p.dared.late) assert.notEqual(p.result, 'goal', `level ${n} seed ${seed}`); } });
test('tapping late or in the wrong place does not', () => { assert.ok(rate(80, seed => keep({seed, react: 1.6}).result === 'goal') > .9); assert.equal(rate(80, seed => keep({seed, react: .5, wrong: true}).result === 'goal'), 1); });
test('saving gets harder round by round', () => { const s = [0, .34, .66, 1, 1.4].map(n => saves(n, .72)); assert.ok(s[0] > .95 && s[3] > .6 && s[4] < s[3] && s[3] < s[0], s.join(' ')); });
test('a keeper commits only once', () => { const k = newKeeper(); assert.equal(commit(k, 0, [2, 1]), true); assert.equal(commit(k, 0, [-2, 1]), false); });
test('the same seed plays out identically', () => { const a = shoot({seed: 42, aim: good}), b = shoot({seed: 42, aim: good}); assert.equal(a.result, b.result); assert.deepEqual(a.ball.p, b.ball.p); });
test('spin and pace never lose the ball', () => { const s = solveShot({x: 3, y: .2, speed: 33, spin: -60}); assert.ok(s.v.every(Number.isFinite) && s.travel > .25 && s.travel < .5); });
test('shootout rules', () => {
  const g = true, x = false; assert.equal(shootoutState([g, g, g], [x, x, x]), 'win'); assert.equal(shootoutState([g, g, g], [x, x]), null); assert.equal(shootoutState([x, x, x], [g, g, g]), 'lose');
  assert.equal(shootoutState([g, g, g, g, g], [g, g, g, g, g]), null); assert.equal(shootoutState([g, g, g, g, g, g], [g, g, g, g, g]), null); assert.equal(shootoutState([g, g, g, g, g, g], [g, g, g, g, g, x]), 'win');
  assert.equal(stakes([g, g, g, g], [g, g, g, x], true).text, 'SCORE TO WIN'); assert.equal(stakes([g, g, x, x, x], [g, g, g, x], false).level, 1);
});
