// One gesture for everything: press, wait, flick. Also drives the on-pitch overlay.
import {clamp} from './sim.js';

export class Input {
  constructor(surface, overlay) {
    this.el = surface; this.ov = overlay; this.g = overlay.getContext('2d'); this.pts = null; this.ghost = null; this.aim = null; this.base = Number(localStorage.getItem('tp-flick')) || 2.3; this.handlers = {};
    surface.addEventListener('pointerdown', e => { if (e.button) return; surface.setPointerCapture?.(e.pointerId); this.id = e.pointerId; this.pts = [this.#pt(e)]; this.handlers.press?.(this.pts[0]); e.preventDefault(); });
    surface.addEventListener('pointermove', e => { if (this.pts && e.pointerId === this.id) { for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.pts.push(this.#pt(c)); if (this.pts.length > 240) this.pts.splice(0, 80); this.handlers.drag?.(this.pts); } });
    const up = e => { if (!this.pts || e.pointerId !== this.id) return; this.pts.push(this.#pt(e)); const f = this.read(); this.pts = null; if (f) { this.ghost = {path: f.path, t: performance.now()}; this.handlers.flick?.(f); } else this.handlers.tap?.(); };
    surface.addEventListener('pointerup', up); surface.addEventListener('pointercancel', () => { this.pts = null; }); surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  #pt(e) { const r = this.el.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now(), w: r.width, h: r.height}; }
  // The flick is the last continuous movement: walk back until the pointer was nearly still.
  read() {
    const P = this.pts; if (!P || P.length < 2) return null; const end = P[P.length - 1], H = Math.min(end.h, end.w * 1.3); let i = P.length - 1;
    while (i > 0) { let j = i - 1; while (j > 0 && P[i].t - P[j].t < 45) j--; const v = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) / H / Math.max(.012, (P[i].t - P[j].t) / 1000); if (v < .32 && i < P.length - 1) break; if (end.t - P[j].t > 900) break; i = j; }
    const path = P.slice(i), a = path[0], dx = end.x - a.x, dy = end.y - a.y, L = Math.hypot(dx, dy); if (L / H < .055) return null; let len = 0, dev = 0;
    for (let k = 1; k < path.length; k++) { len += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y); const d = ((path[k].x - a.x) * -dy + (path[k].y - a.y) * dx) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
    const v = len / H / Math.max(.03, (end.t - a.t) / 1000), ratio = v / this.base, c = dev / L; return {nx: end.x / end.w * 2 - 1, ny: 1 - end.y / end.h * 2, dx: dx / H, dy: -dy / H, v, power: clamp(ratio < 1 ? .64 * Math.pow(ratio, 1.35) : .64 + .36 * (1 - Math.exp(-(ratio - 1) * 1.15)), 0, 1), curve: Math.abs(c) < .025 ? 0 : clamp(Math.sign(c) * (Math.abs(c) - .025) / .14, -1, 1), path};
  }
  // Learn the player's natural flick speed so power feels the same on any screen or mouse.
  learn(v) { if (v > this.base * .55) { this.base = clamp(this.base * .9 + v * .1, 1.1, 6); try { localStorage.setItem('tp-flick', this.base.toFixed(3)); } catch { /* private mode */ } } }
  clear() { const o = this.ov, d = Math.min(2, devicePixelRatio || 1), w = o.clientWidth, h = o.clientHeight; if (o.width !== Math.round(w * d) || o.height !== Math.round(h * d)) { o.width = Math.round(w * d); o.height = Math.round(h * d); } this.g.setTransform(d, 0, 0, d, 0, 0); this.g.clearRect(0, 0, w, h); this.w = w; this.h = h; }
  drawPath() {
    const g = this.g, now = performance.now(), one = (path, alpha) => { for (let i = 1; i < path.length; i++) { const k = i / path.length; g.strokeStyle = `rgba(214,255,60,${alpha * k})`; g.lineWidth = 2 + 9 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(path[i - 1].x, path[i - 1].y); g.lineTo(path[i].x, path[i].y); g.stroke(); } };
    if (this.pts) one(this.pts.filter(p => now - p.t < 420), .95); else if (this.ghost && now - this.ghost.t < 380) one(this.ghost.path, .9 * (1 - (now - this.ghost.t) / 380));
  }
  // A ring that closes on the ball: strike as it lands.
  drawRing(x, y, r, k, hot) { const g = this.g; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.lineWidth = hot ? 5 : 3; g.strokeStyle = hot ? '#d6ff3c' : 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(x, y, r * (1 + 2.6 * k), 0, 7); g.stroke(); }
  drawMark(x, y, r, color, alpha = 1, cross = false) { const g = this.g; g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); if (cross) { g.beginPath(); g.moveTo(x - r * 1.6, y); g.lineTo(x - r * .5, y); g.moveTo(x + r * .5, y); g.lineTo(x + r * 1.6, y); g.moveTo(x, y - r * 1.6); g.lineTo(x, y - r * .5); g.moveTo(x, y + r * .5); g.lineTo(x, y + r * 1.6); g.stroke(); } g.globalAlpha = 1; }
}
