"use strict";
const assert=require("node:assert/strict");
const C=require("../js/conquer"),M=require("../js/map");
const randomFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const random=randomFor(16),s=C.create(4,"local",random);
const start=s.active;
const origin=C.choices(s).find(({from})=>M.neighbours[from].some(k=>s.land[k].owner!==s.active)).from;
assert.equal(C.skip(s),false);
for(let i=0;i<3;i++)assert.ok(C.order(s,origin));
assert.equal(s.phase,"Attack");
assert.ok(C.undo(s));assert.equal(s.phase,"Reinforce");assert.ok(C.order(s,origin));
assert.ok(C.skip(s));assert.equal(s.phase,"Regroup");
assert.ok(C.undo(s));assert.equal(s.phase,"Attack");
const target=C.choices(s).find(a=>a.from===origin).to;
const before=JSON.stringify(s);
assert.equal(C.order(s,origin,target,5),false);
assert.equal(C.order(s,origin,origin,1),false);
assert.equal(JSON.stringify(s),before);
assert.ok(C.order(s,origin,target,4));assert.equal(s.land[origin].n,1);
assert.equal(C.skip(s),false);
assert.ok(C.leave(s));assert.equal(s.land[origin].n,5);
assert.ok(C.order(s,origin,target,4));
let n=0;
C.roll(s,()=>n++<4?0:.99);
assert.ok(s.fight.pendingDefence);assert.equal(s.fight.attackHits,4);
assert.equal(C.undo(s),false);assert.equal(s.land[target].n,2);
C.roll(s,()=>n++<4?0:.99);
assert.equal(s.land[target].owner,start);assert.equal(s.land[target].n,4);
assert.equal(C.roll(s),false);assert.ok(C.leave(s));
assert.equal(s.phase,"Regroup");
assert.equal(C.order(s,target,origin,4),false);
assert.ok(C.order(s,target,origin,2));
assert.equal(s.land[origin].n,3);assert.equal(s.land[target].n,2);
assert.ok(C.undo(s));assert.equal(s.land[origin].n,1);
assert.ok(C.order(s,target,origin,2));assert.ok(C.skip(s));
assert.equal(s.active,s.order[1]);assert.equal(C.undo(s),false);
let completed=0;
for(let players=2;players<=4;players++){
  const starts=new Set();
  for(let seed=1;seed<=100;seed++){
    const rng=randomFor(seed*1981);
    let game=C.create(players,"watch",rng);
    starts.add(game.active);
    const totals=game.order.map(i=>M.ids.reduce((n,k)=>n+(game.land[k].owner===i?game.land[k].n:0),0));
    assert.equal(new Set(totals).size,1);
    let steps=0;
    while(game.winner===null){
      assert.ok(++steps<1100);
      assert.ok(C.score(game,game.active)>0);
      assert.equal(game.order[game.index],game.active);
      assert.ok(game.round<=10);
      assert.ok(M.ids.every(k=>game.land[k].n>=1));
      if(game.fight && game.fight.round===1)game=JSON.parse(JSON.stringify(game));
      C.step(game,rng);
    }
    const counts=game.order.map(i=>C.score(game,i));
    assert.equal(counts.reduce((a,b)=>a+b),16);
    assert.ok(Math.max(...counts)>=10||game.round===10);
    assert.equal(game.winner===-1,counts.filter(v=>v===Math.max(...counts)).length>1);
    if(game.winner!==-1)assert.equal(C.score(game,game.winner),Math.max(...counts));
    completed++;
  }
  assert.equal(starts.size,players);
}
console.log(completed+" complete Conquer games, legal orders, retreats, occupation, transfer, save round trips and victory checks passed");
