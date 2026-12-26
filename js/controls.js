// The keys: what each of them does, what they are called on the screen, and the sheet where the player changes them.
// Everything that reads a key or mentions one asks here, so that what is written on the screen is always what works.
export const ACTS = [
  ['l', 'Steer left', ['ArrowLeft', 'KeyA']], ['r', 'Steer right', ['ArrowRight', 'KeyD']], ['t', 'Speed up', ['ArrowUp', 'KeyW']], ['s', 'Slide in corners', ['Space']], ['j', 'Jump', ['KeyJ', 'KeyS', 'ArrowDown'], 'Hold to fly on the Sky circuit'],
  ['e', 'Surge', ['KeyE', 'ShiftLeft', 'ShiftRight'], 'Only on the Sky circuit'], ['p', 'Pause', ['Escape', 'KeyP']], ['a', 'Start again', ['KeyR']], ['q', 'Menu', ['KeyN'], 'When paused or after a ride'], ['m', 'Sound on or off', ['KeyM']]];
const MOST = 3, FIXED = { Escape: 'p' };                // Esc always pauses, so there is always a way out. Enter always means: go
const NAME = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Del', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/' };
const NEVER = /^(Enter|NumpadEnter|Escape|Tab|Meta|OS|Control|Alt|ContextMenu|F\d|Unidentified|CapsLock|$)/;
const $ = id => document.getElementById(id), el = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const plain = () => Object.fromEntries(ACTS.map(([a, , k]) => [a, [...k]])), title = a => ACTS.find(x => x[0] === a)[1];
let map = plain(), code = {}, said = {}, store = null, letters = null, hear = [], open = null, want = null;

// what a key does, or undefined
export const act = c => code[c];
// what a key is called on this keyboard
export const called = c => NAME[c] || said[c] || letters?.get(c)?.toUpperCase() || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
const all = a => [...new Set(map[a].map(called))];
// the first key of an action, for a hint
export const name = a => all(a)[0];
export const changed = f => { hear.push(f); f(); };
export const showing = () => !!open;

function sort() { code = {}; for (const a in map) for (const c of map[a]) code[c] = a; Object.assign(code, FIXED); }
sort();
function keep() { sort(); store?.set('keys', { map, said }); paint(); for (const f of hear) f(); }
// from the last visit. whatever does not look right there is left out, and nothing is left without a key
function load() {
  map = plain(); said = {}; const k = store.get('keys'); if (k?.map && typeof k.map === 'object') { const had = new Set(); for (const [a] of ACTS) { const L = Array.isArray(k.map[a]) ? k.map[a].filter(c => typeof c === 'string' && c.length < 24 && (!NEVER.test(c) || c === 'Escape' && a === 'p') && !had.has(c)).slice(0, MOST) : map[a]; for (const c of L) had.add(c); map[a] = L; } for (const [a, , def] of ACTS) if (!map[a].length) { const c = def.find(c => !had.has(c)); if (!c) { map = plain(); break; } map[a] = [c]; had.add(c); } if (k.said && typeof k.said === 'object') for (const c in k.said) if (typeof k.said[c] === 'string') said[c] = k.said[c].slice(0, 3); } sort();
}
// a key is given to an action, in place of another one or beside the ones it has. it is taken from whatever used it; that action gets the old key if it would be left with none
export function give(a, c, i = map[a].length) {
  const from = code[c], old = map[a][i]; if (NEVER.test(c)) return 'That key cannot be used'; if (from === a) return map[a][i] === c ? '' : called(c) + ' already does that'; let note = '';
  if (from) { const L = map[from], at = L.indexOf(c); if (L.length > 1) { L.splice(at, 1); note = `${called(c)} no longer does “${title(from)}”`; } else if (old && old !== 'Escape') { L[at] = old; note = `Swapped with “${title(from)}”`; } else return `${called(c)} is the only key for “${title(from)}”. Change that one first`; }
  if (old) { map[a][i] = c; map[a] = map[a].filter(k => k === c || called(k) !== called(old)); } else map[a].push(c); keep(); return note || `${called(c)} is now “${title(a)}”`;
}
function take(a, i) { const n = called(map[a][i]), L = map[a].filter(c => called(c) !== n); if (!L.length || FIXED[map[a][i]] === a) return; map[a] = L; keep(); }   // both Shift keys are one on the screen

