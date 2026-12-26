// The powers of the sky road. Light is gathered from cells, rings, close passes, slides and tricks. A full ring is worth
// either a surge (E: she blazes through whatever stands in the way, and the edge throws her back) or a sky leap
// (J held down: a long flight high over the city). Without them the rules are those of every other road.
import { THREE, U, sin, cos, abs, sign, min, max, clamp, mix, sst, ease, exp, atan2, wob, rng, D2R, PI, hypot, floor } from './common.js';
import { RHW, START, GATE, hard } from './path.js';
import { OUT, WALL, curl } from './skypath.js';
import { Board, Game, AIR } from './game.js';
import { stage } from './stage.js';
import { chime, glow } from './skysound.js';
const G = 9.81, FALL = .20, SURGE = 4.2, GRACE = 1.1, HOLD = .24;
export const LEAP = { T: 3.0, H: 25 };                // seconds in the air, metres at the top
const lift = x => LEAP.H * (1 - Math.pow(abs(2 * x - 1), 2.3)), climb = x => -LEAP.H * 2.3 * Math.pow(abs(2 * x - 1), 1.3) * sign(2 * x - 1) * 2 / LEAP.T;
const GAIN = { cell: .08, ring: .22, near: .14, trick: .12, slide: .055, time: .006 };
// words for a crash that fit a road without a white line
export const WORDS = { skyedge: ['Off the edge!', 'Cross the blue light and you fall'], skylanded: ['Bad landing!', 'You came down past the blue light'], skybarrier: ['Wipeout!', 'Jump the slab or go around'], skycar: ['Crash!', 'Watch for hover cars in both lanes'] };

// ---------- a rider who can fly for a while
class SkyBoard extends Board {
  reset(s, u) { super.reset(s, u); this.leap = null; this.leapt = false; this.lost = false; }
  up(dir) { const y = this.air ? this.y : 0; this.load = 0; this.push = 0; this.leap = { t: clamp(y / (4.6 * LEAP.H), 0, .1), u: this.u }; this.air = { t: this.leap.t, kind: 'big', dir: dir || 1, u: this.u, leap: true }; this.slide = 0; this.held = 0; }
  step(dt, inp, free) {
    const P = this.path, L = this.leap, g = P.at(this.s, this._g || (this._g = {})).g; if (!L) { const air = this.air || this.load, ev = super.step(dt, inp, free); if (!air) this.v = max(3, this.v - G * 2.95 * .42 * (g - .066) * dt); return ev; }   // crests and dips are felt, but do not toss her about
    const u0 = this.u; L.t += dt / LEAP.T; this.air.t = L.t - dt / (AIR.T * 1.1); const ev = super.step(dt, { steer: 0, slide: false, tuck: false, jump: false }, free), x = min(1, L.t);
    // in the air she steers freely, and the road pulls her back over it before she comes down
    const st = clamp(inp.steer, -1, 1), wide = mix(5.6, 2.7, sst(.35, .92, x)), over = max(0, abs(u0) - wide * .8), a = st * 15 * (1 - .55 * sst(.8, 1, x)) - this.vu0 * 2.6 - sign(u0) * over * mix(7, 26, sst(.5, .95, x)); this.vu0 += a * dt; this.u = clamp(u0 + this.vu0 * dt, -wide, wide); if (abs(this.u) >= wide) this.vu0 = 0; this.vu = this.vu0; this.slip = atan2(this.vu, this.v); this.acc = a;
    this.lean = ease(this.lean, clamp(st * .34 + this.vu * .035, -.42, .42), 5, dt); this.v = clamp(this.v, 15, 30);
    if (this.air) { this.y = lift(x); this.vy = climb(x); } else { this.leap = null; this.leapt = true; this.vu *= .4; this.y = this.vy = 0; this.landed = 1; ev.push(['touch']); }
    return ev;
  }
  pose(sh) { const o = super.pose(sh), L = this.leap; if (L) { const x = L.t, t = x < .30 ? .03 : x < .40 ? mix(.03, .34, sst(.30, .40, x)) : x < .54 ? .34 : x < .64 ? mix(.34, .03, sst(.54, .64, x)) : x < .86 ? .03 : .97; o.air = { ...this.air, kind: 'grab', t }; o.vy = 0; } else if (this.wait && this.air) o.air = { ...this.air, kind: 'grab', t: .03 }; return o; }
  get vu0() { return this._v ?? this.vu; } set vu0(v) { this._v = v; }
}

