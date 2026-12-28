import { setupAndroid } from './android.js';
// Puts it together: loads a road, draws each picture, listens to the keys.
import { THREE, U, COMMON_F, WETNESS, mat, floor, clamp, mix, sst, sin, cos, abs, max, min, exp, hypot, rng, hex, D2R, ease, wob } from './common.js';
import { COURSES } from './courses.js';
import { RHW, START, GATE, SPAN } from './path.js';
import { skyMesh, full, CAM } from './sky.js';
import { CLEAR } from './plants.js';
import { Path, Endless, World, Game, Things, bakeSky, bakePlants, prepare, stage, WORDS } from './places.js';   // the right ones for each course
import { Rider, people } from './rider.js';
import { autopilot } from './game.js';
import { Specks, vehicles } from './fx.js';
import * as snd from './audio.js';
import { NAMES, WHO, LOOKS, sane, dice } from './wardrobe.js';
import { quick } from './cloth.js';
import { Locker } from './locker.js';
import { relight, SunMap } from './light.js';
import { Lens } from './lens.js';
import { fence, aside, clearly } from './roadside.js';
import { bakeGround, pictures } from './ground.js';
import { Glow } from './wheels.js';
import { lamps } from './night.js';
import { Flakes } from './snow.js';
import { Friends, isCode } from './friends.js';
import { Phone } from './phone.js';
import * as keys from './controls.js';
const $ = id => document.getElementById(id), kept = {}, store = { get(k) { try { return kept[k] ?? JSON.parse(localStorage.getItem('sora-' + k)) ?? null; } catch (e) { return kept[k] ?? null; } }, set(k, v) { kept[k] = v; try { localStorage.setItem('sora-' + k, JSON.stringify(v)); } catch (e) { } } };
// A failed high-quality launch must not trap the player in a restart loop.
const desktop = store.get('graphics') === 'pc' && !store.get('startingPC');
store.set('startingPC', desktop);
const smooth = !desktop && store.get('graphics') === 'smooth';
if (!desktop && !smooth) store.set('graphics', 'auto');
const coarse = true, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, lite = !desktop, FAR = smooth ? 245 : lite ? 300 : 430;
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false }); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false;
const C = new THREE.PerspectiveCamera(62, 1, .12, 1500), MC = new THREE.PerspectiveCamera(); MC.matrixAutoUpdate = false; MC.matrixWorldAutoUpdate = false;
const scene = new THREE.Scene(), sky = skyMesh(); scene.add(sky); scene.matrixWorldAutoUpdate = true;
const mirror = { value: null }, res = { value: new THREE.Vector2(1, 1) };
let scale = 1, main, mir, phone = null;   // phone: thumbs, tilting and how fine the picture is, on phones and tablets only
const lens = new Lens(R, lite, calm || smooth), VEIL = new THREE.Color();
function size() {
  const w = innerWidth, h = innerHeight, d = lite ? phone.dots(w, h) : min(devicePixelRatio || 1, 1.75) * scale; const out = min(devicePixelRatio || 1, lite ? max(d, min(1.85, phone.q.d * (smooth ? 1.08 : 1.18))) : 2); R.setPixelRatio(1); R.setSize(Math.round(w * out), Math.round(h * out), false); const W = max(2, Math.round(w * d)), H = max(2, Math.round(h * d)); for (const t of [main, mir]) { t?.depthTexture?.dispose(); t?.dispose(); }
  main = lens.target(W, H, lite ? phone.q.ms : 4); lens.size(W, H, w / h, smooth); shot = 0; mir = new THREE.WebGLRenderTarget(W * (lite ? phone.q.mir : .66) | 0, H * (lite ? phone.q.mir : .66) | 0, { samples: lite ? 0 : 4 }); mirror.value = mir.texture; res.value.set(W, H); C.aspect = w / h; C.updateProjectionMatrix(); frameOffset(); if (game && me && !busy) draw();
}
// who rides (me), who is raced (foe), and what both of them wear
const kept_ = w => w === 'mika' ? 'mika2' : w;   // her first clothes are not brought back
let who = WHO.includes(store.get('who')) ? store.get('who') : 'girl'; const crew = {}, other = () => who === 'ren' ? 'girl' : 'ren', wearing = Object.fromEntries(WHO.map(w => [w, sane(w, store.get('look2-' + kept_(w)))]));
let shop = null, mode = 'load', play = store.get('mode') === 'endless' ? 'endless' : 'race', course = COURSES.find(c => c.id === store.get('course')) || COURSES[0], path, world, game, me, foe, things, specks = new Specks(), skyT, sheetT, busy = false, flash = 0, veil = 0, paused = false, race = null, wild = null;
const glow = new Glow(), flakes = new Flakes(lite); scene.add(specks.mesh, glow.mesh, flakes.mesh);
// on the opening and closing pictures she stands beside the words, not behind them
const shift = { x: 0, y: 0 }, frameOffset = (dt = 0) => { const w = innerWidth, h = innerHeight, wide = w > h * 1.1, t = shop || net?.lobby && mode === 'title' ? wide ? [(min(452, w * (h > 520 ? .46 : .54)) + 20) / 2 / w, 0] : [0, (min(h * .56, 620) + 10) / 2 / h] : mode === 'title' ? wide ? [-.25, 0] : [0, .05] : mode === 'crash' && (game.endless || h < 520) ? wide ? [-.2, 0] : [0, .24] : mode === 'done' ? wide ? [-.17, .02] : [0, .20] : [0, 0], k = dt ? 1 - exp(-2.4 * dt) : 1; shift.x += (t[0] - shift.x) * k; shift.y += (t[1] - shift.y) * k; if (abs(shift.x) + abs(shift.y) > .001) C.setViewOffset(w, h, w * shift.x, h * shift.y, w, h); else if (C.view?.enabled) C.clearViewOffset(); };
const tell = (t, f) => { $('loadt').textContent = t; $('bar').style.transform = `scaleX(${f})`; };
const rest = () => new Promise(r => setTimeout(r, 16));
let slowT = 0, net = null;
// everybody else on the road: Ren, or friends
const solo = { get rider() { return foe; }, get b() { return game.r; } }, pack = () => net?.racing ? net.riders : net?.on ? net.pack.map(m => ({ rider: m.rider, b: game.b })) : foe ? [solo] : [];
let landT = null, sunMap = null;   // what the land is made of, and what stands in the sun's way
const WHITEN = new THREE.Color(1, 1, 1);
Object.assign(stage, { R, C, lite, calm, coarse, me: () => me, foe: () => foe, pack: () => pack(), game: () => game, things: () => things, world: () => world, mode: () => mode, paused: () => paused, shop: () => shop, pop: (...a) => pop(...a) });
async function load(c, first) {
  if (net?.on && !net.lobby) net.leave(true); busy = true; course = c; store.set('course', c.id); $('load').classList.remove('off'); tell('Mixing the paint', .05); await rest(); await rest();
  const wore = JSON.stringify(wearing.girl); suit(c);
  if (first) { slowT = setTimeout(() => { if (mode === 'load') $('loadt').textContent = 'Still loading. A slow connection can take a minute.'; }, 30000); let a = 0, b = 0; const on = () => tell('Drawing the skater', .05 + (a * .7 + b * .3) * .4); quick(lite); await Promise.all([people(f => { a = f; on(); }, wearing, [who, other()]), vehicles(f => { b = f; on(); })]); }
  for (const st of [race, wild]) if (st) { scene.remove(st.world.group, st.things.group); st.world.dispose(); st.things.dispose(); st.wet?.drop(); } race = wild = null; skyT?.dispose(); sheetT?.dispose();
  const az = c.sunAz * D2R, el = c.sunEl * D2R; U.uSun.value.set(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); U.uHaze.value.set(c.haze); U.uHazeK.value = c.hazeK; U.uShade.value.set(c.shade); U.uLight.value.set(c.light); U.uWet.value = c.wet; U.uDark.value = U.uAurora.value = c.dark || 0; U.uLampN.value = c.lamps ? 8 : 0; U.uSnow.value = c.snow || 0;
  await prepare(c); U.uUmbra.value.set(...(c.umbra || [.089, .104, .176]));   // pictures only the sky road needs, and the colour of its shadows
  tell('Piling up the clouds', .5); await rest(); skyT = bakeSky(R, c, min(R.capabilities.maxTextureSize, lite ? phone.level < 2 ? 6144 : 4096 : 8192)); sky.material.uniforms.uSky.value = U.uSkyT.value = skyT.texture;
  await pictures(); landT?.dispose(); landT = bakeGround(R, lite); sunMap?.dispose(); sunMap = relight(c) ? new SunMap(lite) : null;
  if (!first && crew.girl && wore !== JSON.stringify(wearing.girl) && await crew.girl.wear(wearing.girl) === false) wearing.girl = { ...crew.girl.outfit };
  tell('Planting the hills', .7); await rest(); sheetT = bakePlants(R, c); const P = new Path(c), w = new World(R, P, c, sheetT.texture, mirror, res, lite, landT), wet = soak(P);
  tell('Letting it rain', .9); await rest(); const g = new Game(P, c); if (!me) { for (const w of [who, other()]) arrive(w, P); me = crew[who]; foe = crew[other()]; } use(race = { path: P, world: w, game: g, things: new Things(g, P), wetAt: wet }); drawMap(); busy = false; if (!first) $('load').classList.add('off'); again(true); if (play === 'endless') ready(); tell('', 1); R.compile(scene, C);
}
// the race and the road without an end are two stages under one sky, and only one of them is in the picture
function use(st) { if (world) scene.remove(world.group, things.group); ({ path, world, game, things, wetAt } = st); scene.add(world.group, things.group); me.path = foe.path = path; }
// the road without an end is built when it is first asked for, and then used again for every ride: each one gets a road of its own
function ready() {
  if (!race || wild?.set) return; if (!wild) { const P = new Endless(course), w = new World(R, P, course, sheetT.texture, mirror, res, lite, landT), g = new Game(P, course), wet = puddles(P); wild = { path: P, world: w, game: g, things: new Things(g, P), wetAt: wet.at, wet }; }
  const { path: P, world: w } = wild, first = !w.chunks.length; P.restart(window.__seed ?? (Math.random() * 2 ** 31 | 0)); w.restart(); w.grow(START, FAR); wild.game.reset(); wild.wet.clear(); if (first) for (const g of [w.group, wild.things.group]) R.compile(g, C, scene); wild.set = true;
}
function again(title) { shot = 0; game.fair = !title; game.reset(); if (title) for (const c of game.cars) c.off = true; things.reset(game); me.reset(); foe.reset(); specks.list.length = 0; hintJ = hintS = false; for (const id of ['end', 'crash', 'hold']) $(id).classList.add('off'); paused = false; pop(''); held = null; veil = 0; shown = 0; best = record(course, 'p'); beaten = 0; flash = title ? 1 : .55; if (!title) { game.opening = false; mode = 'ride'; dress('ride'); phone?.begin(); if (!store.get('rode')) $('tip').classList.remove('off'); } }
function title() { mode = 'title'; if (later) { use(race); choose(later); later = null; } use(race); again(true); game.opening = true; dress('title'); $('tip').classList.add('off'); frameOffset(); cards(); }
function start() { if (busy || shop || net.on) return; if (phone && !phone.first(start)) { snd.wake(); return; } begin(); }
function begin() { snd.wake(); snd.quiet(false); if (play === 'endless') { ready(); wild.set = false; use(wild); } else use(race); again(false); frameOffset(); }
const dress = n => { document.body.className = n + (n !== 'title' && game?.endless ? ' endless' : '') + (net?.on ? ' friends' : ''); };
// race or endless: chosen on the opening picture, remembered for the next visit
function setMode(m) { play = m === 'endless' ? 'endless' : 'race'; store.set('mode', play); cards(); if (play === 'endless' && !busy && mode === 'title') setTimeout(() => { if (play === 'endless' && mode === 'title' && !busy) ready(); }, 60); }

