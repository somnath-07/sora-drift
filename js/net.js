// Friends on one road: up to three browsers joined directly to each other (WebRTC). Public post offices (the free PeerJS server, and public MQTT message servers
// should that one be out of reach) only carry the first letters, so that they can find each other. From then on everything goes straight from player to player, and nothing about a ride is kept anywhere.
//   control: ordered, never lost, always by way of the host (who is here, which road, off we go)
//   fast:    unordered, never sent twice, straight to everyone (where I am, right now). a lost one is simply replaced by the next
const POST = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.5', AREA = 'soradrift1-', ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:443'] }];
export const SEATS = 3, VERSION = 2;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', word = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => LETTERS[x % LETTERS.length]).join('');
export const isCode = c => typeof c === 'string' && c.length === 8 && [...c].every(x => LETTERS.includes(x));
const PING = 200, PONG = 201, now = () => performance.now();

// a clock that goes on while the page is hidden: browsers slow down the timers of a page nobody looks at, but not those of a worker
let clock = null; const beat = (ms, f) => { let on = true, t = 0, w = null; try { w = new Worker(clock ||= URL.createObjectURL(new Blob(['onmessage=e=>setInterval(()=>postMessage(0),e.data)'], { type: 'text/javascript' }))); w.onmessage = () => on && f(); w.postMessage(ms); } catch (e) { t = setInterval(f, ms); } return () => { on = false; w?.terminate(); clearInterval(t); }; };

// ---------- public message servers (MQTT), a line to each of them. on: up(line), mail(line, bytes), down(line)
const RELAYS = [['wss://broker.emqx.io:8084/mqtt'], ['wss://demo.tbmq.io/mqtt', 'demo']], bytes = s => new TextEncoder().encode(s), sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s))), str = s => { const b = bytes(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (h, b) => { const L = []; let n = b.length; do { let c = n % 128; n = n / 128 | 0; L.push(n ? c | 128 : c); } while (n); const o = new Uint8Array(1 + L.length + b.length); o[0] = h; o.set(L, 1); o.set(b, 1 + L.length); return o; };
const nameOf = async s => [...(await sha('topic ' + s)).slice(0, 14)].map(x => x.toString(16).padStart(2, '0')).join(''), keyOf = async s => crypto.subtle.importKey('raw', await sha('key ' + s), 'AES-GCM', false, ['encrypt', 'decrypt']);
const seal = async (key, x) => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, x)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }, unseal = async (key, d) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12)));
class Line {
  constructor([url, user], topic, on) { Object.assign(this, { url, user, topic, on, live: true, tries: 0 }); this.open(); this.stop = beat(20000, () => { if (this.w.readyState === 1) this.w.send(new Uint8Array([0xc0, 0])); }); }
  open() {
    let w; this.ok = false; try { w = this.w = new WebSocket(this.url, 'mqtt'); } catch (e) { this.w = { readyState: 3, close() { } }; return; } w.binaryType = 'arraybuffer'; let rest = new Uint8Array(0);
    w.onopen = () => w.send(packet(0x10, [...str('MQTT'), 4, this.user ? 0x82 : 2, 0, 60, ...str('sd' + word(14)), ...(this.user ? str(this.user) : [])]));
    w.onmessage = e => { if (!(e.data instanceof ArrayBuffer)) return; const b = new Uint8Array(rest.length + e.data.byteLength); b.set(rest); b.set(new Uint8Array(e.data), rest.length); let p = 0; while (p + 2 <= b.length) { let n = 0, k = 1, q = p + 1, c; do { c = b[q++]; n += (c & 127) * k; k *= 128; } while (c & 128 && q < b.length && k < 3e8); if (c & 128 || q + n > b.length) break; this.got(b[p] >> 4, b.slice(q, q + n)); p = q + n; } rest = b.slice(p); if (rest.length > 70000) w.close(); };
    w.onclose = () => { this.ok = false; if (!this.live) return; this.on.down?.(this); if (++this.tries < 5) setTimeout(() => this.live && this.open(), 1500 * this.tries); };
  }
  got(k, b) { if (k === 2) { if (b[1] === 0) this.w.send(packet(0x82, [0, 1, ...str(this.topic), 0])); } else if (k === 9) { this.ok = true; this.tries = 0; this.on.up?.(this); } else if (k === 3) { const d = b.slice(2 + (b[0] << 8 | b[1])); if (d.length > 28) this.on.mail(this, d); } }
  send(topic, d) { if (this.w.readyState !== 1) return; const t = str(topic), b = new Uint8Array(t.length + d.length); b.set(t); b.set(d, t.length); this.w.send(packet(0x30, b)); }
  close() { this.live = false; this.stop(); this.w.close(); }
}

