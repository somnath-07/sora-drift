// The sums behind the hair, written out number by number. They are done for every knot of every skater on the road several times in each picture, so nothing here makes
// an object or calls another function on the way: that is what lets a phone carry three heads of hair at once. What is worked out is explained in rider.js, at strands().
const { sqrt, floor, exp } = Math, TURN = 1 / (2 * Math.PI), FULL = 2 * Math.PI;
// sine, right to five places, in a fraction of the time
export const sine = x => { x *= TURN; x -= floor(x + .5); if (x > .25) x = .5 - x; else if (x < -.25) x = -.5 - x; x *= FULL; const q = x * x; return x * (1 + q * (-.16666666 + q * (.0083333162 + q * (-.00019840874 + q * 2.7525562e-6)))); };

// one stretch of time in `steps` parts of h seconds. d: the rider's own numbers. w: the wind and what else pulls. balls: x, y, z, r one after the other; the first one is the head
export function comb(d, w, balls) {
  const { N, nl, x, xv, sv, clan, strip, loose, gl, g0, stiff, seg, near, low } = d, { steps, h, far, blow, phase, push0, lean, slow, fx, fy, fz, rise = 0, hold, free, ax, ay, az, sx, sz, lx, ly, lz, dx: sdx, dy: sdy, dz: sdz, sl, wx, wy, wz } = w;
  const n3 = nl * N * 3, W = d.away ||= new Float64Array(n3), nb = balls.length, mid = (N * .7 | 0) * 3, last = N - 1, rate = 3.0 + .11 * blow, damp = 2.6 + blow * .05, dm = exp(-damp * h) * h, kb = 1 - exp(-16 * h), kf = 1 - exp(-45 * h), kv = 1 - exp(-9 * h), ks = 1 - exp(-16 * h), kc = 1 - exp(-(far ? strip ? 13 : clan ? 30 : 80 : 26) * h), kg = 1 - exp(-40 * h), ih = 1 / h, isl = 1 / sl, spring = 14400 * hold, hh = h * h;
  for (let q = 1; q <= steps; q++) {
    const e_ = q / steps, ph = phase - (1 - e_) * h * steps * rate, ph2 = ph * 1.62 + 2.1, ph3 = ph * 1.21 + 1.1;
    // neighbours
    sv.set(xv); for (let i = 0; i < n3; i++) W[i] = x[i] - gl[i];
    for (let s = 0; s < nl; s++) {
      const s4 = s * 4, o = s * N * 3, a = near[s4] * N * 3, b = near[s4 + 1] * N * 3, c = near[s4 + 2] * N * 3, e = near[s4 + 3] * N * 3;
      if (far) { const i = o + mid, u = 4 * W[i] - W[a + mid] - W[b + mid] - W[c + mid] - W[e + mid], v = 4 * W[i + 1] - W[a + mid + 1] - W[b + mid + 1] - W[c + mid + 1] - W[e + mid + 1], z = 4 * W[i + 2] - W[a + mid + 2] - W[b + mid + 2] - W[c + mid + 2] - W[e + mid + 2]; loose[s] = u * u + v * v + z * z > .1296 ? 1 : 0; }
      for (let k = 2; k < N; k++) {
        const j = k * 3, i = o + j, p = a + j, q_ = b + j, r = c + j, t = e + j, g = kc * (1 - stiff[s * N + k]);
        xv[i] += ((sv[p] + sv[q_] + sv[r] + sv[t]) * .25 - xv[i]) * kv; xv[i + 1] += ((sv[p + 1] + sv[q_ + 1] + sv[r + 1] + sv[t + 1]) * .25 - xv[i + 1]) * kv; xv[i + 2] += ((sv[p + 2] + sv[q_ + 2] + sv[r + 2] + sv[t + 2]) * .25 - xv[i + 2]) * kv;
        x[i] += ((W[p] + W[q_] + W[r] + W[t]) * .25 - W[i]) * g; x[i + 1] += ((W[p + 1] + W[q_ + 1] + W[r + 1] + W[t + 1]) * .25 - W[i + 1]) * g; x[i + 2] += ((W[p + 2] + W[q_ + 2] + W[r + 2] + W[t + 2]) * .25 - W[i + 2]) * g;
      }
    }
    // locks of their own: the nearer the end, the closer they keep to the one that leads them
    if (clan) for (let s = 0; s < nl; s++) { const l = clan[s]; if (l < 0 || l === s) continue; const a = s * N * 3, b = l * N * 3; for (let k = 4; k < N; k++) { const i = a + k * 3, j = b + k * 3, e = (k - 3) / (last - 3), g = kg * e, m = .82 - .62 * e; x[i] += (x[j] + (gl[i] - gl[j]) * m - x[i]) * g; x[i + 1] += (x[j + 1] + (gl[i + 1] - gl[j + 1]) * m - x[i + 1]) * g; x[i + 2] += (x[j + 2] + (gl[i + 2] - gl[j + 2]) * m - x[i + 2]) * g; } }
    for (let s = 0; s < nl; s++) {
      const fan = clan && clan[s] >= 0 || strip && strip[s] ? 1 : 0, own = (clan && clan[s] >= 0 ? clan[s] : s) * .618 % 1 - .5, lw = 1 - (far ? .22 : .62) * low[s], push = push0 * (1 + own * .34) * lw * (strip && strip[s] ? .80 : 1), lift = push0 * (.30 + own * .16) * lw * (1 - .75 * free), o = s * N, o3 = o * 3, caught = !loose[s];
      for (let k = 0; k < N; k++) {
        const a = o + k, i = a * 3, st = stiff[a], gx = g0[i] + (gl[i] - g0[i]) * e_, gy = g0[i + 1] + (gl[i + 1] - g0[i + 1]) * e_, gz = g0[i + 2] + (gl[i + 2] - g0[i + 2]) * e_;
        if (st >= .999) { x[i] = gx; x[i + 1] = gy; x[i + 2] = gz; xv[i] = xv[i + 1] = xv[i + 2] = 0; continue; }
        const e = k / last, ox = x[i], oy = x[i + 1], oz = x[i + 2], along = ox * ax + oy * ay + oz * az, across = ox * sx + oz * sz, pe = push * e;
        const w1 = sine(ph - along * 7 + across * 3.4 + oy * 3 + own * 1.5), w3 = sine(ph2 - along * 11 - across * 5 + own * 2.6), sw = pe * (.38 * w1 + .10 * w3 + slow) + lean, up = lift + pe * (.21 * sine(ph3 - along * 8 + across * 4 + own) + .06 * w3) - 9.8;
        // the air closes again behind the head and draws the hair together
        let wake = 0; if (far && along > .05) { const c = (along - .05) * 9; wake = pe * (fan ? .9 : 3.4) * (c < 1 ? c : 1); } const blown = sw - across * wake + fan * own * e * (push * .55 + rise * 34) + (strip && strip[s] ? e * push * (.62 + .30 * w1) * (1 - rise) : 0);
        let px = ox + (xv[i] + (ax * push + sx * blown + fx) * h) * dm, py = oy + (xv[i + 1] + (ay * .35 * push + up + fy + rise * (7 + 13 * e) * (1 + own * .5)) * h) * dm, pz = oz + (xv[i + 2] + (az * push + sz * blown + fz) * h) * dm;
        const w2 = (st / (1 - st) * spring + 34 * (1 - e)) * hh, g = w2 / (1 + w2); px += (gx - px) * g; py += (gy - py) * g; pz += (gz - pz) * g;
        { const top = x[o3 + 1] + .025 - (.05 + .13 * free) * e + rise * .55 * e; if (py > top) py += (top - py) * ks; }   // however light she is in the air, it streams behind her and never stands on end
        if (st < .6) {
          for (let c = 0; c < nb; c += 4) {
            let dx = px - balls[c], dy = py - balls[c + 1], dz = pz - balls[c + 2]; const r = balls[c + 3]; if (c) { const m = (dx * wx + dy * wy + dz * wz) * .62; dx -= wx * m; dy -= wy * m; dz -= wz * m; }
            const l2 = dx * dx + dy * dy + dz * dz; if (l2 < r * r) { const l = sqrt(l2), u = (r - l) / (l || 1) * (1 - st); px += dx * u; py += dy * u; pz += dz * u; }
          }
          if (caught) { let t = ((px - lx) * sdx + (py - ly) * sdy + (pz - lz) * sdz) * isl; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = px - lx - sdx * t, dy = py - ly - sdy * t, dz = pz - lz - sdz * t, l2 = dx * dx + dy * dy + dz * dz; if (l2 < .006084) { const l = sqrt(l2), u = (.078 - l) / (l || 1); px += dx * u; py += dy * u; pz += dz * u; } }
        }
        if (k) {
          const bx = x[i - 3], by = x[i - 2], bz = x[i - 1], dx = px - bx, dy = py - by, dz = pz - bz, u = seg[a] / (sqrt(dx * dx + dy * dy + dz * dz) || 1e-5), qx = bx + dx * u, qy = by + dy * u, qz = bz + dz * u, was = stiff[a - 1];
          if (k > 1 && was < .9) { const m = .86 * ih * (1 - was); xv[i - 3] -= (qx - px) * m; xv[i - 2] -= (qy - py) * m; xv[i - 1] -= (qz - pz) * m; } px = qx; py = qy; pz = qz;
        }
        x[i] = px; x[i + 1] = py; x[i + 2] = pz; const vx = (px - ox) * ih, vy = (py - oy) * ih, vz = (pz - oz) * ih; xv[i] = vx < -14 ? -14 : vx > 14 ? 14 : vx; xv[i + 1] = vy < -14 ? -14 : vy > 14 ? 14 : vy; xv[i + 2] = vz < -14 ? -14 : vz > 14 ? 14 : vz;
      }
      // a lock has some stiffness of its own: kinks are ironed out, in shape and in speed, without giving it a push
      const end = o3 + last * 3; for (let i = o3 + 6; i < end; i++) { x[i] += ((x[i - 3] + x[i + 3]) * .5 - x[i]) * kb; xv[i] += ((xv[i - 3] + xv[i + 3]) * .5 - xv[i]) * kf; }
      if (last > 1) for (let i = end; i < end + 3; i++) { x[i] += (2 * x[i - 3] - x[i - 6] - x[i]) * kb * .25; xv[i] += (xv[i - 3] - xv[i]) * kf * .4; }
    }
  }
}

