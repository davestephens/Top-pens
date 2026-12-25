// Plays out a single penalty: input, slow motion, cameras, celebration and replay.
import * as THREE from 'three';
import {Penalty, newKeeper, planKeeper, planTaker, KEEPERS, PERFECT, STEP, SPOT, R, GOAL, clamp, lerp, smooth, rng, stakes} from './sim.js';

import {crowdColour} from './teams.js';
import {qrot, qaxis, mix3} from './rig.js';

const RUN = 2.05, NET = 1 / 120;

export class Stage {
  constructor(world, input, sound, ui) {
    Object.assign(this, {w: world, in: input, snd: sound, ui}); this.phase = 'idle'; this.clock = 0; this.acc = 0; this.netAcc = 0; this.frames = []; this.cam = {p: [0, 3, 24], l: [0, 1, 0], f: 30}; this.ringMesh(); this.keys = {}; this.kb = {on: false, x: 0, y: 1, curve: 0, t: null};
    input.handlers = {press: p => this.press(p), drag: p => this.drag(p), flick: f => this.flick(f), tap: () => {}};
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
  }
  ringMesh() {
    const g = new THREE.RingGeometry(.86, 1, 48), m = new THREE.MeshBasicMaterial({color: 0xd6ff3c, transparent: true, side: THREE.DoubleSide, depthWrite: false}); m.color.multiplyScalar(2.2); this.target = new THREE.Group(); const a = new THREE.Mesh(g, m), b = new THREE.Mesh(new THREE.CircleGeometry(.84, 40), new THREE.MeshBasicMaterial({color: 0xd6ff3c, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false})), c = new THREE.Mesh(new THREE.RingGeometry(.30, .38, 32), m); this.target.add(a, b, c); this.target.visible = false; this.w.scene.add(this.target);
  }
  /* o: {mode, striker: {body, kit, number, name, end, clip}, keeper: {body, kit, name}, type, level, history, stakes, mods, target, cinematic, seed, quick} */
  play(o) {
    this.o = o; const w = this.w, rand = this.rand = rng(o.seed ?? (Math.random() * 1e9 | 0)), T = KEEPERS[o.type]; this.mods = {focus: 1, steady: 1, pace: 1, calm: 1, spring: 1, gloves: .32, sense: 0, ...o.mods}; const press = clamp((o.stakes?.level ?? 0) * this.mods.calm, 0, 1); this.press01 = press;
    const S = w.setStriker(o.striker.body, o.striker.kit, o.striker.number, o.striker.name), K = w.setKeeper(o.keeper.body, o.keeper.kit, 1, o.keeper.name); S.p.root.visible = K.p.root.visible = true;
    const clip = o.striker.clip ?? ['kick_drive', 'kick_place', 'kick_power'][rand() * 3 | 0]; S.begin(clip, o.striker.end ?? 'slide', RUN);
    let k; if (o.mode === 'shoot') { const plan = planKeeper(o.type, {level: o.level, history: o.history || [], rand}); k = newKeeper({size: T.size, spring: plan.spring, hands: T.hands}); this.pen = new Penalty({mode: 'shoot', runup: RUN, keeper: k, plan, rand, pressure: press, mods: this.mods}); }
    else { k = newKeeper({spring: 1.02 * this.mods.spring, hands: 1.05}); this.pen = new Penalty({mode: 'save', runup: RUN, keeper: k, rand, mods: this.mods}); this.shoot = {at: 1.7 + rand() * 1.1}; }
    this.k = k; K.begin(k); K.onland = () => { this.snd.play('land', .5); w.goal.wake(1); }; w.goal.reset(); w.goal.material.opacity = 1; w.setTrail(0xffffff, 0); w.ball.quaternion.identity(); w.placeBall([0, R, SPOT], [0, 0, 0], 0);
    this.frames.length = 0; this.seen = 0; this.acc = 0; this.phase = 'ready'; this.pressed = false; this.pt = 0; this.real = 0; this.scale = 1; this.sentKick = false; this.shown = false; this.kb.on = false; this.kb.x = 0; this.kb.y = 1; this.kb.curve = 0; this.kb.t = null; this.told = null; this.sense = o.mode === 'save' && rand() < this.mods.sense; this.hitStop = 0; this.replay = null; w.dof = 0;
    this.target.visible = !!o.target; if (o.target) this.target.position.set(o.target.x, o.target.y, .02); this.cut = true; this.ui.stage(this, 'ready'); this.cine = o.cinematic; this.outcome = null; this.aimed = null; return new Promise((ok, no) => { this.resolve = ok; this.reject = no; });
  }
  get shooting() { return this.o?.mode === 'shoot'; }
  /* ---- input ---- */
  press(p) { this.snd.unlock(); if (this.phase === 'ready' && this.shooting) this.pressed = true; else if (this.phase === 'after' && this.pt > .4 || this.phase === 'celebrate' && this.pt > .3 || this.phase === 'replay' && this.pt > .3) this.skip = true; this.dragX = p.x; }
  start() { if (this.phase !== 'ready') return; this.phase = 'run'; this.pt = 0; this.ui.stage(this, 'run'); this.snd.play('whistle', .4); }
  drag(P) { if (this.phase === 'ready' && !this.shooting) { const p = P[P.length - 1]; this.k.x = clamp(this.k.x - (p.x - this.dragX) / p.w * 5, -.95, .95); this.dragX = p.x; } }
  flick(f) {
    if (this.shooting && this.phase === 'run') { const g = this.w.toGoal(f.nx, f.ny); if (!g) return; this.in.learn(f.v); this.strike(g, f.power, f.curve); }
    else if (!this.shooting && this.phase === 'ready' && Math.abs(f.dy) < Math.abs(f.dx) * 1.2) return;
    else if (!this.shooting && ['run', 'flight'].includes(this.phase)) { // dive from the keeper's own position towards where the flick points
      const g = this.w.toGoal(f.nx, f.ny); if (g) this.dive(g[0], g[1]); }
  }
  strike(g, power, curve, rushed) { let [x, y] = g; const hw = GOAL.w / 2, m = .34; if (Math.abs(x) > hw - .16 && Math.abs(x) < hw + m) x = Math.sign(x) * (hw - .16); if (y > GOAL.h - .16 && y < GOAL.h + m) y = GOAL.h - .16; y = clamp(y, .13, 5); if (this.pen.strike({x, y, power, curve, rushed})) { this.aimed = [x, y]; navigator.vibrate?.(10); } }
  dive(x, y) { if (this.pen.save([clamp(x, -4, 4), clamp(y, .1, 2.6)])) { this.aimed = [x, y]; navigator.vibrate?.(12); } }
  key(e, down) {
    if (e.target.closest?.('button,input,select') || !this.o || this.phase === 'idle' || this.paused) return; const c = e.code, dir = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[c]; if (dir) { this.keys[c] = down; this.kb.on = true; e.preventDefault(); return; }
    const zones = {KeyQ: [-1, 1], KeyW: [0, 1], KeyE: [1, 1], KeyA: [-1, 0], KeyS: [0, 0], KeyD: [1, 0]}[c];
    if (!this.shooting && zones && down && !e.repeat && ['run', 'flight'].includes(this.phase)) { this.dive(-zones[0] * 2.95, zones[1] ? 1.75 : .4); return; }
    if (this.shooting && down && (c === 'KeyA' || c === 'KeyD')) { this.kb.curve = clamp(this.kb.curve + (c === 'KeyA' ? -.25 : .25), -1, 1); this.kb.on = true; }
    if (c !== 'Space') return; e.preventDefault(); if (e.repeat) return; this.snd.unlock();
    if (down) { if (this.phase === 'ready' && this.shooting) { this.start(); this.kb.on = true; } else if (this.phase === 'run' && this.shooting) this.kb.t = this.real; else if (!this.shooting && ['run', 'flight'].includes(this.phase) && this.kb.on) this.dive(this.kb.x, this.kb.y); else this.press({x: 0}); }
    else if (this.kb.t != null && this.phase === 'run') { const p = clamp((this.real - this.kb.t) / .85, 0, 1); this.strike([this.kb.x, this.kb.y], p, this.kb.curve); this.kb.t = null; }
  }
  // Walk away from whatever is happening.
  abort(why) { const no = this.reject; this.reject = this.resolve = null; this.phase = 'idle'; this.target.visible = false; this.replay = null; this.w.dof = 0; this.ui.stage(this, 'end'); no?.(why); }
  pause(seconds) { return new Promise((ok, no) => { this.timer = {left: seconds, ok}; this.reject = no; }); }
  // Behind the menus: a player waiting on the pitch. won is undefined in ordinary menus, true or false after a match.
  attract(T, won) { this.scene('hero', {body: won === undefined ? 'f1' : 'f2', kit: T.kit, number: 10, name: T.squad[0].toUpperCase()}, won === undefined ? 'idle2' : won ? 'jumparound' : 'upset'); }
  // The taker looking down at the goal, name and number to camera.
  lineup(who) { this.scene('back', who, 'idle'); }
  scene(shot, who, clip) {
    const w = this.w; if (this.phase !== 'attract' || this.show?.shot !== shot) this.cut = true; this.phase = 'attract'; this.pen = null; this.target.visible = false; if (this.show?.clip !== clip || this.show?.shot !== shot) this.showAt = this.clock; this.show = {shot, clip}; const S = w.setStriker(who.body, who.kit, who.number, who.name); S.mood = {}; S.p.root.position.set(shot === 'hero' ? 0 : .1, 0, shot === 'hero' ? 7.2 : 12.4); S.p.root.rotation.y = shot === 'hero' ? clip === 'jumparound' ? .7 : .12 : Math.PI; w.stadium.colours(crowdColour(who.kit), w.keeper && shot === 'back' ? w.stadium.u.uAway.value : 0x2050b0);
    if (w.keeper) w.keeper.p.root.visible = shot === 'back' && !!w.keeper.k && !w.keeper.k.dive; w.stadium.open(false); w.goal.material.opacity = 1; w.goal.reset(); w.setTrail(0xffffff, 0); w.placeBall(shot === 'hero' ? [.62, R, 7.5] : [0, R, SPOT], [0, 0, 0], 0); this.in.clear();
  }
  #attract(real) {
    const w = this.w, S = w.striker, C = S.M.clips[this.show.clip], u = this.clock - this.showAt, por = w.portrait, hero = this.show.shot === 'hero'; this.clock += real; const up = this.show.clip === 'upset', t = up ? Math.min(1 + u * .7, C.dur - .05) : Math.abs((u * (this.show.clip === 'idle2' || this.show.clip === 'idle' ? .55 : .9) + C.dur) % (2 * C.dur) - C.dur) * .98 + .01, q = S.M.sample(this.show.clip, t), b = S.M.sample(this.show.clip, up ? 1 : .01).root;
    S.rig.set({root: [(q.root[0] - b[0]) * .6, q.root[1], (q.root[2] - b[2]) * .6], q: q.q}, S.M.ref); if (hero && !up) S.rig.look([Math.sin(u * .31) * .9 + .3, 1.65, 4], .55); if (this.show.clip.startsWith('idle')) { if (hero) S.stance(1, this.clock); else S.relax(.85); } const grip = this.show.clip === 'jumparound' ? .95 : .34; for (const h of ['l', 'r']) { if (!this.show.clip.startsWith('idle')) S.rig.calm(h, .8); S.rig.fingers(h, grip); } S.expression(real, up ? {sad: 1} : this.show.clip === 'jumparound' ? {shout: .9} : {}, this.clock); S.commit();
    const d = Math.sin(u * .22) * .28; let P, L, F; if (hero) { P = por ? [.1 + d, 1.25, 11.6] : [-.55 + d, 1.18, 11.2]; L = por ? [0, .42, 7.2] : [-.95, 1.08, 7.2]; F = por ? 46 : 30; w.front = 1; w.dof = .7; w.focus = P[2] - 7.2; } else { P = por ? [.5 + d * .4, 1.9, 16.2] : [.95 + d * .5, 1.75, 16.4]; L = por ? [0, .55, 6] : [.05, .95, 6]; F = por ? 40 : 26; w.front = 1; w.dof = .3; w.focus = 4.2; }
    if (this.show.clip === 'jumparound' && hero) { L[1] += .12; F += 3; } this.#move(P, L, F, real, 3); w.view(this.cam.p, this.cam.l, this.cam.f); w.post.final.uniforms.focusFx.value = 0; w.mood = {cheer: this.show.clip === 'jumparound' ? 1 : 0, sad: 0, clap: .3, flash: this.show.clip === 'jumparound' ? 2 : .25}; this.snd.mix({crowd: .34}); w.render(real, real);
  }
  /* ---- main update ---- */
  tick(real) {
    if (this.paused) return; if (!this.opts?.shake) this.w.shake = 0; if (this.timer && (this.timer.left -= real) <= 0) { const t = this.timer; this.timer = this.reject = null; t.ok(); } if (this.phase === 'attract') return this.#attract(real); if (!this.pen) return; this.pt += real; this.real += real; const p = this.pen, w = this.w, tc = p.toContact; let s = 1;
    if (this.phase === 'ready') { s = 0; this.clock += real; if (this.pressed && this.pt > .25) { this.pressed = false; this.start(); } if (!this.shooting && this.pt > this.shoot.at) { p.taker = planTaker({level: this.o.level, rand: this.rand, keeperX: this.k.x}); this.start(); } }
    if (this.phase === 'run') {
      // Time stretches over the last strides so you can watch the keeper and pick your moment.
      const f = this.mods.focus * lerp(1.12, .82, this.press01), slow = lerp(1, .30 / f, smooth((.62 - tc) / .16)); s = this.shooting ? p.flick ? .8 : slow : lerp(1, .62, smooth((.45 - tc) / .2));
    }
    if (this.phase === 'flight') { const b = p.ball, late = (this.o.stakes?.level ?? 0) > .75 && !p.result && b.p[2] < 3.2 && b.p[2] > -.2; s = this.shooting ? late ? .28 : .82 : p.keeper.dive ? late ? .34 : .62 : lerp(.36, .22 + .24 * this.o.level, .5) / this.mods.focus * (p.ball.t < .32 ? 1 : 1.6); if (p.ball.t < .012) s = .12; }
    if (['after', 'celebrate'].includes(this.phase)) s = p.t - p.resultAt < .22 && (this.o.stakes?.level ?? 0) > .5 ? .35 : 1;
    this.scale = lerp(this.scale, s, 1 - Math.exp(-real * (s < this.scale ? 16 : 11))); let dt = real * this.scale;
    if (this.phase === 'replay') return this.#replay(real);
    if (this.phase !== 'ready' && this.phase !== 'idle') {
      this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; if (this.phase === 'run' && this.shooting && !p.flick && p.toContact <= STEP * 1.5 && this.in.pts) { const f = this.in.read(); if (f) { const g = this.w.toGoal(f.nx, f.ny); if (g) this.strike(g, f.power, f.curve, true); this.in.pts = null; } } p.step(STEP); this.#events(); } this.clock += dt;
    }
    if (this.keys.ArrowLeft || this.keys.ArrowRight || this.keys.ArrowUp || this.keys.ArrowDown) { const v = real * 5.4, q = this.shooting ? 1 : -1; if (this.phase === 'ready' && !this.shooting) this.k.x = clamp(this.k.x + ((this.keys.ArrowLeft ? 1 : 0) - (this.keys.ArrowRight ? 1 : 0)) * real * 1.6, -.95, .95); else { this.kb.x = clamp(this.kb.x + ((this.keys.ArrowRight ? v : 0) - (this.keys.ArrowLeft ? v : 0)) * q, -3.9, 3.9); this.kb.y = clamp(this.kb.y + ((this.keys.ArrowUp ? v : 0) - (this.keys.ArrowDown ? v : 0)) * .7, .15, 2.7); } }
    this.#pose(dt); this.#net(dt); if (this.phase !== 'ready') this.#record(); this.#flow(); this.#camera(real); this.#mood(real); this.#overlay(); w.render(dt, real);
  }
  #pose(dt) {
    const p = this.pen, w = this.w, b = p.ball; if (p.taker && p.mode === 'save') w.striker.tell = p.taker.tell; w.striker.update(p, dt, this.clock, b.p); if (p.mode === 'save' && !p.shot && p.taker) this.#tell(p);
    w.keeper.update(p, dt, this.clock, b.p); if (b.held && w.keeper.ballPoint && p.result === 'save') b.p = w.keeper.ballPoint; w.placeBall(b.p, b.v[0] || b.v[2] ? [b.w[0] * .25 + b.v[2] / R * .35, b.w[1] * .5, -b.v[0] / R * .3] : [0, 0, 0], dt); if (!p.result) w.keeper.ballPoint = null;
  }
  // The taker's hips and eyes give him away, if you are watching. Good ones lie.
  #tell(p) { const s = this.w.striker, a = smooth((.75 - p.toContact) / .4) * p.taker.tell; if (!a) return; const r = s.rig, q = -a * .28; r.nudge('spine_02', [0, Math.sin(q / 2), 0, Math.cos(q / 2)]); r.look(s.local([p.taker.tell * 3.2, 1, 0]), .55 * Math.abs(a)); s.commit(); }
  #net(dt) { const g = this.w.goal; this.netAcc += dt; let n = 0; while (this.netAcc >= NET && n++ < 6) { this.netAcc -= NET; const b = this.pen.ball.p, K = this.w.keeper.B, C = []; if (b[2] < .2) C.push([b[0], b[1], b[2], R + .025]); if (K && K.pelvis[2] < 1 && K.dive) for (const q of [K.l, K.r, K.pelvis]) if (Math.abs(q[0]) > 3.3) C.push([q[0], q[1], q[2], .2]); if (C.length) g.wake(1.5); g.step(NET, C); } if (n > 6) this.netAcc = 0; }
  #events() {
    const p = this.pen, w = this.w; for (; this.seen < p.events.length; this.seen++) {
      const e = p.events[this.seen], big = this.o.stakes?.level ?? 0;
      if (e.type === 'kick') { this.phase = 'flight'; this.pt = 0; const s = e.shot; this.snd.play(s.chip ? 'chip' : Math.abs(s.curve) > .45 ? 'finesse' : 'drive', .75 + .4 * s.power, .92 + s.power * .15); w.shake = .35 + s.power * .6; w.setTrail(s.perfect ? 0xd6ff3c : s.name === 'KNUCKLEBALL' ? 0x9ad8ff : 0xdfe8ff, s.power > .5 || s.perfect ? (s.perfect ? .5 : .22) : 0); this.ui.stage(this, 'kick'); }
      if (e.type === 'post') { this.snd.play('post', clamp(e.speed / 14, .4, 1.2)); w.shake = 1.1; w.goal.wake(2); } if (e.type === 'touch') { this.snd.play('save', clamp(e.speed / 14, .3, 1)); w.shake = .8; } if (e.type === 'catch') this.snd.play('save', 1); if (e.type === 'net') { this.snd.play(e.speed > 9 ? 'net' : 'soft', 1); w.shake = 1.0; } if (e.type === 'sidenet') this.snd.play('soft', .8); if (e.type === 'bounce') this.snd.play('land', .15);
    }
  }
  #flow() {
    const p = this.pen, o = this.o; if (p.result && this.phase === 'flight') { this.phase = 'after'; this.pt = 0; this.skip = false; const mine = this.shooting === (p.result === 'goal'), big = o.stakes?.level ?? 0; this.mine = mine; this.snd.play(mine ? 'cheer' : 'groan', .65 + big * .35); if (mine) navigator.vibrate?.([30, 40, 60]); this.ui.stage(this, 'result'); this.early = o.onresult?.(this.summary()); }
    const hold = o.quick ? 1.15 : 1.5; if (this.phase === 'after' && (this.pt > hold || this.skip)) { this.skip = false; if (this.cine) { this.phase = 'celebrate'; this.pt = 0; this.cut = true; this.ui.stage(this, 'celebrate'); } else this.#finish(); }
    if (this.phase === 'celebrate' && (this.pt > 3.1 || this.skip)) { this.skip = false; if (this.cine === 'full') this.#startReplay(); else this.#finish(); }
  }
  summary() { return this.outcome ??= this.#sum(); }
  #sum() { const p = this.pen, s = p.shot, cross = {x: s.x, y: s.y}; return {result: p.result, shot: s, touched: p.keeper.touched, mine: this.shooting === (p.result === 'goal'), corner: Math.abs(s.x) > 2.5 && s.y > 1.6, cross, keeperMoved: p.keeper.dive?.dir, sent: p.result === 'goal' && p.keeper.dive && Math.abs(s.x) > .9 && Math.sign(s.x) !== p.keeper.dive.dir, target: this.o.target ? Math.hypot(s.x - this.o.target.x, s.y - this.o.target.y) < this.o.target.r + .11 : false, commit: p.commitT, dive: p.keeper.dive, post: p.ball.events.some(e => e.type === 'post')}; }
  #finish() { this.phase = 'idle'; this.target.visible = false; this.w.dof = 0; this.ui.stage(this, 'end'); const r = this.resolve; this.resolve = this.reject = null; r?.(this.summary()); }
  /* ---- replay ---- */
  #record() { const w = this.w, p = this.pen, n = 8 + w.striker.stride + w.keeper.stride; if (p.toContact > 1.1 || this.frames.length > 460) return; const f = new Float32Array(n), q = w.ball.quaternion, b = p.ball.p; f.set([p.t, b[0], b[1], b[2], q.x, q.y, q.z, q.w]); w.keeper.save(f, w.striker.save(f, 8)); this.frames.push(f); }
  keeperAt(A) { const o = 8 + this.w.striker.stride + this.w.keeper.rig.q.length * 4; return [A[o] + A[o + 3], A[o + 1], A[o + 2]]; }
  #startReplay() {
    const p = this.pen, x = p.shot.x, side = Math.sign(x) || 1, goal = p.result === 'goal', shots = [
      {name: 'net', from: -.35, to: .75, slow: .30, dof: .55, cam: b => [[-side * 1.9, .62, -3.5], [lerp(0, x, .55), .95, lerp(6, .4, smooth((b.t - p.runup) / .4))], 40]},
      {name: 'low', from: -.75, to: .35, slow: .34, dof: .8, cam: b => [[1.75, .30, 12.6], [lerp(0, b.p[0], .6), .45 + b.p[1] * .35, lerp(SPOT, b.p[2], .55)], 38]},
      {name: 'post', from: -.10, to: .85, slow: .28, dof: .5, cam: b => [[side * 4.9, .75, 2.4], mix3([b.k[0], b.k[1] + .15, .3], b.p, .55 * smooth((6 - b.p[2]) / 5)), this.w.portrait ? 62 : 46]},
      {name: 'ball', from: -.05, to: .55, slow: .30, dof: .2, cam: b => [[b.p[0] * .85 + .25, b.p[1] + .42, b.p[2] + 2.1], [x * .8, 1, -1.2], 52]}];
    const a = p.shot.chip || p.keeper.touched ? 2 : Math.abs(p.shot.curve) > .4 ? 3 : 0; this.replay = {list: [shots[1], shots[a]], i: 0, t: p.runup + shots[1].from, base: p.runup}; this.phase = 'replay'; this.pt = 0; this.cut = true; this.w.stadium.open(false); this.w.goal.reset(); this.w.goal.material.opacity = 1; this.w.setTrail(0, 0); this.ui.stage(this, 'replay');
  }
  #replay(real) {
    const R_ = this.replay, w = this.w, F = this.frames, sh = R_.list[R_.i], end = Math.min(this.replay.base + (this.pen.resultAt - this.replay.base) + sh.to, F[F.length - 1][0] - .02), dt = real * sh.slow; R_.t += dt;
    if (this.skip || R_.t > end || F.length < 4) { this.skip = false; if (++R_.i >= R_.list.length || F.length < 4) return this.#finish(); R_.t = R_.base + R_.list[R_.i].from; this.cut = true; w.goal.reset(); this.ui.stage(this, 'cut'); return; }
    let i = R_.k ?? 0; if (i >= F.length - 1 || F[i][0] > R_.t) i = 0; while (i < F.length - 2 && F[i + 1][0] < R_.t) i++; R_.k = i; const A = F[i], B = F[i + 1], u = clamp((R_.t - A[0]) / (B[0] - A[0] || 1), 0, 1), b = {t: R_.t, k: this.keeperAt(A), p: [1, 2, 3].map(k => lerp(A[k], B[k], u))};
    w.ball.position.set(...b.p); w.ball.quaternion.set(A[4], A[5], A[6], A[7]).slerp(new THREE.Quaternion(B[4], B[5], B[6], B[7]), u); const o = w.striker.load(A, 8, B, 8, u); w.keeper.load(A, o, B, o, u); w.keeper.p.face({grit: 1}); this.netAcc += dt; while (this.netAcc >= NET) { this.netAcc -= NET; const C = b.p[2] < .2 ? [[...b.p, R + .025]] : []; if (C.length) w.goal.wake(1.5); w.goal.step(NET, C); }
    const [p, l, f] = sh.cam(b); this.#move(p, l, f, real, 9); w.front = 1; w.dof = sh.dof; w.focus = Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]); this.in.clear(); w.view(this.cam.p, this.cam.l, this.cam.f); this.#mood(real); w.render(dt, real);
  }
  /* ---- cameras ---- */
  #move(p, l, f, dt, rate) { const c = this.cam, k = this.cut ? 1 : 1 - Math.exp(-dt * rate); this.cut = false; for (let i = 0; i < 3; i++) { c.p[i] = lerp(c.p[i], p[i], k); c.l[i] = lerp(c.l[i], l[i], k); } c.f = lerp(c.f, f, k); }
  // Choose a lens that always fits the goal, whatever the shape of the screen.
  fit(dist, width, min) { return Math.max(min, 2 * Math.atan(width / 2 / dist / this.w.camera.aspect) * 180 / Math.PI); }
  #camera(dt) {
    const w = this.w, p = this.pen, b = p.ball.p, por = w.portrait; let P, L, F, rate = 5; w.stadium.open(!this.shooting && ['ready', 'run', 'flight', 'after'].includes(this.phase)); w.dof = 1.3; w.front = 0; w.focus = 24;
    if (this.phase === 'celebrate') { // whoever won the duel gets the close-up
      const scorer = p.result === 'goal', a = scorer ? w.striker : w.keeper, e = a.p.root, q = a.rig.pos('spine_03'), c = Math.cos(e.rotation.y), s = Math.sin(e.rotation.y), x = e.position.x + q[0] * c + q[2] * s, z = e.position.z - q[0] * s + q[2] * c; const u = this.pt;
      const f = qrot(qaxis(0, 1, 0, e.rotation.y), qrot(a.rig.world('spine_02'), [0, 0, 1])), k = 1 / (Math.hypot(f[0], f[2]) || 1), fx = f[0] * k, fz = f[2] * k, far = 4.5 - u * .3;
      P = scorer ? [x + fx * far - fz * 1.3, .75 + q[1] * .3, z + fz * far + fx * 1.3] : [x + 1.4 - u * .5, .8 + q[1] * .3, z + 4.1 - u * .2]; L = [x, q[1] * .92 + .06, z]; F = por ? 48 : 30; w.front = 1; w.dof = .75; w.focus = Math.hypot(P[0] - x, P[1] - q[1], P[2] - z); rate = 7;
    } else if (this.shooting) {
      const run = this.phase === 'run' ? smooth(p.t / RUN) : this.phase === 'ready' ? 0 : 1, fl = ['flight', 'after'].includes(this.phase) ? smooth(p.ball.t / .7) : 0, sway = this.press01 * .10 * (1 - fl), t = this.clock, z = lerp(20.6, 19.0, run) - fl * 1.6; const intro = this.phase === 'ready' && !this.o.quick ? Math.exp(-this.pt * 2.1) : 0;
      P = [(por ? .55 : 1.0) + Math.sin(t * 1.1) * sway + intro * 4, (por ? 3.7 : 3.05) + Math.sin(t * 1.7) * sway * .5 + intro * 1.4, z]; L = [lerp(.08, b[0] * .16, fl), por ? .2 : lerp(.12, .5, fl), 0]; F = this.fit(z, por ? 8.7 : 13.4, por ? 30 : 27); rate = this.phase === 'ready' ? 6 : 9;
    } else {
      // A long lens from well behind the goal, so the taker is big enough to read.
      const d = por ? 22 : 18; P = [this.k.x * .2, por ? 7.4 : 5.7, -d]; L = [this.k.x * .05, por ? 2.6 : 1.95, 0]; F = this.fit(d, por ? 8.3 : 8.6, 16); w.goal.material.opacity = lerp(w.goal.material.opacity, .26, .2); rate = 6;
    }
    this.#move(P, L, F, dt, rate); w.view(this.cam.p, this.cam.l, this.cam.f);
  }
  #mood(real) {
    const p = this.pen, lvl = this.o.stakes?.level ?? 0, after = ['after', 'celebrate', 'replay'].includes(this.phase), focus = this.phase === 'run' && this.shooting ? smooth((.6 - p.toContact) / .18) * (p.flick ? .3 : 1) : this.phase === 'flight' && !this.shooting && !p.keeper.dive ? .5 : 0; this.focus = lerp(this.focus ?? 0, focus, 1 - Math.exp(-real * 12));
    this.w.post.final.uniforms.focusFx.value = this.focus * .8; this.w.mood = {cheer: after && this.mine ? 1 : 0, sad: after && !this.mine ? 1 : 0, clap: after ? 0 : .35 + lvl * .3, flash: after ? 2.2 : this.phase === 'run' ? .9 : .3};
    this.snd.mix({crowd: after ? .75 : .42 + lvl * .2, pressure: lvl > .75 && !after ? .5 : 0, heart: !after && lvl > .5 ? .5 + this.focus * .5 : this.focus * .45, heartRate: 1.1 + lvl * .4, focus: this.focus * .85});
  }
  /* ---- overlay ---- */
  #overlay() {
    const I = this.in, p = this.pen, w = this.w; I.clear(); const S = (x, y, z) => { const v = w.toScreen(x, y, z); return [(v[0] * .5 + .5) * I.w, (.5 - v[1] * .5) * I.h]; };
    if (this.target.visible) { const o = this.o.target, q = 1 + Math.sin(this.clock * 4) * .04; if (o.move) { o.x = o.x0 + Math.sin(this.clock * o.move) * 1.1; this.target.position.x = o.x; } this.target.scale.setScalar(o.r * q); }
    if (this.shooting && this.phase === 'run' && !p.flick) { const [x, y] = S(0, R, SPOT), [x2] = S(.2, R, SPOT), tc = p.toContact; I.drawRing(x, y, Math.abs(x2 - x), clamp(tc / RUN, 0, 1), tc < PERFECT); }
    if (this.shooting && this.aimed && ['run', 'flight'].includes(this.phase) && (p.flick || p.shot)) { const [x, y] = S(this.aimed[0], this.aimed[1], 0); I.drawMark(x, y, 12, '#d6ff3c', .85, true); }
    if (this.kb.on && ['ready', 'run'].includes(this.phase) && !p.flick && this.shooting || this.kb.on && !this.shooting && ['run', 'flight'].includes(this.phase) && !p.keeper.dive) { const [x, y] = S(this.kb.x, this.kb.y, 0); I.drawMark(x, y, 14, '#fff', .9, true); if (this.kb.t != null) { const g = I.g, k = clamp((this.real - this.kb.t) / .85, 0, 1); g.strokeStyle = k > .86 ? '#ff5a3c' : '#d6ff3c'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + k * 6.283); g.stroke(); } }
    if (!this.shooting && p.shot && !p.result) { const help = clamp(1 - this.o.level * 1.6, 0, 1); if (help > .05 && p.ball.t > .03) { const [x, y] = S(p.shot.x, p.shot.y, 0), k = clamp(1 - p.ball.t / p.shot.travel, 0, 1); I.drawMark(x, y, 16 + 46 * k, '#ff7a45', help * .95); I.drawMark(x, y, 16, '#ff7a45', help * .6); } }
    if (this.sense && !p.shot && this.phase === 'run' && p.toContact < .7 && Math.abs(p.taker.x) > .6) { const g = I.g, [x, y] = S(p.taker.x, 1.1, 0), a = smooth((.7 - p.toContact) / .3) * .32, r = I.h * .2, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(154,216,255,${a})`); q.addColorStop(1, 'rgba(154,216,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    I.drawPath();
  }
}
