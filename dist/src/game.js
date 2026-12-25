// Boot, main loop and the game modes.
import {World, QUALITY} from './world.js';
import {Input} from './input.js';
import {Sound} from './audio.js';
import {Stage} from './stage.js';
import {UI, QUIT, store, shirt, keeperLine, hex} from './ui.js';
import {TEAMS, ROLES, PERKS, team, kitsFor, keeperKit, crowdColour, combine} from './teams.js';
import {KEEPERS, shootoutState, stakes, rng, GOAL, clamp} from './sim.js';

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), manual = Q.has('manual');
const ROUNDS = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'], LEVEL = [0, .34, .64, .95], SKIES = ['night', 'dusk', 'rain', 'day'];
const cfg = {quality: null, sound: true, sky: 'night', shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, replays: true, ...store.get('cfg', {})};
const best = {cups: 0, streak: 0, goals: 0, ...store.get('best', {})};
const saveCfg = () => store.set('cfg', cfg), saveBest = () => store.set('best', best);
const gl = document.createElement('canvas').getContext('webgl2');
if (!gl) { document.body.dataset.state = 'nogl'; throw new Error('WebGL 2 is not available'); }
const gpu = (() => { const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })(); gl.getExtension('WEBGL_lose_context')?.loseContext();
const guess = /swiftshader|llvmpipe|software/i.test(gpu) ? 'low' : matchMedia('(pointer: coarse)').matches ? 'medium' : /rtx|radeon rx|apple m\d/i.test(gpu) ? 'ultra' : 'high';

const world = new World($('#scene'), Q.get('q') ?? cfg.quality ?? guess), sound = new Sound(), ui = new UI(), input = new Input($('#touch'), $('#marks')), stage = new Stage(world, input, sound, ui);
sound.muted = !cfg.sound; stage.opts = cfg;

/* ---------- people ---------- */
const FACES = ['f1', 'f2', 'f3'];
const yourTaker = (T, kit, i) => ({from: T.name, body: ROLES[i].body, kit, number: ROLES[i].num, name: T.squad[i].toUpperCase(), short: T.squad[i], end: ROLES[i].end, clip: ROLES[i].clip});
const theirTaker = (T, kit, i) => ({from: T.name, body: FACES[(T.squad[i % 5].length + i) % 3], kit, number: [9, 10, 7, 8, 11][i % 5], name: T.squad[i % 5].toUpperCase(), short: T.squad[i % 5], end: ['slide', 'leap', 'plane'][(i + T.code.charCodeAt(1)) % 3]});
const goalie = (kit, type, name, from) => ({from, body: type ? KEEPERS[type].body : 'k1', kit, name: name.toUpperCase(), short: name});
const last = n => n.split(' ').pop();
const nation = () => team(store.get('team', 'eng'));

/* ---------- a full shootout ---------- */
async function shootout({me, you, them, type, level, perks = [], title, final}) {
  const [ka, kb] = kitsFor(you, them), gkA = keeperKit(ka, kb, 1), gkB = keeperKit(ka, kb, 0), A = {...you, k: ka}, B = {...them, k: kb}, a = [], b = [], seen = [], stats = {goals: 0, saves: 0, perfect: 0}, used = new Set(); let retakes = combine(...perks).retake, result = null, i = 0; world.stadium.colours(crowdColour(ka), crowdColour(kb)); document.body.dataset.state = 'match';
  while (!result) {
    // Your kick.
    if (used.size === 5) used.clear(); ui.shootout(A, B, a, b, 0); let who = await pickTaker(you, ka, used, type, them.gk, stakes(a, b, true)); used.add(who);
    for (;;) {
      const mods = combine(...perks, ROLES[who].mods), st = stakes(a, b, true), decides = r => shootoutState([...a, r === 'goal'], b);
      const s = await stage.play({mode: 'shoot', striker: yourTaker(you, ka, who), keeper: goalie(gkB, type, them.gk, them.name), type, level, history: seen, stakes: st, mods, tag: `<b>${you.squad[who]}</b> ${ROLES[who].name}`, get cinematic() { return cine(st.level); }}); seen.push({x: s.shot.x});
      if (s.result !== 'goal' && retakes > 0) { retakes--; ui.say('Retake', 'Off his line! You get another go.', 'good'); await stage.pause(1.5); continue; }
      a.push(s.result === 'goal'); if (s.mine) { stats.goals++; best.goals++; } if (s.shot.perfect) stats.perfect++; break;
    }
    ui.shootout(A, B, a, b, 1); if ((result = shootoutState(a, b))) break;
    // Theirs.
    const st = stakes(a, b, false), t = theirTaker(them, kb, i); const s = await stage.play({mode: 'save', striker: t, keeper: goalie(gkA, null, you.gk, you.name), type, level, stakes: st, mods: combine(...perks), tag: `<b>${t.short}</b> ${them.name}`, get cinematic() { return cine(st.level, true); }});
    b.push(s.result === 'goal'); if (s.result !== 'goal') stats.saves++; i++; ui.shootout(A, B, a, b, 0); result = shootoutState(a, b);
  }
  saveBest(); sound.play('finish', .7); ui.shootout(A, B, a, b, null); return {won: result === 'win', stats, score: [a.filter(Boolean).length, b.filter(Boolean).length]};
}
const cine = (lvl, save) => !cfg.replays ? 'short' : lvl >= .8 ? 'full' : save ? (Math.random() < .35 ? 'full' : 'short') : Math.random() < .5 ? 'full' : 'short';

