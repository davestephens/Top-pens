import test from 'node:test';
import assert from 'node:assert/strict';
import {Penalty, KEEPERS, SPOT, STEP, commit, gauss, launch, makeShot, newBall, newKeeper, planKeeper, planTaker, rng, shootoutState, solveShot, stakes, stepBall} from '../dist/src/sim.js';

const steady = () => .5;
const midX = s => { const b = newBall(); launch(b, s); while (b.p[2] > SPOT / 2) stepBall(b, STEP); return b.p[0]; };
function play({type = 'rookie', level = 0, seed, lead = .1, aim}) {
  const rand = rng(seed), T = KEEPERS[type], plan = planKeeper(type, {level, rand}), k = newKeeper({size: T.size, spring: plan.spring, hands: T.hands}), p = new Penalty({mode: 'shoot', runup: 1, keeper: k, plan, rand}), side = aim ?? (rand() < .5 ? -1 : 1);
  while (!p.result && p.t < 6) { if (!p.flick && p.toContact <= lead) p.strike({x: side * 2.6 + gauss(rand) * .3, y: rand() < .5 ? .5 : 1.6, power: .55, curve: 0}); p.step(); } return p;
}
function keep({level, react, seed}) {
  const rand = rng(seed), k = newKeeper({spring: 1.02, hands: 1.05}), p = new Penalty({mode: 'save', runup: 1, keeper: k, taker: planTaker({level, rand}), rand, mods: {gloves: .32}});
  while (!p.result && p.t < 6) { if (p.shot && p.ball.t >= react) p.save([p.shot.x + gauss(rand) * .2, p.shot.y + gauss(rand) * .2]); p.step(); } return p.result;
}
const rate = (n, f) => { let k = 0; for (let i = 0; i < n; i++) if (f(i * 7919 + 13)) k++; return k / n; };

test('a shot goes where it was aimed, whatever the pace and spin', () => {
  for (const [x, y, speed, spin] of [[3.2, 2.1, 30, 0], [-3.2, .3, 22, 60], [0, 1.2, 15, -60], [3, .2, 33, -50]]) {
    const b = newBall(); launch(b, solveShot({x, y, speed, spin})); while (b.p[2] > 0) stepBall(b, STEP); assert.ok(Math.hypot(b.p[0] - x, b.p[1] - y) < .08, `${x},${y} landed ${b.p}`);
  }
});
test('the ball bends the way the flick did', () => {
  const at = curve => midX(makeShot({x: 0, y: 1, power: .5, curve, lead: .3}, {rand: steady})); assert.ok(at(1) > at(0) + .1); assert.ok(at(-1) < at(0) - .1);
});
test('a flick near contact is perfect, a rushed or early one is not', () => {
  assert.equal(makeShot({x: 0, y: 1, power: .5, curve: 0, lead: .1}).perfect, true); assert.equal(makeShot({x: 0, y: 1, power: .5, curve: 0, lead: .1, rushed: true}).perfect, false); assert.equal(makeShot({x: 0, y: 1, power: .5, curve: 0, lead: .4}).perfect, false);
});
test('the same seed plays out identically', () => { const a = play({seed: 42, type: 'legend'}), b = play({seed: 42, type: 'legend'}); assert.equal(a.result, b.result); assert.deepEqual(a.ball.p, b.ball.p); });
test('never flicking still ends in a scuffed shot', () => { const rand = rng(3), p = new Penalty({mode: 'shoot', runup: .3, keeper: newKeeper(), plan: planKeeper('rookie', {rand}), rand}); while (!p.result && p.t < 6) p.step(); assert.ok(p.shot.scuffed); assert.ok(p.result); });
test('every keeper can be beaten and none is a formality', () => { for (const type of Object.keys(KEEPERS)) { const r = rate(150, seed => play({type, level: .6, seed}).result === 'goal'); assert.ok(r > .4 && r < .97, `${type} concedes ${r}`); } });
test('showing the shot early is punished by the best keeper', () => { const late = rate(150, seed => play({type: 'legend', level: .8, seed, lead: .1}).result === 'goal'), early = rate(150, seed => play({type: 'legend', level: .8, seed, lead: .5}).result === 'goal'); assert.ok(early < late - .2, `early ${early}, late ${late}`); });
test('saving rewards reactions and gets harder', () => {
  const fast = rate(120, seed => keep({level: .5, react: .10, seed}) !== 'goal'), slow = rate(120, seed => keep({level: .5, react: .30, seed}) !== 'goal'), hard = rate(120, seed => keep({level: 1, react: .10, seed}) !== 'goal'); assert.ok(fast > .7, `fast ${fast}`); assert.ok(slow < fast - .3, `slow ${slow}`); assert.ok(hard < fast, `hard ${hard}`);
});
test('a keeper commits only once', () => { const k = newKeeper(); assert.equal(commit(k, 0, [2, 1]), true); assert.equal(commit(k, 0, [-2, 1]), false); });
test('shootout rules', () => {
  const g = true, x = false; assert.equal(shootoutState([g, g, g], [x, x, x]), 'win'); assert.equal(shootoutState([g, g, g], [x, x]), null); assert.equal(shootoutState([x, x, x], [g, g, g]), 'lose');
  assert.equal(shootoutState([g, g, g, g, g], [g, g, g, g, g]), null); assert.equal(shootoutState([g, g, g, g, g, g], [g, g, g, g, g]), null); assert.equal(shootoutState([g, g, g, g, g, g], [g, g, g, g, g, x]), 'win');
  assert.equal(stakes([g, g, g, g], [g, g, g, x], true).text, 'SCORE TO WIN'); assert.equal(stakes([g, g, x, x, x], [g, g, g, x], false).level, 1);
});
