// Everything flat: menus, scorebug, captions, coaching. Plain DOM, no framework.
import {KEEPERS} from './sim.js';

const $ = (s, r = document) => r.querySelector(s);
const hex = c => '#' + c.toString(16).padStart(6, '0');
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('tp-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('tp-' + k, JSON.stringify(v)); } catch { /* private mode */ } }};
export {store, hex};
export const QUIT = Symbol('quit');

// A shirt drawn from the same kit data the 3D players wear.
let clipId = 0;
export function shirt(k) {
  const a = hex(k.base), b = hex(k.second), id = `sh${clipId++}`, body = 'M14 6 L22 3 Q30 9 38 3 L46 6 L57 17 L49 25 L45 21 L45 56 L15 56 L15 21 L11 25 L3 17 Z';
  const pat = {stripes: [18, 28, 38].map(x => `<rect x="${x}" width="5" height="60"/>`).join(''), hoops: [14, 28, 42].map(y => `<rect y="${y}" width="60" height="7"/>`).join(''), band: '<rect y="22" width="60" height="9"/>', sash: '<path d="M8 8 L20 0 L54 50 L42 60 Z"/>', halves: '<rect x="30" width="30" height="60"/>', fade: '<rect y="36" width="60" height="24" opacity=".8"/>', graphic: '<path d="M0 34 L30 22 L60 34 V42 L30 30 L0 42 Z M0 50 L30 38 L60 50 V58 L30 46 L0 58 Z" opacity=".85"/>'}[k.style] ?? '';
  return `<svg class="shirt" viewBox="0 0 60 60" aria-hidden="true"><clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})"><rect width="60" height="60" fill="${a}"/><g fill="${b}">${pat}</g></g><path d="M22 3 Q30 9 38 3" fill="none" stroke="${hex(k.trim)}" stroke-width="2.5"/></svg>`;
}

export class UI {
  constructor() {
    this.root = $('#ui'); this.screenEl = $('#screen'); this.hud = $('#hud'); this.bug = $('#bug'); this.cap = $('#caption'); this.hint = $('#hint'); this.tag = $('#tag'); this.live = $('#live'); this.stakesEl = $('#stakes'); this.taught = store.get('taught', {shoot: 0, save: 0}); this.touch = matchMedia('(pointer: coarse)').matches;
    this.screenEl.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled && this.pending) { const r = this.pending; if (b.dataset.keep == null) this.pending = null; r.ok(b.dataset.v, b); } });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.back && this.pending) { e.preventDefault(); const r = this.pending; this.pending = null; r.ok('back'); } });
  }
  // Show a screen and wait for one of its data-v buttons.
  ask(html, {cls = '', back = false} = {}) { this.back = back; this.screenEl.className = `screen ${cls}`; this.screenEl.innerHTML = html; this.screenEl.hidden = false; this.screenEl.scrollTop = 0; this.root.dataset.menu = cls.split(' ')[0] || 'on'; const f = $('[autofocus]', this.screenEl); f?.focus({preventScroll: true}); return new Promise((ok, no) => { this.pending = {ok, no}; }); }
  close() { this.screenEl.hidden = true; this.screenEl.innerHTML = ''; delete this.root.dataset.menu; }
  abort() { const p = this.pending; this.pending = null; p?.no(QUIT); }
  /* ---- match furniture ---- */
  clear() { this.bug.innerHTML = ''; this.say(); this.hint.textContent = ''; this.tag.hidden = true; this.stakesEl.textContent = ''; }
  shootout(a, b, you, them, turn) {
    const dots = (r, n) => { const show = n > 5 ? r.slice(-4) : r, total = n > 5 ? Math.min(5, show.length + (r.length < n ? 1 : 0)) : 5; let h = ''; for (let i = 0; i < total; i++) h += `<i class="${show[i] == null ? '' : show[i] ? 'in' : 'out'}"></i>`; return h; };
    const n = Math.max(5, you.length + (turn === 0 ? 1 : 0), them.length + (turn === 1 ? 1 : 0)), g = r => r.filter(Boolean).length;
    this.bug.innerHTML = `<div class="side ${turn === 0 ? 'on' : ''}" style="--k:${hex(a.k.base)};--j:${hex(a.k.second)}"><span class="dots">${dots(you, n)}</span><b>${a.code}</b><span class="n">${g(you)}</span></div><div class="side away ${turn === 1 ? 'on' : ''}" style="--k:${hex(b.k.base)};--j:${hex(b.k.second)}"><span class="n">${g(them)}</span><b>${b.code}</b><span class="dots">${dots(them, n)}</span></div>`;
    this.bug.setAttribute('aria-label', `${a.name} ${g(you)}, ${b.name} ${g(them)}`);
  }
  arcade({score, lives, max, mult, left}) { this.bug.innerHTML = `<div class="tally"><span class="big">${score.toLocaleString()}</span>${mult > 1 ? `<span class="mult">×${mult}</span>` : ''}${lives != null ? `<span class="lives" aria-label="${lives} lives">${'<i class="on"></i>'.repeat(lives)}${'<i></i>'.repeat(Math.max(0, max - lives))}</span>` : ''}${left ? `<span class="left">${left}</span>` : ''}</div>`; }
  toast(text) { const t = $('#toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
  pop(n) { const p = $('#pop'); p.textContent = `+${n.toLocaleString()}`; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); }
  stakes(text) { this.stakesEl.textContent = text || ''; }
  say(word = '', line = '', tone = '') { this.cap.className = `caption ${tone}`; this.cap.innerHTML = word ? `<strong>${word}</strong>${line ? `<span>${line}</span>` : ''}` : ''; if (word) { void this.cap.offsetWidth; this.cap.classList.add('show'); this.live.textContent = `${word}. ${line}`; } }
  // Called by the stage at each beat of a penalty.
  stage(st, beat) {
    const o = st.o, shoot = st.shooting, k = shoot ? 'shoot' : 'save', new_ = this.taught[k] < 4; this.root.dataset.beat = beat; this.root.dataset.side = k; const say = t => { this.hint.textContent = t; this.hint.classList.toggle('show', !!t); };
    if (beat === 'ready') { this.say(); this.tag.hidden = !o.tag; this.tag.innerHTML = o.tag ?? ''; this.stakes(o.stakes?.text); say(shoot ? this.touch ? 'Press anywhere to start the run-up' : 'Click to start the run-up' : new_ ? 'Drag to edge along your line. Wait for the kick.' : ''); }
    if (beat === 'run') { say(new_ || o.coach ? shoot ? 'Watch the keeper. Flick at the goal as the ring closes.' : 'Watch his body, then flick where you want to dive.' : ''); }
    if (beat === 'kick') { say(''); this.stakes(''); if (shoot && st.pen.shot.perfect) this.say('', '', ''); }
    if (beat === 'result') { this.taught[k]++; store.set('taught', this.taught); this.tag.hidden = true; const [w, l, t] = this.verdict(st, st.summary()); this.say(w, l, t); say(''); }
    if (beat === 'celebrate') { const g = st.pen.result === 'goal'; this.say(); this.tag.hidden = false; this.tag.innerHTML = `<b>${(g ? st.o.striker : st.o.keeper).short}</b> ${(g ? st.o.striker : st.o.keeper).from ?? ''}`; }
    if (beat === 'replay') { this.say(); this.root.dataset.replay = 1; say(this.touch ? 'Tap to skip' : 'Click to skip'); }
    if (beat === 'end') { delete this.root.dataset.replay; say(''); this.say(); }
  }
  // Say what happened, and if it went wrong, why. This is how players get better.
  verdict(st, s) {
    const h = s.shot, k = st.o.keeper.short, taker = st.o.striker.short, lead = h.lead.toFixed(2), kind = {ROCKET: 'Rocket', KNUCKLEBALL: 'Knuckleball', DRIVEN: 'Driven', CURLER: 'Curler', PLACED: 'Placed', PANENKA: 'Panenka', SCUFFED: 'Scuffed'}[h.name];
    if (st.shooting) {
      if (h.scuffed) return [s.result === 'goal' ? 'Scuffed in' : 'Scuffed', 'You need to flick before he reaches the ball.', s.result === 'goal' ? 'good' : 'bad'];
      if (s.result === 'goal') { const top = s.corner && h.y > 1.75, w = s.target ? 'Bullseye' : h.name === 'PANENKA' ? 'Panenka!' : top ? 'Top corner' : 'Goal'; const why = s.touched ? 'Through his hands' : s.sent ? 'Wrong way' : !s.dive ? 'He never moved' : s.post ? 'In off the woodwork' : h.perfect ? 'Perfect strike' : 'Beaten'; return [w, `${kind} · ${h.kmh} km/h · ${why}`, h.perfect ? 'good perfect' : 'good']; }
      if (s.result === 'post') return ['Off the woodwork', 'Inches away.', 'bad']; if (s.result === 'miss') return [h.y > 2.44 ? 'Over the bar' : 'Wide', h.power > .86 ? 'Too much on it. Flick a little slower for control.' : 'Aim just inside the frame.', 'bad'];
      const right = s.dive && Math.sign(h.x) === s.dive.dir; return ['Saved', h.lead > .32 && right ? `You flicked ${lead}s early and ${k} read it. Wait longer.` : Math.abs(h.x) < 1 ? `${k} stood his ground.` : h.power < .4 ? 'Not enough pace on it.' : `${k} went the right way. Aim closer to the corner.`, 'bad'];
    }
    if (s.result === 'save') return [s.dive?.kind === 'dive' && h.y > 1.6 ? 'What a save' : 'Saved', `${kind} from ${taker} · ${h.kmh} km/h`, 'good']; if (s.result === 'post') return ['Off the woodwork', `${taker} can’t believe it.`, 'good']; if (s.result === 'miss') return [h.y > 2.44 ? 'Over the bar' : 'Wide', `${taker} has missed.`, 'good'];
    const c = s.commit; return ['Goal', !s.dive ? 'Flick to dive as he strikes it.' : s.dive.dir !== Math.sign(h.x) && Math.abs(h.x) > .9 ? c < -.05 ? 'You went early and he saw it. Hold your nerve.' : 'He sent you the wrong way.' : c > .22 ? `Right side, ${c.toFixed(2)}s after the kick. Go sooner.` : 'Right idea, just out of reach.', 'bad'];
  }
}
export const keeperLine = (type, who) => `<b>${who ?? KEEPERS[type].name}</b> <em>${KEEPERS[type].title}</em><p>${KEEPERS[type].note}</p>`;
