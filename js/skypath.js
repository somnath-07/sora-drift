// The sky road as a curve: the same roads as below, but it lies on air. It banks into its bends, rolls over crests and
// through dips, and its sides curl up into low walls. Beyond them there is nothing for a long way down.
import { sin, abs, sign, clamp, mix, sst, min, max, floor } from './common.js';
import { Path, Endless, RHW, GATE, hard } from './path.js';
export const WALL = 6.55, OUT = 7.15;        // metres from the middle to the top of the wall, and to its outer face
const CURL = RHW + .62, HIGH = 1.12;         // where the side begins to curl up, and how high the wall is
const LIM = .74, ROLL = .040;                // how far the endless road may turn away from the sun and the tower; how steep its waves are

// how high the side stands at u: flat, then a quarter of a bowl
export const curl = a => { const x = clamp((a - CURL) / (WALL - CURL)); return HIGH * Math.pow(x, 2.3); };
const air = Base => class extends Base {
  // metres up per metre to the left. it follows the bend
  bank(s) { return clamp(this.curve(s) * 11.5, -.165, .165); }
  rise(s, u) { const a = abs(u); return -this.bank(s) * u + (a < CURL ? -.010 * a : a < OUT ? curl(min(a, WALL)) : -60); }
  reach() { return 70; }
};
export class SkyPath extends air(Path) { constructor(c) { super(c); this.sky = true; } }
export class SkyEndless extends air(Endless) {
  constructor(c, seed) { super(c, seed); this.sky = true; }
  // long waves run through the road, and die away before a gate
  put(n, r, g) {
    n = Math.round(n); for (let i = 0; i < n; i++) { const s = this.m - this.o, e = abs((s + GATE / 2) % GATE - GATE / 2), k = s < 60 ? 0 : sst(40, 130, e); this.rk[this.m] = r ? 1 / r : 0; this.rg[this.m++] = g + k * (ROLL * sin(s * .0415 + this.ph[0]) + .016 * sin(s * .0173 + this.ph[1])); } if (r) this.head += n / r;
  }
  // wide sweeps, that never lose the tower for long
  bend() {
    const s = this.m - this.o, r = this.r, d = hard(s), W = this.course.wild, G = (floor((s - 60) / GATE) + 1) * GATE, room = G > 0 ? G - 80 - s : 1e9;
    if (room < 55) { this.put(G + 70 - s, 0, .062); this.run = 1 + r() * W.link | 0; return; }
    if (this.run-- <= 0) { this.put(min(room, mix(80, 50, d) + r() * 60), 0, mix(.060, .070, d)); this.run = 1 + r() * W.link | 0; return; }
    const lo = mix(118, W.tight, d), R = lo + (mix(240, W.tight + 60, d) - lo) * r(); let q = abs(this.head) > .34 ? -sign(this.head) : r() < .85 ? -this.last : this.last, L = 70 + r() * 60;
    if ((LIM - q * this.head) * R < 50) q = -q; L = max(30, min(L, (LIM - q * this.head) * R, room)); this.last = q; this.put(L, q * R, mix(.060, .068, d) - .008 * sst(80, 50, R));
  }
}
