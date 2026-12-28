import assert from 'node:assert/strict';
import {Phone,LEVELS} from '../app/build/generated/gameAssets/js/phone.js';
import {setupAndroid} from '../app/build/generated/gameAssets/js/android.js';
import * as sound from '../app/build/generated/gameAssets/js/audio.js';
globalThis.screen={orientation:{angle:90}};
globalThis.window={devicePixelRatio:3};
const actions=[];
const p=Object.create(Phone.prototype);
Object.assign(p,{at:0,zero:0,level:2,seen:0,steer:0,ways:'tilt',o:{size(){actions.push(p.level)},mode(){return 'ride'},store:{set(){}}}});
p.fresh();
const seq=(n,ms)=>{for(let i=0;i<n;i++)p.watch(ms)};
seq(165,16.66);assert.equal(p.level,2);
for(let i=0;i<185;i++) p.watch(p.level===2?31:p.level===3?26:17);assert(p.level>2);
assert.equal(p.q.ms,0);
const lowered=p.level;
seq(220,16.67);assert.equal(p.level,lowered);
assert(p.dots(2500,1500)*p.dots(2500,1500)*2500*1500 <= 2300000.1);
for(const angle of [90,270]) {
 screen.orientation.angle=angle;
 for(const dir of [-1,1]){
   p.seen=performance.now()-100;
   p.held(0,dir*.35);
   const expected=angle===90?dir:-dir;
   assert.equal(Math.sign(p.step(.016)),expected);
 }
 p.zero=null;p.held(0,.16);assert.equal(p.step(.016),0);
}
for(const rate of [60,90,120]){
  const a=Object.create(Phone.prototype);a.smooth=true;
  let submitted=0;for(let f=1;f<=rate*10;f++)if(a.pass(f*1000/rate))submitted++;
  assert.equal(submitted,300);
}
console.log('PASS simulated tilt in two landscape directions, recalibration, timing adaptation, pixel cap and Smooth cadence at 60, 90 and 120 Hz.');
// A steady external frame cap should not cause a permanent loss of detail.
const capped=Object.create(Phone.prototype);
Object.assign(capped,{level:2,o:{size(){},store:{set(){}}}});
capped.fresh();
for(let i=0;i<240;i++) capped.watch(1000/30);
assert.equal(capped.level,2);assert.equal(capped.calm,true);
for(let i=0;i<100;i++) capped.watch(45);
assert(capped.level>2);
console.log('PASS Auto restores quality under a fixed 30 FPS cap and adapts after sustained stalls.');
const logs=[];
const info=console.info;console.info=(s)=>logs.push(s);
sound.mix(.72,.7,.18);sound.wake();sound.quiet(true);sound.quiet(false);
sound.mute(true);sound.mute(false);sound.mix(.51,0,0);
console.info=info;
assert.deepEqual(logs,['DriftMusic:0','DriftMusic:72','DriftMusic:0','DriftMusic:72','DriftMusic:0','DriftMusic:72','DriftMusic:51']);
console.log('PASS music session commands, mute, pause and separate effect controls without a Web Audio device.');
