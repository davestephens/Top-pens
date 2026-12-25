import test from 'node:test';
import assert from 'node:assert/strict';
import {TEAMS, PERKS, ROLES, combine, keeperKit, kitsFor} from '../dist/src/teams.js';
import {KEEPERS} from '../dist/src/sim.js';

const gap = (a, b) => Math.hypot(...[16, 8, 0].map(s => (a >> s & 255) - (b >> s & 255)));
test('every nation is complete', () => { assert.equal(TEAMS.length, 16); assert.equal(new Set(TEAMS.map(t => t.id)).size, 16); for (const t of TEAMS) { assert.equal(t.squad.length, ROLES.length, t.id); assert.ok(KEEPERS[t.keeper], t.id); assert.ok(t.gk && t.code.length === 3 && t.rank > 0 && t.rank < 1, t.id); } });
test('no two sides ever wear clashing shirts', () => { for (const a of TEAMS) for (const b of TEAMS) if (a !== b) { const [x, y] = kitsFor(a, b); assert.ok(gap(x.base, y.base) >= 120, `${a.id} v ${b.id}`); for (const i of [0, 1]) { const g = keeperKit(x, y, i); assert.ok(Math.min(gap(g.base, x.base), gap(g.base, y.base)) > 70, `${a.id} v ${b.id} keeper ${i}`); } } });
test('perks stack', () => { const m = combine(PERKS.find(p => p.id === 'ice').mods, ROLES.find(r => r.id === 'maestro').mods, PERKS.find(p => p.id === 'retake').mods); assert.ok(Math.abs(m.focus - 1.69) < 1e-9); assert.equal(m.retake, 1); assert.equal(m.pace, 1); });
