import test from 'node:test';
import assert from 'node:assert/strict';
import {TEAMS, TAKERS, keeperKit, kitsFor} from '../dist/src/teams.js';
import {verdict} from '../dist/src/ui.js';

const gap = (a, b) => Math.hypot(...[16, 8, 0].map(s => (a >> s & 255) - (b >> s & 255)));
test('every nation is complete', () => { assert.equal(TEAMS.length, 16); assert.equal(new Set(TEAMS.map(t => t.id)).size, 16); for (const t of TEAMS) { assert.equal(t.squad.length, TAKERS.length, t.id); assert.ok(t.gk && t.code.length === 3 && t.rank > 0 && t.rank < 1, t.id); } });
test('no two sides ever wear clashing shirts', () => { for (const a of TEAMS) for (const b of TEAMS) if (a !== b) { const [x, y] = kitsFor(a, b); assert.ok(gap(x.base, y.base) >= 120, `${a.id} v ${b.id}`); for (const i of [0, 1]) { const g = keeperKit(x, y, i); assert.ok(Math.min(gap(g.base, x.base), gap(g.base, y.base)) > 70, `${a.id} v ${b.id} keeper ${i}`); } } });
test('every failure says what to do differently', () => {
  const shot = {x: 2.5, y: .5, power: .5, curve: 0, kmh: 80}, base = {result: 'save', shot, off: 3, dive: {kind: 'dive'}}, line = (s, mine = true) => verdict({...base, ...s}, mine, 'Reyes').slice(0, 2).join(': ');
  assert.match(line({off: .3}), /Swipe into the gap/); assert.match(line({soft: true}), /Swipe faster/); assert.match(line({}), /nearer the post/); assert.match(line({result: 'miss', shot: {...shot, y: 3}}), /Over the bar.*above the goal/); assert.match(line({result: 'miss', shot: {...shot, x: 4}}), /Wide.*outside the post/);
  assert.match(line({result: 'goal', dared: null}, false), /Tap the circle/); assert.match(line({result: 'goal', dared: {late: true, close: true}}, false), /Too late/); assert.match(line({result: 'goal', dared: {late: false, close: false}}, false), /wrong way/);
});
