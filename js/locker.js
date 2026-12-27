// The "Skater & board" screen: who rides, what they wear, and what is painted on the board. The skater stands in the picture beside it and changes at once.
import { NAMES, KINDS, WHO, SKINS, EYES, STYLES, HAIRS, STREAKS, CLOTHS, BOTTOMS, SHOES, SOCKS, CUFFS, WHEELS, GLOWS, TOPS, PRINTS, LEGS, FEET, HATS, EXTRAS, DECKS, LOOKS, printed, twoTone, dice, paintDeck } from './wardrobe.js';

const TABS = [['look', 'Hair & face'], ['top', 'Top'], ['leg', 'Bottoms'], ['feet', 'Shoes'], ['hat', 'Extras'], ['board', 'Board']];
const SECOND = { varsity: 'Lower half', bomber: 'Lining', shirt: 'Under it', crop: 'Sleeves', breeze: 'Lining' };
// every tab: rows of [title, what it changes, choices, kind, when it is shown]
const ROWS = {
  look: w => [['Hairstyle', 'style', STYLES[w], 'words'], ['Hair colour', 'hair', HAIRS, 'dots'], ['Streaks', 'streak', STREAKS, 'dots'], ['Eyes', 'iris', EYES, 'dots'], ['Skin', 'skin', SKINS, 'dots']],
  top: (w, o) => [['Top', 'top', TOPS[w], 'words'], ['Colour', 'topCol', CLOTHS, 'dots'], [SECOND[o.top] || '', 'topCol2', CLOTHS, 'dots', twoTone], ['Print', 'print', PRINTS, 'words', printed]],
  leg: w => [['Bottoms', 'leg', LEGS[w], 'words'], ['Colour', 'legCol', BOTTOMS, 'dots']],
  feet: () => [['Shoes', 'feet', FEET, 'words'], ['Shoe colour', 'feetCol', SHOES, 'dots'], ['Socks', 'cuff', CUFFS, 'words'], ['Sock colour', 'sock', SOCKS, 'dots']],
  hat: () => [['Hat', 'hat', HATS, 'words'], ['Hat colour', 'hatCol', CLOTHS, 'dots', o => o.hat !== 'none'], ['Also wear', '', EXTRAS, 'flags']],
  board: () => [['Deck', 'deck', DECKS, 'decks'], ['Wheels', 'wheel', WHEELS, 'dots'], ['Wheel glow', 'glow', GLOWS, 'dots']],
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
export class Locker {
  // api: who() look(who) save(who, look) -> promise, pick(who), focus(tab), done(), tick()
  constructor(root, api) {
    this.api = api; this.tab = 'top'; this.root = root; root.textContent = ''; const box = this.box = el('div', 'box'), head = el('div', 'head'), h = el('h2', '', 'Skater & board'); head.append(h); this.people = el('div', 'seg who'); this.people.setAttribute('role', 'group'); this.people.setAttribute('aria-label', 'Choose a skater');
    for (const id of WHO) { const b = el('button'); b.dataset.who = id; b.append(el('b', '', NAMES[id]), el('span', '', KINDS[id])); b.onclick = async () => { if (api.who() === id || this.busy) return; api.tick(); this.busy = id; this.draw(); const slow = setTimeout(() => { this.note.textContent = NAMES[id] + ' is on the way…'; }, 200), ok = await api.pick(id); clearTimeout(slow); this.busy = null; this.note.textContent = ok ? '' : NAMES[id] + ' could not be loaded. Check your connection and try again.'; this.draw(); }; this.people.append(b); }
    this.looks = el('div', 'chips'); this.tabs = el('div', 'tabs'); this.tabs.setAttribute('role', 'tablist'); this.tabs.setAttribute('aria-label', 'What to change'); this.rows = el('div', 'rows'); this.rows.id = 'shoprows'; this.rows.setAttribute('role', 'tabpanel'); this.rows.setAttribute('aria-labelledby', 'tab-top');
    TABS.forEach(([id, name], i) => { const b = el('button', '', name); b.id = 'tab-' + id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'shoprows'); b.dataset.tab = id; b.onclick = () => { api.tick(); this.go(id); }; b.onkeydown = e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.code]; if (!k) return; e.preventDefault(); e.stopPropagation(); const t = TABS[(i + k + TABS.length) % TABS.length][0]; this.go(t); this.tabs.querySelector(`[data-tab=${t}]`).focus(); }; this.tabs.append(b); });
    const foot = el('div', 'foot'); this.ok = el('button', 'main', 'Done'); this.ok.onclick = () => api.done(); this.note = el('span', 'note'); this.note.setAttribute('role', 'status'); foot.append(this.ok, this.note); const mid = this.mid = el('div', 'mid'); mid.append(this.looks, this.tabs, this.rows); box.append(head, this.people, mid, foot); root.append(box);
  }
  open() { this.note.textContent = ''; this.go(this.tab); this.ok.focus({ preventScroll: true }); }
  go(t) { this.tab = t; this.rows.setAttribute('aria-labelledby', 'tab-' + t); this.api.focus(t); this.draw(); this.mid.scrollTop = 0; }
  async set(change) { const w = this.api.who(), o = { ...this.api.look(w), ...change }; this.api.tick(change); const p = this.api.save(w, o); this.draw(); const slow = setTimeout(() => { this.note.textContent = 'Fetching clothes…'; }, 250), ok = await p; clearTimeout(slow); if (ok !== null) this.note.textContent = ok === false ? 'That could not be loaded. Check your connection and try again.' : ''; if (ok === false) this.draw(); }
  draw() {
    const api = this.api, w = api.who(), o = api.look(w), same = p => Object.keys(p).every(k => p[k] === o[k]), hold = document.activeElement?.dataset?.key; for (const b of this.people.children) b.setAttribute('aria-pressed', b.dataset.who === (this.busy || w)); for (const b of this.tabs.children) { const on = b.dataset.tab === this.tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
    this.looks.textContent = ''; this.looks.append(el('span', 'lab', 'Outfits')); for (const l of LOOKS[w]) { const b = el('button', 'chip', l.name); b.dataset.key = 'l' + l.name; b.setAttribute('aria-pressed', same(l.o)); b.onclick = () => this.set(l.o); this.looks.append(b); } const r = el('button', 'chip die', 'Surprise me'); r.dataset.key = 'die'; r.onclick = () => this.set(dice(w)); this.looks.append(r);
    this.rows.textContent = '';
    for (const [title, key, list, kind, when] of ROWS[this.tab](w, o)) {
      if (when && !when(o)) continue; const row = el('div', 'one'); if (kind === 'flags') { const g = el('div', 'words'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', title); for (const x of list) { const b = el('button', 'chip', x.name); b.dataset.key = 'x' + x.id; b.setAttribute('aria-pressed', !!o[x.id]); b.onclick = () => this.set({ [x.id]: o[x.id] ? 0 : 1 }); g.append(b); } row.append(el('p', 'lab', title), g); this.rows.append(row); continue; } const cur = kind === 'dots' ? list[o[key]] : list.find(x => x.id === o[key]), lab = el('p', 'lab', title); lab.append(el('i', '', cur.name)); const g = el('div', kind); g.setAttribute('role', 'group'); g.setAttribute('aria-label', title);
      list.forEach((x, i) => { const v = kind === 'dots' ? i : x.id, b = el('button', kind === 'dots' ? 'dot' : kind === 'decks' ? 'deck' : 'chip'); b.dataset.key = key + v; if (kind === 'dots') { if (x.name === 'None') b.classList.add('no'); else b.style.setProperty('--c', x.two ? `linear-gradient(120deg, ${x.hex} 50%, ${x.two} 50%)` : x.hex); b.setAttribute('aria-label', x.name); b.title = x.name; } else if (kind === 'decks') { b.append(this.small(x.id), el('span', '', x.name)); } else b.textContent = x.name; b.setAttribute('aria-pressed', o[key] === v); b.onclick = () => this.set({ [key]: v }); g.append(b); }); row.append(lab, g); this.rows.append(row);
    }
    if (hold) this.box.querySelector(`[data-key="${CSS.escape(hold)}"]`)?.focus({ preventScroll: true });
  }
  // a little picture of each deck, lying on its side
  small(id) { const S = this.pics ||= {}; if (!S[id]) { const t = paintDeck(id), c = S[id] = document.createElement('canvas'); c.width = 208; c.height = 54; const g = c.getContext('2d'); g.translate(208, 0); g.rotate(Math.PI / 2); g.drawImage(t.image, 0, 0, 54, 208); t.dispose(); } const k = document.createElement('canvas'); k.width = 208; k.height = 54; k.getContext('2d').drawImage(S[id], 0, 0); k.setAttribute('aria-hidden', 'true'); return k; }
}
