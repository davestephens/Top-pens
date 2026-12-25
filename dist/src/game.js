// Boot, main loop, menus and the one thing to play: the cup.
import {World, QUALITY} from './world.js';
import {Input} from './input.js';
import {Sound} from './audio.js';
import {Stage} from './stage.js';
import {UI, QUIT, store, shirt} from './ui.js';
import {TEAMS, TAKERS, team, kitsFor, keeperKit, crowdColour} from './teams.js';
import {shootoutState, stakes, rng} from './sim.js';

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), manual = Q.has('manual');
const ROUNDS = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'], LEVEL = [0, .34, .66, 1], SKIES = ['dusk', 'day', 'rain', 'night'];
const cfg = {quality: null, sound: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, replays: true, ...store.get('cfg', {})};
const best = {cups: 0, ...store.get('best', {})};
const gl = document.createElement('canvas').getContext('webgl2');
if (!gl) { document.body.dataset.state = 'nogl'; throw new Error('WebGL 2 is not available'); }
const gpu = (() => { const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })(); gl.getExtension('WEBGL_lose_context')?.loseContext();
const guess = /swiftshader|llvmpipe|software/i.test(gpu) ? 'low' : matchMedia('(pointer: coarse)').matches ? 'medium' : /rtx|radeon rx|apple m\d/i.test(gpu) ? 'ultra' : 'high';

const world = new World($('#scene'), Q.get('q') ?? cfg.quality ?? guess), sound = new Sound(), ui = new UI(), input = new Input($('#touch'), $('#marks')), stage = new Stage(world, input, sound, ui);
sound.muted = !cfg.sound; stage.opts = cfg;

/* ---------- people ---------- */
const yours = (T, kit, i) => { const R = TAKERS[i % 5]; return {body: R.body, kit, number: R.num, name: T.squad[i % 5].toUpperCase(), short: T.squad[i % 5], end: R.end, clip: R.clip}; };
const theirs = (T, kit, i) => { const R = TAKERS[(i + T.code.charCodeAt(1)) % 5]; return {body: R.body, kit, number: [9, 10, 7, 8, 11][i % 5], name: T.squad[i % 5].toUpperCase(), short: T.squad[i % 5], end: R.end, clip: R.clip}; };
const goalie = (body, kit, name) => ({body, kit, name: name.toUpperCase(), short: name});
const nation = () => team(store.get('team', 'eng')), teach = k => ui.taught[k] < 2;

/* ---------- a shootout ---------- */
async function shootout(you, them, level) {
  const [ka, kb] = kitsFor(you, them), A = {...you, k: ka}, B = {...them, k: kb}, mine = goalie('k1', keeperKit(ka, kb, 1), you.gk), other = goalie(them.rank > .7 ? 'k2' : 'k1', keeperKit(ka, kb, 0), them.gk), a = [], b = []; let over = null;
  world.stadium.colours(crowdColour(ka), crowdColour(kb)); document.body.dataset.state = 'match';
  // A quick celebration now and then, and the whole works for the kick that settles it.
  const show = n => s => shootoutState(a, b) ? s.mine && cfg.replays ? 'full' : 'short' : s.mine && n % 2 === 0 ? 'short' : null;
  while (!over) {
    const save = a.length > b.length, n = b.length, st = stakes(a, b, !save); ui.shootout(A, B, a, b, save ? 1 : 0);
    await stage.play({mode: save ? 'save' : 'shoot', striker: save ? theirs(them, kb, n) : yours(you, ka, n), keeper: save ? mine : other, level, stakes: st, teach: teach(save ? 'save' : 'shoot'), cinematic: show(n), onresult: s => { (save ? b : a).push(s.result === 'goal'); ui.shootout(A, B, a, b, null); }}); over = shootoutState(a, b);
  }
  sound.play('finish', .7); return {won: over === 'win', score: [a.filter(Boolean).length, b.filter(Boolean).length]};
}

/* ---------- the cup ---------- */
function newCup(you) { const seed = Math.random() * 1e9 | 0, r = rng(seed), pool = TEAMS.filter(t => t.id !== you.id).sort((a, b) => a.rank - b.rank), draw = [[0, 5], [5, 9], [9, 12], [12, 15]].map(([lo, hi]) => pool[lo + (r() * (hi - lo) | 0)].id); return {team: you.id, round: 0, draw}; }
const current = () => { let c = store.get('run', null); if (!c || c.team !== nation().id || !(c.round < 4)) store.set('run', c = newCup(nation())); return c; };
const ladder = c => `<ol class="ladder">${ROUNDS.map((r, i) => `<li class="${i < c.round ? 'done' : i === c.round ? 'now' : ''}"><b>${team(c.draw[i]).name}</b><small>${i < c.round ? 'Beaten' : r}</small></li>`).join('')}</ol>`;
async function cup() {
  for (;;) {
    const c = current(), you = team(c.team), them = team(c.draw[c.round]), round = ROUNDS[c.round]; ui.close(); world.setCondition(SKIES[c.round]);
    const r = await shootout(you, them, LEVEL[c.round] + Math.min(.4, best.cups * .15)), score = `${r.score[0]}–${r.score[1]}`; let title, line, go;
    if (!r.won) { title = 'You lost'; line = `${them.name} beat you ${r.score[1]}–${r.score[0]}. You’re still in the cup, so have another go.`; go = 'Try again'; }
    else if (++c.round < 4) { store.set('run', c); title = 'You won!'; line = `You beat ${them.name} ${score}. ${team(c.draw[c.round]).name} are next in the ${ROUNDS[c.round].toLowerCase()}.`; go = 'Next match'; }
    else { best.cups++; store.set('best', best); store.set('run', null); title = 'You won the cup!'; line = `${score} in the final against ${them.name}. The next cup is harder.`; go = 'Go again'; }
    stage.attract(you, r.won, r.won && c.round === 4); sound.play(r.won ? 'cheer' : 'groan', .9);
    if (await ui.ask(`${head(title, line)}${ladder(c)}<div class="stack"><button class="go" data-v="go" autofocus>${go}</button><button data-v="back">Menu</button></div>`, {cls: 'panel result', back: true}) === 'back') return;
  }
}

