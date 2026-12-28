// The ride: how a board rolls, slides, jumps and leaves the road, what is on the road, and where the camera flies.
import { THREE, sin, cos, abs, sign, min, max, clamp, mix, sst, ease, exp, sqrt, atan2, wob, rng, D2R, PI, hypot, floor } from './common.js';
import { RHW, START, GATE, PACE, hard } from './path.js';
const G = 9.81;
// what drives here: half its length, and how high it is where she might fly over
export const KINDS = [{ n: 'truck', half: 1.70, top: 1.80 }, { n: 'hatch', half: 1.88, top: 1.40 }, { n: 'coupe', half: 2.02, top: 1.44 }, { n: 'taxi', half: 2.17, top: 1.60 }, { n: 'wagon', half: 2.15, top: 1.36 }, { n: 'camper', half: 2.05, top: 2.40 }];
export const AIR = { T: 1.10, H: 1.30 };                 // a jump: seconds from wheels up to wheels down, metres at the top
const FALL = .20, WARN = .30;                            // metres past the white line that end a ride, and before it where the board starts to shiver
const CHAIN = 4.5, TAP = .24, METRE = 5, PRIZE = 1000;   // METRE, PRIZE: points for a metre and for a gate on the road without an end

// how hard she pushes, over one push: hardest while the foot sweeps along the road. the mean is one
const thrust = p => .55 + 1.35 * exp(-(((p - .17) / .16) ** 2)) + .09;
// ---------- one rider on the road. the player and the rival obey the same numbers
export class Board {
  constructor(path) { this.path = path; this.reset(START, 0); }
  reset(s, u) { Object.assign(this, { s, u, v: 5, vu: 0, lean: 0, slip: 0, tuck: 0, slide: 0, side: 1, held: 0, thrown: -9, down: 0, flick: 0, time: 0, y: 0, vy: 0, air: null, load: 0, landed: 0, push: .01, due: 0, eager: false, rest: 0, top: 0, cheer: 0, gaze: 0, need: 0, acc: 0, airs: 0, shove: 0, shoveK: 0 }); }
  // how close the wheels are to letting go, 0 to 1. it is the only warning a rider gets
  get strain() { const v = this.v; let k = 0; for (const a of [0, .3, .6]) k = max(k, abs(this.path.curve(this.s + v * a))); const x = v * v * k; return mix(.6 * sst(7.6, 11, x), sst(4.4, 7.8, x), this.tuck) * (1 - this.slide) * (this.air ? 0 : 1); }
  step(dt, inp, free = false) {
    const P = this.path, k = P.curve(this.s), v = this.v, need = v * v * k, ev = []; this.time += dt; this.need = need; const p = P.at(this.s, this._p || (this._p = {}));
    // pushing: whenever she is asked for speed again, after a pause, a slide or a knock, the right foot goes down and kicks, once at high speed, twice or more from slow. then she folds up
    this.rest = inp.tuck ? 0 : this.rest + dt; this.top = max(this.top, v); if (inp.tuck && !this.eager && this.idle || inp.tuck && v < this.top - 3.5) this.due = v > 25 ? 1 : 2; if (!inp.tuck) this.due = 0; if (inp.tuck || this.rest > .22) this.idle = !inp.tuck; this.eager = inp.tuck; if (this.slide > .3) { this.idle = true; this.eager = false; }
    if (this.due) this.top = v; const calm = !this.air && !this.load && !inp.slide && this.slide < .12 && this.landed < .35;
    if (!calm) this.push = 0; else if (this.push > 0) { const was = floor(this.push); this.push += dt * PACE; if (floor(this.push) > was) { if (this.due) this.due--; if (!this.due && !(v < (inp.tuck ? 16.5 : 10.5)) || abs(need) > 7.5) this.push = 0; } } else if ((this.due || v < 10.5) && abs(need) < 6) this.push = .001;
    // jump: bend the knees, pop, flip, catch, land
    if (inp.jump && !this.air && !this.load) { this.load = .001; this.kind = inp.tuck ? 'big' : 'flip'; this.dir = inp.steer > .3 ? 1 : inp.steer < -.3 ? -1 : (this.airs++ % 2 ? 1 : -1); }
    if (this.load) { this.load = min(1, this.load + dt / .13); if (this.load >= 1) { this.load = 0; this.air = { t: 0, kind: this.kind, dir: this.dir, u: this.u }; ev.push(['pop']); } }
    if (this.air) { const a = this.air; const T = AIR.T * (a.kind === 'big' ? 1.1 : 1), H = AIR.H * (a.kind === 'big' ? 1.2 : 1); a.t += dt / T; this.y = 4 * H * a.t * (1 - a.t); this.vy = 4 * H * (1 - 2 * a.t) / T; if (a.t >= 1) { this.air = null; this.y = 0; this.vy = 0; this.landed = 1; this.wide = abs(this.u) > RHW; this.v *= .985; ev.push(['land', a]); } }
    this.landed = max(0, this.landed - dt * 2.6);
    const up = !!this.air; let steer = inp.steer, sl = inp.slide && !this.spent && v > (this.held ? 5 : 7) && !up && !this.load; if (!inp.slide) this.spent = false; else if (this.held && v <= 5) this.spent = true;
    if (sl) this.down = this.down || this.time; else if (this.down) { if (this.time - this.down < TAP && this.held) this.flick = .40 - (this.time - this.down); this.down = 0; } if (this.flick > 0) { this.flick -= dt; sl = v > 7 && !up; }
    this.tuck = ease(this.tuck, inp.tuck && !sl && !up && !this.push ? 1 : 0, inp.tuck ? 4.5 : 3.6, dt);
    if (sl) { if (!this.held) { this.thrown = this.time; const ahead = P.curve(this.s + 9); this.held = abs(steer) > .35 ? sign(steer) : abs(ahead) > .003 ? sign(ahead) : steer < 0 ? -1 : 1; this.side = this.held; ev.push(['slide']); } } else this.held = 0;
    this.slide = ease(this.slide, sl ? 1 : 0, sl ? 11 : 7, dt); if (this.slide < .004) this.slide = 0; const d = this.slide;
    // what the wheels can hold: a little under one g upright, less folded up, most in a slide
    const hold = mix(mix(9.3, mix(6.5, 3.4, sst(5.2, 9, abs(need))), this.tuck), 15.5, d);
    let a = need * mix(mix(.83, .71, this.tuck), .95, d) + steer * mix(mix(9.4, 6.4, this.tuck), 9.6, d) - this.vu * mix(1.55, 2.2, d); a = clamp(a, -hold, hold);
    const j = this.held ? this.time - this.thrown : 9; if (j < TAP + .16) a += this.held * 8 * sst(0, .09, j) * (1 - sst(TAP, TAP + .16, j));
    // the edge bites back a little for whoever is trying to get away from it. nothing else saves anybody
    const o = sign(this.u); if (this.vu * o > -.4) a -= o * sst(1.6, 3.5, abs(this.u)) * max(7.2 * d, steer * o < -.2 ? 3.8 * (1 - this.tuck) : 0);
    if (up) a = need * .62 + steer * 2.6 - this.vu * .25;
    if (this.shoveK > 0) { a += this.shove * this.shoveK * 6; this.shoveK = max(0, this.shoveK - dt * 1.6); }
    this.acc = a; this.vu += (a - need) * dt; this.u += this.vu * dt;
    const pull = G * p.g * 2.95, kick = this.push > 0 ? (inp.tuck ? 3.7 : v < 13 ? 2.4 : 0) * thrust(this.push % 1) : this.tuck * 1.3 * (1 - sst(24, 31, v)), drag = up ? 0 : mix(.0068, .0028, this.tuck) * v * v, scrub = d * (1.2 + .30 * v) * (.18 + .82 * sst(.12, .62, j));   // a tap to turn in costs next to nothing, a long slide slows her down
    this.v = max(3, v + (up ? pull * .5 : pull + kick - drag - scrub - (abs(a) > 5 ? .5 : 0)) * dt + (inp.boost || 0) * dt);
    this.s += this.v * cos(atan2(this.vu, this.v)) * dt / max(.6, 1 - k * this.u);
    this.lean = ease(this.lean, clamp(atan2(a, G) * (1 - sst(0, .85, d)), -.55, .55) * (up ? .25 : 1), 7.5, dt); this.slip = atan2(this.vu, this.v); this.gaze = ease(this.gaze, clamp((P.at(this.s + 22).h - p.h) * .55 - this.slip, -.45, .45), 3.2, dt);
    return ev;
  }
  pose(shake = 0) { return { s: this.s, u: this.u, v: this.v, heading: this.path.at(this.s).h + this.slip, lean: this.lean, tuck: this.tuck, slide: this.slide, side: this.side, air: this.air, load: this.load, landed: this.landed, y: this.y, vy: this.vy, push: this.push, cheer: this.cheer, gaze: this.gaze, shake }; }
}