async function pickTaker(T, kit, used, type, gk, st) {
  const card = (r, i) => `<button class="taker" data-v="${i}" ${used.has(i) ? 'disabled' : ''}><span class="no">${r.num}</span><b>${T.squad[i]}</b><small>${used.has(i) ? 'Taken' : r.note}</small></button>`;
  stage.lineup(yourTaker(T, kit, ROLES.findIndex((_, i) => !used.has(i))), kit); const v = await ui.ask(`<div class="scout">${keeperLine(type, gk)}</div><h2>${st.text ? st.text.toLowerCase().replace(/^./, c => c.toUpperCase()) : 'Who takes it?'}</h2><div class="takers">${ROLES.map(card).join('')}</div>`, {cls: 'pick'}); ui.close(); return +v;
}

/* ---------- cup run ---------- */
function drawCup(you, seed) { const r = rng(seed), pool = TEAMS.filter(t => t.id !== you.id).sort((a, b) => a.rank - b.rank), out = []; for (const [lo, hi] of [[0, 5], [5, 9], [9, 12], [12, 15]]) out.push(pool[lo + (r() * (hi - lo) | 0)].id); return out; }
async function cup() {
  let run = store.get('cup', null);
  if (run) { const v = await ui.ask(head('Cup run', `${team(run.team).name} are in the ${ROUNDS[run.round].toLowerCase()}.`) + `<div class="stack"><button class="go" data-v="on" autofocus>Continue</button><button data-v="new">Start again</button></div>`, {cls: 'panel', back: true}); if (v === 'back') return; if (v === 'new') run = null; }
  if (!run) { const T = await chooseTeam('Pick your nation', 'Win four shootouts to lift the cup.'); if (!T) return; const seed = Math.random() * 1e9 | 0; run = {team: T.id, round: 0, perks: [], draw: drawCup(T, seed), seed, goals: 0, saves: 0}; store.set('cup', run); }
  const you = team(run.team);
  while (run.round < 4) {
    const them = team(run.draw[run.round]), perks = run.perks.map(id => PERKS.find(p => p.id === id).mods); world.setCondition(['dusk', 'day', 'rain', 'night'][run.round]); stage.attract(you); const [ka, kb] = kitsFor(you, them);
    const v = await ui.ask(`${ladder(run)}<div class="tie"><div>${shirt(ka)}<b>${you.name}</b></div><i>v</i><div>${shirt(kb)}<b>${them.name}</b></div></div><div class="scout">${keeperLine(them.keeper, them.gk)}</div>${run.perks.length ? `<ul class="have">${run.perks.map(id => { const p = PERKS.find(q => q.id === id); return `<li><b>${p.name}</b> ${p.note}</li>`; }).join('')}</ul>` : ''}<div class="stack"><button class="go" data-v="go" autofocus>Walk out</button></div>`, {cls: 'panel', back: true}); if (v === 'back') return; ui.close();
    const r = await shootout({you, them, type: them.keeper, level: LEVEL[run.round], perks}); run.goals += r.stats.goals; run.saves += r.stats.saves;
    if (!r.won) { store.set('cup', null); await finish({won: false, title: 'Knocked out', line: `${them.name} win ${r.score[1]}–${r.score[0]} in the ${ROUNDS[run.round].toLowerCase()}.`, run, you}); return; }
    run.round++; if (run.round === 4) break; store.set('cup', run);
    const left = PERKS.filter(p => !run.perks.includes(p.id)), rand = rng(run.seed + run.round * 77), three = []; while (three.length < 3) three.push(left.splice(rand() * left.length | 0, 1)[0]); stage.attract(you, true);
    const pick = await ui.ask(head(`Through to the ${ROUNDS[run.round].toLowerCase()}`, `${you.name} win ${r.score[0]}–${r.score[1]}. Choose something to take with you.`) + `<div class="perks">${three.map(p => `<button data-v="${p.id}"><b>${p.name}</b><span>${p.note}</span></button>`).join('')}</div>`, {cls: 'panel'}); run.perks.push(pick); store.set('cup', run);
  }
  store.set('cup', null); best.cups++; saveBest(); await finish({won: true, title: 'Champions', line: `${you.name} have won the cup.`, run, you});
}
const ladder = run => `<ol class="ladder">${ROUNDS.map((r, i) => `<li class="${i < run.round ? 'done' : i === run.round ? 'now' : ''}">${r}${i < run.round ? `<small>beat ${team(run.draw[i]).name}</small>` : ''}</li>`).join('')}</ol>`;
async function finish({won, title, line, run, you}) { stage.attract(you, won); sound.play(won ? 'cheer' : 'groan', .9); const v = await ui.ask(`<div class="end">${head(title, line)}<dl><div><dt>Goals</dt><dd>${run.goals}</dd></div><div><dt>Saves</dt><dd>${run.saves}</dd></div><div><dt>Cups won</dt><dd>${best.cups}</dd></div></dl></div><div class="stack"><button class="go" data-v="again" autofocus>${won ? 'Defend it' : 'Try again'}</button><button data-v="back">Main menu</button></div>`, {cls: 'panel', back: true}); if (v === 'again') return cup(); }

