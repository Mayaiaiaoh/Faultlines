"use strict";
const assert=require("node:assert/strict");
const r=require("../js/rules"),ai=require("../js/ai"),eras=require("../js/scenarios").ERAS;
const naval=Object.values(eras).filter(e=>e.terrain);
assert.equal(naval.length,8);
for(const e of naval){
  for(const side of ["west","east"]){
    const s=r.startCampaign({eraId:e.id,mode:"turn",role:"player",playerCountryId:"east",
      randomStart:true,orderRandom:()=>side==="east"?0:.999});
    assert.equal(s.activeCountryId,side);
    assert.ok(r.battleTerrain(s,"prize").sea);
    assert.deepEqual(r.loadFromString(r.serialize(s)).state.order,s.order);
    // Both deadline outcomes, irrespective of the starting side.
    s.territories.prize.ownerId=side;
    for(let n=0;n<2*e.battleDays;n++){
      assert.ok(!s.winner);
      r.advanceTurn(s);
    }
    assert.equal(s.winner.factionId,side);
    if(e.next){
      const next=r.startNextEra(s).state;
      assert.equal(next.eraId,e.next);
      assert.equal(next.seats.playerCountryId,"east");
      assert.equal(next.chronicle.at(-1).eraId,e.id);
    }
  }
  const s=r.startCampaign({eraId:e.id,mode:"turn",role:"player",playerCountryId:"east",randomStart:true,orderRandom:()=>.999});
  s.phase="combatMove";
  const a=ai.chooseAction(s,"west","offensive");
  assert.equal(a.type,"attack",e.name);
  assert.ok(r.legalAction(s,a).ok);
  const result=r.applyAction(s,{...a,autoResolve:false},r.makeSeededRng(3),{fromAi:true,interactive:true});
  assert.ok(result.ok,e.id+" "+result.reason);
  assert.ok(s.engagement);
}
const seats=["britain","france","italy","germany"];
const game=r.startCampaign({eraId:"1914",mode:"turn",role:"player",playerCountryId:"britain",passTable:true,
  countryControl:Object.fromEntries(seats.map(id=>[id,"human"])),aiEnabled:false,
  randomStart:true,tableNames:Object.fromEntries(seats.map(id=>[id,"Maya"]))});
assert.deepEqual(game.order.slice(0,4),seats);
r.acceptSeat(game,"britain");
for(const id of seats){
  assert.equal(game.activeCountryId,id);
  assert.equal(game.phase,"purchase");
  assert.ok(!game.awaitingSeat);
  r.advanceTurn(game);
}
const geo=require("../js/geography");
for(const id of ["balkans","north-africa","subsahara"]){
  const edges=geo.places.filter(p=>p.territory===id).flatMap(p=>p.outline||[]);
  assert.ok(edges.some(([i])=>geo.places[i]?.territory===id));
  assert.ok(edges.some(([i])=>geo.places[i]?.territory!==id));
}
console.log("Naval openings, victories, Pacific succession, grouped turns and shared edges passed");
