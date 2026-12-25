// Match sound: a living crowd bed, foley and a focus filter for the slow-motion moments.
const SETS = {drive: ['drive-1', 'drive-2', 'drive-3'], finesse: ['finesse-1', 'finesse-2', 'finesse-3'], chip: ['chip-1', 'chip-2', 'chip-3'], net: ['net-1', 'net-2'], soft: ['net-soft'], post: ['post-1', 'post-2'], save: ['save-1', 'save-2'], cheer: ['cheer', 'cheer-2'], groan: ['groan'], whistle: ['whistle'], finish: ['finish'], land: ['land']};
const LOOPS = {crowd: 'crowd', pressure: 'pressure', heart: 'heartbeat'};

export class Sound {
  constructor() { this.buf = {}; this.muted = false; this.level = {crowd: .5, pressure: 0, heart: 0}; this.loops = {}; }
  // Browsers only allow sound after a gesture, so everything is created lazily.
  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.amb = c.createBiquadFilter(); this.amb.type = 'lowpass'; this.amb.frequency.value = 18000; this.amb.connect(this.out); const names = [...new Set([...Object.values(SETS).flat(), ...Object.values(LOOPS)])];
    await Promise.all(names.map(async n => { try { const r = await fetch(new URL(`../audio/${n}.mp3`, import.meta.url)); this.buf[n] = await c.decodeAudioData(await r.arrayBuffer()); } catch { /* a missing sound must never stop the match */ } }));
    for (const [k, n] of Object.entries(LOOPS)) { if (!this.buf[n]) continue; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[n]; s.loop = true; g.gain.value = 0; s.connect(g).connect(k === 'heart' ? this.out : this.amb); s.start(); this.loops[k] = {s, g}; }
  }
  play(kind, gain = 1, rate = 1) {
    const list = SETS[kind], b = list && this.buf[list[Math.random() * list.length | 0]]; if (!b || !this.ctx || this.muted) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (.96 + Math.random() * .08); g.gain.value = gain; s.connect(g).connect(kind === 'cheer' || kind === 'groan' ? this.amb : this.out); s.start(); return s;
  }
  // A low knock under every strike and catch, felt more than heard.
  thump(gain = 1) { const c = this.ctx; if (!c || this.muted) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .13); g.gain.setValueAtTime(.9 * gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(this.out); o.start(t); o.stop(t + .24); }
  // focus 0..1 muffles the stadium; tension raises the crowd and the heartbeat.
  mix({crowd = .5, pressure = 0, heart = 0, focus = 0, heartRate = 1.2}) {
    if (!this.ctx) return; const t = this.ctx.currentTime, L = this.loops; L.crowd?.g.gain.setTargetAtTime(crowd, t, .35); L.pressure?.g.gain.setTargetAtTime(pressure, t, .5); L.heart?.g.gain.setTargetAtTime(heart, t, .12); if (L.heart) L.heart.s.playbackRate.setTargetAtTime(heartRate, t, .3); this.amb.frequency.setTargetAtTime(18000 * Math.pow(.035, focus), t, .07);
  }
  mute(v) { this.muted = v; if (this.out) this.out.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, .05); }
}