// ---------- skater & board: the ride goes on behind the screen, and the camera comes close to what is being chosen
// somebody steps in: the third skater is only fetched when she is asked for
// until the player dresses Sora, she wears on each road what suits it
// (a board, wheels, skin or hair of her own choice stay with her from road to road, without the clothes of the road she chose them on)
const OWN = ['skin', 'style', 'hair', 'streak', 'deck', 'wheel', 'glow']; let wish = false; function suit(c) { if (!wish && !store.get('look2-girl')) wearing.girl = sane('girl', { ...(LOOKS.girl.find(l => l.name === c.look) || LOOKS.girl[0]).o, ...store.get('own-girl') }); }
function arrive(w, P = path) { crew[w] = new Rider(w, P, wearing[w]); scene.add(crew[w].group); }
async function call(w) { if (crew[w]) return true; try { await people(() => {}, wearing, [w]); } catch (e) { return false; } if (!crew[w]) { arrive(w); crew[w].group.visible = false; } return true; }
async function pick(w) { if (!await call(w) || !await call(w === 'ren' ? 'girl' : 'ren')) return false; if (mode === 'title') choose(w); else later = w; return true; }
let later = null;   // she came while somebody was riding: she steps in when the menu is back
function choose(w) { for (const k in crew) crew[k].group.visible = false; who = w; store.set('who', w); me = crew[who]; foe = crew[other()]; me.path = foe.path = path; me.group.visible = true; me.thin(0); me.reset(); foe.reset(); }
const locker = new Locker($('shop'), { who: () => who, look: w => wearing[w], tick: () => { snd.wake(); snd.play('tick'); }, pick, focus: t => { shop = t; eye.az = null; flipT = 1.6; }, done: () => leave(),
  save: async (w, o) => { const was = wearing[w], now = wearing[w] = sane(w, o), own = w === 'girl' && !wish && !store.get('look2-girl') && Object.keys(now).every(k => OWN.includes(k) || now[k] === was[k]); if (w === 'girl' && !own) wish = true; const ok = await crew[w].wear(now); if (ok) own ? store.set('own-girl', { ...store.get('own-girl'), ...Object.fromEntries(OWN.filter(k => now[k] !== was[k]).map(k => [k, now[k]])) }) : store.set('look2-' + kept_(w), now); else if (ok === false && wearing[w] === now) wearing[w] = { ...crew[w].outfit }; return ok; } });