// the steady hand: rides the opening picture, and the rival
export function autopilot(b, game, skill = 1) {
  const P = b.path, v = b.v; let km = 0; for (let a = 4; a < 14 + v * 1.6; a += 4) { const k = P.curve(b.s + a); if (abs(k) > abs(km)) km = k; }
  const now = P.curve(b.s + 5); let line = abs(now) > .004 ? sign(now) * min(1.6, abs(now) * 100) : -sign(km) * min(1.5, abs(km) * 90) + 1.1 * sin(b.s * .024) * (1 - sst(.003, .008, abs(km))); let jump = false, avoid = null;
  const block = []; for (const t of game.things) { const d = t.s - b.s; if (d < -1 || d > v * 1.7 || t.gone) continue; const at = v * (AIR.T * .5 + .13); if (abs(line - t.u) < t.w + .75 && t.jump && abs(b.u - t.u) < t.w + .3 && abs(P.curve(t.s)) < .010 && (b.air || d > at * .55)) { if (d < at) jump = true; } else block.push([t.u, t.w + .62, d / v]); }
  for (const c of game.cars) { const d = c.s - b.s, w = v - (c.now ?? c.v) * c.dir; if (c.on && d > -3.5 && (w > .5 && d / w < 2.8 || abs(d) < 6)) block.push([c.u, 1.72, max(0, d - 2) / max(1, w)]); }
  // the nearest line that nothing stands on
  if (block.length) { let best = 1e9; const from = line; for (let x = -3; x <= 3.01; x += .25) { let k = abs(x - from) * .6 + abs(x - b.u) * .5 + max(0, abs(x) - 2.5); for (const [u, m, eta] of block) { const o = m - abs(x - u); if (o > 0) k += 5 + o * 4; else if ((x - u) * (b.u - u) < 0 && eta < .35 + .42 * abs(x - b.u)) k += 9; } if (k < best) { best = k; line = x; } } if (abs(line - from) > .3) avoid = true; }
  const need = v * v * abs(now), far = v * v * abs(km); let slide = need > (b.slide > .3 ? 6.6 : 8.6) || far > 13.5 * skill; const tuck = !slide && !b.air && far < 4.6 && !avoid; if (b.air) slide = false;
  return { steer: clamp((line - b.u) * 1.15 - b.vu * .52, -1, 1), slide, tuck: tuck && v > 9, jump };
}

