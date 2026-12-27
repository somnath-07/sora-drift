// Game-specific Android controls. Native code only calls Back and lifecycle hooks.
export function setupAndroid({ desktop, smooth, store, isCode, leave, pause, title, busy, sound }) {
  const el = id => document.getElementById(id);
  const panel = el('mobilePanel'), input = el('inviteCode');
  const close = () => { input.blur(); panel.hidden = true; };
  const show = which => {
    for (const page of ['graphics', 'playTogether', 'exitGame']) el(page).hidden = page !== which;
    el('badCode').hidden = true;
    panel.hidden = false;
  };
  el('cancelPanel').onclick = close;
  panel.onclick = e => { if (e.target === panel) close(); };
  const active = desktop ? 'pc' : smooth ? 'smooth' : 'auto';
  el('quality').textContent = 'Settings';
  const tabs = video => {
    el('audioPage').hidden=video;
    el('videoPage').hidden=!video;
    el('viewVideo').setAttribute('aria-pressed',String(video));
    el('viewAudio').setAttribute('aria-pressed',String(!video));
  };
  el('quality').onclick = () => { tabs(true); show('graphics'); };
  el('viewVideo').onclick = () => tabs(true);
  el('viewAudio').onclick = () => tabs(false);
  el('presetHint').textContent = ({
    smooth:'Lower GPU load, up to 30 FPS. Switching reloads.',
    auto:'Adaptive detail for smoother rides. Switching reloads.',
    pc:'Desktop effects for powerful phones. Switching reloads.'
  })[active];
  for (const id of ['smooth', 'auto', 'pc']) {
    const button=el(id);
    button.setAttribute('aria-pressed',String(id===active));
    button.onclick=()=>{
      close();
      if (id===active) return;
      store.set('graphics',id);
      location.reload();
    };
  }
  const fps=el('fpsToggle');
  const toggle=()=>{
    window.driftMetrics=!!fps.checked;
    el('fpsMeter').hidden=!fps.checked;
    el('fpsMeter').textContent=fps.checked ? 'Measuring...' : '';
  };
  fps.checked=store.get('stats')===true || location.hash==='#metrics';
  fps.onchange=()=>{store.set('stats',fps.checked);toggle();};
  toggle();
  function track(name) {
    el('sunsetTrack').setAttribute('aria-pressed',String(name==='sunset'));
    el('classicTrack').setAttribute('aria-pressed',String(name==='classic'));
    console.info('DriftTrack:'+name);
  }
  for(const name of ['sunset','classic']) el(name+'Track').onclick=()=>{
    store.set('soundtrack',name); track(name); sound.wake();
  };
  track(store.get('soundtrack')==='classic'?'classic':'sunset');
  const defaults={music:72,fx:70,road:18,world:55}, values={};
  const apply=()=>sound.mix(values.music/100,values.fx/100,values.road/100,values.world/100);
  for(const [key,def] of Object.entries(defaults)) {
    const control=el(key+'Mix'),label=el(key+'Value');
    const saved=store.get(key+'Volume');
    const set=v=>{ label.textContent=v+'%'; values[key]=v; };
    control.value=Number.isInteger(saved)&&saved>=0&&saved<=100 ? saved : def;
    set(Number(control.value));
    control.oninput=()=>{set(Number(control.value));apply();};
    control.onchange=()=>{store.set(key+'Volume',values[key]);sound.wake();};
  }
  apply();
  const host = el('mates').onclick;
  el('mates').onclick = () => show('playTogether');
  el('makeRoom').onclick = () => { close(); host(); };
  el('joinRoom').onsubmit = e => {
    e.preventDefault();
    const code = input.value.trim().split(/#join=/i).pop().toUpperCase();
    if (!isCode(code)) { el('badCode').hidden = false; return; }
    close();
    sound.wake();
    location.hash = 'join=' + code;
  };
  el('exitButton').onclick = () => location.assign('driftapp://exit');
  window.driftBack = () => {
    const s = window.sora;
    if (!panel.hidden) return close();
    if (!s || busy() || s.mode === 'load') return show('exitGame');
    if (s.phone && !s.phone.how.classList.contains('off')) {
      s.phone.how.classList.add('off');
      if (s.net.on) s.net.leave();
      return;
    }
    if (s.shop) return leave();
    if (s.mode==='title' && !el('picker').hidden) return el('returnHome').click();
    if (s.net.lobby) return s.net.leave();
    if (s.net.on) return s.net.menu(!s.net.held2);
    if (s.mode === 'ride') return pause();
    if (s.mode === 'crash' || s.mode === 'done') return title();
    show('exitGame');
  };
  window.driftSleep = () => {
    const s = window.sora;
    s?.phone?.loose();
    if (s?.mode === 'ride' && !s.net.on) pause(true);
    sound.quiet(true);
  };
}
