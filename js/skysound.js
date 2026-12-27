// The sounds of the powers, made from the same few tools as all the others.
import { kit } from './audio.js';
import { clamp } from './common.js';
let hum = null;
export function chime(n, x = 0) {
  const K = kit(); if (!K) return; const { A, out, hit, puff, env, shot } = K, t = A.currentTime;
  const rise = (type, a, b, p, d, at = t, cut = 3000) => { const o = A.createOscillator(), g = A.createGain(), f = A.createBiquadFilter(); o.type = type; f.type = 'lowpass'; f.frequency.setValueAtTime(cut * .3, at); f.frequency.exponentialRampToValueAtTime(cut, at + d * .7); o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + d); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(p, at + d * .55); g.gain.exponentialRampToValueAtTime(.0001, at + d * 1.4); o.connect(f); f.connect(g); g.connect(out); o.start(at); o.stop(at + d * 1.5); };
  void env;
  const real = { surge: [['gust', .7, { rate: 1.3 }]], leap: [['gust', .9], ['cloth', .5]], touch: [['land', .9, { rate: .8 }], ['stone', .6, { nth: 2, rate: .8 }]], wall: [['metal', .5, { rate: 1.2 }]], smash: [['stone', .9, { nth: 2 }], ['metal', .6]], ring: [['whoosh', .5]] }[n]; for (const s of real || []) shot(...s);
  if (n === 'cell') { const s = [0, 2, 4, 7, 9, 12, 14, 16][x % 8], f = 880 * 2 ** (s / 12); hit('triangle', f, f, .11, .22); hit('sine', f * 2, f * 2, .05, .30, out, t + .03); }
  else if (n === 'ring') { [0, 7, 12, 19].forEach((s, i) => hit('triangle', 587 * 2 ** (s / 12), 587 * 2 ** (s / 12), .13, .5, out, t + i * .05)); puff(3200, .8, .12, .5); }
  else if (n === 'ready') [0, 5, 9, 12].forEach((s, i) => { const f = 523 * 2 ** (s / 12); hit('square', f, f, .035, .30, out, t + i * .07); hit('sine', f * 2, f * 2, .10, .5, out, t + i * .07); });
  else if (n === 'surge') { rise('sawtooth', 90, 540, .20, .34); hit('sine', 210, 46, .8, .42); puff(1100, .5, .55, .55); puff(5200, .6, .22, .8, out, t + .05); [0, 7, 12].forEach((s, i) => hit('triangle', 392 * 2 ** (s / 12), 392 * 2 ** (s / 12), .12, .7, out, t + .12 + i * .06)); }
  else if (n === 'spent') { rise('sawtooth', 420, 90, .09, .40, t, 1200); puff(900, .7, .12, .3); }
  else if (n === 'leap') { rise('sine', 120, 720, .34, .55); rise('sawtooth', 60, 300, .12, .5); puff(700, .5, .8, .7); puff(2600, .5, .30, 1.3, out, t + .12); }
  else if (n === 'touch') { hit('sine', 120, 28, 1, .6); hit('triangle', 330, 60, .4, .2); puff(420, .5, .9, .5); puff(3600, .5, .28, .9, out, t + .04); }
  else if (n === 'wall') { hit('square', 1400, 500, .08, .13); puff(4200, 2, .35, .22); hit('sine', 300, 120, .4, .14); }
  else if (n === 'smash') { hit('sine', 150, 40, .8, .24); puff(1500, .7, .8, .20); puff(5200, .8, .35, .40, out, t + .02); for (let i = 0; i < 4; i++) hit('triangle', 700 + 300 * i, 300, .10, .12, out, t + .03 + i * .04); }
}
// a low electric hum under the board. k: how brightly it glows, v: how fast she goes
export function glow(k, v) {
  const K = kit(); if (!K) return; const { A, out } = K, t = A.currentTime;
  if (!hum) { if (k < .01) return; const g = A.createGain(), f = A.createBiquadFilter(), o = [[1, 'sawtooth'], [1.006, 'sawtooth'], [2.01, 'triangle'], [3, 'sine']].map(([m, type]) => { const q = A.createOscillator(); q.type = type; q.m = m; q.connect(f); q.start(); return q; }); f.type = 'lowpass'; f.Q.value = 4; f.frequency.value = 300; g.gain.value = 0; f.connect(g); g.connect(out); hum = { g, f, o }; }
  const b = 62 * (1 + .5 * clamp(v / 32)) * (1 + .5 * clamp(k - 1)); for (const q of hum.o) q.frequency.setTargetAtTime(b * q.m, t, .08); hum.g.gain.setTargetAtTime(k < .01 ? 0 : .018 + .040 * clamp(k - .8), t, .10); hum.f.frequency.setTargetAtTime(220 + 900 * clamp(k - .7), t, .08);
}