// ---------- the post office: every letter goes by both ways, and whichever comes first counts
class Post {
  constructor(id, code, on) {
    this.id = id; this.on = on; this.token = word(10); this.live = true; this.tries = 0; this.lines = []; this.had = new Set(); this.n = 0; this.open(); this.stop = beat(5000, () => this.tend()); this.back = () => { if (!document.hidden) this.tend(); }; document.addEventListener('visibilitychange', this.back); addEventListener('online', this.back);
    this.late = setTimeout(() => { if (!this.once) on.down?.(); }, 15000); this.second(code).catch(() => { });
  }
  async second(code) {
    if (!crypto.subtle) return; this.key = await keyOf(code); this.box = 'soradrift/' + await nameOf(code) + '/'; if (!this.live) return;
    this.lines = (globalThis.__relays || RELAYS).map(r => new Line(r, this.box + this.id, { up: () => this.ready(), mail: async (_, d) => { try { const m = JSON.parse(new TextDecoder().decode(await unseal(this.key, d))); this.mail(m); } catch (e) { } } }));
  }
  ready() { if (!this.live) return; this.once = true; this.on.up?.(); }
  mail(m) { if (!this.live || !m || typeof m.src !== 'string') return; const n = m.payload?.n; if (n) { if (this.had.has(n)) return; this.had.add(n); if (this.had.size > 400) this.had.delete(this.had.values().next().value); } this.on.mail?.(m.src, m.type, m.payload); }
  open() {
    const w = this.ws = new WebSocket(`${globalThis.__post || POST}&id=${this.id}&token=${this.token}`); this.born = now();
    w.onmessage = e => { if (w !== this.ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } if (m.type === 'OPEN') { this.tries = 0; this.ready(); } else if (m.type !== 'ID-TAKEN' && m.type !== 'ERROR') this.mail(m); };
    w.onclose = () => { if (w !== this.ws || !this.live || ++this.tries > 5) return; setTimeout(() => this.live && w === this.ws && this.open(), 600 * this.tries); };
  }
  tend() { const w = this.ws; if (w.readyState === 1) w.send('{"type":"HEARTBEAT"}'); else if (w.readyState > 1 && now() - this.born > 12000) this.open(); for (const l of this.lines) if (l.w.readyState > 1 && l.tries >= 5 && !document.hidden) { l.tries = 3; l.open(); } }
  async send(dst, type, payload) { payload = { ...payload, n: this.id.slice(-6) + ++this.n }; const m = { type, dst, payload }; if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); if (this.lines.some(l => l.ok)) { const d = await seal(this.key, bytes(JSON.stringify({ src: this.id, type, payload }))); for (const l of this.lines) if (l.ok) l.send(this.box + dst, d); } }
  close() { this.live = false; this.stop(); clearTimeout(this.late); document.removeEventListener('visibilitychange', this.back); removeEventListener('online', this.back); this.ws.onclose = null; this.ws.close(); for (const l of this.lines) l.close(); }
}

