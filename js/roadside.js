// What people have put up along the road, and what has rolled down onto it: poles with their wires, crash barriers, posts, signs, mirrors on the bends, lamps and stones.
import { THREE, at, rng, clamp, mix, sin, cos, abs, max, min, floor, PI } from './common.js';
import { post, GAP_L, OUT, lampSide } from './night.js';
import { Kit, M } from './kit.js';
import { hang } from './wires.js';
import { RHW } from './path.js';
const STEP = 36;                       // metres from pole to pole
const POLE = [[-.86, 9.62, .9], [-.30, 9.62, .95], [.86, 9.62, .9], [-.62, 8.86, 1.05], [.62, 8.86, 1.1]], LOW = [[.17, 7.0, 1.25, .026], [.17, 6.72, 1.4, .034], [.19, 6.42, 1.45, .018]];
// a concrete pole as it stands by every road in Japan
const poles = {};
function pole(kind) {
  if (poles[kind]) return poles[kind]; const K = new Kit(), box = (w, h, d, x, y, z, id, c) => K.use(id, c).box(w, h, d, x, y, z);
  K.use(M.concrete, '#a9a59b').tube([[0, -1.2, 0, .175], [0, 3, 0, .158], [0, 7, 0, .135], [0, 10.4, 0, .112]], 12, true);
  for (let i = 0; i < 6; i++) K.use(M.sign, i % 2 ? '#1c1c20' : '#e9b51c').tube([[0, .55 + i * .18, 0, .180], [0, .73 + i * .18, 0, .179]], 12);
  for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1; K.use(M.zinc, '#9aa0a4').tube([[0, 2.6 + i * .44, s * .12, .011], [0, 2.6 + i * .44, s * .30, .011]], 5); }
  for (const [y, w] of [[9.45, 2.0], [8.7, 1.5]]) { box(w, .085, .085, 0, y, .13, M.zinc, '#a3a9ad'); box(w * .5, .03, .03, w * .2, y - .16, .13, M.zinc, '#8f9498'); K.use(M.zinc, '#8f9498').tube([[w * .36, y, .13, .014], [0, y - .5, .11, .014]], 5); K.tube([[-w * .36, y, .13, .014], [0, y - .5, .11, .014]], 5); }
  for (const [x, y] of POLE) K.use(M.paint, '#e8e9e6').tube([[x, y - .13, .13, .030], [x, y - .09, .13, .052], [x, y - .06, .13, .030], [x, y - .03, .13, .048], [x, y, .13, .022]], 8, true);
  box(.55, .06, .06, .10, 6.85, .12, M.zinc, '#8f9498'); box(.07, .07, .10, .17, 7.0, .1, M.rubber, '#202226');
  if (kind > 0) { // a transformer, with its bushings and brackets
    const n = kind; for (let i = 0; i < n; i++) { const x = n > 1 ? (i ? .46 : -.46) : -.42, z = n > 1 ? -.14 : 0; K.use(M.zinc, '#b9c0c2').tube([[x, 7.44, z, .245], [x, 7.5, z, .262], [x, 8.12, z, .262], [x, 8.18, z, .25], [x, 8.23, z, .12]], 14, true); for (let j = 0; j < 9; j++) { const a = j / 9 * 6.283; box(.02, .52, .06, x + cos(a) * .28, 7.8, z + sin(a) * .28, M.zinc, '#a7aeb1'); } for (const d of [-.1, .1]) K.use(M.paint, '#dadcd8').tube([[x + d, 8.2, z, .034], [x + d, 8.38, z, .022]], 7, true); }
    box(1.3, .07, .07, 0, 7.42, .16, M.zinc, '#8f9498'); box(1.3, .07, .07, 0, 7.42, -.16, M.zinc, '#8f9498'); K.use(M.rubber, '#1c1e22').tube([[-.42, 8.38, 0, .012], [-.30, 8.6, .1, .012], [-.30, 8.7, .13, .012]], 5); K.tube([[.17, 7.0, .1, .02], [.05, 7.2, .2, .02], [-.2, 7.4, .2, .02]], 5);
  }
  K.use(M.sign, '#e9e7dc').box(.17, .42, .008, 0, 2.35, .166); K.use(M.sign, '#2b5aa8').box(.17, .09, .009, 0, 2.5, .167);
  return poles[kind] = K;
}
// the crash barrier: a band of zinc with two waves in it, on round posts
const WAVE = [[-.012, -.155], [.020, -.150], [.062, -.112], [.066, -.075], [.020, -.032], [.006, 0], [.020, .032], [.066, .075], [.062, .112], [.020, .150], [-.012, .155]];
export const RAIL = 5.62;
// what stands along the road and stops a fall. W.rails: { side, a, b: from and to, u: how far out, top: how high, half: how thick }
export const WALL = 7.35, LINES = [RAIL, WALL];
// a fall against a rail or a garden wall: whatever comes lower than its upper edge is thrown back, the rest goes over it. rag: the loose weights of the fallen skater
// house walls and tree trunks: whoever falls against them stops there. all of it is reckoned along and across the road
function solids(W, rag) {
  const { path } = W, q = {}, S = [], H = []; for (const c of W.chunks || []) { if (!c.G || c.s1 < rag.s - 14 || c.s0 > rag.s + 14) continue; for (const t of c.G.userData.solid || []) if (abs(t.s - rag.s) < 6) S.push(t); for (const b of c.G.userData.built || []) if (abs(b.s - rag.s) < b.w + 6) H.push(b); }
  if (!S.length && !H.length) return;
  for (const o of [...Object.values(rag.W), rag.B]) { const n = path.near(o.x.x, o.x.z, rag.s), r = o.r ?? .1; let ds = 0, du = 0;
    for (const t of S) { const a = n.s - t.s, b = n.u - t.u, l = Math.hypot(a, b), k = t.r + r - l; if (k > 0) { ds += a / (l || 1) * k; du += b / (l || 1) * k; } }
    for (const b of H) { const a = n.s - b.s, c = n.u - b.u, x = b.w + r - abs(a), y = b.d + r - abs(c); if (x <= 0 || y <= 0) continue; if (x < y) ds += Math.sign(a) * x; else du += Math.sign(c) * y; }
    if (!ds && !du) continue; const h = path.at(n.s, q).h, X = sin(h) * ds + cos(h) * du, Z = -cos(h) * ds + sin(h) * du, l = Math.hypot(X, Z), v = (o.v.x * X + o.v.z * Z) / l; o.x.x += X; o.x.z += Z; if (v < 0) { o.v.x = (o.v.x - X / l * v * 1.3) * .92; o.v.z = (o.v.z - Z / l * v * 1.3) * .92; if (v < -1.6) rag.jolt = max(rag.jolt, min(1, -v / 7)); } }
}
export function fence(W, rag) {
  solids(W, rag); const { path } = W, spans = W.rails || [], q = {}; if (!spans.length) return;
  for (const o of [...Object.values(rag.W), rag.B]) { const n = path.near(o.x.x, o.x.z, rag.s), side = Math.sign(n.u), r = o.r ?? .1, was = o.past ||= {}; let au = abs(n.u), y = null;
    for (const u of LINES) { const b = abs(au - u) < 1.4 && spans.find(b => b.u === u && b.side === side && n.s > b.a - .2 && n.s < b.b + .2); if (!b) { was[u] = au > u; continue; }
      y ??= o.x.y - path.ground(o.x.x, o.x.z, n.s).y; if (y > b.top + r * .5) { was[u] = au > u; continue; } if (u === RAIL && y < .34 && r < .11 && !was[u]) continue;   // an arm may slip through below
      const e = was[u] ? 1 : -1, deep = b.half + r - (au - u) * e; if (deep <= 0) continue; const h = path.at(n.s, q).h, X = cos(h) * side * e, Z = sin(h) * side * e, v = o.v.x * X + o.v.z * Z; o.x.x += X * deep; o.x.z += Z * deep; au += deep * e;
      if (v < 0) { o.v.x = (o.v.x - X * v * 1.32) * .93; o.v.z = (o.v.z - Z * v * 1.32) * .93; if (v < -1.6) rag.jolt = max(rag.jolt, min(1, -v / 7)); } } }
}
// the eye on a fallen skater stays on her side of the rail or wall, or there would be nothing to see but zinc and stone. it moves over and turns so far that she keeps her place in the picture
const e0 = new THREE.Vector3(), e1 = new THREE.Vector3(), turn = new THREE.Quaternion();
export function aside(W, C, rag, time) {
  if (!W.rails?.length) return;
  const { path } = W, p = C.position, n = path.near(p.x, p.z, rag.s), side = Math.sign(rag.u) || 1, own = abs(rag.u), lo = min(n.s, rag.s) - 3, hi = max(n.s, rag.s) + 3, by = u => W.rails.find(b => b.u === u && b.side === side && b.a < hi && b.b > lo), L = rag.eye ||= { in: 0, out: 0, line: 0, back: 0, t: time }, dt = clamp(time - L.t, 0, 9); L.t = time; let u = n.u * side; const u0 = u;
  // she lies before a line: the eye stays on the road side of it. she lies behind one: the eye may not hang in it, it goes over to her
  const stop = LINES.find(l => own < l + (L.line === l ? .12 : 0) && by(l)), gone = LINES.filter(l => l !== stop && own >= l && by(l)).pop();
  L.in = clamp(L.in + (stop ? 3.6 : -3.6) * dt); L.line = stop || L.line; L.out = clamp(L.out + (gone && u < gone + 1 && u > gone - 1.6 ? 3 : -1.2) * dt); L.back = gone || L.back;
  if (L.line) u -= max(0, u - (L.line - .62)) * L.in; if (L.back && L.out) u += max(0, L.back + .75 - u) * L.out;
  if (abs(u - u0) < 1e-4 && !L.out) return;
  const h = path.at(n.s, {}).h, b = rag.W.pel.x, d = u0 - u; e0.copy(b).sub(p).normalize(); p.x -= cos(h) * side * d; p.z -= sin(h) * side * d; let low = .62; for (const l of LINES) { const r = by(l); if (r && n.s > r.a - .6 && n.s < r.b + .6) low = max(low, (r.top + .34) * clamp(1.9 - abs(u - l) * 2.6)); } p.y = max(p.y, path.ground(p.x, p.z, n.s).y + low);
  e1.copy(b).sub(p).normalize(); C.quaternion.premultiply(turn.setFromUnitVectors(e0, e1)); C.updateMatrixWorld();
}
// and nothing else may stand between the eye and her: a trunk, a flight of steps, a gate. if something does, the eye goes round or over it.
// one look a frame at the most, and only at what stands near: from her chest and from her hips to the place where the eye would be
const ray = new THREE.Raycaster(), eye = new THREE.Vector3(), from = new THREE.Vector3(), hits = [], WAYS = [[0, 0], [0, .9], [.45, .3], [-.45, .3], [0, 1.9], [.5, 1.3], [-.5, 1.3], [.95, .7], [-.95, .7], [.95, 1.9], [-.95, 1.9], [0, 3.2], [1.7, 1.2], [-1.7, 1.2], [2.5, 1.6]];
const round = (to, b, p, [a, up]) => { const x = p.x - b.x, z = p.z - b.z; return to.set(b.x + x * cos(a) - z * sin(a), p.y + up, b.z + x * sin(a) + z * cos(a)); };
export function clearly(W, C, rag, time) {
  if (!W.rails) return; const p = C.position, b = rag.W.pel.x, L = rag.look ||= { way: 0, at: [0, 0], next: 0, t: time, bad: 0 }, dt = clamp(time - L.t, 0, .1); L.t = time;
  const free = way => { round(eye, b, p, WAYS[way]); if (way) { const n = W.path.near(eye.x, eye.z, rag.s); eye.y = max(eye.y, W.path.ground(eye.x, eye.z, n.s).y + .7); } let seen = 0; for (const o of [b, rag.W.chest.x]) { from.copy(eye).sub(o); const l = from.length(); if (l < .6) return 2; from.divideScalar(l); ray.set(o.clone().addScaledVector(from, .30).setY(o.y + from.y * .3 + .06), from); ray.near = 0; ray.far = l - .30; let hit = false; for (const c of W.chunks) { if (c.s1 < rag.s - 9 || c.s0 > rag.s + 9 || !c.G) continue; for (const m of c.G.children) { const d = m.userData; if (!m.isMesh || d.road || d.fine || d.ink || d.shade || !m.visible) continue; hits.length = 0; ray.intersectObject(m, false, hits); if (hits.length) { hit = true; break; } } if (hit) break; } if (!hit) seen++; } return seen; };
  if (time >= L.next) { const way = L.try ?? L.way, n = free(way); if (!L.best || n > L.best[0]) L.best = [n, way]; L.try = L.try == null ? (L.way ? 0 : 1) : L.try + 1; if (n === 2 || L.try >= WAYS.length) { L.way = L.best[1]; L.best = L.try = null; L.next = time + (n === 2 ? .22 : .6); } }   // all of her if there is such a view, else most of her
  const k = 1 - Math.exp(-5 * dt), w = WAYS[L.way]; L.at[0] += (w[0] - L.at[0]) * k; L.at[1] += (w[1] - L.at[1]) * k; if (abs(L.at[0]) + abs(L.at[1]) < .002) return;
  e0.copy(b).sub(p).normalize(); round(eye, b, p, L.at); const n = W.path.near(eye.x, eye.z, rag.s); eye.y = max(eye.y, W.path.ground(eye.x, eye.z, n.s).y + .5); p.copy(eye); e1.copy(b).sub(p).normalize();
  // turned about the upright first, then up or down: the horizon stays level
  const h0 = Math.atan2(e0.x, e0.z), h1 = Math.atan2(e1.x, e1.z); C.quaternion.premultiply(turn.setFromAxisAngle(UP, h1 - h0)); e0.applyQuaternion(turn); C.quaternion.premultiply(turn.setFromUnitVectors(e0, e1)); C.updateMatrixWorld();
}
const UP = new THREE.Vector3(0, 1, 0);
function* rails(W, B, s0, s1) {
  if (s0 <= -100) W.rails.length = 0; while (W.path.endless && W.rails[0]?.b < s0 - 700) W.rails.shift();
  const { path, C } = W, dry = C.id === 'shiosai', o = {}, step = 2;
  // where: outside the bends, and along the drop on the right for as long as somebody had money for it
  const on = (s, side) => { let k = 0; for (const a of [-8, 0, 8]) k = max(k, -path.curve(s + a) * side); return k > .0068 || side > 0 && sin(s * .0131 + path.ph[0]) + .5 * sin(s * .031 + path.ph[2]) > (dry ? -.25 : .55); };
  for (const side of [1, -1]) { const far = path.endless ? 1e9 : path.finish - 14; for (let s = s0; s < s1;) { if (s < 24 || s > far || !on(s, side) || side < 0 && C.id === 'hanagumo') { s += step; continue; } let e = s; while (e < s1 && e < far && on(e, side)) e += step; W.rails.push({ side, a: s, b: e, u: RAIL, top: .80, half: .08 }); const n = (e - s) / step, first = s === s0 && on(s - step, side), last = e >= s1 && on(e, side), S = side > 0 ? WAVE.map(([x, y]) => [-x, y]) : WAVE;
    const ring = i => { const q = s + i * step, end = first ? 9 : i, end2 = last ? 9 : n - i, d = min(end, end2), p = path.place(q, side * (RAIL + (d === 0 ? .30 : 0)), .60 - (d === 0 ? .04 : 0), o), h = path.at(q, {}).h; return at(p.x, p.y, p.z, 0, -h + (d === 0 ? side * (i ? -.35 : .35) : 0), 0); };
    B.use(M.zinc, '#dfe3e4', .2).pull(S, n, ring, step);
    for (let i = 0; i <= n; i++) { if (i % 2 && i !== n) continue; const q = s + i * step, p = path.place(q, side * (RAIL + .10), 0, o), h = path.at(q, {}).h; B.at(at(p.x, p.y, p.z, 0, -h, 0)); B.use(M.zinc, '#c6cbcc').tube([[0, -.5, 0, .060], [0, .80, 0, .060]], 9, true); B.box(.05, .10, .09, -side * .06, .60, 0); if (i % 4 === 0 || !i) { B.use(M.glow, side > 0 ? '#ff9a2e' : '#f4f4ee').box(.03, .10, .075, -side * .10, .82, 0); B.use(M.zinc, '#8f9498').box(.02, .16, .02, -side * .07, .76, 0); } }
    B.at(null); s = e + step; } yield; }
}
const chevron = k => { const K = new Kit(); K.use(M.zinc, '#b7bcbf').tube([[0, -.5, -.03, .036], [0, 1.78, -.03, .036]], 8, true); K.use(M.zinc, '#9ba0a4').box(.86, .66, .02, 0, 1.42, 0); K.use(M.sign, '#f2b90f').box(.84, .64, .012, 0, 1.42, .012); for (const x of [-.20, .14]) for (const y of [-1, 1]) { const T = at(x + .03 * k, 1.42 + y * .125, .021, 0, 0, y * k * .62); K.at(T).use(M.sign, '#17171c').box(.12, .37, .006); } K.at(null); return K; };
const mirrorPost = side => { // orange, round, with a hood: it shows what comes round the bend
  const K = new Kit(), o = '#e8641e'; K.use(M.paint, o).tube([[0, -.5, 0, .045], [0, 2.55, 0, .045]], 10, true); const y = 2.5, R = .40, n = 28, P = i => { const a = i / n * 6.283; return [cos(a), sin(a)]; }; K.at(at(-side * .08, y, .10, .10, side * .42, 0));
  for (let i = 0; i < n; i++) { const [a, b] = P(i), [c, d] = P(i + 1); K.use(M.paint, o).quad([a * R, b * R, .06], [c * R, d * R, .06], [c * R * 1.07, d * R * 1.07, .0], [a * R * 1.07, b * R * 1.07, .0]); K.tri([0, 0, -.05], [c * R * 1.07, d * R * 1.07, 0], [a * R * 1.07, b * R * 1.07, 0]); if (b > .1) K.quad([a * R * 1.06, b * R * 1.06, .0], [c * R * 1.06, d * R * 1.06, .0], [c * R * 1.1, d * R * 1.1, .20], [a * R * 1.1, b * R * 1.1, .20]);
    K.use(M.mirror, '#ffffff'); const k = K.count; for (const [x, z] of [[0, 0], [a, b], [c, d]]) K.vert(x * R, z * R, .062, 0, 0, 1, x * .5 + .5, z * .5 + .5); K.i.push(k, k + 1, k + 2); }
  K.at(null); K.use(M.sign, '#f4d21c').box(.36, .13, .01, 0, 1.75, .055); return K; };
