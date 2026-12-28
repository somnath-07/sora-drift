import assert from 'node:assert/strict';
import {COURSES} from '../app/build/generated/gameAssets/js/courses.js';
globalThis.window={};
import {Game} from "../app/build/generated/gameAssets/js/game.js"; import {Path} from "../app/build/generated/gameAssets/js/path.js";
for(const c of COURSES.filter(c=>c.kind!=="sky")){
  const game=new Game(new Path(c),c);
  game.fair=true;
  const before=JSON.stringify([game.cars,game.things,game.spots]);
  const t=performance.now();
  let slices=0;
  while(!game.prepareRace()) assert(++slices<10000);
  assert.equal(JSON.stringify([game.cars,game.things,game.spots]),before);
  const start=performance.now();
  let steps=0;
  const step=Game.prototype.step;
  Game.prototype.step=function(...args){steps++;return step.apply(this,args)};
  game.reset();
  Game.prototype.step=step;
  console.log(c.name,'prep ms', (start-t).toFixed(1),'reset ms',(performance.now()-start).toFixed(1),'simulation steps on start',steps);
  assert.equal(steps,0);
  assert.deepEqual(game.spots,game.put(game.lot));
  game.prepareRace();
  game.next=0;game.reset();assert.equal(game.lot,0);
  window.__seed=123;game.reset();assert.equal(game.lot,123);delete window.__seed;
}

// With the same random stream, early and late starts must match synchronous selection.
const random=Math.random;
try {
  const c=COURSES[0], road=new Path(c);
  const layouts=[];
  for(const batches of [0,1,Infinity]) {
    let state=42;
    Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
    const g=new Game(road,c);
    g.fair=true;
    for(let i=0;i<batches && !g.prepareRace();i++) {}
    g.reset();
    layouts.push([g.lot,g.spots]);
    assert.equal(g.pendingRace,null);
  }
  assert.deepEqual(layouts[0],layouts[1]);
  assert.deepEqual(layouts[0],layouts[2]);
  console.log('PASS same layout for synchronous, partial and fully prepared starts');
} finally { Math.random=random; }
