// Fingers, mouse and the drawing on top of the pitch.
import {clamp, lerp} from './sim.js';

export class Input {
  constructor(surface, overlay) {
    this.el = surface; this.ov = overlay; this.g = overlay.getContext('2d'); this.pts = null; this.handlers = {};
    surface.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; surface.setPointerCapture?.(e.pointerId); this.id = e.pointerId; this.pts = [this.#pt(e)]; this.handlers.press?.(this.pts[0]); e.preventDefault(); });
    surface.addEventListener('pointermove', e => { if (this.pts && e.pointerId === this.id) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.pts.push(this.#pt(c)); });
    surface.addEventListener('pointerup', e => { if (!this.pts || e.pointerId !== this.id) return; this.pts.push(this.#pt(e)); const s = this.read(); this.pts = null; this.handlers.release?.(s); });
    surface.addEventListener('pointercancel', () => { this.pts = null; }); surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  #pt(e) { const r = this.el.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now()}; }
  drop() { this.pts = null; }
  // The swipe so far, or null while the finger has barely moved. Power is how briskly it got from start to end.
  read(now = performance.now()) {
    const P = this.pts; if (!P || P.length < 2) return null; const a = P[0], b = P[P.length - 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), S = Math.min(this.h, this.w * 1.3); if (L < 14) return null;
    // The clock starts when the finger last left the ball, so there is no hurry before that.
    let i = P.length - 1; while (i > 0 && Math.hypot(P[i].x - a.x, P[i].y - a.y) > 9) i--; let dev = 0; for (const p of P) { const d = ((p.x - a.x) * -dy + (p.y - a.y) * dx) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
    const v = L / S / Math.max(.05, (now - P[i].t) / 1000), c = dev / L; return {from: a, to: b, dx, dy, power: clamp((v - .45) / 1.75, 0, 1), curve: Math.abs(c) < .05 ? 0 : clamp(Math.sign(c) * (Math.abs(c) - .05) / .14, -1, 1), path: P};
  }

  /* ---- drawing ---- */
  clear() { const o = this.ov, d = Math.min(2, devicePixelRatio || 1), w = o.clientWidth, h = o.clientHeight; if (o.width !== Math.round(w * d) || o.height !== Math.round(h * d)) { o.width = Math.round(w * d); o.height = Math.round(h * d); } this.g.setTransform(d, 0, 0, d, 0, 0); this.g.clearRect(0, 0, w, h); this.w = w; this.h = h; this.u = clamp(Math.min(w, h) / 412, .9, 1.6); }
  // Cool white when gentle, lime when firm, hot orange when it is really struck.
  heat(p, a = 1) { const mix = (A, B, k) => A.map((v, i) => Math.round(lerp(v, B[i], k))), c = p < .5 ? mix([244, 246, 240], [214, 255, 60], p * 2) : mix([214, 255, 60], [255, 138, 40], (p - .5) * 2); return `rgba(${c},${a})`; }
  // A line that swells towards its end, with a soft glow under it.
  streak(pts, power, alpha = 1, from = 0) {
    const g = this.g, n = pts.length; if (n < 2) return; g.save(); g.lineCap = g.lineJoin = 'round';
    for (const [grow, a] of [[2.6, .16], [1, .95]]) for (let i = Math.max(1, from * n | 0); i < n; i++) { const k = i / (n - 1); g.strokeStyle = this.heat(power, alpha * a * (.25 + .75 * k)); g.lineWidth = this.u * (2 + (3 + 6 * power) * k) * grow; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); } g.restore();
  }
  // Where the ball will go: big enough to show around a fingertip.
  target(x, y, power, alpha = 1, r = 30) { const g = this.g; g.save(); g.translate(x, y); g.strokeStyle = this.heat(power, alpha); g.lineWidth = 3.5 * this.u; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6; r *= this.u; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, r, i * Math.PI / 2 + .28, (i + 1) * Math.PI / 2 - .28); g.stroke(); } g.fillStyle = this.heat(power, alpha); g.beginPath(); g.arc(0, 0, 3.5 * this.u, 0, 7); g.fill(); g.restore(); }
  // The save: a solid disc to hit and a ring closing on it.
  ring(x, y, r, left, alpha = 1, color = '255,122,69') { const g = this.g; g.save(); g.fillStyle = `rgba(${color},${.30 * alpha})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = `rgba(${color},${alpha})`; g.lineWidth = 4 * this.u; g.stroke(); g.fillStyle = `rgba(255,255,255,${alpha})`; g.beginPath(); g.arc(x, y, 5 * this.u, 0, 7); g.fill(); if (left > 0) { g.strokeStyle = `rgba(255,255,255,${.95 * alpha})`; g.lineWidth = 5 * this.u; g.beginPath(); g.arc(x, y, r * (1 + 1.7 * left), 0, 7); g.stroke(); } g.restore(); }
  // A ripple where something just happened.
  burst(x, y, k, color, r = 60) { const g = this.g; g.save(); g.strokeStyle = `rgba(${color},${(1 - k) * .9})`; g.lineWidth = 7 * this.u * (1 - k) + 1; g.beginPath(); g.arc(x, y, r * this.u * (.3 + .9 * Math.sqrt(k)), 0, 7); g.stroke(); g.restore(); }
  cross(x, y, r, color, alpha = 1) { const g = this.g; g.save(); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 5 * this.u; g.lineCap = 'round'; r *= this.u; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); g.restore(); }
  // Ticker tape for winning the cup.
  confetti(t) {
    this.clear(); const g = this.g, colours = ['#d6ff3c', '#f4f6f0', '#ff8a28', '#37c8e6'];
    for (let i = 0; i < 130; i++) { const a = i * 2.399, late = i % 13 * .14, y = ((t - late) * (.16 + (i % 7) * .018)) % 1.25 - .12; if (t < late) continue; const x = (i * .6180339) % 1 + Math.sin(t * 1.3 + a) * .025, s = this.u * (6 + i % 4 * 2); g.save(); g.translate(x * this.w, y * this.h); g.rotate(a + t * (1 + i % 3)); g.scale(1, Math.cos(t * 5 + a)); g.fillStyle = colours[i % 4]; g.fillRect(-s / 2, -s / 3, s, s * .66); g.restore(); }
  }
  // A fingertip showing what to do. press 0..1 is how hard it is touching.
  finger(x, y, press, alpha = 1) { const g = this.g, r = (23 - 4 * press) * this.u; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.fillStyle = `rgba(255,255,255,${(.55 + .35 * press) * alpha})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = `rgba(10,15,13,${.5 * alpha})`; g.lineWidth = 2 * this.u; g.stroke(); g.restore(); }
}
