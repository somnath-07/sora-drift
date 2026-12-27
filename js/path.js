// The road as a curve: where it runs, how it bends and falls, and the land on both sides of it.
import { sin, cos, abs, sign, clamp, mix, sst, max, min, floor, rng } from './common.js';
// what the plough has pushed aside: a soft wall of snow along both edges, higher here and lower there
export const HEAP = (s, u) => { const t = (Math.abs(u) - 4.22) / 2.08, h = .30 + .13 * Math.sin(s * .21 + u) + .09 * Math.sin(s * .57 + 2 * u) + .05 * Math.sin(s * 1.7 + u * 5); return t <= 0 || t >= 1 ? -.03 : h * Math.sin(Math.PI * Math.pow(t, .72)) - .03; };
export const PACE = .78;   // pushes in a second
export const RHW = 3.9;               // half the width of the road, to the outside of the white line
export const START = 14;
const LEAD = 60, TAIL = 420;          // road behind the start and beyond the finish, so neither end is ever seen
// what every road can be asked, however it was laid out. place i in the lists is metre i - o, and the world is measured from the point ox, oy, oz
class Road {
  constructor() { this.o = LEAD; this.ox = this.oy = this.oz = 0; }
  at(s, o = {}) {
    const f = clamp(s + this.o, 0, this.n - 1.001), i = f | 0, t = f - i, L = a => a[i] + (a[i + 1] - a[i]) * t;
    o.x = L(this.x) - this.ox; o.y = L(this.y) - this.oy; o.z = L(this.z) - this.oz; o.h = L(this.h); o.k = L(this.k); o.g = L(this.g); return o;
  }
  curve(s) { const f = clamp(s + this.o, 0, this.n - 1.001), i = f | 0; return this.k[i] + (this.k[i + 1] - this.k[i]) * (f - i); }
  // a point beside the road: u metres to the right, up metres above the surface there
  place(s, u, up = 0, o = {}) { const p = this.at(s, o), c = cos(p.h), n = sin(p.h); o.x = p.x + c * u; o.z = p.z + n * u; o.y = p.y + this.rise(s, u) + up; return o; }
  // the land across the road: a bank with bushes on the left, open country falling away to the right
  rise(s, u) {
    const a = abs(u); if (a < RHW + .45) return -.012 * a; const [p, q, r, w] = this.ph, e = a - RHW - .45;
    const lump = .5 + .5 * sin(s * .021 + p) * cos(s * .0083 + q), fine = .12 * sin(s * .23 + u * .7 + r) * sst(0, 3, e) + .4 * sin(s * .06 + u * .16 + w) * sst(3, 14, e);
    if (u < 0) return -.05 + .22 * sst(0, 1, e) + sst(.8, 12, e) * mix(1.0, 3.8, lump) + sst(9, 46, e) * mix(3, 13, lump) + fine;
    return -.05 + .2 * sst(0, 1.2, e) + sst(1, 5, e) * mix(.1, .75, lump) - sst(7, 60, e) * mix(9, 20, lump) + fine;
  }
  // how far out the land may be drawn before the inside of a bend folds over itself
  reach(s, side) { let k = 0; for (let a = -20; a <= 20; a += 5) { const q = this.curve(s + a) * side; k = max(k, q); } return min(70, .82 / max(k, 1e-4)); }
  // the nearest place on the road to a point in the world
  near(x, z, s) { const p = {}; for (let i = 0; i < 3; i++) { this.at(s, p); s += clamp((x - p.x) * sin(p.h) - (z - p.z) * cos(p.h), -8, 8); } this.at(s, p); return { s, u: (x - p.x) * cos(p.h) + (z - p.z) * sin(p.h) }; }
  ground(x, z, s) { const q = this.near(x, z, s); return { y: this.at(q.s).y + this.rise(q.s, q.u) + (this.course?.snow ? Math.max(0, HEAP(q.s, q.u)) : 0), s: q.s, u: q.u }; }
}
// a race: every bend is known, from the start to the finish
export class Path extends Road {
  constructor(course) {
    super(); this.course = course; const k = [], g = []; const put = (n, r, s) => { for (let i = 0; i < n; i++) { k.push(r ? 1 / r : 0); g.push(s); } };
    put(LEAD, 0, course.turns[0][2]); for (const [n, r, s] of course.turns) put(n, r, s); put(TAIL * .4 | 0, 0, .05); put(TAIL * .6 | 0, -300, .045);
    const blur = (a, w) => a.map((_, i) => { let t = 0; for (let j = -w; j <= w; j++) t += a[clamp(i + j, 0, a.length - 1)]; return t / (2 * w + 1); });
    this.k = Float32Array.from(blur(blur(k, 13), 9)); this.g = Float32Array.from(blur(blur(g, 20), 14)); this.n = k.length;
    this.finish = course.turns.reduce((t, a) => t + a[0], 0) - 40; this.length = this.n - LEAD - 2;
    const n = this.n; this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.h = new Float32Array(n);
    for (let i = 1; i < n; i++) { this.h[i] = this.h[i - 1] + this.k[i - 1]; this.x[i] = this.x[i - 1] + sin(this.h[i]); this.z[i] = this.z[i - 1] - cos(this.h[i]); this.y[i] = this.y[i - 1] - this.g[i]; }
    const o = LEAD, x0 = this.x[o], y0 = this.y[o], z0 = this.z[o]; for (let i = 0; i < n; i++) { this.x[i] -= x0; this.y[i] -= y0; this.z[i] -= z0; }
    { const m = LEAD + (this.finish >> 1); this.ox = this.x[m]; this.oy = this.y[m]; this.oz = this.z[m]; }   // a long road is measured from its middle: the graphics chip counts coarsely far from zero
    const r = rng(course.seed); this.ph = [r() * 9, r() * 9, r() * 9, r() * 9];
  }
}