/* ---------- quick match ---------- */
async function quick() {
  const you = await chooseTeam('Pick your nation', 'One shootout, winner takes it.'); if (!you) return; const them = await chooseTeam('Pick your opponent', 'Better nations have better keepers.', you.id); if (!them) return; ui.close(); world.setCondition(cfg.sky);
  for (;;) { const r = await shootout({you, them, type: them.keeper, level: clamp((them.rank - .4) / .55, 0, 1)}); stage.attract(you, r.won); const v = await ui.ask(`<div class="end">${head(r.won ? `${you.name} win` : `${them.name} win`, `${r.score[0]}–${r.score[1]} on penalties.`)}<dl><div><dt>Goals</dt><dd>${r.stats.goals}</dd></div><div><dt>Saves</dt><dd>${r.stats.saves}</dd></div><div><dt>Perfect strikes</dt><dd>${r.stats.perfect}</dd></div></dl></div><div class="stack"><button class="go" data-v="again" autofocus>Rematch</button><button data-v="back">Main menu</button></div>`, {cls: 'panel', back: true}); ui.close(); if (v === 'back') return; }
}

/* ---------- hot streak and the daily ---------- */
const SPOTS = [[-2.95, .55], [2.95, .55], [-2.9, 1.85], [2.9, 1.85], [-1.7, 2.0], [1.7, 2.0], [-3.1, 1.2], [3.1, 1.2]], GAUNTLET = ['rookie', 'gambler', 'statue', 'showman', 'giant', 'analyst', 'legend'];
function points(s, mult) { const parts = []; let p = 100; if (s.target) { p += 200; parts.push('target'); } if (s.shot.perfect) { p += 100; parts.push('perfect'); } if (s.corner) { p += 50; parts.push('top corner'); } if (s.shot.name === 'PANENKA') { p += 150; parts.push('panenka'); } if (s.sent) { p += 25; parts.push('wrong way'); } return {p: p * mult, parts}; }
async function arcade({daily}) {
  const you = nation(), kit = you.kit, day = new Date(), key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, seed = daily ? [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0 : Math.random() * 1e9 | 0, rand = rng(seed); const total = 10, marks = []; let score = 0, lives = 3, streak = 0, top = 0, shot = 0, goals = 0; ui.close(); world.setCondition(daily ? SKIES[seed % 4] : cfg.sky); document.body.dataset.state = 'match';
  while (daily ? shot < total : lives > 0) {
    const tier = daily ? Math.min(6, (shot * .7 | 0)) : Math.min(6, goals / 4 | 0), type = daily ? GAUNTLET[(seed + shot * 3) % 7 > tier ? Math.min(tier, 6) : (seed + shot * 3) % 7] : GAUNTLET[tier], K = KEEPERS[type], level = daily ? shot / 11 : clamp((goals - 4) / 30, 0, 1), mult = Math.min(8, 1 + (streak / 3 | 0)), [x, y] = SPOTS[rand() * SPOTS.length | 0], r = clamp(.62 - shot * .012, .36, .62), who = shot % 5, moving = !daily && goals > 12 && rand() < .5;
    const hud = () => ui.arcade({score, lives: daily ? null : lives, max: 3, mult: Math.min(8, 1 + (streak / 3 | 0)), left: daily ? `${Math.min(shot + 1, total)} of ${total}` : ''}); hud(); let gained = 0;
    const s = await stage.play({mode: 'shoot', quick: true, striker: yourTaker(you, kit, who), keeper: goalie(keeperKit(kit, kit), type, last(K.name)), type, level, history: marks.slice(-6), stakes: {level: daily ? shot / 14 : lives === 1 ? .7 : .2, text: ''}, mods: combine(), seed: rand() * 1e9 | 0, target: {x: moving ? Math.sign(x) * 1.7 : x, x0: Math.sign(x) * 1.7, y, r, move: moving ? 1.5 : 0}, tag: `<b>${K.name}</b> ${K.title}`, cinematic: null, onresult: q => { if (q.mine) { const g = points(q, mult); gained = g.p; score += g.p; streak++; goals++; best.goals++; top = Math.max(top, streak); if (!daily && streak % 10 === 0 && lives < 3) lives++; } else { streak = 0; lives--; } hud(); if (gained) ui.pop(gained); }});
    marks.push({x: s.shot.x, ok: s.mine, target: s.target, perfect: s.shot.perfect}); shot++;
  }
  const k = daily ? 'daily' : 'streak', prev = daily ? store.get('daily', {}) : {}, was = daily ? (prev.key === key ? prev.score : 0) : best.streak, record = score > was; if (daily) { if (record) store.set('daily', {key, score, marks}); } else if (record) best.streak = score; saveBest(); stage.attract(you, record); sound.play(record ? 'cheer' : 'groan', .8);
  const grid = marks.map(m => m.target ? '🎯' : m.ok ? (m.perfect ? '🟢' : '⚽') : '❌').join(''), text = daily ? `Top Pens daily ${key}\n${score.toLocaleString()} points\n${grid}` : `Top Pens hot streak\n${score.toLocaleString()} points, ${goals} goals, best run ${top}`;
  for (;;) { const v = await ui.ask(`<div class="end">${head(score.toLocaleString(), record && was ? `New best. You had ${was.toLocaleString()}.` : daily ? `Daily ten, ${key}` : `Your best is ${Math.max(was, score).toLocaleString()}.`)}<dl><div><dt>Goals</dt><dd>${goals}</dd></div><div><dt>Longest run</dt><dd>${top}</dd></div><div><dt>Targets hit</dt><dd>${marks.filter(m => m.target).length}</dd></div></dl></div><div class="stack"><button class="go" data-v="again" autofocus>${daily ? 'Play it again' : 'Go again'}</button><button data-v="share">Share score</button><button data-v="back">Main menu</button></div>`, {cls: 'panel', back: true}); if (v === 'share') { await share(text); continue; } ui.close(); if (v === 'again') return arcade({daily}); return; }
}
async function share(text) {
  const full = self === top ? `${text}\n${location.origin}${location.pathname}` : text;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({text: full}); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(full); ui.toast('Copied to your clipboard'); } catch { ui.toast('Could not share from this browser'); }
}