// boulders: a ball that has been knocked about, a few of them for all roads
export const rockShape = (() => { let S = null; return () => S ||= Array.from({ length: 5 }, (_, k) => { const g = new THREE.IcosahedronGeometry(1, 3), P = g.attributes.position, v = new THREE.Vector3(), r = rng(40 + k), cut = Array.from({ length: 11 }, () => [new THREE.Vector3(r() - .5, r() - .4, r() - .5).normalize(), .52 + .34 * r()]); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); for (const [n, d] of cut) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * .93); } const w = 1 + .05 * sin(v.x * 9 + k) * sin(v.y * 8) * sin(v.z * 10); P.setXYZ(i, v.x * w, v.y * w, v.z * w); } g.computeVertexNormals(); const K = new Kit(); K.add(g, '#a09c94', null, M.rock); return K; }); })();
export function stone(B, x, y, z, sx, sy, sz, turn, r, tint) { B.stamp(rockShape()[r() * 5 | 0], at(x, y, z, (r() - .5) * .5, turn, (r() - .5) * .5, new THREE.Vector3(sx, sy, sz)), tint); }

export function* furnish(W, B, wires, s0, s1, r) {
  const { path, C } = W, P = C.props, dusk = P.city > 0, o = {}, far = path.endless ? 1e9 : path.length - 10, end = path.endless ? 1e9 : path.finish + 60;
  const stand = (s, u, turn = 0, up = 0) => { const p = path.place(s, u, up, o); return at(p.x, p.y, p.z, 0, -path.at(s, {}).h + turn, 0); };
  // ---- poles and what hangs between them
  const PU = 6.5, polePlace = s => { const p = path.place(s, PU, 0, {}); p.h = path.at(s, {}).h; return p; };
  if (C.lamps) for (let i = Math.ceil(s0 / GAP_L); i * GAP_L < s1; i++) { const side = lampSide(i), p = path.place(i * GAP_L, side * (OUT + .35), 0, {}); post(B, M, at(p.x, p.y, p.z, 0, -path.at(i * GAP_L, {}).h, 0), -side); }
  if (!C.lamps) for (let s = Math.ceil((s0 + 44) / STEP) * STEP - 44; s < s1 && s < far; s += STEP) {
    const i = Math.round((s + 44) / STEP), p = polePlace(s), q = polePlace(s + STEP), kind = i % 4 === 1 ? 2 : i % 4 === 3 ? 1 : 0; B.stamp(pole(kind), at(p.x, p.y, p.z, 0, -p.h, 0));
    const wx = (p, x) => [p.x + cos(p.h) * x - sin(p.h) * -.13, p.z + sin(p.h) * x + cos(p.h) * .13]; for (const [x, y, sag, t = .010] of [...POLE, ...LOW]) { const [ax, az] = wx(p, x), [bx, bz] = wx(q, x); hang(wires, [ax, p.y + y, az], [bx, q.y + y, bz], sag, t); }
    // a line runs off to a house now and then
    if (i % 3 === 0) { const e = path.place(s + 7, PU + 13, 4.2, {}); hang(wires, [p.x, p.y + 6.9, p.z], [e.x, max(e.y, p.y + 2.5), e.z], .5, .011, 8); }
    if (dusk && i % 2 === 0) { const T = at(p.x, p.y, p.z, 0, -p.h, 0); B.at(T).use(M.zinc, '#a3a9ad').tube([[-.1, 5.55, 0, .03], [-.7, 5.95, 0, .028], [-1.5, 6.05, 0, .026]], 7); B.use(M.zinc, '#c4c9cc').box(.62, .07, .20, -1.72, 6.06, 0); B.use(M.glow, '#ffe0a6').box(.50, .025, .15, -1.74, 6.015, 0); B.at(null); }
  }
  yield; yield* rails(W, B, s0, s1);
  // ---- chevrons before and through the tight bends, and a mirror at the sharpest place
  for (let s = s0; s < s1; s += 14) { const k = path.curve(s); if (abs(k) < .0135 || s > end) continue; const side = -Math.sign(k), T = stand(s, side * 6.35); B.stamp(W['chev' + Math.sign(k)] ||= chevron(Math.sign(k)), T); }
  for (let s = s0; s < s1; s += 5) { const k = abs(path.curve(s)); if (k < .0125 || k < abs(path.curve(s - 5)) || k <= abs(path.curve(s + 5)) || s > end) continue; const side = -Math.sign(path.curve(s)); B.stamp(mirrorPost(side), stand(s + 3, side * 6.0, 0)); }
  yield;
  // ---- small white posts that count the speed, with a cat's eye in each
  for (let s = s0; s < s1; s += 12) for (const side of [-1, 1]) { B.at(stand(s, side * 4.92)); B.use(M.paint, '#eceded').tube([[0, -.2, 0, .045], [0, .70, 0, .045], [0, .74, 0, .03]], 8, true); B.use(M.glow, side < 0 ? '#ff8a2a' : '#ff4b38').tube([[0, .54, 0, .0475], [0, .63, 0, .0475]], 8); } B.at(null);
  // ---- stones: small ones along the verge, larger ones up the slope, whole outcrops above the sea
  const cliff = C.id === 'shiosai', n = cliff ? 34 : 20; for (let i = 0; i < n; i++) { const s = s0 + r() * (s1 - s0), side = r() < (cliff ? .7 : .55) ? -1 : 1, near = r() < .5, u = side * (near ? 5.1 + r() * 1.6 : 8 + r() * 22), z = near ? .07 + .16 * r() * r() : .25 + .75 * r() * r(); if (abs(u) > path.reach(s, side) - 1.5) continue; path.place(s, u, z * .15, o); stone(B, o.x, o.y, o.z, z * (1 + .6 * r()), z * (.6 + .4 * r()), z * (1 + .4 * r()), r() * 6, r); }
  yield;
  if (cliff) for (let i = 0; i < 2; i++) { if (r() < .3) continue; const s = s0 + 12 + r() * 76, u0 = 11 + r() * 13, m = 5 + r() * 5 | 0; for (let j = 0; j < m; j++) { const q = clamp(s + (r() - .5) * 13, s0, s1), u = -(u0 + (r() - .3) * 7), z = 1.1 + 1.9 * r(); if (-u > path.reach(q, -1) - 3) continue; path.place(q, u, z * .1, o); stone(B, o.x, o.y, o.z, z * (1 + .5 * r()), z * (.7 + .6 * r()), z * (.9 + .5 * r()), r() * 6, r); } yield; }
}