// ---------- on the screen
// <span data-keys="l r">: the keys of these actions side by side, first the usual pair, then the other one
const caps = names => { const L = names.map(all), n = Math.max(...L.map(k => k.length)), out = []; for (let i = 0; i < n; i++) { if (i) out.push(el('i', '', 'or')); for (const k of L) if (k[i]) out.push(el('kbd', '', k[i])); } return out; };
function paint() { for (const e of document.querySelectorAll('[data-keys]')) e.replaceChildren(...caps(e.dataset.keys.split(' '))); if (open) rows(); }
function rows(focus) {
  const L = $('ctlrows'); L.replaceChildren(...ACTS.map(([a, what, , hint]) => {
    const li = el('li'), t = el('div', 'what'), k = el('div', 'caps'); t.append(el('b', '', what)); if (hint) t.append(el('span', '', hint)); const twice = new Set();
    map[a].forEach((c, i) => { const n = called(c); if (twice.has(n)) return; twice.add(n); const w = el('span', 'cap'), wait = want?.a === a && want.i === i, b = el('button', wait ? 'key wait' : 'key', wait ? 'Press a key' : n); if (FIXED[c] === a) { b.disabled = true; b.title = 'Esc always pauses'; } else { b.setAttribute('aria-label', `${what}: ${n}. Change this key`); b.dataset.at = a + i; b.onclick = () => ask(a, i); } w.append(b); if (all(a).length > 1 && !b.disabled && !wait) { const x = el('button', 'less', '×'); x.setAttribute('aria-label', `${what}: remove ${n}`); x.onclick = () => { want = null; take(a, i); tell(''); $('ctldone').focus({ preventScroll: true }); }; w.append(x); } k.append(w); });
    if (want?.a === a && want.i === map[a].length) k.append(el('button', 'key wait', 'Press a key')); else if (map[a].length < MOST) { const b = el('button', 'more', '+'); b.dataset.at = a + map[a].length; b.setAttribute('aria-label', `${what}: add another key`); b.title = 'Add another key'; b.onclick = () => ask(a, map[a].length); k.append(b); }
    li.append(t, k); return li;
  })); if (focus) L.querySelector(`[data-at="${focus}"]`)?.focus({ preventScroll: true });
}
const tell = t => { $('ctlsay').textContent = t; };
function ask(a, i) { want = want?.a === a && want.i === i ? null : { a, i }; rows(); tell(want ? `Press the key for “${title(a)}”. Esc to cancel` : ''); }
export function show() {
  if (open) return; want = null; open = { from: document.activeElement }; $('ctl').classList.remove('off'); for (const id of ['title', 'hold']) $(id).inert = true; rows(); tell(''); $('ctldone').focus({ preventScroll: true });
}
export function hide() { if (!open) return; const f = open.from; open = want = null; $('ctl').classList.add('off'); for (const id of ['title', 'hold']) $(id).inert = false; f?.focus?.({ preventScroll: true }); f?.blur?.(); }

export function setup(o) {
  store = o.store; load(); const box = $('ctl').firstElementChild, reset = $('ctlreset'); $('ctldone').onclick = () => { o.tick(); hide(); }; reset.onclick = () => { o.tick(); map = plain(); said = {}; want = null; keep(); tell('All keys are back to default'); }; $('ctl').addEventListener('pointerdown', e => { if (!box.contains(e.target)) hide(); }); for (const b of document.querySelectorAll('.setkeys')) b.onclick = () => { o.tick(); show(); };
  // as long as the sheet is open no key reaches the game
  addEventListener('keydown', e => {
    if (!open) return; e.stopImmediatePropagation(); if (!want) { if (e.code === 'Escape') { e.preventDefault(); hide(); } return; } if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; e.preventDefault(); const { a, i } = want; if (e.code === 'Escape') { want = null; rows(a + i); tell(''); return; }
    if (/^(Key|Digit|Bracket|Semicolon|Quote|Comma|Period|Slash|Minus|Equal|Back|Intl)/.test(e.code) && e.key.length === 1) said[e.code] = e.key.toUpperCase(); const note = give(a, e.code, i); if (!/cannot|only key/.test(note)) want = null; rows(want ? 0 : a + i); tell(note);
  }, true);
  // a keyboard of another country has other letters in the same places
  navigator.keyboard?.getLayoutMap?.().then(m => { letters = m; paint(); for (const f of hear) f(); }).catch(() => { }); paint();
}
