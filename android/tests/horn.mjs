import assert from 'node:assert/strict';
import {shouldHonk} from '../app/build/generated/gameAssets/js/audio.js';
const board={s:100,u:0,v:20,y:0};
const car={s:122,u:0,dir:-1,on:true,now:12,top:1.5};
for(const [change,expected] of [
  [{},true],[{u:1.8},true],[{u:-1.95},true],[{u:2.2},false],
  [{dir:1},false],[{s:98},false],[{s:170},false],[{now:0},false],
  [{on:false},false],[{off:true},false],[{honked:true},false]
]) assert.equal(shouldHonk(board,{...car,...change}),expected,JSON.stringify(change));
assert.equal(shouldHonk({...board,y:2},car),false);
console.log('PASS oncoming horn, near miss, height, direction, distance and repeat guards');
