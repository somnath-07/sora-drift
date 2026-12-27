// The map in the corner: the road ahead from above, always the way she is riding, with everybody on it who is near.
// Beside it the whole road as one rail from start to finish, so that nobody is ever off the map. Below it, with friends, who is where.
import { clamp, abs, sin, cos, min, max } from './common.js';
import { RHW, START } from './path.js';
const PAPER = '#fffdf6', INK = '#14235a', SUN = '#ffc531', TAU = Math.PI * 2, AHEAD = 88, BEHIND = 30, $ = id => document.getElementById(id);
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
export class Chart {
  constructor(coarse) { this.box = $('map'); this.cv = $('mapc'); this.g = this.cv.getContext('2d'); this.list = $('ranks'); this.rows = []; this.coarse = coarse; this.t = this.lt = 0; this.w = this.h = 0; this.a = {}; this.pts = []; addEventListener('resize', () => { this.w = 0; }); }
  fit() { const r = this.cv; this.w = r.clientWidth; this.h = r.clientHeight; const d = this.d = min(devicePixelRatio || 1, this.coarse ? 2 : 2.5); r.width = Math.round(this.w * d); r.height = Math.round(this.h * d); }
  // P the road, b she herself, all: [{ s, u, c colour, n letter, me }], cars, board: the standings or nothing
  draw(dt, P, b, all, cars, board) {
    this.ranks(dt, b, board); if ((this.t -= dt) > 0) return; this.t = this.coarse ? 1 / 30 : 1 / 60; if (!this.w || !this.h) { this.fit(); if (!this.w) return; }
    const g = this.g, W = this.w, H = this.h, rail = clamp(W * .15, 15, 26), mw = W - rail, k = H / (AHEAD + BEHIND), cx = mw / 2 + 2, cy = H * AHEAD / (AHEAD + BEHIND), R = clamp(H * .052, 5.5, 10), road = clamp(H * .088, 9, 17), wide = road * .36 / RHW, a = this.a;
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, W, H);
    // which way is up: where the road leads just ahead of her, so that the map turns calmly
    P.at(b.s - 6, a); let ax = a.x, az = a.z; P.at(b.s + 20, a); let fx = a.x - ax, fz = a.z - az, l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; if (this.fx !== undefined && abs(b.s - this.s) < 30) { const q = 1 - Math.exp(-7 * max(dt, this.t)); fx = this.fx + (fx - this.fx) * q; fz = this.fz + (fz - this.fz) * q; l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; } this.fx = fx; this.fz = fz; this.s = b.s; P.at(b.s, a); const ox = a.x, oz = a.z;
    const put = (s, u, o) => { P.at(s - 1, a); const x0 = a.x, z0 = a.z; P.at(s + 1, a); let dx = a.x - x0, dz = a.z - z0; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const x = (x0 + a.x) / 2 - ox, z = (z0 + a.z) / 2 - oz; o.x = cx + (-x * fz + z * fx) * k + (-dz * -fz + dx * fx) * u * wide; o.y = cy - (x * fx + z * fz) * k - (-dz * fx + dx * fz) * u * wide; o.r = Math.atan2(-dx * fz + dz * fx, dx * fx + dz * fz); return o; };
    // the road
    g.save(); g.beginPath(); g.rect(0, 0, mw, H); g.clip(); const n = this.coarse ? 34 : 48, s0 = b.s - BEHIND - 14, s1 = b.s + AHEAD * 1.55, L = this.pts; for (let i = 0; i <= n; i++) put(s0 + (s1 - s0) * i / n, 0, L[i] ||= {});
    g.beginPath(); g.moveTo(L[0].x, L[0].y); for (let i = 1; i < n; i++) g.quadraticCurveTo(L[i].x, L[i].y, (L[i].x + L[i + 1].x) / 2, (L[i].y + L[i + 1].y) / 2); g.lineJoin = 'round'; g.lineCap = 'butt';
    g.strokeStyle = '#0a143a66'; g.lineWidth = road + 6; g.stroke(); g.strokeStyle = PAPER; g.lineWidth = road + 2.4; g.stroke(); g.strokeStyle = '#51618f'; g.lineWidth = road - .6; g.stroke();
    g.strokeStyle = SUN; g.lineWidth = max(1, road * .1); const dash = 6 * k * 1.6, per = dash * 2; g.setLineDash([dash, dash]); g.lineDashOffset = ((s0 * k) % per + per) % per; g.globalAlpha = .85; g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
    // the start and the finish lie across it
    const o = this.o ||= {}; for (const s of [START, P.finish]) if (Number.isFinite(s) && s > s0 && s < s1) { put(s, 0, o); g.save(); g.translate(o.x, o.y); g.rotate(o.r); const q = (road + 2) / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { g.fillStyle = i + j & 1 ? INK : PAPER; g.fillRect(-3 * q + i * q, (j - 1) * q, q + .2, q + .2); } g.restore(); }
    // traffic: small, and red where it comes towards her
    for (const c of cars) { if (!c.on || c.off || c.s < s0 || c.s > s1) continue; put(c.s, c.u, o); if (o.y < -4 || o.y > H + 4) continue; g.save(); g.translate(o.x, o.y); g.rotate(o.r); const w = road * .3, h = road * .56; g.fillStyle = c.dir < 0 ? '#ff5a4a' : '#dfe6f7'; g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.fill(); g.stroke(); g.restore(); }
    g.restore();
    // everybody else. whoever is further away waits at the end of the road that leads there, with an arrow
    const far = s => { const up = s > b.s; let i = up ? n : 0; const z = up ? -1 : 1; for (let j = L.findIndex(p => p.y <= cy); j >= 0 && j <= n; j -= z) { i = j; const p = L[j]; if (p.x < R + 3 || p.x > mw - R - 3 || p.y < R + 5 || p.y > H - R - 5) break; } o.x = clamp(L[i].x, R + 4, mw - R - 4); o.y = clamp(L[i].y, R + 6, H - R - 6); return o; };
    const mine = all.find(p => p.me), done = []; if (mine) { put(b.s, clamp(mine.u, -RHW, RHW), o); done.push([o.x, o.y, R * 1.25]); } for (const p of [...all].sort((p, q) => abs(p.s - b.s) - abs(q.s - b.s))) { if (p.me) continue; put(clamp(p.s, s0, s1), p.u, o); const out = p.s < s0 || p.s > s1 || o.x < R + 2 || o.x > mw - R - 2 || o.y < R + 3 || o.y > H - R - 3, up = p.s > b.s; if (out) { far(p.s); g.fillStyle = p.c; g.strokeStyle = INK; g.lineWidth = 1.5; const y = o.y + (up ? -1 : 1) * (R + 1), q = (up ? -1 : 1) * R * .75; g.beginPath(); g.moveTo(o.x - R * .6, y); g.lineTo(o.x, y + q); g.lineTo(o.x + R * .6, y); g.closePath(); g.fill(); g.stroke(); }
      // side by side two marks would hide each other: the later one steps aside, on the side where that rider really is
      for (const [x, y, q] of done) { let dx = o.x - x, dy = o.y - y; const l = Math.hypot(dx, dy), D = q + R + 1; if (l < D) { if (l < D * .3) { dx = (p.u < (mine?.u || 0) ? -1 : 1) * D; dy += (up ? -1 : 1) * D * .35; } const m = D / Math.hypot(dx, dy); o.x = x + dx * m; o.y = y + dy * m; } } o.x = clamp(o.x, R + 2, mw - R - 2); o.y = clamp(o.y, R + 2, H - R - 2); done.push([o.x, o.y, R]); this.disc(o.x, o.y, R, p); }
    if (mine) { put(b.s, clamp(mine.u, -RHW, RHW), o); g.save(); g.translate(o.x, o.y); g.rotate(clamp((b.vu || 0) / max(8, b.v || 0), -.6, .6)); const r = R * 1.35; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .82, r * .8); g.lineTo(0, r * .38); g.lineTo(-r * .82, r * .8); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.strokeStyle = PAPER; g.lineWidth = 2.4; g.stroke(); g.fillStyle = mine.c; g.fill(); g.restore(); }
    // the rail: the whole road, start below, finish above
    const x = W - rail / 2 - 1, y0 = H - R - 5, y1 = R + 13, at = s => y0 + (y1 - y0) * clamp((s - START) / (P.finish - START)); g.lineCap = 'round'; g.strokeStyle = '#fffdf63d'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); g.strokeStyle = PAPER; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, at(b.s)); g.stroke();
    { const q = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.fillStyle = i + j & 1 ? '#0a143a' : PAPER; g.fillRect(x - 6 + i * q, 1 + j * q, q, q); } }
    // small enough to tell apart, pushed aside a little where two would hide each other
    const r = clamp(R * .62, 4, 6), T = [...all].sort((p, q) => (p.me ? 1 : 0) - (q.me ? 1 : 0)); let used = []; for (const p of [...T].reverse()) { const y = at(p.s); let dx = 0; for (const q of used) if (abs(q.y - y) < r * 1.7) dx = q.dx ? q.dx > 0 ? -r * 1.2 : r * 1.2 : -r * 1.2; used.push({ p, y, dx }); }
    for (const q of used.reverse()) { g.beginPath(); g.arc(x + q.dx, q.y, q.p.me ? r + .8 : r, 0, TAU); g.fillStyle = q.p.c; g.fill(); g.lineWidth = 1.8; g.strokeStyle = q.p.me ? PAPER : INK; g.stroke(); }
  }
  disc(x, y, r, p) { const g = this.g; g.beginPath(); g.arc(x, y, r + 1.4, 0, TAU); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = p.c; g.fill(); if (r < 5) return; g.fillStyle = INK; g.font = `800 ${(r * 1.35).toFixed(1)}px "M PLUS Rounded 1c",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n, x, y + r * .08); }
  // with friends: place, colour, name and how far away, a few times a second
  ranks(dt, b, board) {
    if ((this.lt -= dt) > 0) return; this.lt = .2; const n = String(board?.length || 0); if (document.body.dataset.ranks !== n) { document.body.dataset.ranks = n; } if (!board) { if (this.rows.length) { this.rows = []; this.list.replaceChildren(); } return; }
    while (this.rows.length < board.length) { const e = el('li'), r = { e, p: el('b'), n: el('span'), d: el('i') }; e.append(r.p, el('u'), r.n, r.d); this.rows.push(r); this.list.append(e); } while (this.rows.length > board.length) this.rows.pop().e.remove();
    const say = (e, t) => { if (e.textContent !== t) e.textContent = t; }; board.forEach((q, i) => { const r = this.rows[i], d = Math.round(q.s - b.s); r.e.className = q.me ? 'me' : q.off ? 'off' : ''; r.e.style.setProperty('--c', q.c); say(r.p, String(i + 1)); say(r.n, q.me ? 'You' : q.name); say(r.d, q.me ? '' : q.t ? 'finished' : q.off ? 'away' : (d < 0 ? '−' : '+') + abs(d) + ' m'); });
  }
}
