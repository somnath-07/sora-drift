// Music plays on Android's media thread. The game only sends changes to the mix.
// Keep fast event sounds local for sync with jumps, impacts and rewards.
import { clamp, sst } from './common.js';
let scenery, ambience=.55, A, out, motion, N={}, on=true, started=false, sleepy=false;
let musicVolume=.72, fxVolume=.70, roadVolume=.18, lastMusic=-1, lastRide=-1;
const volume = n => Number.isFinite(n) ? clamp(n) : 0;
function sync() {
  const enabled = started && on && !sleepy;
  const level = enabled ? Math.round(musicVolume*100) : 0;
  if (level !== lastMusic) {
    lastMusic = level;
    console.info('DriftMusic:' + level);
  }
  if (!A) return;
  const live = enabled && fxVolume > 0;
  out.gain.setTargetAtTime(live ? fxVolume * .60 : 0, A.currentTime, .025);
  scenery.gain.setTargetAtTime(ambience,A.currentTime,.06);
  motion.gain.setTargetAtTime(roadVolume, A.currentTime, .06);
  if (live && A.state !== 'running') A.resume().catch(()=>{});
  if (!live && A.state !== 'suspended') A.suspend().catch(()=>{});
}
export function mix(music,effects,road,world=.55) {
  ambience=volume(world);
  musicVolume=volume(music); fxVolume=volume(effects); roadVolume=volume(road);
  if(started && !A && on && !sleepy && fxVolume>0) wake(); else sync();
}
export function wake() {
  started=true; sleepy=false;
  if (A || !on || !fxVolume) { sync(); return; }
  const C=window.AudioContext || window.webkitAudioContext;
  try { A=new C({latencyHint:'balanced'}); } catch { sync(); return; }
  out=A.createGain(); motion=A.createGain();
  out.gain.value=0; motion.gain.value=roadVolume;
  const comp=A.createDynamicsCompressor();
  comp.threshold.value=-12; comp.knee.value=10; comp.ratio.value=6;
  out.connect(comp); comp.connect(A.destination); motion.connect(out);
  N.buf=A.createBuffer(1,A.sampleRate*2,A.sampleRate);
  const data=N.buf.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=(Math.random()*2-1)*Math.min(1,i/128,(data.length-1-i)/128);
  scenery=A.createGain(); scenery.gain.value=ambience; scenery.connect(out);
  // Reuse short noise beds. No audio nodes are created in the frame loop.
  let offset=0;
  for(const [key,f,q,bus] of [
    ['air',640,.7,motion],['slide',2050,1.25,motion],['wheel',410,.85,motion],
    ['leaves',1900,.65,scenery],['breeze',370,.6,scenery],
    ['traffic',490,.65,scenery]]) {
    const src=A.createBufferSource(), filter=A.createBiquadFilter(), gain=A.createGain();
    filter.type='bandpass'; filter.frequency.value=f; filter.Q.value=q;
    gain.gain.value=0; src.buffer=N.buf; src.loop=true;
    src.connect(filter); filter.connect(gain);
    if(key==='traffic' && A.createStereoPanner) {
      const stereo=N.stereo=A.createStereoPanner(); gain.connect(stereo); stereo.connect(bus); N.pan=stereo.pan;
    } else gain.connect(bus);
    src.start(0,offset); offset+=.269;
    N[key]=gain.gain; N[key+'Hz']=filter.frequency;
  }
  if (typeof window.fetch==='function') {
    N.loaded=Promise.all(['wheel','water','dip','trees','motor','beep'].map(loadClip)).then(()=>{
      if(window.driftMetrics) console.info('DriftFrame:audioClips='+[N.wheelClip,N.waterClip,N.motorClip,N.treesClip,N.dip,N.beep].filter(Boolean).length);
    });
  }
  sync();
}
async function loadClip(name) {
  try {
    const response=await window.fetch('sounds/'+name+'.wav');
    if(!response.ok) throw Error(name);
    const buffer=await A.decodeAudioData(await response.arrayBuffer());
    if(name==='dip'||name==='beep') { N[name]=buffer; return; }
    const source=A.createBufferSource(), gain=A.createGain();
    gain.gain.value=0; source.buffer=buffer; source.loop=true;
    source.connect(gain);
    gain.connect(name==='wheel'?motion:name==='motor'&&N.stereo?N.stereo:scenery);
    source.start();
    N[name+'Clip']=gain.gain; N[name+'Rate']=source.playbackRate;
  } catch { console.warn('Sound unavailable',name); }
}
function once(buffer,bus,level,rate) {
  const source=A.createBufferSource(), gain=A.createGain();
  source.buffer=buffer; source.playbackRate.value=rate; gain.gain.value=level;
  source.connect(gain); gain.connect(bus); source.start();
}
// Match the game's close-pass scoring boundary (0.92 body width + 1.15 clearance).
export function shouldHonk(b,c) {
  const d=c.s-b.s, speed=c.now??c.v;
  return c.on && !c.off && !c.honked && c.dir<0 && speed>1 &&
    d>0 && d<Math.min(32,(speed+b.v)*.92) && Math.abs(c.u-b.u)<2.07 &&
    (b.y||0)<(c.top??1.5)*.86;
}