const TRICKS = { flip: ['Kickflip', 'Varial flip'], big: ['Big kickflip', 'Big varial'] };
// camera angles: metres behind her, metres up, degrees swung round her, degrees of tilt, width of view, degrees she is looked past (up: sky, down: road)
const SHOTS = { chase: [2.75, .84, 0, 0, 62, 2.5], low: [2.20, .34, 13, 8, 76, -1.5], crane: [4.1, 2.75, 15, 16, 62, 8.5], quarter: [2.45, .72, 34, 9, 68, 3], wheel: [1.95, .22, -9, -11, 82, -4], front: [3.1, 1.15, 152, 6, 46, 1], push: [1.78, .42, -9, 14, 71, 3.5], bay: [4.7, 3.9, 24, 19, 64, 3], title: [2.65, .62, 21, 11, 60, 2] }, REEL = ['chase', 'low', 'crane', 'quarter', 'wheel', 'chase', 'crane', 'low', 'quarter'];
export class Game {
  constructor(path, course) { this.path = path; this.endless = !!path.endless; this.course = course; this.b = new Board(path); this.r = new Board(path); this.cam = {}; this.reset(); }
  reset() {
    const P = this.path; this.b.reset(START, 1.0); this.r.reset(START + 5.5, -1.5); this.r.push = .5; this.time = 0; this.score = 0; this.chain = 0; this.chainT = -9; this.events = []; this.crash = null; this.done = null; this.slideRun = 0; this.runPts = 0; this.led = true; this.passed = false; this.shake = 0; this.warned = 0; this.near = 0; this.jumps = 0; this.nearMisses = 0; this.slow = 1; this.edge = 0; this.gates = 0;
    if (this.endless) this.open(); else this.lay();
    Object.assign(this.cam, { u: 1, up: .95, back: 3.2, roll: 0, fov: 62, look: 0, hit: 0, arc: 0, lean: 0, peek: 0, h: P.at(START).h, crash: null });
  }
  // the race: other things in other places every time. next: the lot that has been drawn for this ride (friends who ride together share one)
  lay() {
    const seed = this.next ?? this.draw(this.fair); this.next = null; this.pendingRace = null; this.lot = seed; this.spots = this.put(seed);
  }
  // draws lots until one puts nothing where the same kind of thing stood last time. fair: and until the steady hand has ridden all of it without a fall, so nobody is ever put before a wall of cars and barriers
  // Prepare the next solo race in small batches. Only the judge may move
  // obstacles while the title scene is playing. An early start finishes the same search.
  prepareRace() {
    if (this.endless || this.power || this.next != null || window.__seed !== undefined) return true;
    if (this.pendingRace?.done) return true;
    const until = performance.now() + 2;
    const search = this.pendingRace ||= { iterator: this.candidates(true) };
    do {
      const result = search.iterator.next();
      if (result.done) {
        search.done = true;
        search.seed = result.value;
        return true;
      }
    } while (performance.now() < until);
    return false;
  }
  draw(fair) {
    if (window.__seed !== undefined) return window.__seed;
    const search = fair && this.pendingRace;
    if (search?.done) return search.seed;
    const iterator = search?.iterator || this.candidates(fair);
    let result;
    do { result = iterator.next(); } while (!result.done);
    return result.value;
  }
  *candidates(fair) {
    if (window.__seed !== undefined) return window.__seed; const was = this.spots || [], J = fair ? this.judge ||= new Game(this.path, this.course) : null; let best = 0, far = -1;
    for (let k = 0; k < 8; k++) {
      let lot = 0, least = 1e9; for (let i = 0; i < 600 && least; i++) { const seed = Math.random() * 2 ** 31 | 0, now = (J || this).put(seed); let n = 0; for (const a of now) for (const b of was) if (a[0] === b[0] && abs(a[1] - b[1]) < 9 && abs(a[2] - b[2]) < 1.6) n++; if (n < least) { least = n; lot = seed; } if (J) yield; }
      if (!J) return lot; J.next = lot; J.reset(); for (let i = 0; i < 15000 && !J.done && !J.crash; i++) { J.step(1 / 60, autopilot(J.b, J, 1)); J.events.length = 0; if (i % 16 === 15) yield; } if (J.done) return lot; if (J.b.s > far) { far = J.b.s; best = lot; }
    }
    return best;
  }
  put(seed) {
    const r = rng(seed), P = this.path, C = this.course, n = (k, f) => Array.from({ length: k }, (_, i) => f(i));
    // the bodies are made once and only change their places
    this.things = this.things || [...n(16, () => ({ kind: 'barrier', w: 1.15, h: .52 })), ...n(18, () => ({ kind: 'cones', w: .95, h: .5 })), ...n(18, () => ({ kind: 'rock', w: .38, h: .42 }))]; this.cars = this.cars || n(KINDS.length * 5, i => ({ kind: i % KINDS.length, tint: ((i / KINDS.length | 0) + .3) / 5, half: KINDS[i % KINDS.length].half, top: KINDS[i % KINDS.length].top }));
    for (const t of this.things) Object.assign(t, { s: -1e6, u: 0, jump: 1, gone: 1, over: 0, hit: 0, passed: 0 }); for (const c of this.cars) Object.assign(c, { s: -1e6, u: 0, v: 9, dir: 1, on: false, off: true, held: 0 });
    const spots = [], used = { barrier: 0, cones: 0, rock: 0 }, all = {}; for (const k in used) all[k] = this.things.filter(t => t.kind === k);
    // all of them can be jumped, none of them lies in the first stretch or in the middle of a bend
    let s = 145 + r() * 45, last = null; while (s < P.finish - 60) { let bend = 0; for (let a = -10; a < 26; a += 4) bend = max(bend, abs(P.curve(s + a))); const kinds = bend < .0105 ? ['barrier', 'cones', 'rock'].filter(k => k !== last && (k !== 'barrier' || bend < .0095) && used[k] < all[k].length) : []; if (!kinds.length) { s += 9; continue; }
      const lane = r() < .5 ? -1 : 1, kind = last = kinds[r() * kinds.length | 0], u = lane * (kind === 'barrier' ? 1.55 + r() * .4 : kind === 'cones' ? 1 + r() : r() * 2.4); Object.assign(all[kind][used[kind]++], { s, u, gone: 0 }); spots.push([kind, s, u]); s += (C.gap || 62) + r() * 50; }
    for (let m = 175 + r() * 60; m < P.finish - 40;) { const free = this.cars.filter(c => c.off && c.s < 0); if (!free.length) break; const on = r() < .66, c = free[r() * free.length | 0], v = on ? 10 + r() * 4 : 8.5 + r() * 2.5; Object.assign(c, { dir: on ? -1 : 1, u: on ? 1.95 : -1.95, v, meet: m, from: m - 125, s: on ? m + 62 : m - 60, on: false, off: false, seen: 0, honked: false, turn: 0, wait: false, now: undefined, d: undefined }); c.lane = c.u;
      if (!on) { const t = clamp((c.from - START) / 17, 0, 130 / (17 - v)); c.from -= 17 * t; c.s -= v * t; } for (const t of this.things) if (abs(t.s - c.s) < 12) c.s = t.s - c.dir * 14; spots.push(['car', m, c.u]); m += (C.gap ? 108 : 92) + r() * 88; }
    return spots;
  }
  // the road without an end: whatever lies or drives on it is taken up behind her and put down again far ahead, so nothing new has to be made during a ride
  open() {
    const n = (k, f) => Array.from({ length: k }, (_, i) => f(i)); this.things = this.things || [...n(7, () => ({ kind: 'barrier', w: 1.15, h: .52 })), ...n(8, () => ({ kind: 'cones', w: .95, h: .5 })), ...n(8, () => ({ kind: 'rock', w: .38, h: .42 }))]; for (const t of this.things) Object.assign(t, { s: -1e6, u: 0, jump: 1, gone: 1, over: 0, hit: 0 });
    this.cars = this.cars || n(KINDS.length * 3, i => ({ kind: i % KINDS.length, tint: ((i / KINDS.length | 0) + .3) / 3, half: KINDS[i % KINDS.length].half, top: KINDS[i % KINDS.length].top })); for (const c of this.cars) Object.assign(c, { s: -1e6, u: 0, v: 9, dir: 1, on: false, off: true });
    const r = this.dice = rng(this.path.seed + 5); this.last = r() < .5 ? 'cones' : 'rock'; this.nextThing = 150 + r() * 40; this.nextCar = 210 + r() * 60; this.more = -1; this.ahead();
  }
  ahead() {
    const s0 = this.b.s, P = this.path, r = this.dice, C = this.course, wide = m => { const g = (m + GATE / 2) % GATE - GATE / 2; return m > GATE / 2 && abs(g) < 45 ? 45 - g : 0; }; if (s0 < this.more) return; this.more = s0 + 8; P.grow(s0 + 1000, s0);   // wide: how much further on a gate and the light under it are well behind her
    // things: the rules of the race, only that they come closer together the further she gets
    for (const t of this.things) if (t.s > 0 && t.s < s0 - 60) { t.s = -1e6; t.gone = 1; }
    while (this.nextThing < s0 + 780) { const s = this.nextThing, d = hard(s), w = wide(s); if (w) { this.nextThing += w; continue; } let bend = 0; for (let a = -10; a < 26; a += 4) bend = max(bend, abs(P.curve(s + a))); const free = k => this.things.find(t => t.kind === k && t.s < 0), kinds = ['barrier', 'cones', 'rock'].filter(k => k !== this.last && (k !== 'barrier' || bend < .0095) && free(k)); if (bend >= .0105 || !kinds.length) { this.nextThing += 9; continue; }
      const lane = r() < .5 ? -1 : 1, kind = this.last = kinds[r() * kinds.length | 0]; Object.assign(free(kind), { s, u: lane * (kind === 'barrier' ? 1.75 : kind === 'cones' ? 1 + r() : r() * 2.4), gone: 0, over: 0, hit: 0 }); this.nextThing += (mix(92, 56, d) + r() * mix(60, 46, d)) * (C.gap || 62) / 62; }
    while (this.nextCar < s0 + 640) { const m = this.nextCar, d = hard(m), w = wide(m), free = this.cars.filter(c => c.off); if (w) { this.nextCar += w; continue; } if (!free.length) { this.nextCar += 20; continue; }
      const on = r() < .66, c = free[r() * free.length | 0], v = on ? 10 + r() * 4 : 8.5 + r() * 2.5, t = on ? 0 : clamp((m - 125 - START) / 17, 0, 130 / (17 - v)); Object.assign(c, { dir: on ? -1 : 1, u: on ? 1.95 : -1.95, v, meet: m, from: on ? m - 185 : m - 125 - 17 * t, s: on ? m + 92 : m - 60 - v * t, on: false, off: false, seen: 0, honked: false, turn: 0, wait: false, now: undefined, d: undefined }); c.lane = c.u;
      for (const t of this.things) if (abs(t.s - c.s) < 12) c.s = t.s - c.dir * 14; this.nextCar += (mix(135, 86, d) + r() * mix(95, 76, d)) * (C.gap ? 1.17 : 1); }
  }
  link() { this.chain = this.time - this.chainT < CHAIN ? min(3, this.chain + 1) : 1; this.chainT = this.time; return this.chain; }
  award(n, name, kind) { const k = this.link(), p = Math.round(n * k / 10) * 10; this.score += p; this.events.push(['points', name, p, k, kind]); return p; }
  step(dt, inp) {
    const b = this.b, P = this.path, s0 = b.s; if (this.endless) this.ahead(); if (this.crash) { this.crash.t += dt; this.traffic(dt); this.rival(dt); return; }
    this.time += dt; if (this.done) inp = { steer: clamp(-b.u * .5 - b.vu * .5, -.6, .6), slide: false, tuck: false, jump: false };
    for (const [n, a] of b.step(dt, inp)) { this.events.push([n]); if (n === 'land') { this.shake = max(this.shake, .5); if (!this.done && abs(b.u) - RHW <= FALL) { this.jumps++; this.award(a.kind === 'big' ? 150 : 120, TRICKS[a.kind][a.dir > 0 ? 1 : 0], 'trick'); } } if (n === 'pop') this.shake = max(this.shake, .22); }
    // without an end, every metre counts, and every gate
    if (this.endless) { this.score += (b.s - s0) * METRE; if (b.s > (this.gates + 1) * GATE && abs(b.u) - RHW <= FALL) { this.gates++; this.score += PRIZE; this.events.push(['gate', this.gates, PRIZE]); } }
    if (this.done) { b.cheer = ease(b.cheer, this.done.won ? 1 : 0, 2, dt); b.v = ease(b.v, 9, .8, dt); }
    if (!this.done && b.s > P.finish && abs(b.u) - RHW <= FALL) { const t = this.time - (b.s - P.finish) / b.v; this.done = { t, won: this.r.s < b.s }; const bonus = Math.round(max(0, this.course.par - t) ** 1.5 * 6) * 10; this.score += bonus; this.done.bonus = bonus; this.events.push(['finish']); }
    if (b.slide > .5) { const m = b.v * dt, q = m * 15 * clamp((b.v - 12) / 14, 0, 1.2) * sst(2.5, 7.5, abs(b.need)); this.slideRun += m; this.runPts += q; this.score += q; } else if (b.slide < .1 && this.slideRun) { if (this.runPts > 40) this.events.push(['points', 'Slide', Math.round(this.runPts / 10) * 10, 0, 'slide']); this.slideRun = this.runPts = 0; }
    if (this.chain && this.time - this.chainT > CHAIN) this.chain = 0;
    // ---- the edge. on the white line the board shivers. one wheel over the shoulder and she is off
    const e = abs(b.u) - RHW; this.edge = b.air ? 0 : clamp((e + WARN) / (WARN + FALL)); if (!b.air && !this.done) { if (e > -WARN) { this.shake = max(this.shake, .18 + .7 * this.edge); if (!this.warned || this.time - this.warned > 6) { this.warned = this.time; this.events.push(['edge']); } } if (e > FALL) { this.fall('edge'); return; } }
    this.traffic(dt); this.rival(dt); if (this.crash || this.done) return;
    for (const t of this.things) { if (t.gone || this.net?.ghost > 0) continue; const d = t.s - b.s; if (d < .25 && d > -.55 - b.v * dt) { if (abs(b.u - t.u) < t.w + .04) { if (b.y > t.h * .62) { t.gone = 1; t.over = 1; this.award(180, { barrier: 'Over the barrier', cones: 'Over the cones', rock: 'Over the rock' }[t.kind], 'trick'); } else if (t.kind === 'cones') { t.gone = 1; t.hit = this.time; t.v = b.v; b.v *= .74; this.shake = 1; this.events.push(['cones']); } else { t.gone = 1; t.hit = this.time; t.v = b.v; this.fall(t.kind); return; } } } }
    this.shake = max(this.shake, b.strain * .42);
  }
  traffic(dt) {
    if (this.net) return this.net.traffic(dt);
    const b = this.b; for (const c of this.cars) {
      if (!c.on && !c.off && b.s > c.from) c.on = true; if (!c.on) continue; const d0 = c.s - b.s, was = c.d ?? d0; let v = c.v, to = c.lane, thing = null, away = 0;
      for (const t of this.things) { const a = (t.s - c.s) * c.dir; if (!t.hit && a > -4.5 && a < 40 && abs(t.u - c.lane) < t.w + 1.02) { thing = t; away = a; } }
      // whoever finds something in the lane stops and lets everybody else through first, the skater above all. nobody ever swerves at her. on the road without an end cars come into being further off, so there they stop however far away she is
      c.wait = false; if (thing) { to = thing.u - sign(c.lane) * (thing.w + 1.1); if (away > 3 && abs(c.u - c.lane) < .3) { c.wait = !this.crash && !this.done && d0 > -3 && d0 < (c.dir < 0 ? this.endless ? 400 : 125 : this.endless ? 150 : 60); for (const o of this.cars) { const q = (o.s - c.s) * c.dir; if (o.on && o.dir !== c.dir && !o.wait && q > -4.5 && q < 120) c.wait = true; } } }
      if (c.wait) { to = c.u; v = min(v, max(0, (away - 5.5) * .8)); } else if (thing && away > 0 && abs(c.u - to) > .15) v = min(v, max(1.6, (away - 4.4) * 1.1));
      if (this.crash && abs(d0) < 45 && d0 * c.dir < 0) v = 0; for (const o of this.cars) { const q = (o.s - c.s) * c.dir; if (o !== c && o.on && o.dir === c.dir && q > 0 && q < 14) v = min(v, max(0, q - 5.5)); }
      c.now = c.now === undefined ? v : c.now + clamp(v - c.now, -11 * dt, 4 * dt); const u0 = c.u; c.u += clamp(to - c.u, -1.7 * dt, 1.7 * dt) * min(1, c.now * .5); c.turn = ease(c.turn, c.now > .5 ? clamp(atan2(c.u - u0, c.now * dt), -.3, .3) : 0, 5, dt);
      c.s += c.now * c.dir * dt; const d = c.d = c.s - b.s; if (d < -70 || d > 330) { c.on = false; c.off = true; continue; }
      if (this.crash || this.done) continue; const du = abs(b.u - c.u); if (abs(d) < c.half + .22 && du < .80 + .20 && b.y < c.top * .86) { this.fall('car', c); return; }
      if (!c.seen && d < 0 && was >= 0) { c.seen = 1; if (du < 1) { this.award(500, 'Over the car!', 'trick'); continue; } const gap = du - .92; if (gap < 1.15) { this.nearMisses++; this.shake = max(this.shake, .5); this.award(clamp(330 - gap * 210, 90, 330) * clamp(b.v / 20, .6, 1.3), gap < .35 ? 'So close!' : 'Close pass', 'near'); } }
    }
  }
  rival(dt) {
    if (this.net) return this.net.rivals(dt);
    if (this.opening || this.endless) return; const r = this.r, b = this.b, gap = r.s - b.s; if (r.s > this.path.length - 60) return; const inp = autopilot(r, this, 1); r.landed = max(0, r.landed);
    // he rides his own race, but never quite out of sight
    const done = (b.s - START) / (this.path.finish - START), far = mix(24, mix(-7, 10, sst(1.08, 1.24, this.time / (this.course.par * max(.1, done)))), sst(.60, .90, done)), k = this.crash ? 0 : gap > far ? -clamp((gap - far) / 16, 0, 1) * 3.4 : gap < -14 ? clamp((-gap - 14) / 30, 0, 1) * 2.2 : .25; inp.boost = k; if (r.s > this.path.finish && !this.done) { inp.slide = false; inp.tuck = false; r.cheer = ease(r.cheer, r.s > b.s && !this.done ? 1 : .2, 2, dt); r.v = ease(r.v, 9, .5, dt); }
    if (this.done && abs(gap) < 45) { const side = sign(this.cam.orb || 1); inp.steer = clamp((clamp(b.u + side * 2.1, -3.2, 3.2) - r.u) * 1.6 - r.vu * 1.1, -1, 1); inp.slide = inp.tuck = inp.jump = false; r.v = ease(r.v, clamp(9 + (b.s - .5 - r.s) * 1.3, 4, 14), 3, dt); r.cheer = ease(r.cheer, this.done.won ? 0 : .8, 2, dt); }
    r.step(dt, inp); r.u = clamp(r.u, -RHW + .1, RHW - .1);
    if (this.crash || this.done) return; const du = b.u - r.u, near = abs(gap) < 1.25 && abs(du) < .72 && abs(b.y - r.y) < .8; if (near && !b.shoveK) { const o = sign(du) || 1; b.shove = o; b.shoveK = .55; r.vu = -o * 1.6; this.shake = 1; this.events.push(['bump']); }
    if (this.led && gap < -1.5) { this.led = false; if (!this.passed && this.time > 3) { this.passed = true; this.award(250, 'Past Ren', 'near'); } } else if (gap > 1.5) this.led = true;
  }
  // off the board. why: for the word on the screen
  fall(what, car) {
    const b = this.b; let why = what; if (what === 'edge') { let out = 0, inn = 0; for (let a = -28; a < 6; a += 2) { const q = this.path.curve(b.s + a) * sign(b.u); if (-q > out) out = -q; if (a > -14 && q > inn) inn = q; } why = b.landed > .3 && b.wide ? 'landed' : out * b.v * b.v > 5 && out > .006 ? 'fast' : inn > .006 ? 'cut' : 'edge'; }
    this.crash = { t: 0, what, why, car, s: b.s, u: b.u }; this.shake = 1.4; this.events.push(['crash', why]);
    const p = this.path.at(b.s), h = p.h + b.slip, o = sign(b.u) || 1, v = b.v, vel = new THREE.Vector3(sin(h) * v, -p.g * v + 1.6 + b.y * .3, -cos(h) * v), spin = new THREE.Vector3(-cos(p.h) * (3.6 + v * .12), (Math.random() - .5) * 5, -sin(p.h) * (3.6 + v * .12));
    if (what === 'edge') { vel.x += cos(p.h) * o * 2.2; vel.z += sin(p.h) * o * 2.2; spin.x += -sin(p.h) * -o * 3; spin.z += cos(p.h) * -o * 3; } else if (what === 'car') { const cv = (car.now ?? car.v) * car.dir; vel.multiplyScalar(.12); vel.x += sin(p.h) * cv * 1.25; vel.z -= cos(p.h) * cv * 1.25; vel.y = 4.6; const q = sign(b.u - car.u) || 1; vel.x += cos(p.h) * q * 5; vel.z += sin(p.h) * q * 5; } else { vel.y = 3.4; vel.multiplyScalar(.82); }
    this.crash.vel = vel; this.crash.spin = spin;
  }
  // the road in front must be seen past her. on the way the eye rises to her shoulders, over her head when she folds up for speed, and steps to the side the road bends to. in a slide and in the air it stays low
  clear(T, sl, up, roll, tuck, dt) {
    const c = this.cam, b = this.b, k = max(b.tuck, this.surge > 0 ? 1 : 0), w = (1 - .75 * sl) * (1 - .55 * up); let bend = 0; for (let a = 8; a < 48; a += 8) bend += this.path.curve(b.s + a); if (abs(bend) > .012) c.way = sign(bend); else if (!c.way) c.way = 1;
    T[0] += .30 * k * w; T[1] = max(T[1], mix(T[1], mix(roll, tuck, k), w)); T[2] *= 1 - .35 * k; T[5] += mix(2, 5.5, k) * w; c.step = ease(c.step || 0, c.way * mix(.34, .46, k) * w, 1.6, dt); return w;
  }
  // ---------- the camera: low behind her, close enough to touch, most of the picture sky
  camera(dt, C, body, still, portrait) {
    const c = this.cam, b = this.b, P = this.path, t = this.clock = (this.clock || 0) + dt, V = THREE.Vector3; c.hit = max(ease(c.hit, 0, 5, dt), this.shake); this.shake = 0; const sh = c.hit * (still ? .25 : 1);
    if (this.crash && body?.rag) { const g = body.rag, x = g.W.pel.x; c.crash = c.crash || { p: C.position.clone(), l: c.l.clone(), fov: c.fov, w: 0 }; const q = c.crash; q.w = min(1, q.w + dt * 1.1); const w = sst(0, 1, q.w), h = P.at(g.s).h, off = mix(3.4, 4.1, w), a = h + .5 * sst(.3, 3, this.crash.t) * (sign(g.u) || 1) * -1, want = new V(x.x - sin(a) * off, 0, x.z + cos(a) * off); let y = P.ground(want.x, want.z, g.s).y; want.y = max(y + .62, x.y + mix(.7, .95, w));
      q.p.lerp(want, 1 - exp(-3.6 * dt)); y = P.ground(q.p.x, q.p.z, g.s).y; q.p.y = max(q.p.y, y + .42); q.l.lerp(new V(x.x, x.y + .35, x.z), 1 - exp(-9 * dt)); C.position.copy(q.p); C.position.x += wob(t * 31, 1) * .05 * sh; C.position.y += wob(t * 34, 2) * .05 * sh; C.up.set(0, 1, 0); C.lookAt(q.l); c.fov = ease(c.fov, 58, 2, dt); C.rotateZ(c.roll = ease(c.roll, 0, 3, dt)); }
    else {
      // a director behind the camera: low and wide, high on a crane, out to one side. every stretch of road asks for another angle, and what she does bends it further
      const v = b.v, k = P.curve(b.s + 5), fast = sst(9, 28, v), arc = b.air ? sin(clamp(b.air.t) * PI) : 0, m = still ? .3 : 1; c.arc = ease(c.arc, arc, b.air ? 9 : 7, dt);
      let near = null; for (const t of this.things) { const d = t.s - b.s; if (!t.gone && d > 4 && d < 48 && abs(t.u - b.u) < t.w + 1.3 && (!near || d < near.s - b.s)) near = t; } if (near && !c.peek) c.side = near.u > b.u || near.u === b.u && b.u > 0 ? -1 : 1; c.peek = near ? 1 : 0; let busy = near ? 1 : 0; for (const q of this.cars) if (!q.off && q.s - b.s > -4 && q.s - b.s < 42) busy = 1; c.busy = ease(c.busy || 0, busy, busy ? 3.2 : 1.1, dt);
      const n = floor(b.s / 105) + (this.opening ? 3 : 0), flip = this.opening || n * 7 % 4 < 2 ? 1 : -1, S = still ? SHOTS.chase : this.done ? SHOTS.front : this.opening ? SHOTS.title : SHOTS[REEL[n % REEL.length]], q = c.busy * .72, calm = SHOTS.chase, pick = i => mix(S[i], calm[i], this.done ? 0 : q), slim = portrait && !this.done ? .55 : 1;
      const T = [pick(0), pick(1), pick(2) * flip * slim, pick(3) * flip, pick(4), pick(5)], lean = clamp(b.lean / .4, -1, 1), sl = b.slide, sd = b.side, dir = b.air ? b.air.dir || 1 : c.dir || 1; if (b.air) c.dir = dir;
      if (this.done && portrait) { T[0] = 4.3; T[1] = 1.35; }
      if (!this.done) {
        T[0] += .20 * fast - .50 * b.tuck - .15 * sl; T[1] = mix(T[1], .46, max(b.tuck * .7, sl * .75)); T[2] = mix(T[2], -30 * sd * slim, sl); T[3] = mix(T[3], 0, abs(lean) * .7) - 15 * lean * (1 - sl * .5) - 11 * sl * sd - 55 * k * (.4 + fast) * 1.1; T[4] += 7 * fast + 7 * b.tuck + 7 * sl; T[5] += -1.5 * sl;
        T[1] = mix(T[1], .50, c.arc * .8); T[2] += 20 * c.arc * dir * slim * (1 - q); T[3] += 9 * c.arc * dir; T[4] += 5 * c.arc; T[0] -= .15 * c.arc; if (!this.opening) this.clear(T, sl, c.arc, 1.08, 1.42, dt); else c.step = 0;
        // while she pushes off: low and close behind her left heel, tipped over, she to the right of the middle under a great deal of sky, and the road running away on the left. with something in the way it keeps the higher view
        c.kick = ease(c.kick || 0, b.push > 0 && !b.air && !this.opening && !still ? 1 - .8 * c.busy : 0, b.push > 0 ? 2.4 : 1.5, dt); const w = c.kick * (1 - sl) * (1 - c.arc), Z = SHOTS.push; c.aside = 0; if (w > .001) { T[0] = mix(T[0], Z[0] + (portrait ? .35 : 0), w); T[1] = mix(T[1], Z[1], w); T[2] = mix(T[2], Z[2] * slim, w); T[3] = mix(T[3], Z[3] - 15 * lean, w); T[4] = mix(T[4], Z[4], w); c.aside = .10 * slim * w; T[5] = mix(T[5], Z[5], w); c.step = ease(c.step, -.30 * slim, 3 * w, dt); } }
      const R = this.done ? .9 : 1.7 + 1.6 * max(sl, b.tuck, c.arc), [g0, g1, g2, g3, g4, g5] = T; c.back = ease(c.back, g0, R, dt); c.up = ease(c.up, g1, R, dt); c.orb = ease(c.orb || 0, g2 * m, R * .9, dt); c.roll = ease(c.roll, g3 * D2R * m, 2.9, dt); c.fov = ease(c.fov, still ? mix(57, 67, fast) : g4 + (portrait ? 3 : 0), 1.8, dt); c.tilt = ease(c.tilt || 0, g5, R, dt);
      c.lean = ease(c.lean || 0, near && !b.air ? c.side * .82 * (1 - clamp(abs(c.orb) / 40)) : 0, 3, dt); c.u = ease(c.u, b.u * .92 + b.vu * .10 - k * 14 * .35, 7.5, dt);
      const o = c.orb * D2R, w = this.done ? 9 : RHW + .55, cs = b.s - c.back * cos(o); let cu = clamp(c.u + c.lean + (this.done ? 0 : c.step || 0) * (1 - abs(c.lean)) - sin(o) * c.back, -w, w), shy = 0;
      // it never flies through a car: well before one comes past, it moves over to her side of it
      for (const q of this.cars) if (q.on) { const d = q.s - cs, rel = abs(b.v - (q.now ?? q.v) * q.dir), near = sst(q.half + 3 + rel * .55, q.half + 1 + rel * .14, abs(d)), gap = 1.62, to = b.u >= q.u ? max(cu, q.u + gap) : min(cu, q.u - gap); if (near * abs(to - cu) > abs(shy)) shy = near * (to - cu); } c.shy = ease(c.shy || 0, shy, 11, dt); cu += c.shy; const p = P.place(cs, cu, 0), a = P.at(b.s), f = P.at(b.s + 7 + v * .35); let cy = p.y + c.up + .012 * wob(t * 2.2, 1) + .05 * wob(t * .7, 8) * m * fast + sh * .030 * wob(t * 43, 2); cy = max(cy, p.y + .22);
      C.position.set(p.x + sh * .024 * wob(t * 39, 3), cy, p.z + sh * .024 * wob(t * 37, 4)); let dh = f.h - a.h; c.look = ease(c.look, dh * .52, 3.4, dt); const x = P.place(b.s, b.u, 0), dx = x.x - C.position.x, dz = x.z - C.position.z, toHer = atan2(dx, -dz), far = Math.hypot(dx, dz); let d = toHer - (a.h + c.look); d = atan2(sin(d), cos(d)); const hold = mix(.72, .60, sst(.1, .6, abs(d))), yaw = a.h + c.look + d * (this.done ? .98 : hold) - (this.done || b.air ? 0 : c.beside = ease(c.beside || 0, c.aside || 0, 3, dt)), pitch = atan2(x.y + .86 + (b.y || 0) * .62 - cy, far) + c.tilt * D2R - a.g * .10 + sh * .006 * wob(t * 33, 5); c.h = yaw;
      C.up.set(0, 1, 0); c.l = C.position.clone().add(new V(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)).multiplyScalar(6)); C.lookAt(c.l); C.rotateZ(c.roll + sh * .008 * wob(t * 29, 6)); c.crash = null;
    }
    C.fov = c.fov; C.updateProjectionMatrix(); C.updateMatrixWorld();
  }
}
