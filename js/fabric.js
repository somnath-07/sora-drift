// Cloth. Every garment is a net of a few hundred points that hang on the body, on each other and on nothing else: gravity pulls them, the wind presses,
// sucks and drags on each of them as it would on real cloth, and the body underneath gets in their way. The picture on screen follows the net.
//  - each point is tied to the spot of the body it lies on, tightly at a seam or a waistband, hardly at all at an open hem
//  - threads do not stretch, but they buckle: that is where folds come from
//  - the wind: pressure in front, suction at the sides, a calm lee behind. Cloth that hangs free on both sides is dragged along like a flag
import { THREE, clamp, mix, sst, sin, cos, abs, max, min, exp } from './common.js';
import { sine } from './hair.js';

const F = (a, k) => Float32Array.from(a, x => x * k), sqrt = Math.sqrt, tanh = Math.tanh;
export class Fabric {
  // sim: what the garment's file says about its net. o.grip: how much tighter than usual it is held (worn under something else)
  constructor(sim, o = {}) {
    const n = this.n = sim.d.length, grip = o.grip || 1, r = this.r = F(sim.p, 1e-4), d = this.d = F(sim.d, 1e-4 / grip), w = this.w = new Float32Array(n * 4); this.b = Uint8Array.from(sim.b); this.k = F(sim.k, 1e-4); this.t = Uint16Array.from(sim.t); this.loose = sim.loose || 0; this.open = !!sim.free; this.skirt = !!o.skirt; this.over_ = !!o.over; this.snug = o.snug || 1; this.fly = o.fly || 0;
    for (let i = 0; i < n * 4; i += 4) { const s = sim.w[i] + sim.w[i + 1] + sim.w[i + 2] + sim.w[i + 3] || 1; for (let c = 0; c < 4; c++) w[i + c] = sim.w[i + c] / s; }
    // how it faces, before anybody moves. a cord faces away from the body
    const N0 = this.N0 = new Float32Array(n * 3); this.normals(r, N0); for (let i = 0; i < n; i++) { const j = i * 3; if (abs(N0[j]) + abs(N0[j + 1]) + abs(N0[j + 2]) < .5) { const l = Math.hypot(r[j], r[j + 2]) || 1; N0[j] = r[j] / l; N0[j + 1] = 0; N0[j + 2] = r[j + 2] / l; } }
    // worn under something else it lies closer to the skin
    if (o.press) for (let i = 0; i < n; i++) { const e = max(0, this.k[i] - .006) * o.press; this.k[i] -= e; for (let c = 0; c < 3; c++) r[i * 3 + c] -= N0[i * 3 + c] * e; this.k0 = true; }
    const L = sim.l, m = this.m = L.length / 3; this.la = new Uint16Array(m); this.lb = new Uint16Array(m); this.l0 = new Float32Array(m); this.lk = new Uint8Array(m); this.wa = new Float32Array(m); this.wb = new Float32Array(m); const heft = i => d[i] < .0025 ? 0 : d[i] / (d[i] + .022);
    for (let i = 0; i < m; i++) { const a = L[i * 3], b = L[i * 3 + 1], p = heft(a), q = heft(b), s = p + q || 1; this.la[i] = a; this.lb[i] = b; this.lk[i] = L[i * 3 + 2]; this.wa[i] = p / s; this.wb[i] = q / s; this.l0[i] = Math.hypot(r[a * 3] - r[b * 3], r[a * 3 + 1] - r[b * 3 + 1], r[a * 3 + 2] - r[b * 3 + 2]); }
    this.pa = Int32Array.from(this.la, a => a * 3); this.pb = Int32Array.from(this.lb, b => b * 3); const rest = f => Float64Array.from(this.l0, (l, i) => (l * f[this.lk[i]]) ** 2); this.most = rest([1.015, 1.05, 1e6]); this.least = rest([.90, .82, .93]);
    this.tie = new Float32Array(n); this.flag = new Float32Array(n); this.in_ = new Float32Array(n); for (let i = 0; i < n; i++) { const cord = i >= n - this.loose; this.tie[i] = d[i] < .0025 ? 1e9 : cord ? .6 / Math.pow(d[i], 1.35) : (this.skirt ? 5.5 : 8.5) / Math.pow(d[i], 1.35); this.flag[i] = cord ? 1 : this.open ? sst(.05, .17, d[i]) : 0; this.in_[i] = max(0, this.k[i] - (o.gap ?? .007)); }
    // a short wide jacket: the air she rides into gets in under the hem, fills it, and lifts the back of it. how much of that each spot feels
    if (this.fly) { this.bag = new Float32Array(n); this.arch = new Float32Array(n); for (let i = 0; i < n; i++) if (d[i] > .004) { const e = sst(.03, .15, d[i]), z = N0[i * 3 + 2]; this.bag[i] = e; this.arch[i] = e * sst(-.1, .7, z); } }
    this.x = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.T = new Float32Array(n * 3); this.T0 = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.G = new Float32Array(n * 3); this.X0 = new Float32Array(n * 3); this.M = new Float32Array(n * 3).fill(0); this.sq = new Float32Array(n); this.fresh = true;
    this.pix = new Float32Array(n * 8); const t = this.tex = new THREE.DataTexture(this.pix, n, 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  }
  normals(P, O) {
    const t = this.t; O.fill(0); for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; O[a] += x; O[a + 1] += y; O[a + 2] += z; O[b] += x; O[b + 1] += y; O[b + 2] += z; O[c] += x; O[c + 1] += y; O[c + 2] += z; }
    for (let i = 0; i < O.length; i += 3) { const l = sqrt(O[i] * O[i] + O[i + 1] * O[i + 1] + O[i + 2] * O[i + 2]); if (l > 1e-12) { O[i] /= l; O[i + 1] /= l; O[i + 2] /= l; } }
  }
  // where every point would be if the cloth were painted on
  pose(B, o) {
    const { n, r, b, w, T, N, N0, G } = this; for (let i = 0; i < n; i++) { const j = i * 3, k = i * 4, X = r[j], Y = r[j + 1], Z = r[j + 2], nx = N0[j], ny = N0[j + 1], nz = N0[j + 2]; let x = 0, y = 0, z = 0, a = 0, p = 0, q = 0, gx = 0, gy = 0, gz = 0; for (let c = 0; c < 4; c++) { const f = w[k + c]; if (f < .004) continue; const e = B[b[k + c]].elements; x += f * (e[0] * X + e[4] * Y + e[8] * Z + e[12]); y += f * (e[1] * X + e[5] * Y + e[9] * Z + e[13]); z += f * (e[2] * X + e[6] * Y + e[10] * Z + e[14]); a += f * (e[0] * nx + e[4] * ny + e[8] * nz); p += f * (e[1] * nx + e[5] * ny + e[9] * nz); q += f * (e[2] * nx + e[6] * ny + e[10] * nz); gx += f * e[4]; gy += f * e[5]; gz += f * e[6]; }
      T[j] = x - o.x; T[j + 1] = y - o.y; T[j + 2] = z - o.z; const l = sqrt(a * a + p * p + q * q) || 1; N[j] = a / l; N[j + 1] = p / l; N[j + 2] = q / l; G[j] = gx * 9.8; G[j + 1] = gy * 9.8 - 9.8; G[j + 2] = gz * 9.8; }   // it was cut to hang well on somebody who stands: only what differs from that pulls on it
  }
  // e: po where the hips are, air (unit) and blow (m/s) the wind she feels, acc how her hips are thrown about, ph the clock of the gusts, side, caps what is in the way, floor
  step(dt, e, B) {
    const { n, m, r, d, T, T0, N, G, x, v, X0, tie, flag, la, lb, l0, lk, wa, wb, sq, in_, over_, pa, pb, most, least } = this; T0.set(T); this.pose(B, e.po); if (this.fresh) { x.set(T); T0.set(T); v.fill(0); this.fresh = false; this.normals(x, this.M); }
    const steps = clamp(Math.ceil(dt * e.rate), 1, 12), h = dt / steps, { air, side, acc } = e, U = e.blow, q = 46 * this.snug * (1 - exp(-U * U / 190)), Qf = (this.skirt ? 21 : 30) * (1 - exp(-U * U / 150)), M = this.M, loose0 = n - this.loose, ax = -acc.x * .85, ay = -acc.y * .85, az = -acc.z * .85, inv = 1 / max(dt, 1e-4), calmR = 1.1 + U * .16, ih = 1 / h, { x: wx, y: wy, z: wz } = air, sx = side.x, sz = side.z, aim = this.aim ||= new Float64Array(n * 3), calm = this.calm ||= new Float64Array(n), pull = this.pull_ ||= new Float64Array(n), root = this.root ||= Float64Array.from(tie, sqrt), n3 = n * 3, skirt = this.skirt, fly = this.fly, bag = this.bag, arch = this.arch, fill = fly * 24 * (1 - exp(-U * U / 120)) * (1 + .55 * (e.kick || 0)), slack = skirt ? .01 : over_ ? .002 : .05;
    for (let i = 0; i < n; i++) { const K = tie[i], a = K * h * h; pull[i] = a / (1 + a); calm[i] = exp(-(calmR * (.55 + .45 * flag[i]) + .42 * root[i]) * h); }
    for (let s = 1; s <= steps; s++) {
      const f = s / steps, ph = e.ph - (1 - f) * dt * e.beat; X0.set(x); for (let j = 0; j < n3; j++) aim[j] = T0[j] + (T[j] - T0[j]) * f;
      for (let i = 0; i < n; i++) {
        const j = i * 3, tx = aim[j], ty = aim[j + 1], tz = aim[j + 2]; if (tie[i] > 1e8) { x[j] = tx; x[j + 1] = ty; x[j + 2] = tz; v[j] = v[j + 1] = v[j + 2] = 0; continue; }
        let nx = M[j], ny = M[j + 1], nz = M[j + 2]; if (i >= loose0) { nx = N[j]; ny = N[j + 1]; nz = N[j + 2]; } const c = -(nx * wx + ny * wy + nz * wz), X = x[j], Y = x[j + 1], Z = x[j + 2], down = X * wx + Y * wy + Z * wz, over = X * sx + Z * sz, fl = flag[i];
        // eddies ride along the cloth with the wind
        const w1 = sine(ph - down * 8 + over * 3 + Y * 4), w2 = sine(ph * 1.9 - down * 13 - over * 5 + Y * 7 + 1.7), gust = .76 * w1 + .24 * w2;
        // cloth over a body: what presses from outside against what stands inside. cp runs from +1 where the wind hits to -1 at the flanks and -.4 behind
        const cp = c > 0 ? 2 * c * c - 1 : -1 + .58 * c * c, p = q * ((-.18 - cp) * (1 + .38 * gust) + .16 * gust) * (1 - fl), g = c * (Qf * 1.25 * (1 + .30 * gust)) * fl + Qf * .34 * gust * fl * (1 - abs(c));
        const bg = fly ? bag[i] * fill * (1 + .42 * w1 + .20 * w2) : 0, up = fly ? arch[i] * fill * (.17 + .20 * w2) + bag[i] * fill * .10 : 0;
        const dr = (q * .055 + Qf * .34 * fl) * (1 + .25 * w1), damp = calm[i], bx = (T[j] - T0[j]) * inv, by = (T[j + 1] - T0[j + 1]) * inv, bz = (T[j + 2] - T0[j + 2]) * inv;
        let vx = v[j] + (nx * (p - g) + wx * dr + G[j] + ax + nx * bg) * h, vy = v[j + 1] + (ny * (p - g) + wy * dr + G[j + 1] + ay + ny * bg + up) * h, vz = v[j + 2] + (nz * (p - g) + wz * dr + G[j + 2] + az + nz * bg) * h; vx = bx + (vx - bx) * damp; vy = by + (vy - by) * damp; vz = bz + (vz - bz) * damp;
        const u = pull[i]; let px = X + vx * h, py = Y + vy * h, pz = Z + vz * h; x[j] = px + (tx - px) * u; x[j + 1] = py + (ty - py) * u; x[j + 2] = pz + (tz - pz) * u;
      }
      if (s === steps) sq.fill(0);
      // the threads, from the seams outwards
      const last = s === steps; for (let i = 0; i < m; i++) { const a = pa[i], b = pb[i], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l2 = dx * dx + dy * dy + dz * dz, K = lk[i]; if (l2 <= most[i] && l2 >= least[i] && !(last && K === 0)) continue; const l = sqrt(l2) || 1e-6, L = l0[i]; let g; if (K === 0) { if (last) { const z = 1 - l / L; sq[la[i]] += z; sq[lb[i]] += z; } g = l > L * 1.015 ? (l - L * 1.015) / l * .95 : l < L * .90 ? (l - L * .90) / l * .22 : 0; } else if (K === 1) g = l > L * 1.05 ? (l - L * 1.05) / l * .5 : l < L * .82 ? (l - L * .82) / l * .15 : 0; else g = l < L * .93 ? (l - L * .93) / l * .10 : 0; if (!g) continue; const p = g * wa[i], q_ = g * wb[i]; x[a] += dx * p; x[a + 1] += dy * p; x[a + 2] += dz * p; x[b] -= dx * q_; x[b + 1] -= dy * q_; x[b + 2] -= dz * q_; }
      for (let i = 0; i < n; i++) { if (tie[i] > 1e8) continue; const j = i * 3, tx = aim[j], ty = aim[j + 1], tz = aim[j + 2]; let dx = x[j] - tx, dy = x[j + 1] - ty, dz = x[j + 2] - tz; const D = d[i], l2 = dx * dx + dy * dy + dz * dz;
        // it cannot leave its place farther than its length allows
        if (l2 > D * D * .36) { const l = sqrt(l2), g = (D * .6 + D * .4 * tanh((l - D * .6) / (D * .4))) / l; dx *= g; dy *= g; dz *= g; } if (skirt && dy > D * .20) dy = D * .20 + (dy - D * .20) * .35;
        // nor go into the body it lies on
        if (flag[i] < .999) { const nx = N[j], ny = N[j + 1], nz = N[j + 2], t = dx * nx + dy * ny + dz * nz, lo = -in_[i] - slack * flag[i]; if (t < lo) { const g = lo - t; dx += nx * g; dy += ny * g; dz += nz * g; } } x[j] = tx + dx; x[j + 1] = ty + dy; x[j + 2] = tz + dz; }
      if (this.skirt) { if (s === 1) this.ways(e.hull); this.drape(e.hull, false); this.pull(); this.drape(e.hull, true); }
      // legs and trunk in the way of what flies free
      if (this.open || this.loose) for (const C of e.caps) { const { a, ux, uy, uz, uu, R, R2 } = C; for (let i = this.open ? 0 : loose0; i < n; i++) { if (d[i] < .03) continue; const j = i * 3, qx = x[j] - a.x, qy = x[j + 1] - a.y, qz = x[j + 2] - a.z, t = clamp((qx * ux + qy * uy + qz * uz) / uu, 0, 1), dx = qx - ux * t, dy = qy - uy * t, dz = qz - uz * t, l2 = dx * dx + dy * dy + dz * dz, rr = R + (R2 - R) * t; if (l2 < rr * rr) { const l = sqrt(l2) || 1e-5, g = (rr - l) / l * .8; x[j] += dx * g; x[j + 1] += dy * g; x[j + 2] += dz * g; } } }
      if (e.floor) { const g = e.floor, D = g.x * e.po.x + g.y * e.po.y + g.z * e.po.z + g.w - .006; for (let j = 0; j < n * 3; j += 3) { const y = x[j] * g.x + x[j + 1] * g.y + x[j + 2] * g.z + D; if (y < 0) { x[j] -= g.x * y; x[j + 1] -= g.y * y; x[j + 2] -= g.z * y; } } }
      for (let j = 0; j < n3; j++) { const u = (x[j] - X0[j]) * ih; v[j] = u > 12 ? 12 : u < -12 ? -12 : u; }
    }
    this.normals(x, M); this.show(dt);
  }
  // the way out of each leg: the way the cloth faces, and for the front of it the front of the thigh, however high that is raised
  ways(hull) {
    const { n, m, d, N, N0, la, lb, lk } = this; if (!this.W) { const P = [], Q = [], O = []; for (let i = 0; i < n; i++) if (d[i] >= .025) P.push(i); for (let i = 0; i < m; i++) { if (lk[i] < 2) O.push(i); if (!lk[i] && d[la[i]] >= .025 && d[lb[i]] >= .025) Q.push(i); } this.pts = Uint16Array.from(P); this.thr = Uint16Array.from(Q); this.all = Uint16Array.from(O); this.W = hull.map(() => new Float32Array(n * 3)); this.Z = hull.map(() => new Float64Array((P.length + Q.length) * 8)); }
    for (let k = 0; k < hull.length; k++) { const f = hull[k].f, D = this.W[k]; if (!f) { D.set(N); continue; } for (let j = 0; j < n * 3; j += 3) { const w = N0[j + 2] < 0 ? -2 * N0[j + 2] : 0, a = N[j] + f.x * w, b = N[j + 1] + f.y * w, c = N[j + 2] + f.z * w, l = 1 / (sqrt(a * a + b * b + c * c) || 1); D[j] = a * l; D[j + 1] = b * l; D[j + 2] = c * l; } }
    const { pts, thr } = this, np = pts.length, ne = np + thr.length; for (let h = 0; h < hull.length; h++) { const { ux, uy, uz, uu } = hull[h], iu = 1 / uu, D = this.W[h], Z = this.Z[h]; for (let e = 0, o = 0; e < ne; e++, o += 8) { let nx, ny, nz; if (e < np) { const p = pts[e] * 3; nx = D[p]; ny = D[p + 1]; nz = D[p + 2]; } else { const i = thr[e - np], p = la[i] * 3, q = lb[i] * 3; nx = (D[p] + D[q]) * .5; ny = (D[p + 1] + D[q + 1]) * .5; nz = (D[p + 2] + D[q + 2]) * .5; } const tn = (nx * ux + ny * uy + nz * uz) * iu, mx = nx - ux * tn, my = ny - uy * tn, mz = nz - uz * tn; Z[o] = nx; Z[o + 1] = ny; Z[o + 2] = nz; Z[o + 3] = tn; Z[o + 4] = mx; Z[o + 5] = my; Z[o + 6] = mz; Z[o + 7] = mx * mx + my * my + mz * mz; } }
  }
  // the threads once more: what was lifted off a leg takes its neighbours along instead of stretching
  pull() { const { all, x, pa, pb, l0, lk, wa, wb } = this; for (let k = 0; k < all.length; k++) { const i = all[k], a = pa[i], b = pb[i], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], L = l0[i] * (lk[i] ? 1.08 : 1.02), l2 = dx * dx + dy * dy + dz * dz; if (l2 <= L * L) continue; const l = sqrt(l2), g = (l - L) / l * (lk[i] ? .5 : .9), p = g * wa[i], q = g * wb[i]; x[a] += dx * p; x[a + 1] += dy * p; x[a + 2] += dz * p; x[b] -= dx * q; x[b + 1] -= dy * q; x[b + 2] -= dz * q; } }
  // a skirt lies over the thighs and spans the gap between them. where a leg has come through a spot or a thread of it, or is about to, the cloth is lifted over it the way it faces, never pushed down behind it
  drape(hull, last) {
    const { d, N, x, pa, pb, pts, thr } = this, np = pts.length, nt = thr.length;
    for (let h = 0; h < hull.length; h++) {
      const { a: O, ux, uy, uz, uu, R, R2 } = hull[h], ox = O.x, oy = O.y, oz = O.z, iu = 1 / uu, Z = this.Z[h], big = ((R > R2 ? R : R2) + .012) ** 2, ne = last ? np + nt : np;
      for (let e = 0, o = 0; e < ne; e++, o += 8) {
        const A = Z[o + 7]; if (A < .10) continue; const thread = e >= np, i = thread ? thr[e - np] : pts[e], p = thread ? pa[i] : i * 3, q = thread ? pb[i] : p; let px = x[p], py = x[p + 1], pz = x[p + 2]; if (thread) { px = (px + x[q]) * .5; py = (py + x[q + 1]) * .5; pz = (pz + x[q + 2]) * .5; }
        px -= ox; py -= oy; pz -= oz; const t0 = (px * ux + py * uy + pz * uz) * iu, wx = px - ux * t0, wy = py - uy * t0, wz = pz - uz * t0, b = wx * Z[o + 4] + wy * Z[o + 5] + wz * Z[o + 6], bb = b * b, ww = wx * wx + wy * wy + wz * wz; if (bb <= A * (ww - big)) continue; const nx = Z[o], ny = Z[o + 1], nz = Z[o + 2], tn = Z[o + 3];
        const t1 = t0 - b / A * tn, rr = R + (R2 - R) * (t1 < 0 ? 0 : t1 > 1 ? 1 : t1) + (thread ? .006 : .010), qq = bb - A * (ww - rr * rr); if (qq <= 0) continue; const z = sqrt(qq), g2 = (z - b) / A, t2 = t0 + g2 * tn; if (g2 <= 0 || -b - z > .10 * A || g2 > .30 || t2 < -.40 || t2 > 1.04) continue;
        const g = g2 * (thread ? .6 : .8); x[p] += nx * g; x[p + 1] += ny * g; x[p + 2] += nz * g; if (thread) { x[q] += nx * g; x[q + 1] += ny * g; x[q + 2] += nz * g; }
      }
    }
    // and whatever is still inside is put on the outside, the shortest way that does not turn it over
    for (let h = 0; h < hull.length; h++) { const { a, ux, uy, uz, uu, R, R2 } = hull[h], ax = a.x, ay = a.y, az = a.z, iu = 1 / uu, big = ((R > R2 ? R : R2) + .008) ** 2; for (let i = 0; i < this.n; i++) { if (d[i] < .012) continue; const j = i * 3, qx = x[j] - ax, qy = x[j + 1] - ay, qz = x[j + 2] - az; let t = (qx * ux + qy * uy + qz * uz) * iu; t = t < 0 ? 0 : t > 1 ? 1 : t; let dx = qx - ux * t, dy = qy - uy * t, dz = qz - uz * t; const l2 = dx * dx + dy * dy + dz * dz; if (l2 >= big) continue; const rr = R + (R2 - R) * t + .008; if (l2 >= rr * rr) continue; const c = dx * N[j] + dy * N[j + 1] + dz * N[j + 2]; if (c < 0) { dx -= N[j] * c * 1.2; dy -= N[j + 1] * c * 1.2; dz -= N[j + 2] * c * 1.2; } const k = rr / (sqrt(dx * dx + dy * dy + dz * dz) || 1e-5); x[j] = ax + ux * t + dx * k; x[j + 1] = ay + uy * t + dy * k; x[j + 2] = az + uz * t + dz * k; } }
  }
  // what the picture follows is the net with its creases ironed: every point is drawn half way to the middle of its neighbours, and nothing jumps from one picture to the next
  show(dt = 1) { const { n, x, T, M, N, N0, pix, sq, loose, la, lb, lk, m } = this, a = n * 4, D = this.D ||= new Float32Array(n * 6), S = this.S ||= new Float32Array(n * 6), c0 = this.c0 ||= new Float32Array(n), ease = this.shown ? 1 - exp(-38 * dt) : 1; this.shown = !this.fresh;
    for (let i = 0; i < n; i++) { const j = i * 3, k = i * 6; D[k] = x[j] - T[j]; D[k + 1] = x[j + 1] - T[j + 1]; D[k + 2] = x[j + 2] - T[j + 2]; D[k + 3] = M[j] - N[j]; D[k + 4] = M[j + 1] - N[j + 1]; D[k + 5] = M[j + 2] - N[j + 2]; } S.fill(0); c0.fill(0);
    for (let i = 0; i < m; i++) { if (lk[i]) continue; const p = la[i], q = lb[i], u = p * 6, v = q * 6; c0[p]++; c0[q]++; S[u] += D[v]; S[u + 1] += D[v + 1]; S[u + 2] += D[v + 2]; S[u + 3] += D[v + 3]; S[u + 4] += D[v + 4]; S[u + 5] += D[v + 5]; S[v] += D[u]; S[v + 1] += D[u + 1]; S[v + 2] += D[u + 2]; S[v + 3] += D[u + 3]; S[v + 4] += D[u + 4]; S[v + 5] += D[u + 5]; }
    for (let i = 0; i < n; i++) { const w = c0[i] && i < n - loose && this.tie[i] < 1e8 ? .5 : 0; if (w) for (let c = 0, k = i * 6; c < 6; c++) D[k + c] += (S[k + c] / c0[i] - D[k + c]) * w; }
 for (let i = 0; i < n; i++) { const j = i * 3, k = i * 4, c = i >= n - loose; const e6 = i * 6; for (let c_ = 0; c_ < 3; c_++) { pix[k + c_] += (D[e6 + c_] - pix[k + c_]) * ease; if (!c) D[e6 + 3 + c_] = pix[a + k + c_] + (D[e6 + 3 + c_] - pix[a + k + c_]) * ease; } pix[k + 3] += (clamp(sq[i] * .9, 0, 1) - pix[k + 3]) * .35; pix[a + k] = c ? 0 : D[e6 + 3]; pix[a + k + 1] = c ? 0 : D[e6 + 4]; pix[a + k + 2] = c ? 0 : D[e6 + 5]; } this.tex.needsUpdate = true; }
  free() { this.tex.dispose(); }
}
// a limb in the way: from a to b, thick at one end, thinner at the other. all seen from the hips
export const cap = (a, b, R, R2 = R, leg = false) => { const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z; return { a, ux, uy, uz, uu: ux * ux + uy * uy + uz * uz, R, R2, leg }; };
