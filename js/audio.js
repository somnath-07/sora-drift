// All sound is made here: wheels, wind, the slide, the knocks, and a small band that plays along.
import { clamp, sst } from './common.js';
let A = null, out, N = {}, music, on = true;
const noise = (a, s = 2) => { const b = a.createBuffer(1, a.sampleRate * s, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
export function wake() {
  if (A) { A.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { A = new C(); } catch (e) { return; }
  out = A.createGain(); out.gain.value = on ? .8 : 0; const comp = A.createDynamicsCompressor(); out.connect(comp); comp.connect(A.destination); N.buf = noise(A);
  const loop = (type, f, q) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = N.buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(0, Math.random() * 2); return { b, g }; };
  N.wind = loop('bandpass', 500, .6); N.roll = loop('lowpass', 210, .8); N.grit = loop('bandpass', 1500, 1.1); N.wet = loop('highpass', 4200, .4); N.slide = loop('bandpass', 2300, 3.2); N.edge = loop('bandpass', 320, 4);
  music = A.createGain(); music.gain.value = .30; const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; music.connect(lp); lp.connect(out); const dl = A.createDelay(1), fb = A.createGain(), wet = A.createGain(); dl.delayTime.value = .417; fb.gain.value = .34; wet.gain.value = .32; music.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out); band();
}
export const mute = v => { on = !v; if (out) out.gain.setTargetAtTime(on ? .8 : 0, A.currentTime, .05); };
export const quiet = q => { if (A) q ? A.suspend() : A.resume(); };
const set = (n, g, f) => { const t = A.currentTime; N[n].g.gain.setTargetAtTime(g, t, .06); if (f) N[n].b.frequency.setTargetAtTime(f, t, .08); };
export function ride(b, wet, dead) {
  if (!A) return; const v = b.v, k = clamp(v / 30), g = dead ? 0 : b.air ? 0 : 1; set('wind', dead ? .02 : .02 + .30 * k * k * (b.air ? 1.25 : 1), 380 + 1000 * k); set('roll', g * (.18 + .42 * k), 130 + 230 * k); set('grit', g * (.012 + .055 * k), 900 + 1500 * k); set('wet', g * wet * (.01 + .075 * k)); set('slide', g * b.slide * .26 * sst(6, 16, v), 1500 + 900 * k + 200 * Math.sin(b.time * 23)); set('edge', dead ? 0 : (b.edgeNoise || 0) * .8);
}
const env = (g, t, a, p, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
const hit = (type, f0, f1, p, d, to = out, t = A.currentTime) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, .004, p, d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .05); };
const puff = (f, q, p, d, to = out, t = A.currentTime, type = 'bandpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = N.buf; b.type = type; b.frequency.value = f; b.Q.value = q; env(g, t, .003, p, d); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + d + .05); };
export function play(n, x = 0) {
  if (!A) return; const t = A.currentTime;
  if (n === 'pop') { puff(1700, 1.2, .55, .07); hit('triangle', 320, 90, .4, .09); puff(700, .7, .12, .5, out, t + .06); }
  else if (n === 'land') { hit('sine', 150, 52, .8, .16); puff(950, .9, .5, .10); puff(5200, .5, .18, .32); }
  else if (n === 'points') [0, 4, 7, 12].slice(0, 2 + x).forEach((s, i) => hit('triangle', 659 * 2 ** (s / 12), 659 * 2 ** (s / 12), .13, .26, out, t + i * .055));
  else if (n === 'crash') { hit('sine', 120, 34, 1, .34); puff(500, .6, .9, .28); puff(2400, 1.4, .4, .18, out, t + .09); }
  else if (n === 'knock') { hit('sine', 130, 48, .5 * x + .1, .14); puff(700, .7, .5 * x, .12); }
  else if (n === 'cones') { for (let i = 0; i < 4; i++) hit('triangle', 420 + 140 * i, 190, .28, .10, out, t + i * .045); }
  else if (n === 'bump') { hit('sine', 170, 70, .5, .12); puff(1200, 1, .25, .08); }
  else if (n === 'finish') [0, 4, 7, 11, 14, 19].forEach((s, i) => hit('triangle', 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), .18, .9, out, t + i * .09));
  else if (n === 'horn') { for (const f of [392, 494]) hit('square', f, f * .97, .05, .42); }
  else if (n === 'tick') hit('triangle', 880, 880, .10, .08);
}
// IV V iii vi: the turn of chords half of all opening songs are built on
const CH = [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [48, 55, 59, 64], [48, 55, 60, 64]], BASS = [41, 43, 40, 45, 41, 43, 36, 48], TUNE = [[76, 0, 79, 0, 81, 79, 0, 76], [74, 0, 0, 79, 0, 74, 72, 0], [71, 0, 74, 0, 79, 0, 76, 74], [72, 0, 0, 76, 0, 72, 69, 0], [76, 0, 79, 0, 84, 83, 0, 79], [81, 0, 79, 0, 74, 0, 79, 0], [76, 0, 0, 72, 0, 0, 67, 0], [0, 0, 0, 0, 79, 81, 83, 0]];
function band() {
  const f = m => 440 * 2 ** ((m - 69) / 12), step = 60 / 104 / 2; let i = 0, next = A.currentTime + .15;
  const tone = (m, t, d, p, type, cut = 2400) => { const o = A.createOscillator(), o2 = A.createOscillator(), g = A.createGain(), b = A.createBiquadFilter(); o.type = o2.type = type; o.frequency.value = f(m); o2.frequency.value = f(m); o2.detune.value = 9; b.type = 'lowpass'; b.frequency.setValueAtTime(cut, t); b.frequency.exponentialRampToValueAtTime(cut * .35, t + d); env(g, t, .012, p, d); o.connect(b); o2.connect(b); b.connect(g); g.connect(music); o.start(t); o2.start(t); o.stop(t + d + .1); o2.stop(t + d + .1); };
  setInterval(() => { if (A.state !== 'running') { next = Math.max(next, A.currentTime + .1); return; } while (next < A.currentTime + .25) { const bar = (i >> 3) % 8, e = i % 8, loud = (i >> 6) % 4 > 0, t = next + (e % 2 ? step * .12 : 0); if (e === 0 || e === 3 || e === 6 && bar % 2) for (const m of CH[bar]) tone(m, t, .55, .085, 'triangle', 2600); if (e === 0 || e === 3 || e === 5) tone(BASS[bar], t, .42, .30, 'triangle', 700); const m = TUNE[bar][e]; if (m && loud) tone(m, t, .5, .11, 'sine', 5000); if (!loud && e % 2 === 0) tone(CH[bar][(i >> 1) % 4] + 12, t, .4, .07, 'sine', 4000);
    if (e === 0 || e === 5) hit('sine', 135, 44, .75, .17, music, t); if (e === 2 || e === 6) puff(1900, .7, .32, .13, music, t); puff(8200, .8, e % 2 ? .10 : .055, .035, music, t, 'highpass'); i++; next += step; } }, 60);
}
// the tools above, for whoever makes sounds of their own (skysound.js)
export const kit = () => A && { A, out, hit, puff, env, N };
