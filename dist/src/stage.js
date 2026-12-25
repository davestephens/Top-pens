// Plays out a single penalty: swipe or tap, slow motion, cameras, celebration and replay.
import * as THREE from 'three';
import {Penalty, newKeeper, opposition, flightPath, STEP, SPOT, R, GOAL, clamp, lerp, smooth, rng} from './sim.js';
import {crowdColour} from './teams.js';
import {qrot, qaxis, mix3} from './rig.js';

// Seconds from letting go to contact, and from their taker setting off to contact.
const RUN = {shoot: .7, save: 1.6}, NET = 1 / 120, HW = GOAL.w / 2;

export class Stage {
  constructor(world, input, sound, ui) {
    Object.assign(this, {w: world, in: input, snd: sound, ui}); this.phase = 'idle'; this.clock = 0; this.acc = 0; this.netAcc = 0; this.frames = []; this.cam = {p: [0, 3, 24], l: [0, 1, 0], f: 30}; this.keys = {}; this.kb = {on: false, x: 0, y: 1, t: null}; this.punch = 0;
    input.handlers = {press: p => this.press(p), release: s => this.release(s)};
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
  }
  /* o: {mode, striker: {body, kit, number, name, end, clip}, keeper: {body, kit, name}, level, stakes, cinematic: summary => null | 'short' | 'full', seed, teach, onresult} */
  play(o) {
    this.o = o; const w = this.w, rand = rng(o.seed ?? (Math.random() * 1e9 | 0)), foe = this.foe = opposition(o.level ?? 0), shoot = o.mode === 'shoot'; this.big = o.stakes?.level ?? 0;
    const S = w.setStriker(o.striker.body, o.striker.kit, o.striker.number, o.striker.name), K = w.setKeeper(o.keeper.body, o.keeper.kit, 1, o.keeper.name); S.p.root.visible = K.p.root.visible = true; S.begin(o.striker.clip ?? 'kick_drive', o.striker.end ?? 'slide', RUN[o.mode]);
    const k = this.k = shoot ? newKeeper({size: foe.size, spring: foe.spring, x: (rand() < .5 ? -1 : 1) * foe.roam * .85}) : newKeeper({spring: 1.45, hands: .87}); if (shoot && o.teach) k.walk = {wait: 6, side: -Math.sign(k.x), to: -Math.sign(k.x) * foe.roam}; this.pen = new Penalty({mode: o.mode, runup: RUN[o.mode], keeper: k, foe, rand});
    K.begin(k); K.onland = () => { this.snd.play('land', .5); w.goal.wake(1); }; w.goal.reset(); w.goal.material.opacity = 1; w.setTrail(0xffffff, 0); w.ball.quaternion.identity(); w.placeBall([0, R, SPOT], [0, 0, 0], 0); this.in.drop();
    this.frames.length = 0; this.seen = 0; this.acc = 0; this.phase = 'ready'; this.pt = 0; this.real = 0; this.scale = 1; this.freeze = 0; this.punch = 0; this.line = null; this.aimed = null; this.ripple = null; this.skip = this.hitOnce = false; this.cine = null; this.kb = {on: this.kb.on, x: 0, y: 1.1, t: null}; this.replay = null; w.dof = 0; this.cut = true; this.outcome = null;
    this.ui.stage(this, 'ready'); return new Promise((ok, no) => { this.resolve = ok; this.reject = no; });
  }
  get shooting() { return this.o?.mode === 'shoot'; }
  /* ---- input ---- */
  press(p) {
    this.snd.unlock(); this.kb.on = false; if (this.phase === 'ready' && this.shooting) this.ui.hush(); if (this.phase === 'after' && this.pt > .45 || ['celebrate', 'replay'].includes(this.phase) && this.pt > .3) this.skip = true;
    else if (!this.shooting && this.phase === 'flight') { const g = this.w.toGoal(p.x / this.in.w * 2 - 1, 1 - p.y / this.in.h * 2); if (g) this.dive(g[0], g[1]); }
  }
  release(s) { if (!this.shooting || this.phase !== 'ready') return; const a = this.aim(s); if (a) this.strike(a); else this.nudge = this.real; }
  // Turn a swipe into a spot on the goal. Let go on the goal and that is the spot; let go short of it and the ball carries on the same way.
  aim(s) {
    if (!s || s.dy > -18) return null; const I = this.in, w = this.w, at = (x, y) => w.toGoal(x / I.w * 2 - 1, 1 - y / I.h * 2), foot = this.#screen(0, 0, 0)[1]; let g;
    if (s.to.y < foot) g = at(s.to.x, s.to.y); else { const [bx, by] = this.#screen(0, R, SPOT), k = (by - foot) / -s.dy; g = at(bx + s.dx * k, foot); if (g) g[1] = lerp(.25, 1.75, s.power); }
    if (!g) return null; let [x, y] = g; const e = Math.abs(x); if (e > HW - .2 && e < HW + .42) x = Math.sign(x) * (HW - .2); if (y > GOAL.h - .2 && y < GOAL.h + .45) y = GOAL.h - .2; return {x: clamp(x, -9, 9), y: clamp(y, .13, 6), power: s.power, curve: s.curve};
  }
  strike(a) { if (!this.pen.strike(a)) return; this.aimed = a; this.line = flightPath(this.pen.shot); this.phase = 'run'; this.pt = 0; this.ui.stage(this, 'run'); navigator.vibrate?.(8); }
  dive(x, y) { const d = this.pen.save(clamp(x, -4.2, 4.2), clamp(y, .1, 2.7)); if (!d) return; this.aimed = {x, y}; this.snd.play('soft', .5, 1.5); navigator.vibrate?.(d.close && !d.late ? 18 : 6); this.ripple = {t: this.real, p: d.close ? [this.pen.shot.x, this.pen.shot.y, 0] : [x, y, 0], c: d.close && !d.late ? '214,255,60' : '255,122,92'}; }
  key(e, down) {
    if (e.target.closest?.('button,input,select') || !this.pen || ['idle', 'attract'].includes(this.phase) || this.paused) return; const c = e.code, dir = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[c]; if (!dir && c !== 'Space') return; e.preventDefault(); if (e.repeat) return; if (down) this.snd.unlock();
    if (this.shooting && this.phase === 'ready') {
      if (dir) { this.keys[c] = down; this.kb.on = true; } else if (down) { this.kb.on = true; this.kb.t = this.real; } else if (this.kb.t != null) { this.strike({x: this.kb.x, y: this.kb.y, power: this.#charge(), curve: 0}); this.kb.t = null; }
    } else if (down && !this.shooting && this.phase === 'flight') { // any arrow that agrees with the circle will do
      const s = this.pen.shot, want = dir?.[0] ? -dir[0] : 0, ok = want ? Math.sign(s.x) === want : Math.abs(s.x) < 1.2; this.dive(ok ? s.x : want * 2.6, ok ? s.y : 1);
    } else if (down && c === 'Space') this.press({x: 0, y: 0});
  }
  #charge() { return clamp((this.real - this.kb.t) / .9, 0, 1); }
  // Walk away from whatever is happening.
  abort(why) { const no = this.reject; this.reject = this.resolve = null; this.phase = 'idle'; this.replay = null; this.w.dof = 0; this.in.clear(); this.ui.stage(this, 'end'); no?.(why); }
  // Behind the menus: a player waiting on the pitch. won is undefined in ordinary menus, true or false after a match.
  attract(T, won, cup = false) {
    const w = this.w, who = {body: won === undefined ? 'f1' : 'f2', kit: T.kit, number: 10, name: T.squad[0].toUpperCase()}, clip = won === undefined ? 'idle2' : won ? 'jumparound' : 'upset'; if (this.phase !== 'attract') this.cut = true; this.phase = 'attract'; this.pen = null; if (this.show?.clip !== clip) this.showAt = this.clock; this.show = {clip, cup};
    const S = w.setStriker(who.body, who.kit, who.number, who.name); S.mood = {}; S.p.root.position.set(0, 0, 7.2); S.p.root.rotation.y = clip === 'jumparound' ? .7 : .12; w.stadium.colours(crowdColour(who.kit), 0x2050b0); if (w.keeper) w.keeper.p.root.visible = false; w.stadium.open(false); w.goal.material.opacity = 1; w.goal.reset(); w.setTrail(0xffffff, 0); w.placeBall([.62, R, 7.5], [0, 0, 0], 0); this.in.clear();
  }
  #attract(real) {
    const w = this.w, S = w.striker, C = S.M.clips[this.show.clip], u = this.clock - this.showAt, por = w.portrait; this.clock += real; const up = this.show.clip === 'upset', t = up ? Math.min(1 + u * .7, C.dur - .05) : Math.abs((u * (this.show.clip === 'idle2' || this.show.clip === 'idle' ? .55 : .9) + C.dur) % (2 * C.dur) - C.dur) * .98 + .01, q = S.M.sample(this.show.clip, t), b = S.M.sample(this.show.clip, up ? 1 : .01).root;
    S.rig.set({root: [(q.root[0] - b[0]) * .6, q.root[1], (q.root[2] - b[2]) * .6], q: q.q}, S.M.ref); if (!up) S.rig.look([Math.sin(u * .31) * .9 + .3, 1.65, 4], .55); if (this.show.clip.startsWith('idle')) S.stance(1, this.clock); const grip = this.show.clip === 'jumparound' ? .95 : .34; for (const h of ['l', 'r']) { if (!this.show.clip.startsWith('idle')) S.rig.calm(h, .8); S.rig.fingers(h, grip); } S.expression(real, up ? {sad: 1} : this.show.clip === 'jumparound' ? {shout: .9} : {}, this.clock); S.commit();
    const d = Math.sin(u * .22) * .28; const P = por ? [.1 + d, 1.25, 11.6] : [-.55 + d, 1.18, 11.2], L = por ? [0, .42, 7.2] : [-.95, 1.08, 7.2]; let F = por ? 46 : 30; w.front = 1; w.dof = .7; w.focus = P[2] - 7.2;
    if (this.show.clip === 'jumparound') { L[1] += .12; F += 3; } const turn = S.p.root.rotation.y, x = S.rig.root[0] * Math.cos(turn) + S.rig.root[2] * Math.sin(turn); P[0] += x; L[0] += x; this.#move(P, L, F, real, 3); if (this.show.cup) this.in.confetti(u); w.view(this.cam.p, this.cam.l, this.cam.f); w.post.final.uniforms.focusFx.value = 0; w.mood = {cheer: this.show.clip === 'jumparound' ? 1 : 0, sad: 0, clap: .3, flash: this.show.clip === 'jumparound' ? 2 : .25}; this.snd.mix({crowd: .34}); w.render(real, real);
  }
  /* ---- main update ---- */
  tick(real) {
    if (this.paused) return; if (!this.opts?.shake) this.w.shake = 0; if (this.phase === 'attract') return this.#attract(real); if (!this.pen || this.phase === 'idle') return; this.pt += real; this.real += real; this.punch *= Math.exp(-real * 7); if (this.phase === 'replay') return this.#replay(real);
    const p = this.pen, w = this.w; if (this.phase === 'ready' && !this.shooting && this.pt > (this.o.teach ? 1.5 : 1) && p.start()) { this.phase = 'run'; this.pt = 0; this.ui.stage(this, 'run'); }
    const s = this.#pace(p); this.scale = s < this.scale || this.phase === 'flight' && !this.shooting ? s : lerp(this.scale, s, 1 - Math.exp(-real * 9)); let dt = real * this.scale; if (this.freeze > 0) { this.freeze -= real; dt = 0; }
    this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; p.step(STEP); this.#events(); if (this.freeze > 0) { this.acc = 0; break; } } this.clock += dt;
    const K = this.keys, v = real * 5; if (K.ArrowLeft || K.ArrowRight || K.ArrowUp || K.ArrowDown) { this.kb.x = clamp(this.kb.x + ((K.ArrowRight ? v : 0) - (K.ArrowLeft ? v : 0)), -3.45, 3.45); this.kb.y = clamp(this.kb.y + ((K.ArrowUp ? v : 0) - (K.ArrowDown ? v : 0)) * .7, .2, 2.24); }
    this.#pose(dt); this.#net(dt); this.#record(); this.#flow(); this.#camera(real); this.#mood(real); this.#overlay(); w.render(dt, real);
  }
  // How fast time runs. It slows for the two moments that matter: your chance to save, and the ball reaching the line.
  #pace(p) {
    const b = p.ball, near = b.p[2] < 3.4 && b.v[2] < 0; if (this.phase === 'after') return p.t - p.resultAt < .16 ? .45 : 1; if (this.phase !== 'flight') return 1;
    if (this.shooting) return near ? this.big > .7 ? .24 : .4 : 1;
    if (!p.keeper.dive && b.t < p.deadline) return this.o.teach && b.t > p.deadline * .55 && this.pt < 7 ? 0 : p.deadline / this.foe.window; return near ? this.big > .7 ? .3 : .42 : .62;
  }
  #pose(dt) {
    const p = this.pen, w = this.w, b = p.ball; w.striker.update(p, dt, this.clock, b.p); w.keeper.update(p, dt, this.clock, b.p); if (b.held && w.keeper.ballPoint && p.result === 'save') b.p = w.keeper.ballPoint;
    w.placeBall(b.p, b.v[0] || b.v[2] ? [b.w[0] * .25 + b.v[2] / R * .35, b.w[1] * .5, -b.v[0] / R * .3] : [0, 0, 0], dt); if (!p.result) w.keeper.ballPoint = null;
  }
  #net(dt) { const g = this.w.goal; this.netAcc += dt; let n = 0; while (this.netAcc >= NET && n++ < 6) { this.netAcc -= NET; const b = this.pen.ball.p, K = this.w.keeper.B, C = []; if (b[2] < .2) C.push([b[0], b[1], b[2], R + .025]); if (K && K.pelvis[2] < 1 && K.dive) for (const q of [K.l, K.r, K.pelvis]) if (Math.abs(q[0]) > 3.3) C.push([q[0], q[1], q[2], .2]); if (C.length) g.wake(1.5); g.step(NET, C); } if (n > 6) this.netAcc = 0; }
  #events() {
    const p = this.pen, w = this.w, S = this.snd, mine = this.shooting; for (; this.seen < p.events.length; this.seen++) {
      const e = p.events[this.seen];
      if (e.type === 'kick') { const q = e.shot.power; this.phase = 'flight'; this.pt = 0; S.play(Math.abs(e.shot.curve) > .45 ? 'finesse' : 'drive', .8 + .5 * q, .9 + q * .16); S.thump(.5 + .5 * q); if (mine) { this.freeze = .03 + .05 * q; this.punch = .4 + .6 * q; w.shake = .3 + q; navigator.vibrate?.(14 + 26 * q | 0); this.ripple = {t: this.real, p: [0, R, SPOT], c: '255,255,255'}; } w.setTrail(q > .72 && mine ? 0xffa24a : 0xdfe8ff, mine ? .2 + .4 * q : .3); this.ui.stage(this, 'kick'); }
      if (e.type === 'post') { S.play('post', clamp(e.speed / 14, .5, 1.3)); w.shake = 1.3; w.goal.wake(2); this.freeze = .06; } if (e.type === 'touch') { S.play('save', clamp(e.speed / 12, .4, 1.1)); if (!p.keeper.dive || e.part === 'glove') S.thump(.6); w.shake = 1; if (!this.hitOnce) this.freeze = mine ? .03 : .08; this.hitOnce = true; } if (e.type === 'catch') { S.play('save', 1.1); S.thump(.7); w.shake = .7; this.freeze = mine ? .03 : .08; }
      if (e.type === 'net') { S.play(e.speed > 9 ? 'net' : 'soft', 1.1); S.thump(clamp(e.speed / 30, .2, .7)); w.shake = clamp(e.speed / 16, .4, 1.5); } if (e.type === 'sidenet') S.play('soft', .8); if (e.type === 'bounce') S.play('land', .15);
    }
  }
  #flow() {
    const p = this.pen, o = this.o;
    if (p.result && this.phase === 'flight') { this.phase = 'after'; this.pt = 0; this.skip = this.hitOnce = false; const mine = this.mine = this.shooting === (p.result === 'goal'), b = p.ball.p; this.snd.play(mine ? 'cheer' : 'groan', .7 + this.big * .35); if (mine) navigator.vibrate?.([30, 40, 70]); this.ripple = {t: this.real, p: [b[0], b[1], Math.min(b[2], .2)], c: mine ? '214,255,60' : '255,122,92'}; o.onresult?.(this.summary()); this.cine = o.cinematic?.(this.summary()) ?? null; this.ui.stage(this, 'result'); }
    if (this.phase === 'after' && (this.pt > (this.cine ? 1.5 : 1.75) || this.skip)) { const skip = this.skip; this.skip = false; if (this.cine && !(skip && this.cine === 'short')) { this.phase = 'celebrate'; this.pt = 0; this.cut = true; this.ui.stage(this, 'celebrate'); } else this.#finish(); }
    if (this.phase === 'celebrate' && (this.pt > 2.3 || this.skip)) { this.skip = false; if (this.cine === 'full') this.#startReplay(); else this.#finish(); }
  }
  // Everything needed to say what happened and why.
  summary() { return this.outcome ??= this.#sum(); }
  #sum() { const p = this.pen, s = p.shot, k = p.keeper; return {result: p.result, shot: s, touched: k.touched, caught: k.held, mine: this.shooting === (p.result === 'goal'), corner: Math.abs(s.x) > 2.4 && s.y > 1.55, gap: p.gap, soft: p.wasSoft, off: Math.abs(s.x - (k.dive?.x0 ?? k.x)), dive: k.dive, dared: p.dared, post: p.ball.events.some(e => e.type === 'post')}; }
  #finish() { this.phase = 'idle'; this.w.dof = 0; this.in.clear(); this.ui.stage(this, 'end'); const r = this.resolve; this.resolve = this.reject = null; r?.(this.summary()); }
  /* ---- replay ---- */
  #record() { const w = this.w, p = this.pen, n = 8 + w.striker.stride + w.keeper.stride; if (p.waiting || p.toContact > 1.1 || this.frames.length > 460) return; const f = new Float32Array(n), q = w.ball.quaternion, b = p.ball.p; f.set([p.t, b[0], b[1], b[2], q.x, q.y, q.z, q.w]); w.keeper.save(f, w.striker.save(f, 8)); this.frames.push(f); }
  keeperAt(A) { const o = 8 + this.w.striker.stride + this.w.keeper.rig.q.length * 4; return [A[o] + A[o + 3], A[o + 1], A[o + 2]]; }
  #startReplay() {
    const p = this.pen, x = p.shot.x, side = Math.sign(x) || 1, goal = p.result === 'goal', shots = [
      {name: 'net', from: -.35, to: .75, slow: .30, dof: .55, cam: b => [[-side * 1.9, .62, -3.5], [lerp(0, x, .55), .95, lerp(6, .4, smooth((b.t - p.runup) / .4))], 40]},
      {name: 'low', from: -.42, to: .35, slow: .34, dof: .8, cam: b => this.w.portrait ? [[.95, .42, 14.1], [lerp(0, b.p[0], .6), .75 + b.p[1] * .3, lerp(SPOT, b.p[2], .55)], 54] : [[1.75, .30, 12.6], [lerp(0, b.p[0], .6), .45 + b.p[1] * .35, lerp(SPOT, b.p[2], .55)], 38]},
      {name: 'post', from: -.10, to: .85, slow: .28, dof: .5, cam: b => [[side * 4.9, .75, 2.4], mix3([b.k[0], b.k[1] + .15, .3], b.p, .55 * smooth((6 - b.p[2]) / 5)), this.w.portrait ? 62 : 46]},
      {name: 'ball', from: -.05, to: .55, slow: .30, dof: .2, cam: b => [[b.p[0] * .85 + .25, b.p[1] + .42, b.p[2] + 2.1], [x * .8, 1, -1.2], 52]}];
    const a = p.keeper.touched ? 2 : Math.abs(p.shot.curve) > .4 ? 3 : 0; this.in.clear(); this.replay = {list: [shots[1], shots[a]], i: 0, t: p.runup + shots[1].from, base: p.runup}; this.phase = 'replay'; this.pt = 0; this.cut = true; this.w.stadium.open(false); this.w.goal.reset(); this.w.goal.material.opacity = 1; this.w.setTrail(0, 0); this.ui.stage(this, 'replay');
  }
  #replay(real) {
    const R_ = this.replay, w = this.w, F = this.frames, sh = R_.list[R_.i], end = Math.min(this.replay.base + (this.pen.resultAt - this.replay.base) + sh.to, F[F.length - 1][0] - .02), dt = real * sh.slow; R_.t += dt;
    if (this.skip || R_.t > end || F.length < 4) { this.skip = false; if (++R_.i >= R_.list.length || F.length < 4) return this.#finish(); R_.t = R_.base + R_.list[R_.i].from; this.cut = true; w.goal.reset(); this.ui.stage(this, 'cut'); return; }
    let i = R_.k ?? 0; if (i >= F.length - 1 || F[i][0] > R_.t) i = 0; while (i < F.length - 2 && F[i + 1][0] < R_.t) i++; R_.k = i; const A = F[i], B = F[i + 1], u = clamp((R_.t - A[0]) / (B[0] - A[0] || 1), 0, 1), b = {t: R_.t, k: this.keeperAt(A), p: [1, 2, 3].map(k => lerp(A[k], B[k], u))};
    w.ball.position.set(...b.p); w.ball.quaternion.set(A[4], A[5], A[6], A[7]).slerp(new THREE.Quaternion(B[4], B[5], B[6], B[7]), u); const o = w.striker.load(A, 8, B, 8, u); w.keeper.load(A, o, B, o, u); w.keeper.p.face({grit: 1}); this.netAcc += dt; while (this.netAcc >= NET) { this.netAcc -= NET; const C = b.p[2] < .2 ? [[...b.p, R + .025]] : []; if (C.length) w.goal.wake(1.5); w.goal.step(NET, C); }
    const [p, l, f] = sh.cam(b); this.#move(p, l, f, real, 9); w.front = 1; w.dof = sh.dof; w.focus = Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]); w.view(this.cam.p, this.cam.l, this.cam.f); this.#mood(real); w.render(dt, real);
  }
  /* ---- cameras ---- */
  #move(p, l, f, dt, rate) { const c = this.cam, k = this.cut ? 1 : 1 - Math.exp(-dt * rate); this.cut = false; for (let i = 0; i < 3; i++) { c.p[i] = lerp(c.p[i], p[i], k); c.l[i] = lerp(c.l[i], l[i], k); } c.f = lerp(c.f, f, k); }
  // Choose a lens that always fits the goal, whatever the shape of the screen.
  fit(dist, width, min) { return Math.max(min, 2 * Math.atan(width / 2 / dist / this.w.camera.aspect) * 180 / Math.PI); }
  #camera(dt) {
    const w = this.w, p = this.pen, b = p.ball.p, por = w.portrait, after = this.phase === 'after'; let P, L, F, rate = 9; w.stadium.open(!this.shooting && !['celebrate', 'replay'].includes(this.phase)); w.dof = 1; w.front = 0; w.focus = 20;
    if (this.phase === 'celebrate') { // whoever won the duel gets the close-up
      const scorer = p.result === 'goal', a = scorer ? w.striker : w.keeper, e = a.p.root, q = a.rig.pos('spine_03'), c = Math.cos(e.rotation.y), s = Math.sin(e.rotation.y), x = e.position.x + q[0] * c + q[2] * s, z = e.position.z - q[0] * s + q[2] * c; const u = this.pt;
      const f = qrot(qaxis(0, 1, 0, e.rotation.y), qrot(a.rig.world('spine_02'), [0, 0, 1])), k = 1 / (Math.hypot(f[0], f[2]) || 1), fx = f[0] * k, fz = f[2] * k, far = 4.5 - u * .3;
      P = scorer ? [x + fx * far - fz * 1.3, .75 + q[1] * .3, z + fz * far + fx * 1.3] : [x + 1.4 - u * .5, .8 + q[1] * .3, z + 4.1 - u * .2]; L = [x, q[1] * .92 + .06, z]; F = por ? 48 : 30; w.front = 1; w.dof = .75; w.focus = Math.hypot(P[0] - x, P[1] - q[1], P[2] - z); rate = 7;
    } else if (this.shooting) {
      // Behind the ball and just high enough to see over the taker, so nothing hides the ball on its way in. Afterwards it zooms to where it went.
      const fl = p.live ? smooth(p.ball.t / .55) : 0, z = lerp(por ? 17.4 : 19, por ? 15.4 : 16.6, fl), sway = this.big * .05 * (1 - fl);
      P = [(por ? .42 : .7) + b[0] * .10 * fl + Math.sin(this.clock * 1.1) * sway, lerp(por ? 3.5 : 2.9, por ? 3.2 : 2.9, fl), z]; L = [lerp(.02, b[0] * .22, fl), lerp(por ? -.25 : -.28, por ? .2 : .3, fl), 0]; F = this.fit(z, por ? 8.5 : 13, por ? 30 : 27);
      if (after) { const u = smooth(this.pt / .7), x = p.result === 'goal' ? b[0] : p.keeper.dive?.x ?? p.keeper.x; L = mix3(L, [x * .8, por ? .5 : .85, 0], u); F *= 1 - (por ? .42 : .38) * u; rate = 6; } F *= 1 - .09 * this.punch;
    } else {
      // Over your keeper's shoulder while their taker waits, then back to see the whole goal by the time it is struck.
      const u = this.phase === 'ready' ? 0 : p.live ? 1 : smooth((RUN.save - p.toContact - .1) / (RUN.save * .72)), d = por ? 21 : 15.5; P = mix3([por ? .95 : 1.3, 2.3, -4.1], [0, por ? 7.8 : 5.0, -d], u); L = mix3([por ? .25 : -.1, 1.15, 6], [0, por ? 3.1 : 1.7, 0], u); F = lerp(por ? 44 : 30, this.fit(d, por ? 8.3 : 8.8, 16), u);
      if (after) { const v = smooth(this.pt / .9), x = p.keeper.dive?.x ?? 0; P = mix3(P, [x * .5, por ? 5.4 : 4, -d * .72], v); L = mix3(L, [x * .7, 1.1, 0], v); rate = 5; } w.goal.material.opacity = lerp(.10, .24, u); w.focus = d + 9;
    }
    this.#move(P, L, F, dt, rate); w.view(this.cam.p, this.cam.l, this.cam.f);
  }
  #mood(real) {
    const p = this.pen, lvl = this.big, after = ['after', 'celebrate', 'replay'].includes(this.phase), slow = this.phase === 'flight' ? this.shooting ? .35 : p.keeper.dive ? .3 : 1 : 0; this.focus = lerp(this.focus ?? 0, slow, 1 - Math.exp(-real * 14));
    this.w.post.final.uniforms.focusFx.value = this.focus * .55; this.w.mood = {cheer: after && this.mine ? 1 : 0, sad: after && !this.mine ? 1 : 0, clap: after ? 0 : .35 + lvl * .3, flash: after ? 2.2 : this.phase === 'run' ? .9 : .3};
    this.snd.mix({crowd: after ? .75 : .42 + lvl * .2, pressure: lvl > .75 && !after ? .5 : 0, heart: after ? 0 : Math.max(lvl > .7 ? .6 : 0, this.focus * .6), heartRate: 1.1 + lvl * .4, focus: this.focus * .8});
  }
  /* ---- what is drawn over the picture ---- */
  #screen(x, y, z) { const v = this.w.toScreen(x, y, z); return [(v[0] * .5 + .5) * this.in.w, (.5 - v[1] * .5) * this.in.h]; }
  // Metres at the goal line, in pixels.
  #metre() { return Math.abs(this.#screen(1, 1, 0)[0] - this.#screen(0, 1, 0)[0]); }
  #overlay() {
    const I = this.in, p = this.pen, S = (x, y, z) => this.#screen(x, y, z); I.clear(); const inside = a => Math.abs(a.x) < HW && a.y < GOAL.h;
    if (this.shooting && this.phase === 'ready') {
      const [bx, by] = S(0, R, SPOT), s = I.read(), a = this.aim(s);
      if (a) { const [x, y] = S(a.x, a.y, 0); I.streak(s.path.map(q => [q.x, q.y]), a.power); inside(a) ? I.target(x, y, a.power) : I.cross(x, y, 13, '#ff7a5c'); }
      else if (this.kb.on) { const [x, y] = S(this.kb.x, this.kb.y, 0), q = this.kb.t == null ? 0 : this.#charge(); I.streak(Array.from({length: 14}, (_, i) => [lerp(bx, x, i / 13), lerp(by, y, i / 13)]), q, .7); I.target(x, y, q); }
      else if (!I.pts && !this.kb.on) this.#show(bx, by);
    }
    if (this.shooting && this.aimed && ['run', 'flight'].includes(this.phase)) { const a = this.aimed, [x, y] = S(a.x, a.y, 0), f = p.live ? clamp(p.ball.t / p.shot.travel, 0, 1) : 0; if (f < 1) I.streak(this.line.map(q => S(...q)), a.power, .55 * (1 - f), f); inside(a) ? I.target(x, y, a.power, 1, 30 - 8 * f) : I.cross(x, y, 13, '#ff7a5c'); }
    if (!this.shooting && this.phase === 'flight' && !p.result && !p.keeper.dive) {
      const s = p.shot, [x, y] = S(s.x, s.y, 0), r = Math.max(26 * I.u, this.foe.ring * .8 * this.#metre()), left = 1 - p.ball.t / p.deadline, a = smooth((this.pt - this.foe.hide) / .07); if (left > 0) { I.ring(x, y, r, left, a); if (this.o.teach) { const q = Math.sin(this.real * 6) * .5 + .5; I.finger(x, y + 34 * (1 - q) * I.u, q, a); } } else I.ring(x, y, r, 0, .5 * Math.exp((p.deadline - p.ball.t) * 14));
    }
    const q = this.ripple; if (q) { const k = (this.real - q.t) / .5; if (k < 1) I.burst(...S(...q.p), k, q.c, q.p[2] > 5 ? 46 : 70); else this.ripple = null; }
  }
  // Nobody reads instructions, so a fingertip shows the swipe: for the first few kicks, and whenever you have been waiting.
  #show(bx, by) {
    const wait = this.o.teach ? .9 : this.nudge && this.real - this.nudge < 4 ? 0 : 5, t = this.pt - wait; if (t < 0) { this.demo = null; return; } const u = t % 2.1; if (!this.demo || u < this.demo.u) this.demo = {x: -(Math.sign(this.k.x) || 1) * 2.55, y: 1.15}; this.demo.u = u;
    const I = this.in, [gx, gy] = this.#screen(this.demo.x, this.demo.y, 0), k = smooth((u - .4) / .42), a = Math.min(smooth(u / .2), 1 - smooth((u - 1.35) / .35)), at = v => [lerp(bx, gx, v), lerp(by, gy, v)], n = 16; if (k > 0) { I.streak(Array.from({length: n}, (_, i) => at(k * i / (n - 1))), .6, .8 * a); if (k > .96) I.target(gx, gy, .6, a); } I.finger(...at(k), smooth((u - .15) / .15) * (1 - smooth((u - 1) / .2)), a);
  }
}