// ---------- the way round: where two networks refuse to talk to each other, the packets go through a public message server, sealed, so that the message server cannot read them
class Relay {
  // on: { open(), ctl(text), fast(buffer), lost() }
  constructor(secret, side, on) { this.on = on; this.W = []; this.out = []; this.n = 0; this.want = 0; this.line = Promise.resolve(); this.begin(secret, side).catch(() => { }); }
  async begin(secret, side) {
    if (!crypto.subtle) return; const t = await nameOf(secret); this.key = await keyOf(secret); if (this.over) return; this.mine = 'soradrift/' + t + '/' + side;
    this.W = (globalThis.__relays || RELAYS).map(r => new Line(r, 'soradrift/' + t + '/' + (1 - side), { mail: (w, d) => this.got(w, d), down: w => { if (this.way === w) { this.way = null; this.on.lost(); } } }));
    this.stop = beat(350, () => { for (const w of this.W) if (w.ok && !this.way) this.put(0, new Uint8Array([w.heard ? 1 : 0]), w); if (this.way) for (const m of this.out) this.put(1, m); });
  }
  got(w, d) {
    this.line = this.line.then(async () => { const x = await unseal(this.key, d), m = x.slice(1); if (this.over) return;
      if (x[0] === 0) { w.heard = true; if (m[0] && !this.way) this.take(w); return; } if (!this.way) this.take(w); if (x[0] === 2) this.on.fast(m.buffer); else if (x[0] === 3) { const n = m[0] << 8 | m[1]; this.out = this.out.filter(o => ((o[0] << 8 | o[1]) - n & 65535) < 32768 && (o[0] << 8 | o[1]) !== n); } else if (x[0] === 1) { const n = m[0] << 8 | m[1]; if (n === this.want) { this.want = this.want + 1 & 65535; this.put(3, m.slice(0, 2)); this.on.ctl(new TextDecoder().decode(m.slice(2))); } else if ((this.want - n & 65535) < 32768) this.put(3, new Uint8Array([this.want - 1 >> 8 & 255, this.want - 1 & 255])); }
    }).catch(() => { });
  }
  take(w) { this.way = w; this.put(0, new Uint8Array([1]), w); this.on.open(); }
  async put(k, m, w = this.way) { if (!w?.ok) return; const x = new Uint8Array(m.length + 1); x[0] = k; x.set(m, 1); w.send(this.mine, await seal(this.key, x)); }
  say(text) { const b = bytes(text), m = new Uint8Array(b.length + 2); m[0] = this.n >> 8; m[1] = this.n & 255; m.set(b, 2); this.n = this.n + 1 & 65535; this.out.push(m); this.put(1, m); }
  close() { this.over = true; this.stop?.(); for (const w of this.W) w.close(); }
}