// each knot carries the hair round it: turned with the head (q: how that is turned), then along the lock. c: where the head is
export function plait(d, q0, cx, cy, cz, far) {
  const { N, nl, x, gl, k0, kd, near } = d, W = d.away ||= new Float64Array(nl * N * 3); for (let i = 0; i < nl * N * 3; i++) W[i] = x[i] - gl[i];
  for (let s = 0; s < nl; s++) {
    let qx = q0.x, qy = q0.y, qz = q0.z, qw = q0.w; const s4 = s * 4, n0 = near[s4] * N, n1 = near[s4 + 1] * N, n2 = near[s4 + 2] * N, n3 = near[s4 + 3] * N;
    for (let k = 0; k < N; k++) {
      const i = (s * N + k) * 3, ip = k ? i - 3 : i, ir = k < N - 1 ? i + 3 : i; let ax = k0[ir] - k0[ip], ay = k0[ir + 1] - k0[ip + 1], az = k0[ir + 2] - k0[ip + 2], l = 1 / (sqrt(ax * ax + ay * ay + az * az) || 1); ax *= l; ay *= l; az *= l;
      const tx = 2 * (qy * az - qz * ay), ty = 2 * (qz * ax - qx * az), tz = 2 * (qx * ay - qy * ax), fx = ax + qw * tx + qy * tz - qz * ty, fy = ay + qw * ty + qz * tx - qx * tz, fz = az + qw * tz + qx * ty - qy * tx;
      let gx = x[ir] - x[ip], gy = x[ir + 1] - x[ip + 1], gz = x[ir + 2] - x[ip + 2]; l = 1 / (sqrt(gx * gx + gy * gy + gz * gz) || 1); gx *= l; gy *= l; gz *= l;
      // the shortest turn from f to g, on top of the one so far
      let r = fx * gx + fy * gy + fz * gz + 1, ux, uy, uz; if (r < 2.220446049250313e-16) { r = 0; if ((fx < 0 ? -fx : fx) > (fz < 0 ? -fz : fz)) { ux = -fy; uy = fx; uz = 0; } else { ux = 0; uy = -fz; uz = fy; } } else { ux = fy * gz - fz * gy; uy = fz * gx - fx * gz; uz = fx * gy - fy * gx; }
      const vx = ux * qw + r * qx + uy * qz - uz * qy, vy = uy * qw + r * qy + uz * qx - ux * qz, vz = uz * qw + r * qz + ux * qy - uy * qx, vw = r * qw - ux * qx - uy * qy - uz * qz; l = sqrt(vx * vx + vy * vy + vz * vz + vw * vw); if (l === 0) { qx = qy = qz = 0; qw = 1; } else { l = 1 / l; qx = vx * l; qy = vy * l; qz = vz * l; qw = vw * l; }
      const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz, xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2, X = k0[i], Y = k0[i + 1], Z = k0[i + 2], j = (s * N + k) * 16;
      const a0 = 1 - yy - zz, a1 = xy - wz, a2 = xz + wy, b0 = xy + wz, b1 = 1 - xx - zz, b2 = yz - wx, c0 = xz - wy, c1 = yz + wx, c2 = 1 - xx - yy;
      kd[j] = a0; kd[j + 1] = a1; kd[j + 2] = a2; kd[j + 3] = x[i] + cx - (a0 * X + a1 * Y + a2 * Z); kd[j + 4] = b0; kd[j + 5] = b1; kd[j + 6] = b2; kd[j + 7] = x[i + 1] + cy - (b0 * X + b1 * Y + b2 * Z); kd[j + 8] = c0; kd[j + 9] = c1; kd[j + 10] = c2; kd[j + 11] = x[i + 2] + cz - (c0 * X + c1 * Y + c2 * Z); kd[j + 12] = gx; kd[j + 13] = gy; kd[j + 14] = gz;
      // how far this lock has strayed from the hair it grew beside: one that has lost all of it is drawn thinner, not as a rope
      if (!far) { kd[j + 15] = 0; continue; } const A = W[i], B = W[i + 1], C = W[i + 2]; let m1 = 81, m2 = 81, m3 = 81;
      for (let c = 0; c < 4; c++) { const o = ((c < 2 ? c ? n1 : n0 : c < 3 ? n2 : n3) + k) * 3, e = A - W[o], f = B - W[o + 1], g = C - W[o + 2], w = e * e + f * f + g * g; if (w < m1) { m3 = m2; m2 = m1; m1 = w; } else if (w < m2) { m3 = m2; m2 = w; } else if (w < m3) m3 = w; }
      kd[j + 15] = sqrt(m3);
    }
  }
}
