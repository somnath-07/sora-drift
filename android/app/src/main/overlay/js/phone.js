// The game on a phone: thumbs, tilting, and how fine a picture the phone can draw. Nothing here runs on a computer with a mouse.
//  - right half of the screen: held down she speeds up, a swipe up is a jump (kept down on the sky road: a sky leap)
//  - left half, with a button to aim at: held down she drifts
//  - left and right: the phone is tilted. where there is no tilt to be had there are two arrows
import { clamp, abs, sign, min, max, sin, cos, exp, D2R } from './common.js';
const $ = id => document.getElementById(id), make = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const DEAD = 1.2, FULL = 16, SWIPE = 34;   // degrees that count as straight, degrees for all the way over, points a thumb must travel for a jump

// ---------- how fine the picture is, from the best to the plainest. d: dots per point of the screen. ms: smoothing of edges. mir: size of the reflections. nth: a new reflection every so many pictures. fine: how carefully hair and cloth are reckoned. grass: how much of it
export const LEVELS = [
  { d: 2, ms: 4, mir: .50, nth: 1, fine: .8, grass: 1 }, { d: 1.75, ms: 4, mir: .45, nth: 1, fine: .8, grass: .9 }, { d: 1.5, ms: 2, mir: .42, nth: 2, fine: .7, grass: .75 },
  { d: 1.3, ms: 0, mir: .38, nth: 2, fine: .4, grass: .6 }, { d: 1.2, ms: 0, mir: .35, nth: 2, fine: .4, grass: .45 }, { d: 1.05, ms: 0, mir: .32, nth: 3, fine: .4, grass: .3 },
  { d: .9, ms: 0, mir: .30, nth: 3, fine: .35, grass: .25 }];
const MOST = 2.3e6;                        // dots in one picture, however big the screen (a tablet)