// ---------- one friend at the other end
class Link {
  constructor(room, id, cid, first) {
    Object.assign(this, { room, id, cid, first, rtt: 0, off: 0, seen: now(), marks: [], n: 0, held: [], open: false }); const pc = this.pc = new RTCPeerConnection({ iceServers: globalThis.__ice || ICE, bundlePolicy: 'max-bundle', iceCandidatePoolSize: 0 });
    this.ctl = pc.createDataChannel('control', { negotiated: true, id: 1 }); this.fast = pc.createDataChannel('fast', { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 }); this.fast.binaryType = 'arraybuffer';
    pc.onicecandidate = e => e.candidate && room.post.send(id, 'CANDIDATE', { candidate: e.candidate.toJSON(), type: 'data', connectionId: cid });
    pc.onconnectionstatechange = () => { const s = pc.connectionState; if (this.slow) return; if (s === 'failed') { if (!this.open && this.may) this.round(); else this.first && !this.again ? this.offer(this.again = true) : this.end(); } if (s === 'connected') this.again = false; if (s === 'closed') this.end(); };
    const ready = this.ready = () => { if (this.open || this.ctl.readyState !== 'open' || this.fast.readyState !== 'open') return; this.open = true; this.seen = now(); if (!this.slow) this.relay?.close(); room.linked(this); for (let i = 0; i < 8; i++) setTimeout(() => this.ping(), i * 90); }; this.ctl.onopen = this.fast.onopen = ready; this.ctl.onclose = () => this.slow || this.end();
    const late = f => { const g = globalThis.__lag; if (!g) return f(); return setTimeout(f, g.ms + Math.random() * (g.jit || 0)); };   // only for tests: a slow road between the players
    this.ctl.onmessage = this.words = e => late(() => { this.seen = now(); let m; try { m = JSON.parse(e.data); } catch (_) { return; } if (m && typeof m === 'object') room.heard(this, m); });
    this.fast.onmessage = e => { if (globalThis.__lag && Math.random() < globalThis.__lag.loss) return; late(() => this.quick(e.data)); };
    this.limit = setTimeout(() => { if (!this.open) this.end(); }, 22000); if (globalThis.__direct === false) this.round();
  }
  // only what goes to or from the host may go round: what two guests have to tell each other, the host hands on
  get may() { return this.room.host || this.first && this.room.seat < 0; }
  round() { if (this.open || this.relay || this.dead || !this.may) return; this.relay = new Relay(this.room.code + this.cid, this.first ? 0 : 1, { open: () => { if (this.open || this.dead) return; this.slow = true; const r = this.relay; this.ctl = { readyState: 'open', send: t => r.say(t) }; this.fast = { readyState: 'open', bufferedAmount: 0, send: b => r.put(2, new Uint8Array(b.buffer || b)) }; this.pc.close(); this.ready(); }, ctl: data => this.words({ data }), fast: b => { if (this.open) this.quick(b); }, lost: () => this.end() }); }
  async offer(restart) { try { await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart: !!restart })); this.room.post.send(this.id, 'OFFER', { sdp: { type: 'offer', sdp: this.pc.localDescription.sdp }, type: 'data', connectionId: this.cid, label: this.cid, reliable: true, serialization: 'json' }); } catch (e) { this.end(); } }
  async take(type, p) {
    try {
      if (type === 'CANDIDATE') { if (this.pc.remoteDescription) await this.pc.addIceCandidate(p.candidate); else this.held.push(p.candidate); return; }
      await this.pc.setRemoteDescription({ type: type.toLowerCase(), sdp: p.sdp?.sdp }); this.wait ||= setTimeout(() => this.round(), 5000); for (const c of this.held.splice(0)) await this.pc.addIceCandidate(c);
      if (type === 'OFFER') { await this.pc.setLocalDescription(await this.pc.createAnswer()); this.room.post.send(this.id, 'ANSWER', { sdp: { type: 'answer', sdp: this.pc.localDescription.sdp }, type: 'data', connectionId: this.cid }); }
    } catch (e) { if (type !== 'CANDIDATE') this.end(); }
  }
  // how far away they are, and what their clock says: the quickest of the last answers is the truest
  ping() { if (this.fast.readyState !== 'open') return; const b = new DataView(new ArrayBuffer(9)); b.setUint8(0, PING); b.setFloat64(1, now()); this.fast.send(b); }
  quick(data) {
    if (!(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength > 400) return; const v = new DataView(data), k = v.getUint8(0); this.seen = now();
    if (k === PING && data.byteLength === 9) { const b = new DataView(new ArrayBuffer(17)); b.setUint8(0, PONG); b.setFloat64(1, v.getFloat64(1)); b.setFloat64(9, now()); if (this.fast.readyState === 'open') this.fast.send(b); return; }
    if (k === PONG && data.byteLength === 17) { const t = now(), r = t - v.getFloat64(1); if (!(r >= 0 && r < 5000) || !Number.isFinite(v.getFloat64(9))) return; this.marks.push([r, v.getFloat64(9) + r / 2 - t]); if (this.marks.length > 12) this.marks.shift(); const best = this.marks.reduce((a, b) => b[0] < a[0] ? b : a); this.off = best[1]; const L = this.marks.map(m => m[0]).sort((a, b) => a - b); this.rtt = L[L.length >> 1]; return; }
    this.room.dash(this, v);
  }
  say(m) { if (this.ctl.readyState === 'open') this.ctl.send(JSON.stringify(m)); }
  dart(b) { if (this.slow) { const h = new Uint8Array(b), k = h[0] * 8 + h[1], t = now(); this.last ||= {}; if (t - (this.last[k] || 0) < 95) return; this.last[k] = t; } if (this.fast.readyState === 'open' && this.fast.bufferedAmount < 4000) this.fast.send(b); }   // what cannot leave at once is old news
  end() { if (this.dead) return; this.dead = true; clearTimeout(this.limit); clearTimeout(this.wait); this.relay?.close(); try { this.pc.close(); } catch (e) { } this.room.lost(this); }
}

