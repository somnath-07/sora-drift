// Riding with friends: the lobby, the race that starts for everybody at the same moment, and the other skaters on the road.
// Nobody waits for anybody: each player's own ride is worked out at home. The others are ridden forward from their last word by the same rules as every board,
// so they are seen where they are now, not where they were when the word was sent.
import { THREE, sin, cos, abs, sign, min, max, clamp, sst, exp, ease, atan2, hypot, floor } from './common.js';
import { COURSES } from './courses.js';
import { RHW, START } from './path.js';
import { KINDS } from './game.js';
import { Rider, people } from './rider.js';
import { NAMES, WHO, sane } from './wardrobe.js';
import { fence } from './roadside.js';
import { Room, isCode, SEATS } from './net.js';
import { stage } from './stage.js';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const STATE = 1, CARS = 2, RATE = 1 / 30, CARRATE = 1 / 12, GRID = [0, -1.9, 1.9], INK = ['#ffc531', '#ff6b4a', '#3fd8ff'], WAIT = 3800, OLD = 1300, FULL = 44;
const place = n => ['1st', '2nd', '3rd'][n], fix = x => Number.isFinite(x) ? x : 0, clock = t => { t = Math.round(t * 100) / 100; const m = t / 60 | 0, s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- one of the others
class Mate {
  constructor(seat) { this.seat = seat; this.rider = null; this.b = null; this.tag = el('div', 'tag'); this.tag.style.setProperty('--c', INK[seat]); this.tag.append(el('b'), el('i')); this.tag.hidden = true; $('tags').append(this.tag); this.clear(); }
  clear() { this.seq = -1; this.next = null; this.at = -1e9; this.es = this.eu = this.ey = 0; this.inp = { steer: 0, slide: false, tuck: false, jump: false }; this.fallen = false; this.done = 0; this.hot = 0; this.ghost = false; this.led = null; this.lying = 0; }
  // the clothes are fetched first. a second wish that comes in meanwhile is seen to afterwards
  async dress(p, api) {
    this.want = p; if (this.job) return; this.job = true; while (this.want && !this.gone) { const w = this.want; this.want = null; try { if (this.rider?.who !== w.who) { const wear = { [w.who]: { ...w.look } }; await people(() => { }, wear, [w.who]); if (this.gone) break; this.rider?.drop(); if (this.rider) api.scene.remove(this.rider.group); this.rider = new Rider(w.who, api.path(), wear[w.who], true); this.rider.group.visible = false; api.scene.add(this.rider.group); } else await this.rider.wear(w.look); } catch (e) { if (!this.want && !this.gone && (this.sad = (this.sad || 0) + 1) < 6) { await new Promise(r => setTimeout(r, 2500)); this.want ||= w; } } } this.job = false;
  }
  drop(api) { this.gone = true; this.tag.remove(); if (this.rider) { api.scene.remove(this.rider.group); this.rider.drop(); } this.rider = null; }
  // a word from them. only the newest counts
  hear(v) { if (v.byteLength !== FULL) return; const q = v.getUint16(2); if (this.seq >= 0 && ((q - this.seq) & 65535) > 32767 || q === this.seq) return; this.seq = q; this.next = v; this.at = performance.now(); }
  read(v, now, P) {
    const said = v.getFloat64(4); if (!Number.isFinite(said)) return; const b = this.b, s0 = b.s + this.es, u0 = b.u + this.eu, y0 = b.y + this.ey, first = !this.heard, k = v.getUint8(25), m = v.getUint8(26), was = this.fallen; this.heard = true;
    const age = clamp(now - said, 0, 1), T = i => v.getUint16(i) / 60000; b.s = clamp(fix(v.getFloat32(12)), 0, P.length - 30); b.u = v.getInt16(16) / 4000; b.v = v.getUint16(18) / 1000; b.vu = v.getInt16(20) / 1000; b.lean = v.getInt8(22) / 200; b.tuck = v.getUint8(23) / 255; b.slide = v.getUint8(24) / 255; b.side = k & 1 ? 1 : -1; if (k & 2) { if (!b.held) b.thrown = b.time - .4; b.held = b.side; } else b.held = 0;
    const dir = m & 8 ? 1 : -1; b.air = k & 4 ? { t: T(28), kind: m & 4 ? 'big' : 'flip', dir, u: v.getInt16(36) / 4000 } : null; b.load = v.getUint8(27) / 255; b.kind = m & 4 ? 'big' : 'flip'; b.dir = dir; b.push = v.getUint16(32) / 1000; b.landed = v.getUint8(34) / 255; if (!b.air) { b.y = b.vy = 0; } if ('leap' in b) { b._v = b.vu; b.leap = k & 8 && b.air ? { t: T(30), u: b.air.u } : null; if (b.leap) b.air.leap = true; }
    this.fallen = !!(k & 16); this.surge = !!(k & 64); this.ghost = !!(k & 128); this.hot = v.getUint8(35) / 255; this.inp = { steer: v.getInt8(40) / 127, slide: !!(m & 1), tuck: !!(m & 2), jump: false, boost: this.surge ? 3 : 0 }; const t = v.getUint16(41) / 100; if (k & 32 && t > 0) this.done = t;
    // on the way here nobody knows how long she went on steering like that: most turns are short, so the guess lets go of it little by little
    if (!this.fallen) { const w = this.inp.steer; for (let left = age, t = 0; left > 1e-4;) { const h = min(left, 1 / 60); t += h; this.inp.steer = w * exp(-t / .22); b.step(h, this.inp); left -= h; } }
    if (first || was !== this.fallen || abs(s0 - b.s) > 14) this.es = this.eu = this.ey = 0; else { this.es = s0 - b.s; this.eu = u0 - b.u; this.ey = clamp(y0 - b.y, -1.2, 1.2); }
    if (this.fallen && !was) this.falls = true; if (!this.fallen && was) this.rises = true;
  }
  get fresh() { return performance.now() - this.at < OLD; }
  get s() { return this.b.s + this.es; } get u() { return this.b.u + this.eu; }
  // one step of time: the last word is ridden on, and what was guessed wrong is made good little by little
  step(dt, now, P) {
    if (this.fresh && !this.fallen && this.inp) { this.inp.steer *= exp(-dt / .22); this.b.step(dt, this.inp); if (this.b.s > P.length - 30) this.b.s = P.length - 30; }
    if (this.next) { this.read(this.next, now, P); this.next = null; }
    const k = exp(-9 * dt); this.es *= k; this.eu *= k; this.ey *= k;
  }
  pose() { const o = this.b.pose(0); o.s += this.es; o.u += this.eu; o.y = max(0, o.y + this.ey); if (!this.fresh) o.v = 0; return o; }
}

export class Friends {
  // api: what the rest of the game lends: scene, path(), game(), world(), me(), course(), busy(), mode(), load(i), ride(), menu(), dress(), pop(), snd, store, who(), look(), shopping()
  constructor(api) { this.api = api; this.room = null; this.mates = new Map(); this.phase = 'off'; this.round = 0; this.seq = 0; this.cseq = 0; this.cars = null; this.sent = 0; this.csent = 0; this.key = ''; this.build(); }
  get on() { return this.phase !== 'off'; }
  get lobby() { return this.phase === 'lobby' || this.phase === 'join' || this.phase === 'lost'; }
  get racing() { return this.phase === 'race'; }
  get pack() { return [...this.mates.values()].filter(m => m.rider); }
  get riders() { return this.crowd.filter(m => m.rider); }
  get crowd() { return [...this.mates.values()].filter(m => m.b && m.heard && this.seats.includes(m.seat)); }   // whoever rides along, seen or not
  self() { const a = this.api; return { name: this.name(), who: a.who(), look: a.look(), at: a.busy() || this.loading ? -1 : COURSES.indexOf(a.course()) }; }
  name() { return (a => a || NAMES[this.api.who()])((this.api.store.get('nick') || '').trim().slice(0, 12)); }
  // two of the same name are told apart by their place
  label(p) { return (this.room?.people || []).some(q => q.seat < p.seat && q.name === p.name) ? p.name + ' ' + (p.seat + 1) : p.name; }
  clean(m) { m = m && typeof m === 'object' ? m : {}; const who = WHO.includes(m.who) ? m.who : 'girl'; return { name: String(m.name ?? '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 12) || NAMES[who], who, look: sane(who, m.look), at: Number.isInteger(m.at) && COURSES[m.at] ? m.at : -1 }; }

  // ---------- in and out
  hooks() { return { busy: () => this.racing, clean: m => this.clean(m), more: () => ({ road: this.road, racing: this.racing }), state: () => this.people(), welcome: m => { this.road = Number.isInteger(m.road) && COURSES[m.road] ? m.road : 0; this.late = !!m.racing; }, came: s => { const p = this.room.person(s); if (p) { this.note(this.label(p) + ' is here'); this.api.snd.play('tick'); } }, left: (s, p) => { if (this.racing) this.api.pop(p.name + ' left', '', 'near'); else this.note(p.name + ' has left'); this.score(); }, gone: () => this.lost(), said: (s, m) => this.said(s, m), dash: (s, v) => this.dash(s, v), tick: () => { this.pings(); this.score(); } }; }
  async host() {
    if (this.on && this.phase !== 'lost' || this.api.busy()) return; this.late = false; this.phase = 'join'; this.road = COURSES.indexOf(this.api.course()); this.words = 'Opening the lobby…'; this.show(); const r = this.room = new Room(this.hooks());
    try { await r.create(this.self()); if (this.room !== r) return; this.phase = 'lobby'; this.words = ''; this.people(); this.note('Send the link to your friends'); } catch (e) { if (this.room === r) this.fail('The lobby could not be opened. Check your connection and try again.', () => this.host()); }
  }
  async join(code) {
    if (this.on) await this.leave(true); this.phase = 'join'; this.words = 'Joining your friend…'; this.show(); const r = this.room = new Room(this.hooks());
    try { await r.join(code, this.self()); if (this.room !== r) return; this.phase = 'lobby'; this.words = ''; this.people(); await this.go_(this.road); }
    catch (e) { if (this.room !== r) return; this.fail({ full: 'This lobby is full. Three can ride together.', version: 'Your friend has another version of the game. Reload the page, both of you.', nobody: 'Nobody answers at this link. The lobby may be closed: ask your friend for a new link.', post: 'No connection. Check your internet and try again.' }[e.message] || 'The lobby could not be reached.', ['full', 'nobody', 'post'].includes(e.message) ? () => this.join(code) : null); }
  }
  fail(words, again) { this.room?.close(); this.room = null; this.phase = 'lost'; this.words = words; this.again = again; this.show(); this.draw(); }
  lost() { if (this.racing && !this.over) { this.api.pop('Host left', 'ride on to the finish', 'warn'); this.orphan = true; return; } const was = this.phase; this.wipe(); if (was === 'race') this.api.menu(); this.fail('The host has closed the lobby.'); }
  leave(stay) { if (!this.on) return; this.room?.close(); this.room = null; this.wipe(); this.phase = 'off'; if (location.hash.startsWith('#join=')) history.replaceState(null, '', location.pathname + location.search); document.body.classList.remove('friends'); if (!stay) this.api.menu(); }
  wipe() { this.late = false; for (const m of this.mates.values()) m.drop(this.api); this.mates.clear(); this.free(); this.key = ''; this.orphan = false; $('place').classList.add('off'); }
  // the game gets its own rival and its own cars back
  free() { const g = this.game; if (g) { g.net = null; g.r = this.foe; g.lay?.(); } this.game = null; }
  // who is here has changed
  people() {
    if (!this.room) return; for (const [s, m] of this.mates) if (!this.room.person(s)) { m.drop(this.api); this.mates.delete(s); } for (const p of this.room.people) { if (p.seat === this.room.seat) continue; let m = this.mates.get(p.seat); if (!m) this.mates.set(p.seat, m = new Mate(p.seat)); const k = p.who + JSON.stringify(p.look); if (m.key !== k) { m.key = k; m.dress(p, this.api); } m.tag.firstChild.textContent = this.label(p); } this.draw();
  }
  changed() { if (this.room && this.phase !== 'join') { this.room.am(this.self()); } }
  async go_(i) { this.road = i; this.draw(); if (this.loading) return; this.loading = true; try { while (this.on && COURSES[this.road] !== this.api.course()) { this.changed(); await this.api.load(this.road); } } finally { this.loading = false; } if (!this.on) return; if (this.lobby) this.show(); this.changed(); }
  pick(i) { if (!this.room?.host || this.api.busy() || i === this.road) return; this.api.snd.play('tick'); this.room.say({ e: 'road', i }); this.go_(i); }
  get ready() { const P = this.room?.people || []; return P.length > 1 && P.every(p => p.at === this.road) && !this.api.busy() && !this.loading; }
  begin() { if (!this.room?.host || !this.ready) return; const m = { e: 'go', at: this.room.time + WAIT, road: this.road, seats: this.room.people.map(p => p.seat), n: this.round + 1 & 255, lot: this.api.game().draw(true) }; this.room.say(m); this.start(m); }
  said(seat, m) {
    if (m.e === 'smash' && this.racing && Number.isInteger(m.i)) { const c = this.game?.cars[m.i]; if (c && !c.wreck && c.on) { c.on = false; c.off = true; c.wreck = { v: 14, side: sign(c.u) || 1 }; c.told = true; } return; }
    if (seat !== 0 || this.room?.host) return; if (m.e === 'road' && Number.isInteger(m.i) && COURSES[m.i]) this.go_(m.i); else if (m.e === 'go' && Number.isFinite(m.at) && Array.isArray(m.seats)) { if (m.seats.includes(this.room.seat) && COURSES.indexOf(this.api.course()) === m.road && !this.api.busy() && !this.loading) this.start(m); else { this.late = true; this.draw(); } } else if (m.e === 'lobby') this.back();
  }
  // everybody back to the lobby
  home() { if (this.orphan) { this.leave(); return; } if (this.room?.host) this.room.say({ e: 'lobby' }); this.back(); }
  back() { this.late = false; if (this.racing) { this.phase = 'lobby'; this.free(); $('place').classList.add('off'); for (const m of this.mates.values()) { m.clear(); m.rider?.reset(); m.heard = false; m.b = null; } this.api.menu(); } this.show(); this.changed(); }

  // ---------- the race
  start(m) {
    document.activeElement?.blur?.(); if (this.api.shopping()) this.api.shut(); this.phase = 'race'; this.late = false; this.t0 = m.at; this.round = m.n & 255; this.seats = m.seats; this.held = -1; this.over = false; this.mine = 0; this.clock = -WAIT / 1000; this.sent = this.csent = 0; this.auth = -1; this.cars = null; this.cat = 0; this.ghost = 0; this.menu(false); $('lobby').classList.add('off'); $('place').classList.add('off'); this.free(); this.api.game().next = Number.isInteger(m.lot) ? m.lot : 1; this.api.ride();
    const g = this.game = this.api.game(); this.foe = g.r; g.net = this; g.b.reset(START, GRID[this.room.seat]); g.cam.u = g.b.u; const B = g.b.constructor; for (const [s, q] of this.mates) { q.clear(); q.b = new B(g.path); q.b.reset(START, GRID[s]); q.heard = true; q.rider?.reset(); if (q.rider) q.rider.path = g.path; } this.near(); this.api.pop('', '');
  }
  // the time of the race. it follows the clock of the host, but softly, so that a corrected clock never makes the picture jump
  tick(dt) {
    const real = (this.room ? this.room.time : performance.now() + this.lastOff) / 1000 - this.t0 / 1000, err = real - this.clock - dt; let d = abs(err) > .3 ? max(0, real - this.clock) : max(0, dt + err * .1); this.clock = abs(err) > .3 ? real : this.clock + d; if (this.room) this.lastOff = this.room.off;
    if (abs(err) > .3 && this.clock > .5 && this.cars && this.cars.seat !== this.room?.seat && this.clock - this.cars.v.getFloat64(4) < 1.5) { this.cars.new = true; this.auth = this.cars.seat; this.hearCars(); }   // back after a while away: the cars are where the others had them
    if (this.clock < 0) { const n = Math.ceil(-this.clock); if (n !== this.held && n <= 3) { this.held = n; this.api.pop(String(n), '', 'near'); this.api.snd.play('tick'); } return 0; } if (this.held) { this.held = 0; this.api.pop('Go!', '', 'trick'); this.api.snd.play('points', 2); } return min(d, .25, this.clock);
  }
  get waiting() { return this.clock < 0; }
  // whoever is nearest takes the place of the rival: the camera, the light and the lens look at that one
  near() { const g = this.game, L = this.riders; if (!L.length) return; let n = L[0]; for (const m of L) if (abs(m.s - g.b.s) < abs(n.s - g.b.s) - (n === this.close ? 1.5 : 0)) n = m; if (this.close && L.includes(this.close) && abs(this.close.s - g.b.s) < abs(n.s - g.b.s) + 1.5) n = this.close; this.close = n; g.r = n.b; }
  rivals(dt) {
    const g = this.game, b = g.b; if (this.ghost > 0) this.ghost -= dt; if (g.crash || g.done) return;
    for (const m of this.crowd) { if (!m.fresh) continue; const gap = m.s - b.s, du = b.u - m.u; if (!m.fallen && !m.ghost && !(this.ghost > 0) && abs(gap) < 1.25 && abs(du) < .72 && abs(b.y - m.b.y) < .8 && !b.shoveK) { b.shove = sign(du) || (this.room?.seat > m.seat ? 1 : -1); b.shoveK = .55; g.shake = 1; g.events.push(['bump']); }
      if (m.led === null) m.led = gap > 0; else if (m.led && gap < -1.5) { m.led = false; if (g.time > 4 && g.time - (m.past || -9) > 6) { m.past = g.time; g.award(150, 'Past ' + m.tag.firstChild.textContent, 'near'); } } else if (gap > 1.5) m.led = true; }
  }
  // the cars are the same for everybody: the first seat that is awake drives them, the others hear where they are
  traffic(dt) {
    const g = this.game, b = g.b, L = this.crowd.filter(m => m.fresh), me = this.room?.seat ?? 9, boss = L.reduce((a, m) => min(a, m.seat), me); this.auth = boss;
    if (boss === me) this.drive(dt, [{ s: b.s, fall: !!g.crash, done: !!g.done }, ...L.map(m => ({ s: m.s, fall: m.fallen, done: !!m.done }))]);
    else for (const c of g.cars) if (c.on) { const v = c.now ?? c.v; c.at += v * c.dir * dt; const k = exp(-6 * dt); c.es = (c.es || 0) * k; c.s = c.at + c.es; const u = c.u; c.u += clamp(c.to - c.u, -2.2 * dt, 2.2 * dt); c.turn = ease(c.turn || 0, v > .5 ? clamp(atan2(c.u - u, v * dt), -.3, .3) : 0, 5, dt); }
    g.cars.forEach((c, i) => { if (c.wreck && !c.told) { c.told = true; this.room?.say({ e: 'smash', i }); } });
    for (const c of g.cars) { if (!c.on) continue; const d0 = c.d ?? c.s - b.s, d = c.d = c.s - b.s; if (g.crash || g.done || this.ghost > 0) continue; const du = abs(b.u - c.u); if (abs(d) < c.half + .22 && du < 1 && b.y < c.top * .86) { g.fall('car', c); if (g.crash) return; continue; }
      if (!c.seen && d < 0 && d0 >= 0) { c.seen = 1; if (du < 1) { g.award(500, 'Over the car!', 'trick'); continue; } const gap = du - .92; if (gap < 1.15) { g.nearMisses++; g.shake = max(g.shake, .5); g.award(clamp(330 - gap * 210, 90, 330) * clamp(b.v / 20, .6, 1.3), gap < .35 ? 'So close!' : 'Close pass', 'near'); } } }
  }
  // the same manners as on the road of one skater, only that they mind all of them
  drive(dt, heads) {
    const g = this.game, on = heads.filter(h => !h.done), H = on.length ? on : heads, lead = max(...H.map(h => h.s)), tail = min(...H.map(h => h.s));
    for (const c of g.cars) {
      if (!c.on && !c.off && lead > c.from) c.on = true; if (!c.on) continue; let v = c.v, to = c.lane, thing = null, away = 0; for (const t of g.things) { const a = (t.s - c.s) * c.dir; if (a > -4.5 && a < 40 && abs(t.u - c.lane) < t.w + 1.02) { thing = t; away = a; } }
      c.wait = false; if (thing) { to = thing.u - sign(c.lane) * (thing.w + 1.1); if (away > 3 && abs(c.u - c.lane) < .3) { c.wait = H.some(h => !h.fall && c.s - h.s > -3 && c.s - h.s < (c.dir < 0 ? 125 : 60)); for (const o of g.cars) { const q = (o.s - c.s) * c.dir; if (o.on && o.dir !== c.dir && !o.wait && q > -4.5 && q < 120) c.wait = true; } } }
      if (c.wait) { to = c.u; v = min(v, max(0, (away - 5.5) * .8)); } else if (thing && away > 0 && abs(c.u - to) > .15) v = min(v, max(1.6, (away - 4.4) * 1.1)); for (const h of H) { const d = c.s - h.s; if (h.fall && abs(d) < 45 && d * c.dir < 0) v = 0; } for (const o of g.cars) { const q = (o.s - c.s) * c.dir; if (o !== c && o.on && o.dir === c.dir && q > 0 && q < 14) v = min(v, max(0, q - 5.5)); }
      c.now = c.now === undefined ? v : c.now + clamp(v - c.now, -11 * dt, 4 * dt); const u0 = c.u; c.u += clamp(to - c.u, -1.7 * dt, 1.7 * dt) * min(1, c.now * .5); c.turn = ease(c.turn || 0, c.now > .5 ? clamp(atan2(c.u - u0, c.now * dt), -.3, .3) : 0, 5, dt); c.s += c.now * c.dir * dt; c.at = c.s; c.to = c.u; c.es = 0; if (c.s - tail < -70 || c.s > g.path.length - 40) { c.on = false; c.off = true; }
    }
  }
  dash(seat, v) {
    if (!this.racing || !this.seats.includes(seat)) return; const k = v.getUint8(0), m = this.mates.get(seat); if (!m?.b) return; if (k === STATE && v.byteLength === FULL && v.getUint8(43) === this.round) m.hear(v);
    if (k === CARS && v.byteLength > 13 && v.getUint8(12) === this.round) { const q = v.getUint16(2), o = this.cars; if (o && o.seat === seat && ((q - o.q) & 65535) > 32767) return; this.cars = { seat, q, v, new: true }; }
  }
  hearCars() {
    const p = this.cars, g = this.game; if (!p?.new || p.seat !== this.auth || p.seat === this.room?.seat) return; p.new = false; const v = p.v, n = v.getUint8(13), age = clamp(this.clock - fix(v.getFloat64(4)), 0, .5), seen = new Set(); if (v.byteLength !== 14 + n * 9) return;
    for (let i = 0; i < n; i++) { const o = 14 + i * 9, k = v.getUint8(o), c = g.cars[k]; if (!c) continue; seen.add(c); if (c.wreck) continue; const s = fix(v.getFloat32(o + 1)), now = v.getUint16(o + 7) / 1000, at = s + now * c.dir * age; c.es = c.on ? clamp(c.s - at, -8, 8) : 0; c.now = now; c.at = at; c.s = at + c.es; c.to = v.getInt16(o + 5) / 8000; if (!c.on) c.u = c.to; c.on = true; c.off = false; }
    for (const c of g.cars) if (c.on && !seen.has(c)) { c.on = false; c.off = true; }
  }
  // my own word to the others
  tell(dt, inp) {
    const r = this.room, g = this.game; if (!r) return; const b = g.b, k = (inp.slide ? 1 : 0) | (inp.tuck ? 2 : 0) | (b.air ? 4 : 0) | (b.load ? 8 : 0) | (g.crash ? 16 : 0); this.sent -= dt; this.csent -= dt;
    // thirty times a second, and at once when she does something else. a tilted phone steers a little differently in every picture: only a real turn of it is news
    if (this.sent <= 0 || k !== this.word || abs(inp.steer - this.told) > .15) { this.word = k; this.told = inp.steer; this.sent = this.sent > -RATE && this.sent <= 0 ? this.sent + RATE : RATE; const v = new DataView(new ArrayBuffer(FULL)), a = b.air, L = b.leap, U16 = (i, x) => v.setUint16(i, clamp(Math.round(fix(x)), 0, 65535)), I16 = (i, x) => v.setInt16(i, clamp(Math.round(fix(x)), -32768, 32767)), U8 = (i, x) => v.setUint8(i, clamp(Math.round(fix(x)), 0, 255));
      v.setUint8(0, STATE); v.setUint8(1, r.seat); v.setUint16(2, this.seq = this.seq + 1 & 65535); v.setFloat64(4, this.clock); v.setFloat32(12, b.s); I16(16, b.u * 4000); U16(18, b.v * 1000); I16(20, b.vu * 1000); v.setInt8(22, clamp(Math.round(b.lean * 200), -127, 127)); U8(23, b.tuck * 255); U8(24, b.slide * 255);
      U8(25, (b.side > 0 ? 1 : 0) | (b.held ? 2 : 0) | (a ? 4 : 0) | (L ? 8 : 0) | (g.crash ? 16 : 0) | (g.done ? 32 : 0) | (g.surge > 0 ? 64 : 0) | (this.ghost > 0 ? 128 : 0)); U8(26, (inp.slide ? 1 : 0) | (inp.tuck ? 2 : 0) | ((a ? a.kind : b.kind) === 'big' ? 4 : 0) | ((a ? a.dir : b.dir) > 0 ? 8 : 0)); U8(27, b.load * 255); U16(28, (a?.t || 0) * 60000); U16(30, (L?.t || 0) * 60000); U16(32, b.push * 1000); U8(34, b.landed * 255); U8(35, (g.surge > 0 ? 1 : L ? .55 : g.full ? .22 : 0) * 255); I16(36, (a?.u || 0) * 4000); v.setInt8(40, clamp(Math.round(inp.steer * 127), -127, 127)); U16(41, (this.mine || 0) * 100); v.setUint8(43, this.round); r.dart(v.buffer); }
    if (this.auth === r.seat && this.csent <= 0) { this.csent = CARRATE; const L = []; g.cars.forEach((c, i) => { if (c.on && i < 255) L.push([i, c]); }); L.length = min(L.length, 40); const v = new DataView(new ArrayBuffer(14 + L.length * 9)); v.setUint8(0, CARS); v.setUint8(1, r.seat); v.setUint16(2, this.cseq = this.cseq + 1 & 65535); v.setFloat64(4, this.clock); v.setUint8(12, this.round); v.setUint8(13, L.length); L.forEach(([i, c], n) => { const o = 14 + n * 9; v.setUint8(o, i); v.setFloat32(o + 1, c.s); v.setInt16(o + 5, clamp(Math.round(c.u * 8000), -32768, 32767)); v.setUint16(o + 7, clamp(Math.round((c.now ?? c.v) * 1000), 0, 65535)); }); r.dart(v.buffer); }
  }
  // the others, before each picture. dt: the time of the race that has gone by
  ride(dt, real) { this.pace_ = (this.pace_ || .016) + (min(dt, .1) - (this.pace_ || .016)) * .03; if (this.pace_ > .0195) this.tired = true; else if (this.pace_ < .0172) this.tired = false;   // a computer that falls behind gives the friends simpler hair and cloth
   
    const a = this.api, P = a.path(), g = a.game(), W = a.world();
    if (!this.racing) { const b = g.b; let i = 0; for (const m of this.pack) { const o = b.pose(0), r = m.rider; i++; r.path = P; r.unseen = false; r.fine = .55; o.u = clamp(b.u + (i === 1 ? -1.25 : 1.25), -3.2, 3.2); o.s = b.s + (i === 1 ? .55 : .75); o.wind = 13; o.air = null; o.y = o.vy = o.load = o.landed = 0; r.group.visible = true; r.ride(o, real); } return; }
    const C = stage.C; if (C) view.setFromProjectionMatrix(seen.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse));
    if (dt > 0) { for (const m of this.crowd) m.step(dt, this.clock, P); this.hearCars(); } this.near();
    for (const m of this.riders) { const r = m.rider, d = m.s - g.b.s, off = d > 150 || d < -14 || !m.fresh && this.clock > 1 && performance.now() - m.at > 4000; r.path = P; r.fine = abs(d) < 9 && !this.tired ? .55 : .3; r.group.visible = !off; if (off) { m.falls = m.rises = false; if (r.rag) r.reset(); r.fresh = true; continue; }
      // whoever is beside or behind the picture, with room to spare, is not drawn, throws no shadow, and nothing is reckoned for hair and clothes
      if (C && !m.fallen && !r.rag) { const p = P.place(m.s, m.u, 1, spot_); ball.center.set(p.x, p.y, p.z); r.unseen = !view.intersectsSphere(ball); if (r.unseen) r.group.visible = false; } else r.unseen = false;
      if (m.falls) { m.falls = false; const p = P.at(m.b.s), h = p.h + b_slip(m.b), v = m.b.v, o = sign(m.b.u) || 1, over = abs(m.b.u) > RHW - .3 ? 2.2 * o : 0; if (r.pelW && r.X && real > 0) { r.tumble(V(sin(h) * v * .8 + cos(p.h) * over, 2.4 - p.g * v, -cos(h) * v * .8 + sin(p.h) * over), V(-cos(p.h) * (3.6 + v * .12), 0, -sin(p.h) * (3.6 + v * .12)), m.b.s); } }
      if (m.rises) { m.rises = false; r.reset(); } if (m.fallen && r.rag) { fence(W, r.rag); W.hold?.(r.rag); r.sprawl(real); } else { if (r.rag) r.reset(); r.ride(m.pose(), real); } }
  }
  // back on the board after a fall: on the middle of the road, slowly, and for a moment nothing can touch her
  rise() { const g = this.game, b = g.b, s = clamp(g.crash.s + 1.5, START, g.path.finish - 5), u = clamp(b.u, -1.6, 1.6); b.reset(s, u); b.v = 9; b.time = 0; g.crash = null; g.chain = 0; g.warned = g.time; g.surge = 0; if (g.power) g.grace = 0; b.lost = false; g.cam.crash = null; for (const t of g.things) if (t.s > s - 2 && t.s < s + 16) t.gone = 1; this.ghost = 2.5; this.api.me().reset(); }
  finish() { const g = this.game; this.mine = g.done.t; this.sent = 0; const n = this.rank(this.room?.seat ?? -1); g.done.won = n === 0; this.api.pop(''); $('ew2').textContent = 'You came ' + place(n) + '!'; this.score(); return $('ew2').textContent; }
  standing() { const me = this.room?.seat ?? this.last ?? 0, g = this.game; if (this.room) this.last = this.room.seat; const L = [{ seat: me, name: this.label({ seat: me, name: this.name() }), t: this.mine, s: g.b.s, me: true }]; for (const m of this.mates.values()) if (this.seats.includes(m.seat) && m.b) L.push({ seat: m.seat, name: m.tag.firstChild.textContent, t: m.done, s: m.s, off: !m.fresh && this.clock > 2 }); return L.sort((a, b) => a.t && b.t ? a.t - b.t : a.t ? -1 : b.t ? 1 : b.s - a.s); }
  rank() { return max(0, this.standing().findIndex(p => p.me)); }
  score() {
    if (!this.racing || !this.game) return; const L = this.standing(), P = this.game.path, all = L.every(p => p.t || p.off); if (this.mine) $('ew2').textContent = 'You came ' + place(L.findIndex(p => p.me)) + '!'; $('pl').replaceChildren(...L.map((p, i) => { const e = el('li', p.me ? 'me' : ''); e.style.setProperty('--c', INK[p.seat]); e.append(el('b', '', p.t ? String(i + 1) : '–'), el('span', '', p.name), el('i', '', p.t ? clock(p.t) : p.off ? 'away' : Math.round(clamp((p.s - START) / (P.finish - START)) * 100) + '%')); return e; }));
    if (all && this.mine) this.over = true; const host = this.room?.host && !this.orphan, alone = !this.mates.size; $('p2').hidden = !host || alone; $('p3').textContent = host ? 'Lobby' : this.orphan || alone ? 'Menu' : 'Leave'; $('pw').textContent = this.orphan ? 'The host has left' : alone ? 'Everybody else has left' : !all ? 'Others are still riding' : host ? '' : 'The host starts the next race';
  }
  hud() {
    const g = this.game, L = this.standing(), n = L.findIndex(p => p.me), o = L[n ? n - 1 : 1]; if (!o) return 'Everybody else has left'; const d = abs(o.s - g.b.s); return place(n) + ' of ' + L.length + (o.t ? '' : d < 1.5 ? '  ·  side by side' : '  ·  ' + o.name + ' ' + Math.round(d) + ' m ' + (n ? 'ahead' : 'behind'));
  }
  // names over their heads
  tags(C, show) {
    const w = innerWidth, h = innerHeight, put = []; for (const m of this.mates.values()) { const r = m.rider, on = show && r?.group.visible && r.pelW; if (!on) { if (!m.tag.hidden) m.tag.hidden = true; continue; } const p = v0.copy(r.rag ? r.rag.W.pel.x : r.pelW); p.y += r.rag ? .7 : 1.05; const d = p.distanceTo(C.position); p.project(C); const off = p.z > 1 || abs(p.x) > 1.1 || abs(p.y) > 1.1 || d > 130; if (m.tag.hidden !== off) m.tag.hidden = off; if (off) continue; const x = (p.x + 1) / 2 * w; let y = (1 - p.y) / 2 * h; for (const q of put) if (abs(q[0] - x) < 110 && abs(q[1] - y) < 20) y = q[1] - 20; put.push([x, y]); m.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${clamp(9 / d, .62, 1).toFixed(3)})`; const t = this.racing && d > 12 ? Math.round(abs(m.s - this.game.b.s)) + ' m' : ''; if (m.tag.lastChild.textContent !== t) m.tag.lastChild.textContent = t; }
  }

  // ---------- the lobby on the screen
  build() {
    const L = $('lobby'), box = el('div', 'box'), head = el('div', 'head'); this.title = el('h2', '', 'Ride with friends'); head.append(this.title); this.link = el('div', 'link'); this.url = el('input'); this.url.readOnly = true; this.url.id = 'invite'; this.url.setAttribute('aria-label', 'Invite link'); this.url.onfocus = () => this.url.select(); const copy = this.copy = el('button', 'main', 'Copy link'); copy.onclick = async () => { this.api.snd.play('tick'); let ok = false; try { await navigator.clipboard.writeText(this.url.value); ok = true; } catch (e) { this.url.focus(); this.url.select(); try { ok = document.execCommand('copy'); } catch (_) { } } copy.textContent = ok ? 'Copied' : 'Press ⌘C'; clearTimeout(this.ct); this.ct = setTimeout(() => copy.textContent = 'Copy link', 1800); }; this.link.append(this.url, copy);
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { const s = el('button', 'plain', 'Share'); s.onclick = () => navigator.share({ title: 'Sora Drift', text: 'Ride with me in Sora Drift', url: this.url.value }).catch(() => { }); this.link.append(s); }
    this.list = el('ul', 'seats'); this.nick = el('input'); this.nick.maxLength = 12; this.nick.id = 'nick'; this.nick.autocomplete = 'off'; this.nick.spellcheck = false; this.nick.enterKeyHint = 'done'; let came = false; const all = () => this.nick.setSelectionRange(0, 99); this.nick.onfocus = () => { came = true; all(); }; this.nick.onclick = () => { if (!came) return; const was = this.nick.value; came = false; all(); setTimeout(() => { if (this.nick.value === was) all(); }); }; this.nick.onblur = () => { came = false; }; this.nick.oninput = () => { this.api.store.set('nick', this.nick.value.trim()); clearTimeout(this.wt); this.wt = setTimeout(() => this.changed(), 500); }; this.nick.onchange = () => { this.api.store.set('nick', this.nick.value.trim()); this.nick.value = this.name(); this.changed(); }; this.nick.onkeydown = e => { if (e.key === 'Enter') this.nick.blur(); }; const lab = el('label', 'lab', 'Your name'); lab.htmlFor = 'nick'; this.who = el('div', 'nick'); this.who.append(lab, this.nick); this.rlab = el('p', 'lab', 'Road'); this.roads = el('div', 'words'); COURSES.forEach((c, i) => { const b = el('button', 'chip', c.name); b.onclick = () => this.pick(i); this.roads.append(b); });
    this.msg = el('p', 'msg'); this.msg.setAttribute('role', 'status'); this.goB = el('button', 'main', 'Start race'); this.goB.onclick = () => { if (this.phase === 'lost') this.again?.(); else this.begin(); }; this.dressB = el('button', 'plain', 'Skater & board'); this.dressB.onclick = () => this.api.wardrobe(); this.out = el('button', 'plain', 'Leave'); this.out.onclick = () => { this.api.snd.play('tick'); this.leave(); }; const mid = el('div', 'mid'), foot = el('div', 'foot'); mid.append(this.link, this.list, this.who, this.rlab, this.roads); foot.append(this.goB, this.dressB); head.append(this.out); box.append(head, mid, this.msg, foot); L.append(box);
    const E = $('place'); this.api.sheet = E; $('p2').onclick = () => this.begin(); $('p3').onclick = () => this.room?.host && !this.orphan ? this.home() : this.leave();
  }
  note(t) { this.words = t; this.msg.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { if (this.phase === 'lobby') { this.words = ''; this.draw(); } }, 5000); }
  show() { document.body.classList.add('friends'); $('lobby').classList.remove('off'); if (document.activeElement !== this.nick) this.nick.value = this.name(); this.draw(); }
  pings() { if (this.lobby) for (const e of this.list.children) if (e.dataset.seat) { const s = +e.dataset.seat; if (this.room && s !== this.room.seat) e.lastChild.textContent = this.how(this.room.person(s)); } const n = $('net'), L = this.room ? this.room.people.filter(p => p.seat !== this.room.seat).map(p => Math.round(this.room.ping(p.seat))) : []; n.textContent = this.racing && L.length ? 'ping ' + max(...L) + ' ms' : ''; }
  how(p) { if (!p) return ''; if (p.at !== this.road) return 'loading…'; const r = Math.round(this.room.ping(p.seat)); return r ? r + ' ms' : 'ready'; }
  draw() {
    const r = this.room, open = this.phase === 'lobby', host = !!r?.host; this.url.value = r?.code ? location.origin + location.pathname + '#join=' + r.code : ''; this.link.hidden = !open; this.list.hidden = this.who.hidden = this.rlab.hidden = this.roads.hidden = !open; this.dressB.hidden = !open; if (!this.lobby) return;
    if (open) { this.list.replaceChildren(...[...Array(SEATS).keys()].map(s => { const p = r.person(s), e = el('li', p ? '' : 'free'); if (p) { e.dataset.seat = s; e.style.setProperty('--c', INK[s]); e.append(el('u'), el('b', '', this.label(p)), el('span', '', s === r.seat ? 'you' : s === 0 ? 'host' : NAMES[p.who]), el('i', '', s === r.seat ? this.api.busy() ? 'loading…' : 'ready' : this.how(p))); } else e.append(el('u'), el('span', '', 'Free place')); return e; })); [...this.roads.children].forEach((b, i) => { b.setAttribute('aria-pressed', i === this.road); b.disabled = !host; }); this.rlab.textContent = host ? 'Road' : 'Road, chosen by the host'; }
    const lost = this.phase === 'lost'; this.goB.hidden = lost ? !this.again : !host || !open; this.goB.textContent = lost ? 'Try again' : 'Start race'; this.goB.disabled = !lost && !this.ready; this.out.textContent = lost ? 'Menu' : open ? 'Leave' : 'Cancel';
    this.msg.textContent = this.words || (!open ? '' : this.late ? 'A race is on. You ride in the next one.' : r.people.length < 2 ? 'Waiting for a friend to open the link' : !this.ready ? 'Loading the road…' : host ? 'Everybody is ready' : 'Waiting for the host to start');
  }
  menu(v) { this.held2 = v; $('hold').classList.toggle('off', !v); document.body.classList.toggle('held', v); $('hold').firstElementChild.textContent = v && this.racing ? 'Still riding' : 'Paused'; }
}
const view = new THREE.Frustum(), seen = new THREE.Matrix4(), ball = new THREE.Sphere(V(), 4.5), spot_ = {}, v0 = V(), b_slip = b => atan2(b.vu, max(b.v, .1));
export { isCode };