/* ---------- menus ---------- */
const head = (h, p) => `<header><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</header>`;
async function teams() {
  const v = await ui.ask(head('Pick your team', store.get('run', null)?.round ? 'Changing team starts a new cup.' : '') + `<div class="teams">${TEAMS.map(t => `<button data-v="${t.id}" ${t.id === nation().id ? 'autofocus aria-current="true"' : ''}>${shirt(t.kit)}<b>${t.name}</b></button>`).join('')}</div><div class="stack"><button data-v="back">Back</button></div>`, {cls: 'panel wide', back: true}); if (v !== 'back') store.set('team', v);
}
async function settings() {
  for (;;) {
    const row = (k, name, opts, cur) => `<fieldset><legend>${name}</legend>${opts.map(([v, l]) => `<button data-v="${k}:${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</fieldset>`, onoff = [[true, 'On'], [false, 'Off']];
    const v = await ui.ask(head('Settings') + `<div class="opts">${row('sound', 'Sound', onoff, cfg.sound)}${row('replays', 'Replays', onoff, cfg.replays)}${row('shake', 'Camera shake', onoff, cfg.shake)}${row('quality', 'Graphics', Object.entries(QUALITY).map(([k, q]) => [k, q.label]), world.qname)}</div><div class="stack"><button class="go" data-v="back">Done</button></div><p class="credits">Players from MakeHuman. Movement from the CMU motion capture database, mocap.cs.cmu.edu, funded by NSF EIA-0196217. Sound by JC Sounds, CC BY 4.0. Built with three.js.</p>`, {cls: 'panel', back: true}); if (v === 'back') return; const [k, x] = v.split(':'); cfg[k] = x === 'true' ? true : x === 'false' ? false : x; store.set('cfg', cfg); if (k === 'quality') { world.adapt = 1; world.setQuality(x); } if (k === 'sound') { sound.unlock(); sound.mute(!cfg.sound); }
  }
}
async function menu() {
  document.body.dataset.state = 'menu'; ui.clear(); if (world.condId !== 'night') world.setCondition('night'); stage.attract(nation()); const c = current(), item = (v, b, s, k = '') => `<button class="${k}" data-v="${v}" ${k ? 'autofocus' : ''}><b>${b}</b><span>${s}</span></button>`;
  const v = await ui.ask(`<header><h1 class="mark">Top Pens</h1><p>Win the cup. Beat four teams on penalties.${best.cups ? ` Cups won: ${best.cups}.` : ''}</p></header><nav>${item('cup', 'Play', `${ROUNDS[c.round]} v ${team(c.draw[c.round]).name}`, 'lead')}${item('teams', 'Team', nation().name)}${item('settings', 'Settings', '')}</nav>`, {cls: 'home'}); sound.unlock(); await ({cup, teams, settings})[v]();
}

/* ---------- loop ---------- */
let prev = 0, slow = 0, count = 0, sum = 0;
function frame(t) {
  requestAnimationFrame(frame); const real = Math.min(.05, (t - prev) / 1000 || .016), raw = t - prev; prev = t; if (document.hidden) return; stage.tick(real); if (raw < 250) { sum += raw; if (++count === 50) { tune(sum / count); sum = count = 0; } }
}
// Keep it smooth: give up resolution first, then step the quality down.
function tune(ms) { if (cfg.quality) { if (ms > 24 && (world.adapt ?? 1) > .6) { world.adapt = Math.max(.6, (world.adapt ?? 1) - .1); world.resize(); } return; } if (ms > 21) { if (++slow < 2) return; slow = 0; if ((world.adapt ?? 1) > .75) { world.adapt = (world.adapt ?? 1) - .125; world.resize(); } else { const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(world.qname); if (i > 0) { world.adapt = 1; world.setQuality(order[i - 1]); } else if (world.adapt > .5) { world.adapt -= .125; world.resize(); } } } else slow = 0; }

async function pauseMenu() { $('#pause').blur(); if (stage.paused || !['match'].includes(document.body.dataset.state) || !$('#screen').hidden) return; stage.paused = true; input.drop(); sound.mix({crowd: .15}); const v = await ui.ask(head('Paused') + `<div class="stack"><button class="go" data-v="on" autofocus>Resume</button><button data-v="quit">Leave match</button></div>`, {cls: 'panel over', back: true}); ui.close(); stage.paused = false; if (v === 'quit') stage.abort(QUIT); }
async function main() {
  const bar = $('#load i'); try { await world.load(f => { bar.style.transform = `scaleX(${f})`; }); await document.fonts.ready; } catch (e) { document.body.dataset.state = 'failed'; throw e; }
  world.resize(); addEventListener('resize', () => { world.resize(); if (stage.paused) world.render(0, 0); }); $('#pause').addEventListener('click', pauseMenu); addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) pauseMenu(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pauseMenu(); if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
  stage.attract(nation()); if (!manual) requestAnimationFrame(frame); globalThis.__tp = {world, stage, ui, input, sound, step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) stage.tick(dt); }}; document.body.dataset.state = 'menu';
  // The very first visit goes straight to a penalty. The menu can wait.
  let first = !best.cups && !store.get('run', null); for (;;) try { if (first) { first = false; await cup(); } await menu(); } catch (e) { if (e !== QUIT) throw e; }
}
main();