export function mute(value) { on=!value; if(on && started && !A && !sleepy) wake(); else sync(); }
export function quiet(value) { sleepy=value; lastRide=-1; sync(); }
let silent=true, soaked=false, splashTime=-1;
// Low wind, upper rustle, rustle centre frequency and gust speed.
const scenes={
  ameagari:[.024,.023,2250,.93], hanagumo:[.012,.037,2850,1.6],
  shiosai:[.085,.029,1350,.72], yozora:[.037,.009,940,.48],
  yukiakari:[.019,.008,1550,.61], kumo:[.059,.033,3100,1.12]
};
export function ride(b,wet,dead,course,cars) {
  if (!A || !on || sleepy || !fxVolume) return;
  const t=A.currentTime;
  if ((dead && silent) || (dead===silent && t-lastRide < .05)) return;
  lastRide=t; silent=dead;
  const set=(param,value,tau=.06)=>param?.setTargetAtTime(value,t,tau);
  const speed=dead?0:clamp(b.v/30), roll=b.air?0:speed;
  const water=sst(.15,.55,wet), snow=course==='yukiakari';
  set(N.air,.16*speed*speed,.1);
  set(N.slide,roll ? clamp(b.slide)*.29*sst(6,16,b.v) : 0,.04);
  set(N.wheelHz,(snow?550:220)+speed*390);
  const grain=.84+.16*Math.sin(b.time*27+Math.sin(b.time*11)*4);
  set(N.wheel,roll*grain*(N.wheelClip ? .085:.32)*(1-.6*water),.03);
  set(N.wheelClip,roll*grain*(snow?.44:1.05)*(1-.34*water),.04);
  set(N.wheelRate,.68+.65*speed-.14*water);
  if (roll>.2 && wet>.3 && !soaked && roadVolume && t-splashTime>.5) {
    if(N.dip) once(N.dip,motion,1.25*roll,.8+.3*speed);
    else puff(580,.85,.24*roll,.13,motion,t);
    splashTime=t;
  }
  soaked=roll>0 && wet>(soaked?.18:.3);
  const scene=scenes[course];
  if(scene && !dead) {
    const phase=b.time*scene[3], gust=.63+.24*Math.sin(phase)+.13*Math.sin(2.7*phase);
    set(N.breeze,scene[0]*gust*1.8,.25);
    set(N.leavesHz,scene[2],.3);
    set(N.leaves,scene[1]*gust*1.6*(.8+.2*Math.sin(phase*6)),.12);
  } else { set(N.breeze,0); set(N.leaves,0); }
  const shore=course==='shiosai'?.52:course==='ameagari'?.22:0;
  set(N.waterClip,dead?0:shore*(.85+.15*Math.sin(b.time))+(scene ? .14*water*roll:0),dead ? .05 : .18);
  set(N.treesClip,scene&&!dead?scene[1]*15*(.8+.2*Math.sin(b.time*scene[3])):0,dead ? .05 : .2);
  let level=0;
  if(!dead && cars) for(const car of cars) {
    if(!car.on || car.off) continue;
    if(shouldHonk(b,car)) {
      car.honked=true;
      if(ambience) play('horn');
    }
    const d=car.s-b.s, side=car.u-b.u;
    const distance=Math.hypot(d,side);
    if(distance>=48) continue;
    const closing=b.v-(car.now??car.v)*car.dir;
    const loud=(1-distance/48)**2*(.19+.41*clamp(Math.abs(closing)/35));
    if(loud<=level) continue;
    level=loud;
    set(N.motorRate,1+.16*Math.tanh(d*closing/110),.05);
    set(N.trafficHz,660+340*Math.tanh(d*closing/110),.045);
    if(N.pan) set(N.pan,side/Math.hypot(side,1,d*.19),.04);
  }
  set(N.traffic,level*(N.motorClip ? .38:1),.045);
  set(N.motorClip,level*1.65,.06);
}
const env = (g, t, a, p, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
const hit = (type, f0, f1, p, d, to = out, t = A.currentTime) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, .004, p, d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .05); };
const puff = (f, q, p, d, to = out, t = A.currentTime, type = 'bandpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = N.buf; b.type = type; b.frequency.value = f; b.Q.value = q; env(g, t, .003, p, d); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + d + .05); };
export function play(n, x = 0) {
  if (!A || !on || sleepy || fxVolume === 0) return; const t = A.currentTime;
  if (n === 'pop') { puff(1700, 1.2, .55, .07); hit('triangle', 320, 90, .4, .09); puff(700, .7, .12, .5, out, t + .06); }
  else if (n === 'land') { hit('sine', 150, 52, .8, .16); puff(950, .9, .5, .10); puff(5200, .5, .18, .32); }
  else if (n === 'points') [0, 4, 7, 12].slice(0, 2 + x).forEach((s, i) => hit('triangle', 659 * 2 ** (s / 12), 659 * 2 ** (s / 12), .13, .26, out, t + i * .055));
  else if (n === 'crash') { hit('sine', 120, 34, 1, .34); puff(500, .6, .9, .28); puff(2400, 1.4, .4, .18, out, t + .09); }
  else if (n === 'knock') { hit('sine', 130, 48, .5 * x + .1, .14); puff(700, .7, .5 * x, .12); }
  else if (n === 'cones') { for (let i = 0; i < 4; i++) hit('triangle', 420 + 140 * i, 190, .28, .10, out, t + i * .045); }
  else if (n === 'bump') { hit('sine', 170, 70, .5, .12); puff(1200, 1, .25, .08); }
  else if (n === 'finish') [0, 4, 7, 11, 14, 19].forEach((s, i) => hit('triangle', 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), .18, .9, out, t + i * .09));
  else if (n === 'horn') { if(N.beep) once(N.beep,scenery,1.05,1); else for (const f of [392, 494]) hit('triangle', f, f * .97, .12, .32,scenery); }
  else if (n === 'tick') hit('triangle', 880, 880, .10, .08);
}

export const kit=()=> A && on && !sleepy && fxVolume>0 && {A,out,hit,puff,env,N};
