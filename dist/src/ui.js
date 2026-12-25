// Everything flat: menus, scorebug, captions, hints. Plain DOM, no framework.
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

// Say what happened and, if it went wrong, the one thing to change. s is a stage summary. Returns [word, line, tone].
export function verdict(s, shooting, them) {
  const h = s.shot, pace = `${h.kmh} km/h`;
  if (shooting) {
    if (s.result === 'goal') { const word = s.corner ? 'Top corner!' : h.power > .85 ? 'Rocket!' : 'Goal!', why = s.touched ? 'He got a hand to it' : s.post ? 'In off the post' : s.gap < .35 ? 'Just past his fingers' : Math.abs(h.curve) > .5 ? 'Bent it round him' : !s.dive || s.dive.t > 90 || s.gap > 1.6 ? 'He got nowhere near it' : 'Right in the gap'; return [word, `${why}. ${pace}`, 'good']; }
    if (s.result === 'post') return [h.y > 2.2 ? 'Off the bar!' : 'Off the post!', 'So close. Aim a touch further in.', 'bad']; if (s.result === 'miss') return h.y > 2.44 ? ['Over the bar', 'You let go above the goal.', 'bad'] : ['Wide', 'You let go outside the post.', 'bad'];
    return ['Saved', s.off < 1 ? 'Straight at him. Swipe into the gap.' : s.soft ? 'Too slow. Swipe faster.' : 'He could reach that. Aim nearer the post.', 'bad'];
  }
  if (s.result === 'save') return [s.caught ? 'Caught it!' : s.dive?.kind === 'dive' && h.y > 1.5 ? 'What a save!' : 'Saved!', s.dared && !s.dared.late && s.dared.spare < .05 ? 'Only just in time.' : `You kept out ${them}.`, 'good']; if (s.result === 'post') return ['Off the post!', `${them} can’t believe it.`, 'good']; if (s.result === 'miss') return ['Wide!', `${them} has missed.`, 'good'];
  return ['They score', !s.dared ? 'Tap the circle to dive.' : s.dared.late ? 'Too late. Tap before the ring closes.' : s.dared.close ? 'You got a hand to it.' : 'You dived the wrong way. Tap the circle.', 'bad'];
}

export class UI {
  constructor() {
    this.root = $('#ui'); this.screenEl = $('#screen'); this.bug = $('#bug'); this.cap = $('#caption'); this.hint = $('#hint'); this.turn = $('#turn'); this.live = $('#live'); this.taught = {shoot: 0, save: 0, ...store.get('learnt', {})};
    this.screenEl.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && this.pending) { const r = this.pending; this.pending = null; r(b.dataset.v); } });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.back && this.pending) { e.preventDefault(); const r = this.pending; this.pending = null; r('back'); } });
  }
  // Show a screen and wait for one of its data-v buttons.
  ask(html, {cls = '', back = false} = {}) { this.back = back; this.screenEl.className = `screen ${cls}`; this.screenEl.innerHTML = html; this.screenEl.hidden = false; this.screenEl.scrollTop = 0; this.root.dataset.menu = cls.split(' ')[0] || 'on'; $('[autofocus]', this.screenEl)?.focus({preventScroll: true}); return new Promise(ok => { this.pending = ok; }); }
  close() { this.screenEl.hidden = true; this.screenEl.innerHTML = ''; delete this.root.dataset.menu; }
  /* ---- match furniture ---- */
  clear() { this.bug.innerHTML = this.turn.innerHTML = ''; this.say(); this.hint.textContent = ''; }
  shootout(a, b, you, them, turn) {
    const n = Math.max(5, you.length + (turn === 0 ? 1 : 0), them.length + (turn === 1 ? 1 : 0)), from = n - 5, g = r => r.filter(Boolean).length;
    const dots = (r, now) => Array.from({length: 5}, (_, i) => { const v = r[from + i]; return `<i class="${v == null ? now && from + i === r.length ? 'next' : '' : v ? 'in' : 'out'}"></i>`; }).join('');
    this.bug.innerHTML = `<div class="side ${turn === 0 ? 'on' : ''}" style="--k:${hex(a.k.base)}"><b>YOU</b><span class="dots">${dots(you, turn === 0)}</span><span class="n">${g(you)}</span></div><div class="side away ${turn === 1 ? 'on' : ''}" style="--k:${hex(b.k.base)}"><span class="n">${g(them)}</span><span class="dots">${dots(them, turn === 1)}</span><b>${b.code}</b></div>`;
    this.bug.setAttribute('aria-label', `You ${g(you)}, ${b.name} ${g(them)}`);
  }
  say(word = '', line = '', tone = '') { this.cap.className = `caption ${tone}`; this.cap.innerHTML = word ? `<strong>${word}</strong>${line ? `<span>${line}</span>` : ''}` : ''; if (word) { void this.cap.offsetWidth; this.cap.classList.add('show'); this.live.textContent = `${word} ${line}`; } }
  hush() { this.hint.classList.remove('show'); }
  // Called by the stage at each beat of a penalty.
  stage(st, beat) {
    const o = st.o, shoot = st.shooting, k = shoot ? 'shoot' : 'save', say = t => { this.hint.textContent = t; this.hint.classList.toggle('show', !!t); }; this.root.dataset.beat = beat; this.root.dataset.side = k;
    if (beat === 'ready') { this.say(); const risk = o.stakes?.text; this.turn.innerHTML = `<strong>${shoot ? 'Your kick' : 'You’re in goal'}</strong>${risk ? `<b>${risk}</b>` : ''}`; this.turn.classList.remove('show'); void this.turn.offsetWidth; this.turn.classList.add('show'); this.live.textContent = this.turn.textContent; say(o.teach ? shoot ? 'Swipe the ball into the gap. Faster is harder to stop.' : 'Get ready to tap where the ball is going' : ''); }
    if (beat === 'run' && shoot) say(''); if (beat === 'kick') { this.turn.classList.remove('show'); say(!shoot && o.teach ? 'Tap the circle!' : ''); }
    if (beat === 'result') { const s = st.summary(); if (shoot ? s.mine : s.dared) { this.taught[k]++; store.set('learnt', this.taught); } const V = verdict(s, shoot, o.striker.short); this.root.dataset.tone = V[2]; this.say(...V); say(''); }
    if (beat === 'celebrate') this.say(); if (beat === 'replay') { this.root.dataset.replay = 1; say('Replay. Tap to skip'); } if (beat === 'end') { delete this.root.dataset.replay; this.turn.classList.remove('show'); say(''); this.say(); }
  }
}