function enter() { if (busy || mode !== 'title') return; snd.wake(); snd.play('tick'); eye.on = 0; dress('title shop'); locker.open(); }
function leave() { if (!shop) return; snd.play('tick'); shop = null; dress('title'); if (net.on) { net.show(); net.changed(); return; } cards(); $('ride').focus({ preventScroll: true }); }
// what each page of the screen looks at: degrees round from behind, degrees up, metres of height and width to show, metres above the board
const VIEWS = { look: [152, 4, .50, .44, 'head', -.03], hat: [146, 9, .56, .48, 'head', .02], top: [150, 6, 1.30, 1.15, 'pel', .22], leg: [140, 6, 1.20, .95, 'pel', -.36], feet: [128, 13, .62, .80, 'deck', .10], board: [104, 3, 1.15, 1.15, 'deck', .26] };
const eye = { az: null, el: 0, d: 3, spin: 0, on: 0, at: new THREE.Vector3(), grab: null }; let flipT = 0;
function fitting(dt) {
  const [az, el, H, W, at, up] = VIEWS[shop], w = innerWidth, h = innerHeight, wide = w > h * 1.1, tan = Math.tan(17 * D2R), fv = wide ? .90 : (h - min(h * .56, 620) - 10) / h * .92, fh = wide ? (w - min(452, w * (h > 520 ? .46 : .54)) - 20) / w * .9 : .94, d = max(H / (2 * tan * fv), W / (2 * tan * (w / h) * fh));
  if (eye.az === null) { eye.az = az; eye.el = el; eye.spin = 0; } if (!eye.on) { eye.d = d; eye.yaw = eye.az; eye.pitch = eye.el; } const first = !eye.on, k = first ? 1 : 1 - exp(-7 * dt); if (!eye.grab && !eye.spin && !calm && at === 'pel') eye.az += dt * 16;
  eye.d += (d - eye.d) * k; eye.yaw += (eye.az - eye.yaw) * k; eye.pitch += (eye.el - eye.pitch) * k; eye.on = 1;
  const b = game.b, q = path.place(b.s, b.u, 0), c = new THREE.Vector3(q.x, q.y + (b.y || 0) + up, q.z); if (at !== 'deck') { c.copy(at === 'head' ? me.headW : me.pelW); c.y += up; } c.x -= q.x; c.y -= q.y; c.z -= q.z; eye.at.lerp(c, first ? 1 : 1 - exp((at === 'pel' ? -10 : -20) * dt)); c.copy(eye.at).add(q);
  const a = path.at(b.s).h + eye.yaw * D2R, e = eye.pitch * D2R, x = c.x - sin(a) * cos(e) * eye.d, z = c.z + cos(a) * cos(e) * eye.d; C.position.set(x, max(c.y + sin(e) * eye.d, path.ground(x, z, b.s).y + .14), z); C.up.set(0, 1, 0); C.lookAt(c); C.fov = 34; C.updateProjectionMatrix(); C.updateMatrixWorld();
}
$('c').addEventListener('pointerdown', e => { if (!shop) return; eye.grab = { x: e.clientX, y: e.clientY, id: e.pointerId }; eye.spin = 1; try { $('c').setPointerCapture(e.pointerId); } catch (_) { } });
$('c').addEventListener('pointermove', e => { const g = eye.grab; if (!g || g.id !== e.pointerId) return; eye.az -= (e.clientX - g.x) * .45; eye.el = clamp(eye.el + (e.clientY - g.y) * .2, -4, 50); g.x = e.clientX; g.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) $('c').addEventListener(n, () => { eye.grab = null; });

// ---------- keys and thumbs
const key = {}; let jumpQ = 0, hintJ = false, hintS = false;
keys.setup({ store, tick: () => { snd.wake(); snd.play('tick'); } });
let goQ = false; const go = () => { if (mode === 'title') start(); else if (mode === 'crash' && crashT > .3) goQ = true; else if (mode === 'done' && doneT > 1.2) start(); };
function pause(v = !paused) { if (net?.on) { if (mode === 'ride' || mode === 'crash') net.menu(!net.held2); return; } if (mode !== 'ride') return; paused = v; $('hold').classList.toggle('off', !v); document.body.classList.toggle('held', v); snd.quiet(v); if (!v) phone?.begin(); }
addEventListener('keydown', e => { if (!$('picker').hidden) { if(e.code==='Escape') showPicker(false); return; } if (e.target.tagName === 'INPUT' || !$('mobilePanel').hidden) return; if (net?.on && !shop && (net.lobby || e.code === 'Enter' || ['a', 'q'].includes(keys.act(e.code)) || mode === 'done')) return; if (e.repeat && e.code === 'Enter') { e.preventDefault(); return; } if (shop) { if (e.code === 'Escape') { e.preventDefault(); leave(); } return; } const k = keys.act(e.code); if (e.metaKey || e.ctrlKey || e.altKey) return; const enter = e.code === 'Enter' || e.code === 'Space'; if (enter && (mode !== 'ride' || paused) && document.activeElement?.matches(':is(button,a):focus-visible:not(#pz)')) return; if (k || enter) e.preventDefault(); if (e.repeat) return;
  if (paused) { if (k === 'p' || enter && !['a', 'q', 'm'].includes(k)) { pause(false); return; } if (!['a', 'q', 'm'].includes(k)) return; }
  if (k) key[k] = true; if (mode === 'title' && ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) { snd.play('tick'); setMode(play === 'race' ? 'endless' : 'race'); return; } if (mode === 'title') { const i = COURSES.indexOf(course), w = { ArrowLeft: 'l', ArrowRight: 'r' }[e.code] || k; if ((w === 'l' || w === 'r') && !busy) { snd.play('tick'); load(COURSES[(i + (w === 'r' ? 1 : COURSES.length - 1)) % COURSES.length]).then(title); } } if (k === 'j' && mode === 'ride') jumpQ = .16; if (e.code === 'Space' && mode !== 'ride') { if (k) key[k] = false; go(); return; } if (e.code === 'Enter') go(); if (k === 'a' && mode !== 'title' && mode !== 'load') start(); if (k === 'q' && mode !== 'load' && mode !== 'title' && (mode !== 'ride' || paused)) { snd.quiet(false); title(); } if (k === 'p') pause(); if (k === 'm') sound(); });
addEventListener('keyup', e => { const k = keys.act(e.code); if (k) key[k] = false; if (e.key === 'Meta') for (const n in key) key[n] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; if (mode === 'ride' && !window.__keep && !net?.on) pause(true); });
let muted = store.get('mute') || false; const sound = () => { muted = !muted; store.set('mute', muted); snd.mute(muted); if (!muted) snd.wake(); $('snd').textContent = muted ? 'Sound off' : 'Sound on'; }; $('snd').onclick = sound; snd.mute(muted); $('snd').textContent = muted ? 'Sound off' : 'Sound on';
addEventListener('click', e => { if (e.detail && document.activeElement?.tagName !== 'INPUT') document.activeElement?.blur?.(); }); $('ride').onclick = start; $('shopb').onclick = enter; $('again').onclick = start; $('retry').onclick = start; for (const b of document.querySelectorAll('.menu')) b.onclick = () => { snd.quiet(false); if (net.on) { net.menu(false); if (net.room?.host) net.home(); else net.leave(); return; } title(); }; $('go').onclick = () => { if (net.on) net.menu(false); else pause(false); }; $('over').onclick = start; $('pz').onclick = () => pause(true); $('pz').onpointerdown = e => { if (e.pointerType !== 'mouse') { e.preventDefault(); pause(true); } };
document.addEventListener('visibilitychange', () => { if (window.__keep) return; if (document.hidden) { if (mode === 'ride' && !net?.on) pause(true); else snd.quiet(true); } else if (!paused) snd.quiet(false); });
$('crash').addEventListener('pointerdown', e => { if (coarse && !e.target.closest('button,a')) go(); });
for (const b of document.querySelectorAll('#modes button')) b.onclick = () => { snd.play("tick"); pendingMode=b.dataset.m; cards(); };
// the best time (t) or the best endless score (p) on a road. anything else that was stored there is ignored
const record = (c, f) => { const t = store.get((f === 't' ? 'best2-' : 'endless-') + c.id); return t && Number.isFinite(t[f]) ? t : null; };
let pendingCourse=null, pendingMode;
function showPicker(open) {
  pendingCourse=open ? course : null; pendingMode=play;
  $('picker').hidden=!open;
  $('landing').hidden=open;
  cards();
}
$('routes').onclick=$('now').onclick=()=>showPicker(true);
$('returnHome').onclick=()=>showPicker(false);
$('applyRoute').onclick=async()=>{
  if(busy) return;
  const selected=pendingCourse; const nextMode=pendingMode;
  showPicker(false);
  if(nextMode!==play) setMode(nextMode);
  if(selected && selected!==course) { await load(selected); title(); }
};
function cards(){
  const raceName='Race '+NAMES[other()];
  $('mrace').textContent=raceName;
  $('current').textContent=(play==='race'?raceName:'Endless')+'   /   '+course.jp;
  $('currentName').textContent=course.name+'  ›';
  for(const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-pressed',b.dataset.m===(pendingMode||play));
  if($('picker').hidden) return;
  $('roads').replaceChildren(...COURSES.map(c=>{
    const b=document.createElement('button'), img=document.createElement('img'), label=document.createElement('b'), info=document.createElement('span');
    const t=record(c,pendingMode==='race'?'t':'p');
    img.src='frames/auto-'+c.id+'-race.png';img.alt='';
    label.textContent=c.name;
    info.textContent=t?"Best "+(pendingMode==='race'?clock(t.t):num(t.p)):c.say;
    b.append(img,label,info);
    b.setAttribute('aria-pressed',c===(pendingCourse||course));
    b.onclick=()=>{
      pendingCourse=c;
      for(const other of $('roads').children) other.setAttribute('aria-pressed',other===b);
      snd.play('tick');
    };
    return b;
  }));
}
const num = n => Math.round(n).toLocaleString(), far = m => m < 1000 ? floor(max(0, m)) + ' m' : (floor(m / 100) / 10).toFixed(1) + ' km', ridden = s => max(0, s - START * clamp((GATE - s) / (GATE - START)));   // ridden: metres from the start, so that the first gate reads 1.0 km
const clock = t => { t = Math.round(t * 10) / 10; const m = t / 60 | 0, s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };

// ---------- words and numbers
let popT = 0, held = null; const pop = (a, b = '', cls = '') => { const p = $('pop'); if (!a) { p.className = 'hud off'; popT = 0; return; } p.firstChild.textContent = a; p.lastChild.textContent = b; p.className = 'hud ' + cls; p.style.animation = 'none'; p.offsetWidth; p.style.animation = ''; popT = 1.5; };
let shown = 0, best = null, beaten = 0, doneT = 0, crashT = 0, mapF; const say = t => { $('say').textContent = t; };
function drawMap() { const P = [], n = 90, a = {}; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i <= n; i++) { path.at(START + (path.finish - START) * i / n, a); P.push([a.x, a.z]); x0 = min(x0, a.x); x1 = max(x1, a.x); z0 = min(z0, a.z); z1 = max(z1, a.z); } const k = min(104 / (x1 - x0), 172 / (z1 - z0)), ox = 60 - (x0 + x1) / 2 * k, oz = 94 - (z0 + z1) / 2 * k; mapF = (s, el) => { path.at(clamp(s, START, path.finish), a); el.setAttribute('cx', a.x * k + ox); el.setAttribute('cy', a.z * k + oz); }; const d = P.map(p => (p[0] * k + ox).toFixed(1) + ',' + (p[1] * k + oz).toFixed(1)).join(' '); for (const e of document.querySelectorAll('#map polyline')) e.setAttribute('points', d); mapF(path.finish, $('mf')); }
const WHY = { edge: ['Off the edge!', 'Cross the white line and you fall'], fast: ['Too fast!', coarse ? 'Let go on the right, or drift through the bend' : 'Let go of {t}, or slide through the bend'], cut: ['Cut it too close!', 'Your wheels caught the inside edge'], landed: ['Bad landing!', 'You came down past the white line'], car: ['Crash!', 'Watch for traffic in both lanes'], barrier: ['Wipeout!', 'Jump the barrier or go around'], rock: ['Wipeout!', 'Jump the rock or go around'] };
Object.assign(WHY, WORDS);
function events() {
  for (const e of game.events) { const [n] = e; if (mode === 'title') { continue; }
    if (n === 'points') { let [, name, p, k, kind] = e; if (game.b.air) { held = { name, p: p + (held?.p || 0), kind }; snd.play('points', k); continue; } if (held && kind === 'trick') { name = held.name; p += held.p; } held = null; if (name === 'Past Ren') name = 'Past ' + NAMES[other()]; pop(name, '+' + p.toLocaleString() + (k > 1 ? '  ×' + k : ''), kind); snd.play('points', k); } else if (n === 'edge') { if (popT < .4) pop('Careful!', 'that’s the edge', 'warn'); }
    else if (n === 'gate') { pop('Gate ' + e[1], '+' + num(e[2]), 'trick'); snd.play('finish'); }
    else if (n === 'crash') { const v = game.crash; me.tumble(v.vel, v.spin, v.s); snd.play('crash'); mode = 'crash'; dress('crash'); const w = WHY[e[1]] || WHY.edge; pop(''); $('cw').textContent = w[0]; $('cy').textContent = (course.snow ? w[1].replace('white line', 'orange line') : w[1]).replace('{t}', keys.name('t')); if (game.endless) tally(ridden(v.s)); else if (net.racing) { net.menu(false); $('cs').textContent = 'Back on the board in a moment'; } else $('cs').textContent = num(game.score) + ' points, ' + Math.round(clamp((v.s - START) / (path.finish - START)) * 100) + '% of the way down'; $('tip').classList.add('off'); burst(v); crashT = 0; goQ = false; say(w[0] + ' ' + (game.endless ? num(game.score) + ' points.' : $('cy').textContent)); }
    else if (n === 'finish' && net.racing) { mode = 'done'; doneT = 0; net.menu(false); dress('done'); snd.play('finish'); say(net.finish() + ' Your time: ' + clock(game.done.t)); }
    else if (n === 'finish') { mode = 'done'; doneT = 0; dress('done'); snd.play('finish'); const d = game.done, b = record(course, 't'), rec = !b || d.t < b.t; if (rec) store.set('best2-' + course.id, { t: d.t, p: Math.round(game.score) }); $('ew').textContent = d.won ? `You beat ${NAMES[other()]}!` : NAMES[other()] + ' won!'; $('et').textContent = clock(d.t); $('etn').textContent = rec ? 'new best time' : 'best ' + clock(b.t); $('ep').textContent = Math.round(game.score).toLocaleString(); $('epn').textContent = d.bonus ? 'points, ' + d.bonus.toLocaleString() + ' for a fast time' : 'points'; $('en').textContent = game.jumps; $('enn').textContent = game.jumps === 1 ? 'trick landed' : 'tricks landed'; say($('ew').textContent + ' Your time: ' + clock(d.t)); store.set('rode', 1); }
    else snd.play(n, 1); if (n === 'land') splash(1); if (n === 'pop') { splash(.5); hintJ = true; if ($('pop').className.includes('warn')) pop(''); } }
  game.events.length = 0;
}
// the end of a ride without an end: what she made of it, and what there is to beat
function tally(d) {
  const p = Math.round(game.score), old = record(course, 'p'), rec = !old || p > old.p; if (rec) store.set('endless-' + course.id, { p, d: Math.round(d) }); if (d > 600) store.set('rode', 1);
  $('rp').textContent = num(p); $('rpn').textContent = rec ? 'New best!' : 'points'; $('rpn').className = rec ? 'new' : ''; $('rd').textContent = far(d); $('rt').textContent = game.jumps; $('rtn').textContent = game.jumps === 1 ? 'trick landed' : 'tricks landed'; $('rb').textContent = old ? num(old.p) : ''; $('rbn').textContent = rec ? 'best before' : 'best score'; $('rb').parentNode.hidden = !old;
}
// ---------- water, dust and petals
// where the road is wet: asked of the graphics chip once per road, metre by metre, so that spray flies exactly where the puddles are drawn
let wetAt = () => 0; const LANES = 19;
const soaker = w => { const P = new Float32Array(w * LANES * 4), T = new THREE.DataTexture(P, w, LANES, THREE.RGBAFormat, THREE.FloatType), rt = new THREE.WebGLRenderTarget(w, LANES, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2), M = mat({ depthTest: false, depthWrite: false, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: COMMON_F + WETNESS + 'uniform highp sampler2D uP;void main(){gl_FragColor=vec4(wetness(texelFetch(uP,ivec2(gl_FragCoord.xy),0).xy));}', uniforms: { uP: { value: T } } }), q = new THREE.Mesh(g, M), o = {}; q.frustumCulled = false; s.add(q);
  return { rt, draw(path, s0) { for (let i = 0; i < w; i++) for (let k = 0; k < LANES; k++) { path.place(s0 + i, (k - 9) * .5, 0, o); P[(k * w + i) * 4] = o.x; P[(k * w + i) * 4 + 1] = o.z; } T.needsUpdate = true; R.setRenderTarget(rt); R.render(s, C); }, drop() { for (const x of [T, rt, g, M]) x.dispose(); } }; };
const lane = u => clamp(Math.round(u * 2) + 9, 0, LANES - 1);
function soak(path) {
  const n = Math.ceil(path.finish) + 320, px = new Uint8Array(n * LANES * 4), S = soaker(n); S.draw(path, 0); R.readRenderTargetPixels(S.rt, 0, 0, n, LANES, px); R.setRenderTarget(null); S.drop();
  const wet = new Uint8Array(n * LANES); for (let i = 0; i < wet.length; i++) wet[i] = px[i * 4]; return (s, u) => wet[lane(u) * n + clamp(Math.round(s), 0, n - 1)] / 255;
}
// on the road without an end the same question is asked a hundred metres at a time, a little ahead of her, and nobody waits for the answer: it is picked up a few pictures later
function puddles(path) {
  const N = 100, gl = R.getContext(), known = new Map(); let S = null, asked = [];
  return { at: (s, u) => { s = Math.round(s); const w = known.get(floor(s / N)); return w ? w[lane(u) * N + s - floor(s / N) * N] / 255 : 0; }, clear() { known.clear(); for (const a of asked) { gl.deleteSync(a.sync); gl.deleteBuffer(a.b); } asked = []; }, drop() { this.clear(); S?.drop(); S = null; },
    step(s) {
      const i = floor(s / N); if (known.has(i - 2)) known.delete(i - 2);
      if (asked.length) { const a = asked[0], q = gl.clientWaitSync(a.sync, 0, 0); if (q === gl.TIMEOUT_EXPIRED) return; if (q !== gl.WAIT_FAILED) { const px = new Uint8Array(N * LANES * 4), w = new Uint8Array(N * LANES); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, a.b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); for (let k = 0; k < w.length; k++) w[k] = px[k * 4]; known.set(a.i, w); } gl.deleteSync(a.sync); gl.deleteBuffer(a.b); asked.shift(); return; }
      for (const k of [i, i + 1, i - 1]) if (k >= 0 && !known.has(k)) { S = S || soaker(N); path.from(path.frame(k * N), () => S.draw(path, k * N)); const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, N * LANES * 4, gl.STREAM_READ); gl.readPixels(0, 0, N, LANES, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); asked.push({ i: k, b, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) }); gl.flush(); R.setRenderTarget(null); return; }
    } };
}
const WHITE = hex('#f4fbff'), DROP = [hex('#dff4ff'), hex('#a9dcf6'), WHITE], DUST = [hex('#d9cfc4'), hex('#c4bcc0')]; let wetNow = 0, acc = 0, petal = 0, wakeT = 0, wakeN = 0, ringT = 0, mistT = 0, carT = 0; const rnd = (a = 1) => (Math.random() - .5) * 2 * a;
const drop = (p, f, r, v, k, up) => { const big = Math.random() ** 4; specks.add({ x: p.x + r.x * rnd(.10), y: p.y + .04, z: p.z + r.z * rnd(.10), vx: f.x * v * k + r.x * rnd(1.5), vy: up * (.35 + Math.random() * .9), vz: f.z * v * k + r.z * rnd(1.5), size: .0020 + Math.random() * .0032 + big * .0065, stretch: .010, life: .30 + Math.random() * .34, c: DROP[Math.random() * 3 | 0], a: .92, floor: p.y - .02 }); };
// how the road leans under a place: metres up per metre along x and z, so that rings lie flat on the water and spray keeps to the hill
const lean = (s, u) => { const a = path.place(s + .6, u, 0), b = path.place(s - .6, u, 0), c = path.place(s, u + .3, 0), d = path.place(s, u - .3, 0), k = (a.y - b.y) / ((a.x - b.x) ** 2 + (a.z - b.z) ** 2), q = (c.y - d.y) / ((c.x - d.x) ** 2 + (c.z - d.z) ** 2); return { x: (a.x - b.x) * k + (c.x - d.x) * q, z: (a.z - b.z) * k + (c.z - d.z) * q }; };
const ring = (q, l, size, grow, life, a) => specks.add({ x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, k: 5, nx: l.x, nz: l.z, size, grow, life, a, rot: Math.random() * 6, c: WHITE });
const mist = (q, l, vx, vz, size, a, life = .75) => specks.add({ x: q.x + rnd(.12), y: q.y + size * .5, z: q.z + rnd(.12), vx: vx + rnd(.4), vy: l.x * vx + l.z * vz + .25, vz: vz + rnd(.4), g: 0, drag: 1.3, k: 6, cell: 24 + (Math.random() * 8 | 0), size, grow: 2.2, life, a, rot: rnd(3), c: WHITE });
// a sheet of water: leaves the wheel at q, points along o, is carried along with vx, vz
const sheet = (q, l, vx, vz, o, size, life, a = 1) => specks.add({ x: q.x, y: q.y + .015, z: q.z, vx, vy: l.x * vx + l.z * vz, vz, g: 1.2, drag: .8, k: 3, cell: 16 + (Math.random() * 8 | 0), size, grow: .75, life, a, rot: rnd(.12), o, c: WHITE });
function splash(k) { const b = game.b, q = path.place(b.s, b.u), f = me.fw, r = { x: cos(q.h), z: sin(q.h) }; if (!f) return; if (wetNow > .3) { const l = lean(b.s, b.u), v = b.v * .74, vx = f.x * v, vz = f.z * v, vy = l.x * vx + l.z * vz;
    specks.add({ x: q.x, y: q.y - .02, z: q.z, vx, vy, vz, g: 0, drag: .5, k: 4, size: .26 + .30 * k, life: .46 + .14 * k, a: .45 + .45 * k, rot: Math.random() < .5 ? 1 : -1, c: WHITE });
    for (const e of [-1, 1]) for (let i = 0; i < (k > .8 ? 3 : 1); i++) sheet({ x: q.x + r.x * e * .1 - f.x * i * .18, y: q.y, z: q.z + r.z * e * .1 - f.z * i * .18 }, l, vx, vz, { x: r.x * e - f.x * (.1 + .5 * i), y: .42 + .25 * Math.random(), z: r.z * e - f.z * (.1 + .5 * i) }, .26 + .34 * k * (.7 + .5 * Math.random()), .34 + .16 * Math.random());
    for (let i = 0; i < 70 * k; i++) { const a = Math.random() * 6.28, w = .8 + Math.random() * 2.4; drop(q, { x: 0, z: 0 }, r, 0, 0, 1.4 + 2.6 * k); const p = specks.list.at(-1); p.vx = vx + cos(a) * w; p.vz = vz + sin(a) * w; p.vy += vy; p.life = .55 + Math.random() * .3; }
    ring(q, l, .16, 5 * k + 1.5, .9, .8); ring(q, l, .07, 6 * k + 1.5, 1.2, .6); for (let i = 0; i < 4 * k; i++) mist(q, l, vx * .9, vz * .9, .20 + .16 * k, .34);
  } else for (let i = 0; i < (course.snow ? 26 : 9) * k; i++) puffAt(q, f, .62, course.snow ? .06 : .045, course.snow ? WHITE : null); }