/* ---------- training ---------- */
async function training() {
  const v = await ui.ask(head('Training', 'No score, no pressure. Take on any keeper, or go in goal.') + `<div class="keepers"><button data-v="save" class="gk"><b>Go in goal</b><span>Face a run of penalties that get harder.</span></button>${GAUNTLET.map(t => `<button data-v="${t}">${keeperLine(t).replace('<p>', '<span>').replace('</p>', '</span>')}</button>`).join('')}</div><div class="stack"><button data-v="back">Back</button></div>`, {cls: 'panel wide', back: true}); if (v === 'back') return; ui.close(); world.setCondition(cfg.sky); document.body.dataset.state = 'match'; const you = nation(), seen = []; let n = 0, ok = 0;
  for (;;) { ui.arcade({score: ok, left: `from ${n}`}); const base = {level: v === 'save' ? Math.min(1, n * .06) : .3, stakes: {level: 0, text: ''}, history: seen, quick: true, mods: combine(), coach: n < 6, cinematic: null, onresult: s => { n++; if (s.mine) ok++; seen.push({x: s.shot.x}); ui.arcade({score: ok, left: `from ${n}`}); }};
    if (v === 'save') { const T = TEAMS[(n * 5 + 3) % 16], [ka, kb] = kitsFor(you, T), t = theirTaker(T, kb, n); await stage.play({...base, mode: 'save', striker: t, keeper: goalie(keeperKit(ka, kb, 1), null, you.gk), type: 'rookie', tag: `<b>${t.short}</b> ${T.name}`}); }
    else await stage.play({...base, mode: 'shoot', striker: yourTaker(you, you.kit, n % 5), keeper: goalie(keeperKit(you.kit, you.kit), v, last(KEEPERS[v].name)), type: v, tag: `<b>${KEEPERS[v].name}</b> ${KEEPERS[v].title}`}); }
}