export class Phone {
  // o: store, key (what is held down), jump(), size() (draw at another size), mode(), pop(), paused()
  constructor(o) {
    this.o = o; this.at = 0; this.zero = 0; this.steer = 0; this.hold = false; this.seen = 0; this.asked = false; this.ways = o.store.get('steer') === 'arrows' ? 'arrows' : 'tilt'; this.arrow = 0; this.fingers = new Map();
    const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent), was = o.store.get('fine-v2'); this.level = Number.isInteger(was) ? clamp(was, 0, LEVELS.length - 1) : apple ? 1 : 2; this.fresh();
    this.smooth = o.store.get('graphics') === 'smooth';
    if (this.smooth) { this.level=4; this.calm=true; }
    this.build(); this.listen(); this.show();
  }
  // ---------- the screen
  build() {
    const zone = this.zone = make('div', ''), box = this.box = make('div', ''); zone.id = 'touch'; box.id = 'thumbs';
    box.innerHTML = '<div class="l"><div id="arrows"><button data-a="-1" type="button" aria-label="Steer left">←</button><button data-a="1" type="button" aria-label="Steer right">→</button></div><button id="drift" type="button">Drift</button></div><div id="gas" aria-hidden="true"><i></i><b>Hold</b><span>Speed</span></div>';
    $('c').after(zone); document.body.append(box); this.drift = $('drift'); this.gas = $('gas');
    // how it is ridden: shown once, before the first ride
    const how = this.how = make('section', 'off', '<div><h2>How to ride</h2><ul><li class="tilt"><i></i><b>Tilt</b><span>your phone to steer</span></li><li class="push"><i></i><b>Hold right</b><span>to speed up</span></li><li class="up"><i></i><b>Swipe up</b><span>to jump</span></li><li class="slide"><i></i><b>Hold left</b><span>to drift round bends</span></li></ul><button class="main" type="button">Got it</button></div>'); how.id = 'how'; how.setAttribute('aria-label', 'How to ride'); document.body.append(how);
    this.knobs = [document.querySelector('#extraControls'), document.querySelector('#hold .row')].filter(Boolean).map(row => { const b = make('button', 'plain steerb'); b.type = 'button'; b.onclick = () => { this.turn(this.ways === 'tilt' ? 'arrows' : 'tilt'); if (this.ways === 'tilt') this.ask(true); }; row.append(b); return b; });
  }
  turn(w) { this.ways = w; this.o.store.set('steer', w); this.arrow = 0; this.show(); }
  // arrows are there when they are wanted, and when the phone does not say how it is held
  get arrows() { return this.ways === 'arrows' || this.dumb; }
  show() { document.body.dataset.steer = this.arrows ? 'arrows' : 'tilt'; for (const b of this.knobs) b.textContent = this.ways === 'arrows' ? 'Steer: arrows' : 'Steer: tilt'; }
  // before the first ride: how it is done, and then the question whether the phone may tell how it is held. true: go on at once
  first(go, must) {
    if (this.asked) return true; const next = () => { this.how.classList.add('off'); this.ask().then(go); }; if (this.o.store.get('how') && !must) { next(); return false; }
    this.how.classList.remove('off'); this.how.querySelector('button').onclick = () => { this.o.store.set('how', 1); next(); }; return false;
  }
  // somebody who came by a link is in the lobby without having tapped anything
  meet() { this.first(() => { }, !!window.DeviceOrientationEvent?.requestPermission); }
  // Safari only tells after a question that has to follow a tap
  async ask(again) {
    if (this.asked && !again) return; this.asked = true; if (this.ways === 'arrows') return; const D = window.DeviceOrientationEvent; let ok = !!D; try { if (D?.requestPermission) ok = await D.requestPermission() === 'granted'; } catch (e) { ok = false; }
    if (!ok) { this.dumb = true; this.show(); } else { this.dumb = false; this.show(); this.since = performance.now(); } this.wide();
  }
  // Android: the whole screen, and it does not turn round while it is tilted
  wide() { /* Native activity handles immersive landscape. */ }
  // ---------- tilting
  listen() {
    addEventListener('deviceorientation', e => { if (e.beta === null || e.gamma === null || e.beta === undefined) return; const b = e.beta * D2R, g = e.gamma * D2R; this.held(-cos(b) * sin(g), sin(b)); });
    // phones without a gyroscope only know which way is down
    addEventListener('devicemotion', e => { const a = e.accelerationIncludingGravity; if (this.gyro || !a || a.x === null || !/Android/.test(navigator.userAgent)) return; const l = Math.hypot(a.x, a.y, a.z) || 1; this.held(a.x / l, a.y / l, true); });
    const re = () => { this.zero = null; }; addEventListener('orientationchange', re); screen.orientation?.addEventListener?.('change', re);
    const z = this.zone, down = (e, side) => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); this.fingers.set(e.pointerId, { side, y: e.clientY, up: false, been: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] }); this.press(); };
    const move = e => {
      const f = this.fingers.get(e.pointerId); if (!f) return; for (const q of e.getCoalescedEvents?.() || []) this.swipe(f, q); this.swipe(f, e);
    }, up = e => { const f = this.fingers.get(e.pointerId); if (!f) return; if (e.type === 'pointerup') this.swipe(f, e); this.fingers.delete(e.pointerId); this.press(); };
    z.addEventListener('pointerdown', e => down(e, e.clientX > innerWidth / 2 ? 'r' : 'l')); this.drift.addEventListener('pointerdown', e => down(e, 'l'));
    for (const t of [z, this.drift]) t.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up);
    for (const b of this.box.querySelectorAll('[data-a]')) { const set = v => { this.arrow = v; for (const q of this.box.querySelectorAll('[data-a]')) q.classList.toggle('on', +q.dataset.a === v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { } b.held = true; set(+b.dataset.a); }); b.addEventListener('pointermove', e => { if (!b.held) return; const r = $('arrows').getBoundingClientRect(); set(e.clientX < r.left + r.width / 2 ? -1 : 1); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { b.held = false; set(0); }); }
    // the page itself never moves, and two fingers never make it bigger
    document.addEventListener('touchmove', e => { if (document.body.classList.contains('ride')) e.preventDefault(); }, { passive: false }); for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
    addEventListener('blur', () => this.loose()); document.addEventListener('visibilitychange', () => this.loose());
  }
  // x, y: how much of 'up' lies along the short and the long side of the phone
  held(x, y, plain) {
    if (!plain) this.gyro = true; const a = (screen.orientation?.angle ?? window.orientation ?? 0) * D2R, side = x * cos(a) - y * sin(a), deg = -Math.asin(clamp(side, -1, 1)) / D2R, now = performance.now(), dt = min(.1, (now - this.seen) / 1000); this.seen = now;
    this.at += (deg - this.at) * (1 - exp(-(plain ? 14 : 34) * dt)); if (this.zero === null) { this.at = deg; this.level0(); } if (this.dumb && this.ways === 'tilt') { this.dumb = false; this.show(); }
  }
  // however it is held as the ride begins: that is straight on
  level0() { this.zero = abs(this.at) < 28 ? this.at : 0; }
  // ---------- thumbs
  swipe(f, e) {
    // where the thumb has been in the last moment. it rests without a word, so a place counts until the next one is told: a flick may be told in a single step
    const h = f.been, y = e.clientY, t = e.timeStamp; h.push({ x: e.clientX, y, t }); while (h.length > 2 && h[1].t < t - 400) h.shift();
    if (f.up) { if (y > f.y + 10) { f.up = false; h.splice(0, h.length - 1); } else { f.y = min(f.y, y); return; } }
    let low = h[0]; for (const p of h) if (p.y >= low.y) low = p; const d = low.y - y; if (d > SWIPE && d > abs(e.clientX - low.x) * .8) { f.up = true; f.y = y; if (f.side === 'l') f.side = 'j'; this.o.jump(); this.press(); }
  }
  press() {
    const { key } = this.o; let l = false, r = false, h = false; for (const f of this.fingers.values()) { if (f.side === 'l') l = true; if (f.side === 'r') r = true; if (f.up) h = true; } key.s = l; key.t = r; this.hold = h; this.drift.classList.toggle('on', l); this.gas.classList.toggle('on', r); this.gas.classList.toggle('up', h);
  }
  loose() { this.fingers.clear(); this.arrow = 0; for (const b of this.box.querySelectorAll('[data-a]')) { b.held = false; b.classList.remove('on'); } this.press(); }
  // a ride begins, or goes on after a pause
  begin() { if (this.good >= 10 && this.level > (this.top || 0) && !this.calm) { this.good = 0; this.set(max(0, this.level - (this.level > 2 && !this.top ? 2 : 1))); }   // steady so far: a finer picture for this ride
    this.loose(); this.level0(); this.since = performance.now(); this.steer = 0; }
  // before each picture
  step(dt) {
    if (this.ways === 'tilt' && !this.dumb && this.asked && this.o.mode() === 'ride' && performance.now() - max(this.seen, this.since || 0) > 1400) { this.dumb = true; this.show(); this.o.pop('Use the arrows', 'this phone does not tell how it is tilted', 'near'); }
    let want = this.arrow; if (!this.arrows) { const d = this.at - (this.zero || 0), x = clamp((abs(d) - DEAD) / (FULL - DEAD)); want = sign(d) * Math.pow(x, 1.15); } this.steer = this.arrows ? this.steer + (want - this.steer) * (1 - exp(-22 * dt)) : want; if (abs(this.steer) < .004) this.steer = 0; return this.steer;
  }
  // ---------- the picture: as fine as it can be while it still runs smoothly
  get q() { return LEVELS[this.level]; }
  dots(w, h) { return min(this.q.d, max(window.devicePixelRatio || 1, 1), Math.sqrt(MOST / (w * h))); }
  fresh() { this.last50 = []; this.slow = 0; this.skip = 12; }
  set(l) { this.level = clamp(l, 0, LEVELS.length - 1); this.fresh(); this.o.size(); }
  // ms: how long after the last picture this one came
  watch(ms) {
    if (this.smooth || ms > 250) { return; } if (this.calm) { this.stalls = ms > 39 ? (this.stalls || 0) + 1 : 0; if (this.stalls < 20) return; this.stalls=0; this.calm=false; } if (this.skip > 0) { this.skip--; return; } (this.last50 ||= []).push(ms); if (this.last50.length < 50) return;
    // without its five worst pictures: a short stumble (something new being drawn, a message coming in) says nothing about the phone
    const L = this.last50.sort((a, b) => a - b), f = L.slice(0, 45).reduce((a, b) => a + b, 0) / 45, T = this.test; this.last50 = [];
    if (T) {   // it was made plainer: did that help? a phone that saves its battery draws thirty pictures a second, whatever they look like
      if (f < T.f * .93) { this.test = null; if (f <= 19) { this.keep(); return; } } else if (++T.n > 1) { this.test = null; this.calm = true; this.level = T.from; this.keep(); this.set(this.level); return; } }
    if (f <= 20 || (this.level >= 4 && f <= 34.5)) { this.good = f <= 17.4 ? (this.good || 0) + 1 : 0; this.slow = 0; this.keep(); return; } this.good = 0; if (f <= 30 && ++this.slow < 2) return; this.slow = 0;   // twice in a row, unless it is plain to see
    this.top = min(this.level + 1, LEVELS.length - 1); if (this.level >= LEVELS.length - 1) { this.keep(); return; }
    if (!this.test) this.test = { f, from: this.level, n: 0 }; this.set(this.level + (f > 36 ? 2 : 1));
  }
  keep() { if (this.kept !== this.level) this.o.store.set('fine-v2', this.kept = this.level); }
  // a screen that shows 120 pictures a second gets every second one: half the heat, and an even pace
  pass(t) { if (t - (this.drawn || 0) < (this.smooth ? 30 : 10.2)) return false; this.drawn = t; return true; }
  // the time between two pictures, without the little stumbles of the clock
  even(dt) { this.owe = (this.owe || 0) + dt; const e = this.last_ = this.last_ ? this.last_ + (dt - this.last_) * .3 : dt; const go = clamp(e + (this.owe - e) * .15, 0, .05); this.owe = clamp(this.owe - go, -.02, .03); return go; }
}