const puffAt = (q, f, k, s, c) => specks.add({ x: q.x + rnd(.2), y: q.y + .06 + s * .9, z: q.z + rnd(.2), vx: f.x * game.b.v * k + rnd(.8), vy: .35 + Math.random() * .6, vz: f.z * game.b.v * k + rnd(.8), g: -.2, drag: 2.4, size: s * (1.8 + Math.random() * 1.8), grow: 2.6, life: .5 + Math.random() * .5, k: 6, cell: 24 + (Math.random() * 8 | 0), rot: rnd(3), a: s > .04 ? .50 : .24, stretch: 0, c: c || DUST[Math.random() * 2 | 0] });
const LEAF = () => (course.snow ? [WHITE, WHITE, WHITE] : course.grass.slice(1).map(hex)); function burst(v) { const q = path.place(v.s, v.u), f = me.fw; const wet = wetNow > .3, off = abs(v.u) > 3.6; for (let i = 0; i < 26; i++) { if (wet) for (let j = 0; j < 3; j++) drop(q, f, { x: cos(q.h), z: sin(q.h) }, game.b.v, .3 + Math.random() * .6, 3.4); else if (i < 16) puffAt(q, f, .2 + Math.random() * .6, .085); if (!off) continue; const c = LEAF()[Math.random() * 3 | 0]; specks.add({ x: q.x + rnd(.4), y: q.y + .2, z: q.z + rnd(.4), vx: f.x * v.vel.length() * .5 + rnd(3), vy: 1.5 + Math.random() * 3.5, vz: f.z * v.vel.length() * .5 + rnd(3), g: 5, drag: 1.4, size: .03 + Math.random() * .04, life: 1.6, k: 2, a: 1, stretch: 0, c }); } }
function fly(dt) {
  const b = game.b, q = path.place(b.s, b.u, 0), f = me.fw; if (!f) return; const r = { x: cos(q.h), z: sin(q.h) }; wetNow = wetAt(b.s, b.u); world.roadMat.uniforms.uRide.value.set(q.x, q.z, b.air || game.crash ? 0 : 1, 0);
  if (!game.crash && !b.air && b.v > 4) { const wet = wetNow > .3, s = b.slide, n = b.v; if (!wet) { const sn = course.snow || 0; acc += dt * (s * 34 + sn * (n * .9 + s * 90)); while (acc > 1) { acc--; if (sn) { const e = rnd(.12 + .2 * s) - b.side * s * .25; puffAt({ x: q.x + r.x * e - f.x * .3, y: q.y - .03, z: q.z + r.z * e - f.z * .3 }, f, .62, .026 + .040 * s, WHITE); if (s > .35) { const d = specks.list.at(-1), w = b.side * (1 + Math.random() * 3.5); d.vx -= r.x * w; d.vz -= r.z * w; d.vy += 1.1 * s; d.g = 2.5; } } else puffAt(q, f, .70, .030, WHITE); } } else { const l = lean(b.s, b.u), wheel = (e, a) => ({ x: q.x + f.x * a + r.x * e, y: q.y + (l.x * (f.x * a + r.x * e) + l.z * (f.z * a + r.z * e)), z: q.z + f.z * a + r.z * e });
      acc += dt * (60 + n * 6 + s * 260); while (acc > 1) { acc--; const p = wheel(rnd(.10 + .2 * s), -.28 + .1 * s); drop(p, f, r, n, .62 + .3 * Math.random(), 1.3 + s * 2.2); if (s > .4) { const d = specks.list.at(-1), w = b.side * (1 + Math.random() * 3); d.vx -= r.x * w; d.vz -= r.z * w; } }
      // the wheels lift the water in sheets: two low fans behind her, and one tall wall on the outside of a slide
      wakeT += dt * (9 + n * .55 + s * 16); while (wakeT > 1) { wakeT--; const e = (wakeN++ & 1) ? 1 : -1, k = clamp(n / 24, .25, 1), out = s > .35 ? -b.side : e, big = s * k; sheet(wheel(out * (.08 + .22 * s), s > .35 ? rnd(.25) : -.26), l, f.x * n * (.90 - .12 * s), f.z * n * (.90 - .12 * s), { x: r.x * out * (.55 + s) - f.x * (.95 - .75 * s), y: .20 + .16 * Math.random() + .28 * s, z: r.z * out * (.55 + s) - f.z * (.95 - .75 * s) }, .14 + .19 * k + .42 * big * (.7 + .5 * Math.random()), .20 + .10 * Math.random() + .12 * s, .85); }
      ringT += dt * (5 + n * .28); while (ringT > 1) { ringT--; ring(wheel(rnd(.08), -.2), l, .05 + .03 * Math.random(), 4.2, .8, .36); }
      mistT += dt * max(0, n - 9) * (.55 + s * 1.6); while (mistT > 1) { mistT--; mist(wheel(-b.side * s * .3 + rnd(.1), -.5), l, f.x * n * .62 - r.x * b.side * s * 1.5, f.z * n * .62 - r.z * b.side * s * 1.5, .13 + .14 * s, .16 + .14 * s); } } }
  // what drives through a puddle throws water too
  carT += dt; if (carT > .07) { carT = 0; for (const c of game.cars) { const v = c.now ?? c.v; if (!c.on || c.off || !(v > 4) || abs(c.s - b.s) > 45) continue; const s0 = c.s - c.dir * c.half * .62, p = path.place(s0, c.u, 0); if (wetAt(s0, c.u) < .3) continue; const l = lean(s0, c.u), h = path.at(c.s).h, F = { x: sin(h) * c.dir, z: -cos(h) * c.dir }, R = { x: cos(h), z: sin(h) }; for (const e of [-1, 1]) { const w = { x: p.x + R.x * e * .72, y: p.y, z: p.z + R.z * e * .72 }; w.y += (l.x * R.x + l.z * R.z) * e * .72; sheet(w, l, F.x * v * .9, F.z * v * .9, { x: R.x * e * .5 - F.x, y: .28, z: R.z * e * .5 - F.z }, .28 + .012 * v, .26, .8); if (Math.random() < .6) mist(w, l, F.x * v * .5, F.z * v * .5, .26, .20, .9); } } }
  const rag = game.crash && me.rag; if (rag) { if (rag.jolt > .25) { snd.play('knock', rag.jolt); game.shake = max(game.shake, rag.jolt); } if (rag.v > 3 && Math.random() < dt * 40) { const p = rag.W.pel.x, soft = abs(rag.u) > 4.3; specks.add({ x: p.x + rnd(.3), y: p.y - .05, z: p.z + rnd(.3), vx: rag.W.pel.v.x * .5 + rnd(1.4), vy: 1 + Math.random() * 1.8, vz: rag.W.pel.v.z * .5 + rnd(1.4), g: soft ? 4 : -.2, drag: 1.6, size: soft ? .045 : wetNow > .3 ? .008 : .13 + Math.random() * .12, grow: soft || wetNow > .3 ? 0 : 2.4, life: soft ? 1 : .8, k: soft ? 2 : wetNow > .3 ? 0 : 6, cell: 24 + (Math.random() * 8 | 0), rot: rnd(3), a: soft ? 1 : wetNow > .3 ? .8 : .42, stretch: 0, c: soft ? LEAF()[Math.random() * 3 | 0] : wetNow > .3 ? DROP[0] : DUST[0] }); } }
  // petals over the city, seeds and leaves elsewhere
  petal += dt * (course.snow ? 0 : course.dark ? 2 : course.props.sakura ? 34 : 7) * (lite ? .5 : 1); const cols = course.props.sakura ? ['#ffc9dc', '#ffe3ea', '#f7a3c4'] : ['#f6f9e2', course.grass[3], '#ffffff']; while (petal > 1) { petal--; const d = 5 + Math.random() * 30, p = path.place(b.s + d, rnd(9), .4 + Math.random() * 5); specks.add({ x: p.x, y: p.y, z: p.z, vx: rnd(1.2) + 1.2, vy: -.3 - Math.random() * .5, vz: rnd(1.2), g: 0, drag: .1, size: course.props.sakura ? .035 + Math.random() * .025 : .016 + Math.random() * .018, life: 4, k: 2, a: 1, stretch: 0, c: hex(cols[Math.random() * 3 | 0]) }); }
}