/* ---------- menus ---------- */
const head = (h, p) => `<header><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</header>`;
async function chooseTeam(h, p, not) {
  const v = await ui.ask(head(h, p) + `<div class="teams">${TEAMS.filter(t => t.id !== not).map(t => `<button data-v="${t.id}" ${!not && t.id === nation().id ? 'autofocus' : ''}>${shirt(t.kit)}<b>${t.name}</b><small aria-label="Strength ${Math.round(t.rank * 5)} of 5">${'<i class="on"></i>'.repeat(Math.round(t.rank * 5))}${'<i></i>'.repeat(5 - Math.round(t.rank * 5))}</small></button>`).join('')}</div><div class="stack"><button data-v="back">Back</button></div>`, {cls: 'panel wide', back: true}); if (v === 'back') return null; if (!not) { store.set('team', v); stage.attract(team(v)); } return team(v);
}
async function settings() {
  for (;;) {
    const row = (k, name, opts, cur) => `<fieldset><legend>${name}</legend>${opts.map(([v, l]) => `<button data-v="${k}:${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</fieldset>`;
    const v = await ui.ask(head('Settings') + `<div class="opts">${row('quality', 'Graphics', Object.entries(QUALITY).map(([k, q]) => [k, q.label]), world.qname)}${row('sky', 'Conditions', [['night', 'Night'], ['dusk', 'Dusk'], ['rain', 'Rain'], ['day', 'Day']], cfg.sky)}${row('sound', 'Sound', [[true, 'On'], [false, 'Off']], cfg.sound)}${row('replays', 'Replays', [[true, 'On'], [false, 'Off']], cfg.replays)}${row('shake', 'Camera shake', [[true, 'On'], [false, 'Off']], cfg.shake)}</div><div class="stack"><button class="go" data-v="back">Done</button></div><p class="credits">Players from MakeHuman. Movement from the CMU motion capture database, mocap.cs.cmu.edu, funded by NSF EIA-0196217. Sound by JC Sounds, CC BY 4.0. Built with three.js.</p>`, {cls: 'panel', back: true}); if (v === 'back') return; const [k, x] = v.split(':'); cfg[k] = x === 'true' ? true : x === 'false' ? false : x; saveCfg(); if (k === 'quality') { world.adapt = 1; world.setQuality(x); } if (k === 'sky') world.setCondition(x); if (k === 'sound') { sound.unlock(); sound.mute(!cfg.sound); }
  }
}
async function menu() {
  document.body.dataset.state = 'menu'; ui.clear(); if (world.condId !== cfg.sky) world.setCondition(cfg.sky); stage.attract(nation()); const run = store.get('cup', null), d = store.get('daily', {}), now = new Date(), key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const item = (v, b, s, c = '') => `<button class="${c}" data-v="${v}" ${c ? 'autofocus' : ''}><b>${b}</b><span>${s}</span></button>`;
  const v = await ui.ask(`<h1 class="mark">Top Pens</h1><nav>${item('cup', 'Cup run', run ? `Continue: ${team(run.team).name}, ${ROUNDS[run.round].toLowerCase()}` : best.cups ? `${best.cups} won` : 'Four shootouts to win it', 'lead')}${item('streak', 'Hot streak', best.streak ? `Best ${best.streak.toLocaleString()}` : 'Three lives, hit the targets')}${item('daily', 'Daily ten', d.key === key ? `Today ${d.score.toLocaleString()}` : 'Same ten penalties for everyone')}${item('quick', 'Quick match', 'Any nation against any other')}${item('training', 'Training', 'Learn every keeper')}</nav><button class="quiet" data-v="settings">Settings</button>`, {cls: 'home'}); sound.unlock();
  await ({cup, quick, training, settings, streak: () => arcade({}), daily: () => arcade({daily: true})})[v]();
}