export class SkyGame extends Game {
  constructor(path, course) { super(path, course); this.b = new SkyBoard(path); this.power = true; this.reset(); }
  reset() { this.energy = 0; this.surge = 0; this.grace = 0; this.full = false; this.held = 0; this.hush = false; this.run = 0; this.runT = -9; this.wallT = -9; this.flown = 0; this.smashed = 0; super.reset(); this.cam.sky = null; }
  fill(k) { if (this.surge > 0 || this.b.leap || this.opening) return; this.energy = min(1, this.energy + k); if (this.energy >= 1 && !this.full) { this.full = true; this.toldT = this.time; chime('ready'); teach('full'); } }
  // ---------- what lies in the air and on the road
  lay() { super.lay(); const r = rng((this.lot || 0) * 7 + 3), P = this.path; this.lights = []; this.next = 70; this.pad = 430; this.dice2 = r; this.spread(P.finish - 60); }
  open() { this.lights = []; this.next = 70; this.pad = 520; this.dice2 = rng(this.path.seed + 77); super.open(); }
  ahead() { super.ahead(); if (!this.lights) return; const s = this.b.s; if (this.next < s + 520) { this.lights = this.lights.filter(l => l.s > s - 25); this.spread(s + 620); } }
  spread(to) {
    const r = this.dice2, P = this.path, put = (kind, s, u, y = .75) => this.lights.push({ kind, s, u: clamp(u, -3.1, 3.1), y, got: 0 }), clear = (s, u, w = 1.1) => !this.things.some(t => t.s > 0 && abs(t.s - s) < 9 && abs(t.u - u) < t.w + w), gate = m => P.endless && m > GATE / 2 && abs((m + GATE / 2) % GATE - GATE / 2) < 40;
    while (this.next < to) {
      const s = this.next; if (gate(s)) { this.next += 45; continue; }
      if (s > this.pad && (P.endless || s < P.finish - 230)) { let bend = 0; for (let a = 0; a < 110; a += 10) bend = max(bend, abs(P.curve(s + a))); const u = (r() < .5 ? -1 : 1) * r() * 1.6; if (bend < .0115 && clear(s, u, 1.6) && !(P.endless && gate(s + 85))) { put('pad', s, u, 0); this.next += 105; this.pad = s + 560 + r() * 260; continue; } }
      const t = this.things.find(t => t.s > s && t.s < s + 34 && t.s > 0), q = r();
      if (t && q < .62) { for (let i = -2; i <= 2; i++) put('cell', t.s + i * 3.1, t.u, .75 + 1.15 * (1 - i * i / 6.2)); this.next = t.s + 34 + r() * 18; }                // an arc over something: jump and take them all
      else if (q < .20) { const u = (r() < .5 ? -1 : 1) * (.6 + r() * 1.7); if (clear(s + 6, u, 1.6)) put('ring', s + 6, u, 1.25); this.next += 40 + r() * 26; }
      else { const u0 = (r() - .5) * 4.6, k = P.curve(s + 14), w = abs(k) > .005 ? -sign(k) * 2.6 : u0 + (r() - .5) * 3.4, n = 5 + (r() * 3 | 0); for (let i = 0; i < n; i++) { const m = s + i * 4.6, u = mix(u0, w, sst(0, n - 1, i)); if (clear(m, u)) put('cell', m, u); } this.next += n * 4.6 + 22 + r() * 34; }
    }
  }
  take(dt) {
    const b = this.b, pull = this.surge > 0 ? 2.1 : .95; for (const l of this.lights) { if (l.got) continue; const d = l.s - b.s; if (d > .7 || d < -.9 - b.v * dt) continue; const du = abs(b.u - l.u), dy = abs(b.y + .75 - l.y);
      if (l.kind === 'cell') { if (du > pull || dy > (l.sky ? 2.6 : 1.15)) continue; l.got = this.time; this.run = this.time - this.runT < 1.2 ? this.run + 1 : 0; this.runT = this.time; this.score += 20 + 5 * min(8, this.run); this.fill(GAIN.cell); chime('cell', this.run); this.show?.(l); teach('cell'); }
      else if (l.kind === 'ring') { if (du > 1.45 || b.y > 2) continue; l.got = this.time; this.fill(GAIN.ring); super.award(120, 'Ring of light', 'near'); chime('ring'); b.v = min(32, b.v + 1.6); this.show?.(l); }
      else if (!b.air && du < 1.15) { l.got = this.time; this.leap(true); } }
  }
  // ---------- the powers
  get safe() { return this.surge > 0 || this.grace > 0 || !!this.b.leap; }
  go() { if (this.energy < 1 || this.surge > 0 || this.b.leap || this.crash || this.done || this.opening) return false; this.surge = SURGE; this.full = false; this.shake = 1; chime('surge'); this.fx?.surge(); teach('surged'); return true; }
  leap(free) {
    const b = this.b; if (b.leap || this.crash || this.done || this.opening || !free && (this.energy < 1 || this.surge > 0)) return false; if (!free) { this.energy = 0; this.full = false; } b.wait = false; b._v = undefined; b.vu *= .5; b._v = b.vu; b.up(b.vu > 0 ? 1 : -1); this.shake = 1.1; this.flown++; this.events.push(['pop']); chime('leap'); this.fx?.leap(); teach(free ? 'pad' : 'leapt');
    // a trail of cells across the sky to steer along
    const v = clamp(b.v, 15, 30) * 1.03, q = Math.random() * 6; for (let i = 0; i < 9; i++) { const x = .16 + i * .078; this.lights.push({ kind: 'cell', sky: true, s: b.s + v * LEAP.T * x, u: 2.3 * sin(x * 5.2 + q) * (1 - .35 * x), y: lift(x) + .9, got: 0 }); } return true;
  }
  award(n, name, kind) {
    if (this.b.leapt && kind === 'trick') { this.b.leapt = false; return super.award(600, 'Sky leap', 'trick'); } if (this.b.leap || this.opening) return 0; name = { 'Over the barrier': 'Over the slab', 'Over the cones': 'Over the beacons', 'Over the rock': 'Over the rubble' }[name] || name; this.fill(GAIN[kind] || 0); return super.award(n, name, kind);
  }
  fall(what, car) {
    const b = this.b; if (this.safe) {
      if (what === 'edge') { this.bounce(); return; } this.shake = 1; this.smashed++; chime('smash');
      if (what === 'car') { car.on = false; car.off = true; car.wreck = { v: b.v, side: sign(car.u - b.u) || 1 }; super.award(300, 'Smashed through!', 'near'); this.fx?.smash(car.s, car.u, .7, 34); } else { const t = this.things.find(t => t.hit === this.time && t.gone); super.award(150, 'Smashed!', 'near'); this.fx?.smash(b.s + .6, t?.u ?? b.u, .35, 22); } return; }
    super.fall(what, car); b.lost = true; const w = { edge: 'skyedge', landed: 'skylanded', car: 'skycar', barrier: 'skybarrier' }[this.crash.why]; if (w) { this.crash.why = w; const e = this.events.at(-1); if (e?.[0] === 'crash') e[1] = w; } this.surge = 0; glow(0, 0);
  }
  // the edge throws her back while she blazes
  bounce() { const b = this.b, o = sign(b.u) || 1; b.u = o * min(abs(b.u), RHW + .02); b.vu = -o * max(2.6, abs(b.vu) * .7); this.shake = max(this.shake, .7); if (this.time - this.wallT > .3) { this.wallT = this.time; chime('wall'); this.fx?.wall(o); } }
  step(dt, inp) {
    const b = this.b; if (this.crash || this.done) { const up = b.leap; this.surge = 0; super.step(dt, inp); if (up && !b.leap && !this.crash) this.touch(); return; } if (this.opening) { super.step(dt, inp); return; }
    // the jump key held down with a full ring asks for the sky
    const hold = !!inp.hold || keys.j; this.held = hold && this.energy >= 1 && !this.surge ? this.held + dt : 0; b.wait = this.held > 0 && !b.leap; if (b.wait && this.held > HOLD && (b.air || b.load || this.held > HOLD * 1.3)) this.leap(false); if (inp.power) this.go();
    if (this.surge > 0) { this.surge = max(0, this.surge - dt); this.energy = this.surge / SURGE; inp = { ...inp, boost: 5.5 * (1 - sst(26, 33, b.v)) }; if (!this.surge) { this.energy = 0; this.grace = GRACE; chime('spent'); } } else this.grace = max(0, this.grace - dt);
    if (this.safe && !b.air && abs(b.u) > RHW - .10 && b.vu * sign(b.u) > -.5) this.bounce(); const v = b.v, was = b.leap; if (was) for (const t of this.things) if (!t.gone && t.s > b.s - 3 && t.s < b.s + 4) t.passed = t.gone = 1;
    super.step(dt, inp); if (this.surge > 0 && b.v < v * .9) b.v = v * .985; if (was && !b.leap) this.touch(); if (this.crash) return; if (this.full && !b.leap && this.time - this.toldT > 8) { this.toldT = this.time; teach('full'); } this.take(dt); this.fill(GAIN.time * dt + (b.slide > .5 && abs(b.need) > 2.5 ? GAIN.slide * dt * 6 * .55 : 0));
  }
  // a car that has just gone round something stays where it is until she is past: nothing crosses over right in front of her
  traffic(dt) {
    if (this.net) return super.traffic(dt);
    for (const c of this.cars) { const d = c.s - this.b.s; if (c.held && (!c.on || d < -5 || d > 170)) { if (c.on) c.lane = c.held; c.held = 0; } if (c.on && !c.held && d > 0 && d < (c.dir < 0 ? 135 : 48) && abs(c.u - c.lane) > .3) { c.held = c.lane; c.lane = c.u; } } super.traffic(dt);
  }
  // she is down again: a ring of light clears the road round her
  touch() {
    const b = this.b; b.leapt = false; this.grace = GRACE; this.shake = 1.5; this.landT = this.time; chime('touch'); this.fx?.touch(); for (const t of this.things) { const d = t.s - b.s; if (d > -4 && d < 15 && !t.hit) { t.gone = 1; t.hit = this.time; t.v = 14; this.fx?.smash(t.s, t.u, .3, 8); } } for (const c of this.cars) { const d = c.s - b.s; if (c.on && d > -8 && d < 24) { c.on = false; c.off = true; c.wreck = { v: 14, side: sign(c.u) || 1 }; this.fx?.smash(c.s, c.u, .6, 14); } }
  }
  // ---------- after a fall: the camera stays with her on the open side of the wall. if she goes over it, it follows her down, and stops where the clouds take her
  watch(dt, C, rag, still, portrait) {
    const c = this.cam, P = this.path, x = rag.W.pel.x, t = this.clock = (this.clock || 0) + dt, e = sign(rag.u) || 1, au = abs(rag.u), road = P.at(rag.s), deep = road.y - x.y, q = c.crash = c.crash || { o: C.position.clone().sub(x), l: c.l.clone(), fov: c.fov, over: 0, low: null }; c.hit = max(ease(c.hit, 0, 5, dt), this.shake); this.shake = 0; const sh = c.hit * (still ? .25 : 1);
    if (au > OUT - .2 || deep > 1.2) q.gone = true; q.over = ease(q.over, q.gone ? 1 : 0, 4.5, dt); const w = q.over, far = portrait ? 1.35 : 1, side = { x: cos(road.h), z: sin(road.h) }, on = { x: sin(road.h), z: -cos(road.h) }, turn = still ? 0 : .5 * sin(this.crash.t * .55);
    let car = 0; for (const o of this.cars) if (o.on) car = max(car, sst(o.half + 7, o.half + 3, abs(o.s - rag.s + 1.2)) * sst(3.6, 2.2, abs(o.u - rag.u))); q.car = ease(q.car || 0, car, car > (q.car || 0) ? 9 : 2, dt);   // a car rolls by: look over it
    const u = clamp(rag.u - e * mix(.9, 2.3, sst(2.5, 6, au)), -4.6, 4.6) - rag.u, a = { r: u, f: -2.35 * far, y: 1.15 * far + 2.1 * q.car }, z = { r: e * (.7 + turn), f: -1.25 * far, y: 3.1 * far }, r = mix(a.r, z.r, w), f = mix(a.f, z.f, w), want = new THREE.Vector3(side.x * r + on.x * f, mix(a.y, z.y, w), side.z * r + on.z * f);
    q.o.lerp(want, 1 - exp(-(q.gone ? 5.5 : 4) * dt)); const p = C.position.copy(x).add(q.o); if (q.gone) p.y = max(p.y, road.y - 34); const g = P.ground(p.x, p.z, rag.s); if (abs(g.u) < OUT + .25) p.y = max(p.y, P.at(g.s).y + max(-P.bank(g.s) * g.u, 0) + curl(min(abs(g.u), WALL)) + mix(.45, .7, w));
    p.x += wob(t * 31, 1) * .05 * sh; p.y += wob(t * 34, 2) * .05 * sh; q.l.lerp(x, 1 - exp(-14 * dt)); if (q.l.distanceTo(x) > 1.2) q.l.sub(x).setLength(1.2).add(x); C.up.set(0, 1, 0); C.lookAt(q.l); c.fov = ease(c.fov, mix(54, 66, w), 3, dt); c.roll = ease(c.roll, still ? 0 : e * .22 * w, 3, dt); C.rotateZ(c.roll); C.fov = c.fov; C.updateProjectionMatrix(); C.updateMatrixWorld(); c.sky = null;
  }
  // ---------- the camera: at the height of her knees, close behind, wide, and thrown hard into every bend. in a leap it rises after her and looks down on the city
  camera(dt, C, body, still, portrait) {
    const b = this.b; if (this.crash && body?.rag) { this.watch(dt, C, body.rag, still, portrait); return; } if (this.crash || this.done && !b.leap) { super.camera(dt, C, body, still, portrait); return; } const c = this.cam, P = this.path, L = b.leap, t = this.clock = (this.clock || 0) + dt, m = still ? .35 : 1, first = !c.sky, q = c.sky = c.sky || { y: 0, pit: 0, side: 0, w: 0 }; c.hit = max(ease(c.hit, 0, 5, dt), this.shake); this.shake = 0; const sh = c.hit * (still ? .25 : 1);
    const v = b.v, k = P.curve(b.s + 6), fast = sst(9, 28, v), lean = clamp(b.lean / .4, -1, 1), sl = b.slide, sd = b.side, blaze = this.surge > 0 ? 1 : 0, hop = b.air && !L ? sin(clamp(b.air.t) * PI) : 0, slim = portrait ? .6 : 1, n = floor(b.s / 130) + (this.opening ? 2 : 0), flip = n * 7 % 4 < 2 ? 1 : -1;
    // back, up, degrees round her, tilt, width of view, degrees up or down
    const S = [[2.15, .60, 0, 0, 74, -2.5], [2.00, .36, 14, 5, 80, .5], [2.40, .82, -8, 0, 72, -4.5], [1.85, .27, -15, -7, 84, 2]], s = still ? S[0] : this.opening ? [2.35, .52, 19, 9, 66, .5] : S[n % 4]; let busy = 0; for (const o of this.things) if (!o.gone && o.s > b.s + 3 && o.s < b.s + 46 && abs(o.u - b.u) < o.w + 1.4) busy = 1; for (const o of this.cars) if (o.on && o.s > b.s - 4 && o.s < b.s + 46) busy = 1; c.busy = ease(c.busy || 0, busy, busy ? 3.2 : 1.1, dt); const T = s.map((x, i) => mix(x, S[0][i], c.busy * .75)); T[2] *= flip * slim; T[3] *= flip;
    T[0] += .10 * fast - .30 * b.tuck - .25 * blaze - .22 * sl - .10; T[1] = mix(T[1], .32, max(sl * .9, b.tuck * .5, blaze * .6)); T[2] = mix(T[2], -34 * sd * slim, sl); T[3] = T[3] * (1 - abs(lean) * .7) - 19 * lean * (1 - sl * .5) - 15 * sl * sd - 700 * k * .55 * (.35 + fast) * slim; T[4] += 6 * fast + 6 * b.tuck + 8 * sl + 9 * blaze + 5 * hop + (portrait ? 3 : 0); T[5] += 2.5 * sl + 3 * hop; T[1] = mix(T[1], .30, hop * .8); T[2] += 16 * hop * slim * (b.air?.dir || 1); if (!this.opening) this.clear(T, sl, L ? 1 : hop, 1.12, 1.54, dt);
    let rate = 1.9 + 1.8 * max(sl, blaze, hop), high = .62; const x = L ? L.t : 0; if (L) { const up = sst(.04, .24, x), dn = sst(.80, 1.0, x), w = up * (1 - dn); q.w = w; T[0] = mix(2.3, portrait ? 1.95 : 1.68, up) + .9 * dn; T[1] = mix(.22, .98, up) + .30 * dn; T[2] = (b.air.dir || 1) * mix(14, 24 * cos((x - .25) * 3.6), up) * slim * (1 - dn); T[3] = (b.air.dir || 1) * 25 * w * cos((x - .2) * 2.4) - 16 * lean * w; T[4] = (portrait ? mix(82, 78, up) : mix(86, 84, up)) - 4 * dn; T[5] = mix(6, portrait ? -7.5 : -9.5, up) - 4 * dn; rate = 5; high = mix(.62, 1, sst(.05, .22, x)); } else q.w = ease(q.w, 0, 4, dt);
    const f = (a, z, r) => first ? z : ease(a, z, r, dt); c.back = f(c.back, T[0], rate); c.up = f(c.up, T[1], rate); c.orb = f(c.orb || 0, T[2] * m, rate * .9); c.roll = f(c.roll, clamp(T[3], -34, 34) * D2R * m, 3.4); c.fov = f(c.fov, still ? 68 : min(98, T[4]), 2.2 + (L ? 2 : 0)); c.tilt = f(c.tilt || 0, T[5], rate); c.u = f(c.u, b.u * .94 + b.vu * .10 - k * 4, L ? 12 : 8); q.y = f(q.y, b.y * high, L ? 16 : 14); if (L) q.y = clamp(q.y, b.y - 1.0, b.y + .9);   // the eye keeps up with her: at the top speed of a leap it would fall metres behind
   
    const o = c.orb * D2R, w = L ? 40 : RHW + .85, cs = b.s - c.back * cos(o); let cu = clamp(c.u + (L || this.opening ? 0 : c.step || 0) - sin(o) * c.back, -w, w), shy = 0; if (!L) for (const e of this.cars) if (e.on) { const d = e.s - cs, rel = abs(b.v - (e.now ?? e.v) * e.dir), near = sst(e.half + 3 + rel * .55, e.half + 1 + rel * .14, abs(d)), to = b.u >= e.u ? max(cu, e.u + 1.62) : min(cu, e.u - 1.62); if (near * abs(to - cu) > abs(shy)) shy = near * (to - cu); } c.shy = ease(c.shy || 0, shy, 11, dt); cu += c.shy;
    const p = P.place(cs, clamp(cu, -6, 6), 0, {}), h0 = P.at(cs).h, a = P.at(b.s), e = P.at(b.s + 7 + v * .35), over = cu - clamp(cu, -6, 6), cy = p.y + max(.17, c.up + .010 * wob(t * 2.2, 1) + .03 * wob(t * .7, 8) * m * fast) + q.y + sh * .026 * wob(t * 43, 2); C.position.set(p.x + cos(h0) * over + sh * .022 * wob(t * 39, 3), cy, p.z + sin(h0) * over + sh * .022 * wob(t * 37, 4));
    c.look = f(c.look, (e.h - a.h) * .50, 3.6); const z = P.place(b.s, b.u, 0, {}), dx = z.x - C.position.x, dz = z.z - C.position.z, far = hypot(dx, dz); let d = atan2(dx, -dz) - (a.h + c.look); d = atan2(sin(d), cos(d)); const yaw = a.h + c.look + d * mix(.74, .62, sst(.1, .6, abs(d))), aim = atan2(z.y + b.y + .80 - cy, far), pitch = aim * (1 - .45 * q.w) + c.tilt * D2R - a.g * .35 + sh * .006 * wob(t * 33, 5); c.h = yaw;
    C.up.set(0, 1, 0); c.l = C.position.clone().add(new THREE.Vector3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)).multiplyScalar(6)); C.lookAt(c.l); C.rotateZ(c.roll + sh * .008 * wob(t * 29, 6)); c.crash = null; C.fov = c.fov; C.updateProjectionMatrix(); C.updateMatrixWorld();
  }
}