// ---------- one picture
const Rf = new THREE.Matrix4(), VP = new THREE.Matrix4(), tmp = new THREE.Vector4(), cp = new THREE.Vector3();
let shot = 0;
function reflect() {
  if (lite && shot++ % phone.q.nth) return;
  if (world.dry) return;   // nothing up there mirrors anything
  const p = path.at(game.crash ? me.rag?.s ?? game.b.s : game.b.s + 2), f = new THREE.Vector3(sin(p.h), -p.g, -cos(p.h)).normalize(), r = new THREE.Vector3(cos(p.h), 0, sin(p.h)), n = new THREE.Vector3().crossVectors(r, f).normalize(), d = -(n.x * p.x + n.y * p.y + n.z * p.z), a = n.x, b = n.y, c = n.z;
  Rf.set(1 - 2 * a * a, -2 * a * b, -2 * a * c, -2 * a * d, -2 * a * b, 1 - 2 * b * b, -2 * b * c, -2 * b * d, -2 * a * c, -2 * b * c, 1 - 2 * c * c, -2 * c * d, 0, 0, 0, 1);
  MC.projectionMatrix.copy(C.projectionMatrix); MC.projectionMatrixInverse.copy(C.projectionMatrixInverse); MC.matrixWorldInverse.multiplyMatrices(C.matrixWorldInverse, Rf); MC.matrixWorld.copy(MC.matrixWorldInverse).invert(); U.uClip.value.set(a, b, c, d + .015); skyInv(MC);
  const all = [world, me, ...pack().map(q => q.rider), things]; for (const o of all) o.mirror(true); specks.mesh.visible = false; const fl_ = flakes.mesh.visible; flakes.mesh.visible = false; R.setRenderTarget(mir); R.render(scene, MC); for (const o of all) o.mirror(false); specks.mesh.visible = true; flakes.mesh.visible = fl_; U.uClip.value.set(0, 1, 0, 1e6); skyInv(C);
}
const skyInv = c => sky.material.uniforms.uInv.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert();
let rush = 0;
// how much Ren stands in the way: close to the lens, or on the line from the lens to her
const bw = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
function between(foe) { const { a, b, c } = bw, B = foe.B[foe.at.mid].elements, G = me.B[me.at.mid].elements, K = foe.K.mid, H = me.K.mid; const put = (v, m, k) => v.set(m[0] * k.x + m[4] * k.y + m[8] * k.z + m[12], m[1] * k.x + m[5] * k.y + m[9] * k.z + m[13], m[2] * k.x + m[6] * k.y + m[10] * k.z + m[14]); put(a, B, K); put(b, G, H); const d = a.distanceTo(C.position); c.copy(b).sub(C.position); const L = c.length(), t = a.clone().sub(C.position).dot(c) / (L * L), off = a.distanceTo(C.position.clone().addScaledVector(c, clamp(t))); return max(sst(2.0, 1.25, d), t > .02 && t < .92 ? sst(.95, .50, off) * .92 : 0); }
// Keep the same visibility decision for both animation and rendering. A hidden
// mobile rider skips cloth and hair updates until the first visible frame.
function rivalVisible() { return mode !== 'title' && !game.endless && game.r.s - game.b.s < 150 && game.r.s - game.b.s > (mode === 'done' ? -40 : -5); }
function draw() {
  if (mode === 'crash' && me.rag) { const t = U.uTime.value, h = draw.held ||= { t: -1, p: C.position.clone(), q: C.quaternion.clone(), o: C.position.clone() }; if (h.t === t && h.o.equals(C.position)) { C.position.copy(h.p); C.quaternion.copy(h.q); } else { h.t = t; h.p.copy(C.position); h.q.copy(C.quaternion); } aside(world, C, me.rag, U.uTime.value); clearly(world, C, me.rag, U.uTime.value); h.o.copy(C.position); }
  if (course.lamps) { const g = game.crash && me.rag; lamps(path, g ? g.s : game.b.s, g ? g.W.pel.x : me.pelW); }
  sunMap?.draw(R, scene, C);
  { const p = mode === 'crash' && me.rag?.W.pel.x; if (p) U.uGap.value.set(p.x, p.y, p.z, CLEAR.value); else U.uGap.value.w = 0; }
  R.info.reset(); skyInv(C); world.update(game.crash ? me.rag?.s ?? game.b.s : game.b.s, FAR); if (net.on) { if (foe) foe.group.visible = false; const L = pack(); for (const q of L) { if (q.rider.group.visible) q.rider.thin(max(between(q.rider), q.ghost ? .45 : 0)); q.rider.shine(R); } me.thin(net.racing && net.ghost > 0 ? .4 * (.5 + .5 * sin(U.uTime.value * 22)) : 0); } else if (foe) foe.group.visible = rivalVisible(); if (!net.on && foe?.group.visible) foe.thin(between(foe)); me?.shine(R); if (!net.on) foe?.shine(R); U.uDot.value = 2 * Math.tan(C.fov * D2R / 2) / 900; U.uCut.value = lite ? .5 : .02; reflect(); U.uCut.value = .02; R.setRenderTarget(main); R.render(scene, C);
  if (world.finish) { if (calm) WHITEN.copy(U.uHaze.value).lerp(WHITE, .35); world.finish(R, main, { rush: calm ? 0 : rush, flash: max(veil, calm ? 0 : flash), veil: WHITEN }); return; }
  lens.draw(main, C, { me, foe: net.on ? (net.close || net.pack[0])?.rider : foe, course, rush: calm ? 0 : rush, flash: max(veil, calm ? 0 : flash), veil: calm ? VEIL.copy(U.uHaze.value).lerp(WHITE, .35) : VEIL.set(1, 1, 1) });
}
let nextHud = 0;
function hud(dt) {
  const b = game.b; nextHud -= dt;
  if (mode === 'ride' && nextHud <= 0) {
    nextHud = .045;
  $('kmh').textContent = Math.round(b.v * 3.6); shown = game.score < shown ? game.score : shown + (game.score - shown) * (1 - exp(-9 * Math.max(dt,.045))); $('pts').textContent = Math.round(shown).toLocaleString(); $('mult').textContent = game.chain > 1 ? '×' + game.chain : ''; if (game.endless) { $('sc').textContent = $('pts').textContent; $('sm').textContent = $('mult').textContent; $('sd').textContent = far(ridden(b.s)); const t = beaten ? 'New best!' : best ? 'Best ' + num(best.p) : ''; if ($('sb').textContent !== t) { $('sb').textContent = t; $('sb').className = beaten ? 'new' : ''; } if (best && !beaten && mode === 'ride' && game.score > best.p) beaten = 1; if (beaten === 1 && popT < .6 && mode === 'ride') { beaten = 2; pop('New best!', num(game.score), 'near'); snd.play('points', 2); } }
  else { $('time').textContent = clock(game.time); const gap = game.r.s - b.s, a = $('gap'); a.textContent = net.racing ? net.hud() : abs(gap) < 1.5 ? 'side by side' : NAMES[other()] + ' ' + Math.round(abs(gap)) + ' m ' + (gap > 0 ? 'ahead' : 'behind'); mapF(b.s, $('me')); if (net.racing) { const L = net.riders; ['mr', 'mr2'].forEach((id, i) => { const m = L[i], e = $(id); e.style.display = m ? '' : 'none'; if (m) { mapF(m.s, e); e.style.fill = ['#ffc531', '#ff6b4a', '#3fd8ff'][m.seat]; } }); } else mapF(game.r.s, $('mr')); }
  }
   $('el').style.opacity = mode === 'ride' && b.u < 0 ? game.edge : 0; $('er').style.opacity = mode === 'ride' && b.u > 0 ? game.edge : 0;
  if (popT > 0 && (popT -= dt) <= 0) $('pop').className = 'hud off';
  if (mode === 'ride' && !store.get('rode')) { if (game.time > 7) $('tip').classList.add('off'); const t = game.things.find(t => !t.gone && t.s > b.s && t.s - b.s < b.v * 1.15 && abs(b.u - t.u) < t.w + .5); if (!hintJ && t) { hintJ = true; pop(coarse ? 'Swipe up!' : 'Press ' + keys.name('j'), 'to flip over it', 'warn'); } const k = abs(path.curve(b.s + b.v * 1.2)); if (!hintS && !b.air && k * b.v * b.v > 7.5 && popT < .5) { hintS = true; pop(coarse ? 'Drift!' : 'Hold ' + keys.name('s'), coarse ? 'hold the left side in the bend' : 'to slide through the bend', 'warn'); } }
}
// the road without an end is kept going: land ahead, puddles ahead, and at every fourth gate the world is measured from a new point. everything in it moves at once, so nothing moves in the picture.
// only the puddles and the colours of the grass, which are painted by place, are other ones from there on: that is what the light under the gate is for
function onward(dt) {
  const s = game.b.s, d = path.turn(s); if (d) {
    world.shift(d); for (const p of specks.list) { p.x += d.x; p.y += d.y; p.z += d.z; if (p.floor !== undefined) p.floor += d.y; } for (const it of things.items) if (it.fly) it.m.position.add(d);
    const S = me.fl; if (S) for (const p of [S.head, S.pel, ...(S.s || []).map(q => q.x)]) p?.add?.(d); else me.fresh = true; C.position.add(d); game.cam.l?.add(d); }
  world.grow(s, FAR); wild.wet.step(s); const g = Math.round(s / GATE) * GATE, x = g - s, big = g % SPAN === 0; if (g && x > -1.5) veil = max(veil, big && !game.b.leap ? .94 * sst(calm ? 22 : 13, 0, x) : calm ? 0 : .30 * sst(8, 0, x));
}
export function tick(dt, drawIt = true) {
  if (busy || !game) return; const b = game.b, inp = mode === 'title' ? { ...autopilot(b, game), tuck: false } : { steer: (key.r ? 1 : 0) - (key.l ? 1 : 0), slide: !!key.s, tuck: !!key.t, jump: jumpQ > 0 }; if (phone && mode === 'ride') { inp.steer = clamp(inp.steer + phone.step(dt), -1, 1); inp.hold = phone.hold; } if (window.__bot && mode === 'ride') Object.assign(inp, autopilot(b, game), window.__bot === true ? {} : window.__bot); jumpQ = max(0, jumpQ - dt); if (shop === 'board' && !calm) { flipT += dt; if (flipT > 2.6 && !b.air && b.slide < .1) { flipT = 0; inp.jump = true; } }
  if (mode === 'title' && (b.s > path.finish - 80 || game.crash)) again(true); if (mode === 'done') { const was = doneT; doneT += dt; if (was < 1.3 && doneT >= 1.3) $(net.racing ? 'place' : 'end').classList.remove('off'); if (doneT > 22 && net.racing) { const e = net.tick(net.dt || dt); net.traffic(e); net.tell(e, inp); net.ride(dt, 0); return; } if (doneT > 25 && !net.racing) { snd.ride(b, wetNow, true); return; } }
  if (mode === 'crash') { const was = crashT; crashT += dt; if (was < .65 && crashT >= .65) $('crash').classList.remove('off'); if (net.racing && crashT > 1.9) { net.rise(); goQ = false; $('crash').classList.add('off'); mode = 'ride'; dress('ride'); flash = .5; } else if (goQ && crashT > .75) { goQ = false; start(); return; } }
  // time thickens a little at the top of a jump, and in the first moment of a fall
  const held_ = net.racing && net.held2; if (held_) { inp.steer = 0; inp.slide = inp.tuck = inp.jump = false; } const want = net.racing ? 1 : b.air && !game.crash ? mix(1, shop === 'board' ? .34 : .62, sst(.10, .34, b.air.t) * (1 - sst(.58, .86, b.air.t))) : game.crash ? mix(.34, 1, sst(.15, 1.0, game.crash.t)) : 1; game.slow = ease(game.slow, want, 11, dt); let d = dt * game.slow; U.uTime.value += d; if (net.racing) { const e = net.tick(net.dt || dt); if (net.waiting) inp.jump = false; d = e; if (!game.done) game.time = max(0, net.clock - d); }
  const still_ = net.racing && net.waiting, dv = net.racing ? min(dt, .05) : d; let left = d; while (left > 1e-5) { const h = min(left, 1 / 90); if (b.air && b.air.t < .82) jumpQ = 0; game.step(h, inp); left -= h; events(); if (mode === 'title') game.shake = 0; } b.edgeNoise = game.edge; if (game.endless && mode === 'ride') onward(dt);
  if (game.crash && me.rag) { fence(world, me.rag); world.hold?.(me.rag); }
  const sh = max(b.strain, game.edge); if (game.crash && me.rag) me.sprawl(dv); else me.ride(mode === 'title' ? { ...b.pose(sh), wind: 13 } : still_ ? { ...b.pose(0), v: 0, push: 0 } : b.pose(sh), dv); if (net.on) { net.ride(d, dv); if (net.racing) net.tell(dt, inp); } else if (!game.endless) { foe.group.visible = rivalVisible(); foe.ride(game.r.pose(), d); } things.ground.value.copy(me.ground.value); world.ground.value.copy(me.ground.value); things.update(dv); glow.step(dt, me, pack().map(q => q.rider), course.kind === 'sky'); if (!still_) fly(dv); if (mode !== 'ride') frameOffset(dt); CLEAR.value = mode === 'crash' ? min(1, CLEAR.value + dt * 2) : 0; specks.step(dv); game.camera(dt, C, me, calm, innerHeight > innerWidth); if (shop) fitting(dt); flakes.step(dt, C, !!course.snow); snd.ride(b, wetNow, mode !== 'ride', course.id, game.cars); rush = ease(rush, sst(21, 31, b.v) * (mode === 'ride' ? 1 : 0), 3, dt); flash = max(0, flash - dt * 1.7); veil = max(0, veil - dt * (calm ? 1.1 : 1.8)); hud(dt); if (drawIt) draw(); if (net.on) net.tags(C, (mode === 'ride' || mode === 'title' || mode === 'crash') && !shop);
}
let settled = false, fWas = 0, last = 0, frames = 0, sum = 0;
let sampleStart = 0, sampleState = '', intervals = [];
function measure(t, ms) {
  if (!window.driftMetrics || busy || document.hidden || !['ride','title'].includes(mode)) {
    sampleStart = 0;
    return;
  }
  if (!sampleStart || mode !== sampleState) {
    sampleStart=t; sampleState=mode; intervals.length=0;
    return;
  }
  intervals.push(ms);
  if (t-sampleStart < 1000) return;
  const fps = (1000 * intervals.length / (t-sampleStart)).toFixed(1);
  intervals.sort((a,b)=>a-b);
  const p95 = Math.round(intervals[Math.ceil(intervals.length*.95)-1]);
  const slow = intervals.filter(v=>v > 50).length;
  const resolution = main.width+'x'+main.height;
  const msg = 'mode='+mode+' course='+course.id+' preset='+(desktop?'pc':smooth?'smooth':'auto')+
      ' fps='+fps+' p95ms='+p95+' over50='+slow+' pixels='+resolution+' level='+(desktop?'pc':phone.level);
  $('fpsMeter').textContent = Math.round(+fps)+' FPS  /  '+p95+' ms';
  console.info('DriftFrame:'+msg);
  sampleStart=t; intervals.length=0;
}
function loop(t) { requestAnimationFrame(loop); if (phone && !phone.pass(t)) return; const dt = phone ? phone.even(min(.05, (t - last) / 1000 || .016)) : min(.05, (t - last) / 1000 || .016), ms = t - last; if (net) net.dt = min(.25, (t - last) / 1000 || .016); last = t; if (paused || lost || window.__hold || document.hidden) { sampleStart=0; return; } tick(dt); measure(t,ms);
  if (!busy && mode === 'title' && play === 'race' && !net.on && !shop) game.prepareRace();
   if (lite) { if (!busy && document.visibilityState === 'visible') phone.watch(ms); } else if (!busy && document.visibilityState === 'visible') { sum += dt; if (++frames >= 90) { const f = sum / frames; if (f <= .0235) fWas = 0; else if (scale > .5 && !settled) { if (fWas && f > fWas * .93) { scale /= .84; settled = true; } else { fWas = f; scale *= .84; } size(); } sum = frames = 0; } } }