/* ---------- loop ---------- */
let prev = 0, slow = 0, count = 0, sum = 0;
function frame(t) {
  requestAnimationFrame(frame); const real = Math.min(.05, (t - prev) / 1000 || .016), raw = t - prev; prev = t; if (document.hidden) return; stage.tick(real); if (raw < 250) { sum += raw; if (++count === 50) { tune(sum / count); sum = count = 0; } }
}
// Keep it smooth: give up resolution first, then step the quality down.
function tune(ms) { if (cfg.quality) { if (ms > 24 && (world.adapt ?? 1) > .6) { world.adapt = Math.max(.6, (world.adapt ?? 1) - .1); world.resize(); } return; } if (ms > 21) { if (++slow < 2) return; slow = 0; if ((world.adapt ?? 1) > .75) { world.adapt = (world.adapt ?? 1) - .125; world.resize(); } else { const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(world.qname); if (i > 0) { world.adapt = 1; world.setQuality(order[i - 1]); } else if (world.adapt > .5) { world.adapt -= .125; world.resize(); } } } else slow = 0; }

async function pauseMenu() { $('#pause').blur(); if (stage.paused || !['match'].includes(document.body.dataset.state) || !$('#screen').hidden) return; stage.paused = true; sound.mix({crowd: .15}); const v = await ui.ask(head('Paused') + `<div class="stack"><button class="go" data-v="on" autofocus>Resume</button><button data-v="quit">Leave match</button></div>`, {cls: 'panel over', back: true}).catch(() => 'on'); ui.close(); stage.paused = false; if (v === 'quit') stage.abort(QUIT); }
async function main() {
  const bar = $('#load i'); try { await world.load(f => { bar.style.transform = `scaleX(${f})`; }); await document.fonts.ready; } catch (e) { document.body.dataset.state = 'failed'; throw e; }
  world.resize(); addEventListener('resize', () => { world.resize(); if (stage.paused) world.render(0, 0); }); $('#pause').addEventListener('click', pauseMenu); addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) pauseMenu(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pauseMenu(); if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
  stage.attract(nation()); if (!manual) requestAnimationFrame(frame); globalThis.__tp = {world, stage, ui, input, sound, step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) stage.tick(dt); }}; document.body.dataset.state = 'menu';
  for (;;) try { await menu(); } catch (e) { if (e !== QUIT) throw e; }
}
main();