// ---------- a road without an end: bends are thought up a kilometre ahead of her and forgotten behind her. gentle at first, and each gate makes it a little tighter and steeper
export const GATE = 1000, SPAN = 4 * GATE;       // metres from gate to gate, and from one measuring point of the world to the next
export const hard = s => { const k = max(0, s) / GATE, n = floor(k); return 1 - Math.pow(.75, n + .3 * (k - n)); };   // 0 easy, 1 as hard as it ever gets
const CAP = 2600, KEEP = 300, LIM = 1.13;        // metres kept in the lists, metres remembered behind her, and how far the road may turn away from where the sky was painted for
// the same soft brush that rounds the bends of a race, in one stroke
const brush = (a, b) => { const w = new Float64Array(2 * (a + b) + 1); for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) w[i + j + a + b] += 1 / (2 * a + 1) / (2 * b + 1); return w; }, WK = brush(13, 9), WG = brush(20, 14), RK = WK.length >> 1, RG = WG.length >> 1;
export class Endless extends Road {
  constructor(course, seed = 1) { super(); this.course = course; this.endless = true; this.finish = this.length = Infinity; for (const a of ['k', 'g', 'x', 'y', 'z', 'h', 'rk', 'rg']) this[a] = new Float64Array(CAP); this.restart(seed); }
  restart(seed) {
    this.seed = seed; const r = this.r = rng(seed); this.o = 160; this.n = this.m = 0; this.head = 0; this.last = r() < .5 ? -1 : 1; this.run = 2; this.frames = []; this.ph = [r() * 9, r() * 9, r() * 9, r() * 9];
    this.put(this.o + 130 + r() * 40, 0, .06); this.grow(1000); this.measure(0);
  }
  put(n, r, g) { n = Math.round(n); for (let i = 0; i < n; i++) { this.rk[this.m] = r ? 1 / r : 0; this.rg[this.m++] = g; } if (r) this.head += n / r; }
  // the next straight or bend
  bend() {
    const s = this.m - this.o, r = this.r, d = hard(s), W = this.course.wild, G = (floor((s - 60) / GATE) + 1) * GATE, room = G > 0 ? G - 70 - s : 1e9;
    if (room < 55) { this.put(G + 60 - s, 0, mix(.065, .075, d)); this.run = 1 + r() * W.link | 0; return; }     // a gate stands on a straight
    if (this.run-- <= 0) { this.put(min(room, mix(75, 45, d) + r() * 55), 0, mix(.066, .08, d)); this.run = 1 + r() * W.link | 0; return; }
    const lo = mix(105, W.tight, d), R = lo + (mix(185, W.tight + 46, d) - lo) * r(); let q = abs(this.head) > .5 ? -sign(this.head) : r() < .8 ? -this.last : this.last, L = 62 + r() * 42;
    if ((LIM - q * this.head) * R < 50) q = -q; L = min(L, (LIM - q * this.head) * R, room); this.last = q; this.put(L, q * R, mix(.063, .071, d) - .008 * sst(80, 50, R));
  }
  // lays the road as far as metre `to`. what lies well behind metre `from` makes room
  grow(to, from = 0) {
    while (this.n - this.o < to + 3) {
      while (this.m < this.n + RG + 2) this.bend(); if (this.m > CAP - 320) { const d = floor(from) + this.o - KEEP; if (d > 0) { for (const a of ['k', 'g', 'x', 'y', 'z', 'h', 'rk', 'rg']) this[a].copyWithin(0, d, this.m); this.n -= d; this.m -= d; this.o -= d; } }
      const i = this.n++; let k = 0, g = 0; for (let j = -RK; j <= RK; j++) k += WK[j + RK] * this.rk[max(0, i + j)]; for (let j = -RG; j <= RG; j++) g += WG[j + RG] * this.rg[max(0, i + j)]; this.k[i] = k; this.g[i] = g;
      if (!i) { this.h[0] = this.x[0] = this.y[0] = this.z[0] = 0; continue; } const h = this.h[i] = this.h[i - 1] + this.k[i - 1]; this.x[i] = this.x[i - 1] + sin(h); this.z[i] = this.z[i - 1] - cos(h); this.y[i] = this.y[i - 1] - g;
      const s = i - this.o; if (s % SPAN === 0) this.frames[s / SPAN] = { x: this.x[i], y: this.y[i] - 140, z: this.z[i] - SPAN * .47 };
    }
  }
  // ---- the graphics chip counts coarsely far from zero, so the world is measured from a point near her: halfway down the next four kilometres
  frame(s) { return this.frames[max(0, floor(s / SPAN))]; }
  measure(s) { const f = this.frame(s); this.now = max(0, floor(s / SPAN)); this.ox = f.x; this.oy = f.y; this.oz = f.z; }
  // is it time for another measuring point? then this is how far everything in the world has to move
  turn(s) { if (s < (this.now + 1) * SPAN) return null; const { ox, oy, oz } = this; this.measure(s); return { x: ox - this.ox, y: oy - this.oy, z: oz - this.oz }; }
  // the same road seen from another point
  from(o, f) { const { ox, oy, oz } = this; this.ox = o.x; this.oy = o.y; this.oz = o.z; try { return f(); } finally { this.ox = ox; this.oy = oy; this.oz = oz; } }
}
