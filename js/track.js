// Counts visits and rides for the maker of the game: which road, for how long, how it ended. No names, no cookies, no typed text; a random number stands for the browser.
// It only watches window.sora from outside. If anything here fails, the game does not notice. Open the game once with ?nocount to leave a browser out, with ?count to count it again.
const TO = window.__track || 'https://sora-drift-dashboard.vercel.app/api/beat', q = new URLSearchParams(location.search), START = 14;
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
if (q.has('nocount')) set('sora-nocount', '1'); if (q.has('count')) set('sora-nocount', null);
const id = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
if (window.__track || location.hostname === 'somnath-07.github.io' && !navigator.webdriver && get('sora-nocount') !== '1') {
  let person = get('sora-visitor'); if (!/^[0-9a-f-]{36}$/.test(person || '')) set('sora-visitor', person = id());
  let ref = ''; try { const h = new URL(document.referrer).hostname; if (h !== location.hostname) ref = h; } catch (e) { }
  const visit = id(), t0 = performance.now(), base = { visit, person, ref, from: q.get('from') || q.get('utm_source') || '', invited: location.hash.startsWith('#join='), touch: navigator.maxTouchPoints > 1 };
  let last = t0, open = 0, play = 0, load = 0, dressed = false, n = 0, ride = null, was = '', due = 0, game = null, time = 0, fresh = [];
  const shown = () => document.visibilityState === 'visible';
  const send = here => {
    const now = performance.now(), rides = fresh.map(({ at, from, crash, ...r }) => ({ ...r, ago: now - at })); fresh = ride ? [ride] : []; due = now + 20000;
    fetch(TO, { method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...base, age: now - t0, load, open, play, here, dressed, rides }) }).catch(() => { });
  };
  const end = (result, more) => { if (!ride) return; Object.assign(ride, { result }, more); ride = null; due = 0; };
  const look = () => {
    const now = performance.now(), dt = Math.min(1000, now - last), s = window.sora; last = now; if (shown()) open += dt;
    const g = s?.game, mode = s?.mode || 'load'; if (g && mode !== 'load') {
      if (!load) { load = now; due = 0; } if (s.shop) dressed = true; const net = !!s.net?.racing, on = mode === 'ride' || net && mode === 'crash', held = document.body.classList.contains('held');
      // a new ride: from the menu, after a fall or a finish, or started over on the way
      if (on && (!ride || g !== game || !net && g.time < time - .5)) { end('quit'); ride = { n: ++n, map: g.course.id, mode: net ? 'friends' : g.endless ? 'endless' : 'race', skater: s.who, play: 0, result: 'riding', score: 0, metres: 0, tricks: 0, near: 0, top: 0, at: now, from: START }; fresh.push(ride); if (fresh.length > 6) fresh.shift(); due = 0; }
      if (ride && g === game) {
        if (on && !held && (shown() || net)) { ride.play += dt; play += dt; }
        if (on || mode === 'crash' || mode === 'done') Object.assign(ride, { score: Math.round(g.score), metres: Math.max(0, Math.round(g.b.s - ride.from)), tricks: g.jumps, near: g.nearMisses, top: Math.max(ride.top, Math.round(g.b.v * 3.6)) });
        if (mode === 'done' && g.done) end('finish', { won: !!g.done.won, finish: g.done.t * 1000 }); else if (mode === 'crash' && !net) end('crash', { why: g.crash?.why || 'edge' }); else if (mode === 'title') end('quit');
      }
      game = g; time = g.time;
    }
    if (shown() && now >= due) send(true); was = mode;
  };
  const away = () => { look(); if (ride) ride.result = 'left'; send(false); if (ride) ride.result = 'riding'; };
  setInterval(() => { try { look(); } catch (e) { } }, 250); look();
  document.addEventListener('visibilitychange', () => { try { shown() ? due = 0 : away(); } catch (e) { } }); addEventListener('pagehide', () => { try { away(); } catch (e) { } });
}