// ---------- keys and the ring on the screen
const keys = { j: false }, $ = document, live = () => { const g = stage.game(); return g?.power && stage.mode() === 'ride' && !stage.paused() ? g : null; };
const seen = {}; let said = 0; const once = k => { if (seen[k]) return false; seen[k] = 1; return true; };
function teach(k) {
  const T = stage.coarse; if (k === 'cell') { if (once(k)) stage.pop('Light!', 'fill the ring', 'near'); } else if (k === 'full') { if (++said > 9) return; if (!seen.surged && !seen.leapt && said === 1) stage.pop(T ? 'Tap the ring' : 'Press E', T ? 'to surge, or hold Jump to fly' : 'to surge, or hold J to fly', 'near'); else if (said % 2 && !seen.surged) stage.pop(T ? 'Tap the ring' : 'Press E', 'to surge through anything', 'near'); else if (!seen.leapt) stage.pop(T ? 'Hold Jump' : 'Hold J', 'for a sky leap', 'near'); } else if (k === 'pad') { if (once(k)) stage.pop('Sky leap!', 'steer along the lights', 'trick'); } else { seen[k] = 1; if (k === 'surged' || k === 'leapt') stage.pop(''); }   // she has done it: the hint goes
}
const JUMP = ['KeyJ', 'ArrowDown', 'KeyS'], FIRE = ['KeyE', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; if (JUMP.includes(e.code)) keys.j = true; if (FIRE.includes(e.code)) live()?.go(); });
addEventListener('keyup', e => { if (JUMP.includes(e.code)) keys.j = false; }); addEventListener('blur', () => { keys.j = false; });
const jb = $.querySelector('#pads [data-k=j]'); jb?.addEventListener('pointerdown', () => { keys.j = true; }); for (const n of ['pointerup', 'pointercancel']) jb?.addEventListener(n, () => { keys.j = false; });
const ring = $.createElement('button'); ring.id = 'power'; ring.type = 'button'; ring.className = 'hud'; ring.setAttribute('aria-label', 'Surge'); ring.tabIndex = -1; ring.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="o" cx="50" cy="50" r="41"/><circle class="b" cx="50" cy="50" r="41"/><circle class="f" cx="50" cy="50" r="41" pathLength="100"/><path d="M56 22 34 55h14l-5 24 24-35H52z"/></svg><kbd>E</kbd>'; $.body.append(ring);
ring.addEventListener('pointerdown', e => { e.preventDefault(); live()?.go(); }); const arc = ring.querySelector('.f'); let shown = -1, look = '';
export function meter() { { const f = stage.game()?.b.leap && stage.mode() === 'ride' ? '1' : ''; if (($.body.dataset.fly || '') !== f) f ? $.body.dataset.fly = f : delete $.body.dataset.fly; } const g = stage.game(), e = g?.power ? g.energy : 0; if (abs(e - shown) > .004 || e === 1 && shown !== 1 || e === 0 && shown !== 0) { shown = e; arc.style.strokeDashoffset = 100 - e * 100; } const n = 'hud' + (g?.surge > 0 ? ' blaze' : g?.full ? ' full' : ''); if (n !== look) ring.className = look = n; }
export { glow };
