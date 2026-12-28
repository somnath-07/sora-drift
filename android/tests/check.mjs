import assert from 'node:assert/strict';
import {COURSES} from '../app/build/generated/gameAssets/js/courses.js';
import {Phone} from '../app/build/generated/gameAssets/js/phone.js';
import {setupAndroid} from '../app/build/generated/gameAssets/js/android.js';
import {isCode} from '../app/build/generated/gameAssets/js/net.js';
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, {hidden:true,lastChild:{},lastElementChild:{},firstElementChild:{},append(){},querySelector:element,onclick(){},style:{},dataset:{},setAttribute(){},blur(){},classList:{add(){},toggle(){},contains(){return true},remove(){}},querySelectorAll(){return []},addEventListener(){}});
  return elements.get(id);
};
globalThis.document={body:{...element('body'),toggleAttribute(){}},getElementById:element,querySelectorAll(){return []},addEventListener(){},createElement:element};
globalThis.window={__seed:123,addEventListener(){}};
globalThis.addEventListener=()=>{};
globalThis.location={hash:'',reload(){this.reloaded=true}};
const {Path,Endless,Game}=await import('../app/build/generated/gameAssets/js/places.js');
assert.equal(COURSES.length,6);
for (const course of COURSES) {
  for(const Road of [Path,Endless]){
    const road=new Road(course);
    if(Road===Endless) road.restart(123);
    const game=new Game(road,course);
    game.opening=false;
    const start=game.b.s;
    for(let i=0;i<300;i++) game.step(1/90,{steer:0,tuck:true,jump:i===40,slide:i>190 && i<200});
    assert(game.b.s > start && Number.isFinite(game.b.u));
    assert(!game.crash); assert.equal(game.jumps,1);
    console.log(course.name, Road.name, game.b.s.toFixed(1),game.jumps);
    game.reset();
    assert.equal(start,game.b.s);
  }
}
const p=Object.create(Phone.prototype);
let jumped=0;
Object.assign(p,{fingers:new Map(),box:element('box'),gas:element('gas'),drift:element('drift'),o:{key:{},jump(){jumped++}},ways:'arrows',steer:0,arrow:1});
assert(p.step(.016)>0);
p.fingers.set(1,{side:'r',been:[{x:400,y:240,t:1}]});p.fingers.set(2,{side:'l'});
p.press();
assert(p.o.key.s&&p.o.key.t);
p.swipe(p.fingers.get(1),{clientX:400,clientY:160,timeStamp:40});assert.equal(jumped,1);assert(p.hold);
p.loose();assert(!p.hold&&!p.o.key.s&&!p.o.key.t&&!p.arrow);
let state={},pauses=0,wakes=0,hosted=0;
element('mates').onclick=()=>hosted++;
window.sora={phone:p,mode:'title',net:{on:false}};
p.how=element('how');
setupAndroid({desktop:false,store:{get(k){return state[k]}, set(k,v){state[k]=v}},isCode,busy:()=>false,pause(){pauses++},sound:{mix(){},wake(){wakes++},quiet(){}}});
element('quality').onclick();assert(!element('mobilePanel').hidden);
element('pc').onclick();assert.equal(state.graphics,'pc');assert(location.reloaded);
element('mates').onclick();element('makeRoom').onclick();assert.equal(hosted,1);
element('mates').onclick();element('inviteCode').value='BAD';element('joinRoom').onsubmit({preventDefault(){}});assert(!element('badCode').hidden);
element('inviteCode').value='https://somnath-07.github.io/sora-drift/#join=ABCD2345';element('joinRoom').onsubmit({preventDefault(){}});assert.equal(location.hash,'join=ABCD2345');
window.sora.mode='ride';window.driftBack();window.driftSleep();assert.equal(pauses,2);
console.log('PASS touch, swipe, simultaneous drift and throttle, pointer reset, graphics, lobby input, back and pause');