// ---------- the lobby. seat 0 is the host. on: { state(), said(seat, m), dash(seat, view), gone(why) }
export class Room {
  constructor(on) { this.on = on; this.seat = -1; this.people = []; this.links = new Map(); this.early = []; this.off = 0; }
  get host() { return this.seat === 0; }
  get time() { return now() + this.off; }                    // the clock of the host, in ms: the same for everybody
  person(seat) { return this.people.find(p => p.seat === seat); }
  link(seat) { const p = this.person(seat); return p && [...this.links.values()].find(l => l.id === p.id && l.open); }
  ping(seat) { const a = this.link(seat); if (a) return a.rtt; const h = this.link(0), p = this.person(seat); return h && p ? h.rtt + (p.hop || 0) : 0; }
  // open a lobby of my own
  create(me) { this.me = me; this.seat = 0; return new Promise((ok, no) => { const go = () => { this.code = word(8); this.post?.close(); this.post = new Post(AREA + this.code, this.code, { up: () => { this.people = this.people.length ? this.people : [{ seat: 0, id: AREA + this.code, ...me }]; this.watch(); ok(this.code); }, down: () => { if (!this.people.length) { this.close(); no(Error('post')); } }, mail: (...a) => this.mail(...a) }); }; go(); }); }
  // come to a friend's lobby. whoever sent the link may have the page in the background for a while, so it is tried again
  join(code, me) {
    this.me = me; this.code = code; const id = AREA + 'g' + word(16), home = AREA + code; return new Promise((ok, no) => {
      const end = why => { if (this.settled) return; this.settled = true; clearInterval(t); clearTimeout(z); if (why) { this.close(); no(Error(why)); } else ok(); }; this.enter = end;
      const knock = () => { if (this.settled || this.closed || this.seat > 0) return; const old = [...this.links.values()].find(l => l.id === home); if (old && (old.open || now() - old.born < 21000)) return; if (old) old.end(); const l = this.dial(home); l.born = now(); };
      const t = setInterval(knock, 1500), z = setTimeout(() => end('nobody'), 45000); this.post = new Post(id, code, { up: () => { const l = [...this.links.values()].find(l => l.id === home); if (l && !l.pc.remoteDescription && !l.relay) l.born = -1e9; knock(); }, down: () => end('post'), mail: (...a) => this.mail(...a) }); this.id = id; });
  }
  dial(id) { const cid = 'dc_' + word(12).toLowerCase(), l = new Link(this, id, cid, true); this.links.set(cid, l); l.offer(); return l; }
  mail(src, type, p) {
    if (type === 'EXPIRE') { const l = [...this.links.values()].find(l => l.id === src && !l.open); if (l && this.seat < 0 && !l.pc.remoteDescription && !l.relay) l.born = -1e9; return; } if (!p || typeof p.connectionId !== 'string' || !src.startsWith(AREA)) return; let l = this.links.get(p.connectionId); if (l && l.id !== src) return;
    if (!l && type === 'OFFER') { if (this.links.size > 8 || this.seat < 0) return; l = new Link(this, src, p.connectionId, false); this.links.set(p.connectionId, l); for (const e of this.early.splice(0)) if (e.connectionId === p.connectionId) l.held.push(e.candidate); if (globalThis.__direct === false) l.held = []; }
    if (l) { if (globalThis.__direct !== false) l.take(type, p); } else if (type === 'CANDIDATE' && this.early.length < 60) this.early.push(p);
  }
  watch() { this.stop ||= beat(1000, () => { for (const l of [...this.links.values()]) { if (l.open) { l.ping(); if (now() - l.seen > (this.on.busy?.() ? 9000 : 60000)) l.end(); } } const h = this.link(0); if (h && !this.host) this.off = h.off; if (this.host) this.tell({ k: 'hop', d: this.people.filter(p => p.seat).map(p => [p.seat, Math.round(this.link(p.seat)?.rtt || 0)]) }); this.on.tick?.(); }); }
  linked(l) {
    if (this.seat < 0 && l.first) { l.say({ k: 'hello', v: VERSION, me: this.me }); return; }
    if (!this.host) { this.link(0)?.say({ k: 'direct', id: l.id }); this.on.state(); }
  }
  // what comes in by the slow, sure way
  heard(l, m) {
    if (this.host) {
      if (m.k === 'hello') { if (this.people.some(p => p.id === l.id)) return; for (const o of [...this.links.values()]) if (o !== l && o.id === l.id) o.end(); const no = m.v !== VERSION ? 'version' : this.people.length >= SEATS ? 'full' : null; if (no) { l.say({ k: 'no', why: no }); setTimeout(() => l.end(), 600); return; } const seat = [1, 2].find(s => !this.person(s)), p = { seat, id: l.id, direct: [], ...this.on.clean(m.me) }; l.say({ k: 'welcome', seat, people: this.people.map(({ direct, ...q }) => q), more: this.on.more?.() }); this.people.push(p); const { direct, ...q } = p; this.tell({ k: 'come', p: q }, seat); this.on.state(); this.on.came?.(seat); return; }
      const p = this.people.find(p => p.id === l.id); if (!p) return; if (m.k === 'direct') { const o = this.people.find(q => q.id === m.id); if (o && m.off) p.direct = p.direct.filter(s => s !== o.seat); else if (o && !p.direct.includes(o.seat)) p.direct.push(o.seat); return; } if (m.k === 'bye') { l.end(); return; }
      if (m.k === 'me') { Object.assign(p, this.on.clean(m.me)); this.tell({ k: 'is', seat: p.seat, me: this.on.clean(m.me) }); this.on.state(); return; }
      if (m.k === 'say') { this.tell({ k: 'said', seat: p.seat, m: m.m }, p.seat); this.on.said(p.seat, m.m || {}); } return;
    }
    const h = this.seat < 0 ? l.first : l.id === AREA + this.code; if (!h) return;
    if (m.k === 'no') return this.enter?.(m.why); if (m.k === 'welcome') { if (this.seat > 0 || ![1, 2].includes(m.seat) || !Array.isArray(m.people)) return; this.seat = m.seat; this.people = [...m.people.slice(0, SEATS).filter(p => p && [0, 1, 2].includes(p.seat) && typeof p.id === 'string').map(p => ({ seat: p.seat, id: p.id, ...this.on.clean(p) })), { seat: m.seat, id: this.id, ...this.me }]; this.off = l.off; this.watch(); for (const p of this.people) if (p.seat && p.seat !== this.seat) this.dial(p.id); this.on.welcome?.(m.more || {}); this.enter(); this.on.state(); return; } if (this.seat < 0) return;
    if (m.k === 'come' && m.p && [1, 2].includes(m.p.seat) && typeof m.p.id === 'string') { this.people = this.people.filter(p => p.seat !== m.p.seat); this.people.push({ seat: m.p.seat, id: m.p.id, ...this.on.clean(m.p) }); this.on.state(); this.on.came?.(m.p.seat); }
    if (m.k === 'left') { if (m.seat === 0) { l.end(); return; } this.away(m.seat); } if (m.k === 'is') { const p = this.person(m.seat); if (p && m.seat !== this.seat) { Object.assign(p, this.on.clean(m.me)); this.on.state(); } } if (m.k === 'hop' && Array.isArray(m.d)) for (const [s, r] of m.d) { const p = this.person(s); if (p) p.hop = +r || 0; } if (m.k === 'said') this.on.said(m.seat, m.m || {});
  }
  // what comes in by the fast way. the host hands it on to whoever has no road of their own to the sender
  dash(l, v) {
    const p = this.people.find(p => p.id === l.id); if (!p || v.byteLength < 2) return; const from = v.getUint8(1); if (p.seat !== from && p.seat !== 0) return; if (from === this.seat) return;
    if (this.host) for (const o of this.people) if (o.seat && o.seat !== from && !(o.direct.includes(from) && p.direct.includes(o.seat))) this.link(o.seat)?.dart(v.buffer);
    this.on.dash(from, v);
  }
  tell(m, but) { for (const p of this.people) if (p.seat !== this.seat && p.seat !== but) this.link(p.seat)?.say(m); }
  say(m) { if (this.host) this.tell({ k: 'said', seat: 0, m }); else this.link(0)?.say({ k: 'say', m }); }
  am(me) { this.me = me; const p = this.person(this.seat); if (p) Object.assign(p, me); if (this.host) this.tell({ k: 'is', seat: 0, me }); else this.link(0)?.say({ k: 'me', me }); this.on.state(); }
  dart(b) { for (const l of this.links.values()) if (l.open) l.dart(b); }
  away(seat) { const p = this.person(seat); if (!p || seat === this.seat) return; this.people = this.people.filter(q => q !== p); if (this.host) { for (const q of this.people) if (q.direct) q.direct = q.direct.filter(s => s !== seat); this.tell({ k: 'left', seat }); } else for (const l of [...this.links.values()]) if (l.id === p.id) l.end(); this.on.left?.(seat, p); this.on.state(); }
  lost(l) { this.links.delete(l.cid); if (this.closed || [...this.links.values()].some(o => o.id === l.id && o.open)) return; if (this.seat < 0) return; const p = this.people.find(p => p.id === l.id); if (!p) return; if (this.host) this.away(p.seat); else if (p.seat === 0) { this.people = this.people.filter(q => q !== p); this.on.left?.(0, p); this.on.gone('host'); } else if (l.open) { this.link(0)?.say({ k: 'direct', id: l.id, off: 1 }); this.on.state(); } }
  close() { if (this.closed) return; this.enter?.('closed'); if (this.closed) return; if (!this.host) this.link(0)?.say({ k: 'bye' }); else this.tell({ k: 'left', seat: 0 }); this.closed = true; this.stop?.(); this.post?.close(); const L = [...this.links.values()]; this.links.clear(); setTimeout(() => { for (const l of L) l.end(); }, 60); }
}