if (coarse) { phone = new Phone({ store, key, jump: () => { if (mode === 'ride' && !paused) jumpQ = .16; }, size: () => size(), mode: () => paused || busy ? '' : mode, pop: (...a) => pop(...a) }); if (lite) stage.q = () => phone.q; }
addEventListener('resize', size); size();
// a graphics card that was taken away: wait, then paint everything anew
let lost = false; $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (mode === 'ride') pause(true); }); $('c').addEventListener('webglcontextrestored', async () => { while (busy) await rest(); size(); await load(course); snd.quiet(false); title(); if (shop) dress('title shop'); lost = false; });
net = new Friends({ scene, snd, store, path: () => path, game: () => game, world: () => world, me: () => me, course: () => course, busy: () => busy, mode: () => mode, who: () => who, look: () => wearing[who], shopping: () => !!shop, shut: () => { shop = null; }, wardrobe: () => enter(), pop: (...a) => pop(...a), load: i => load(COURSES[i]).then(() => { title(); if (shop) dress('title shop'); }), ride: () => { snd.wake(); snd.quiet(false); game.net = null; use(race); again(false); $('tip').classList.add('off'); frameOffset(); }, menu: () => { $('mr').style.fill = ''; $('mr').style.display = ''; $('mr2').style.display = 'none'; me.thin(0); shop = null; title(); } });
$('mates').onclick = () => { if (busy) return; snd.wake(); if (phone && !phone.first(() => $('mates').onclick())) return; snd.play('tick'); net.host(); };
const invited = () => { const c = location.hash.match(/^#join=([A-Z0-9]+)$/)?.[1]; if (c && isCode(c) && net.room?.code !== c) { if (busy) return setTimeout(invited, 300); if (mode !== 'title') title(); if (shop) { shop = null; dress('title'); } net.join(c); phone?.meet(); } }; addEventListener('hashchange', invited); addEventListener('pagehide', () => net.room?.close());
window.sora = { get net() { return net; },  tick, pick, enter, leave, get shop() { return shop; }, get who() { return who; }, get crew() { return crew; }, get ren() { return foe; }, scene, THREE, draw, sane, dice, LOOKS, wearing, setMode, get play() { return play; }, get world() { return world; }, get things() { return things; }, get wild() { return wild; }, get veil() { return veil; },  get game() { return game; }, get mode() { return mode; }, get girl() { return me; }, C, R, start, title, load: i => load(COURSES[i]).then(title), get path() { return path; }, specks, get wet() { return wetNow; } };
Object.assign(window.sora, { lens, U, get phone() { return phone; } });
(async () => { try { document.fonts?.load?.('40px "Dela Gothic One"').catch(() => { }); await load(course, true); title(); $('load').classList.add('off'); store.set('startingPC', false); window.driftLoaded(); requestAnimationFrame(loop); invited(); } catch (e) { clearTimeout(slowT); $('rescue').hidden = false; console.error(e); tell(/picture|fetch|network|load|\b\d{3}$/i.test(e.message) ? 'A game file could not be read. Restart in Auto.' : 'This browser could not start the game. It needs WebGL 2.', 0); } })();
setupAndroid({ desktop, smooth, store, isCode, leave, pause, title, busy: () => busy, sound: snd });
window.driftWake = () => {
  last = performance.now();
  sampleStart=0; if (!paused && !document.hidden) snd.quiet(false);
};
window.addEventListener('unhandledrejection', () => {
  if (busy) $('rescue').hidden = false;
});

window.driftFocus = active => {
  if (!active) window.driftSleep();
  else window.driftWake();
};
