"use strict";
const assert=require("node:assert/strict");
const r=require("../js/rules"),render=require("../js/render"),units=require("../js/units");
const miss={d6:()=>6},hit={d6:()=>1};
const page=(s,extra={})=>render.game(s,{display:{},map:{x:0,y:0,k:1},selectedId:"germany",pick:{},buyQty:{},...extra});
function order(s,a,dice=miss) {
  const result=r.applyAction(s,{countryId:"germany",...a},dice);
  assert.ok(result.ok,result.reason);
}
let s=r.practiceBattle();
const before=r.serialize(s);
const plans={attacker:"join:germany:infantry",defender:"join:italy:infantry"};
const preview=page(s,{battlePlans:plans});
assert.match(preview,/3 dice/);
assert.match(preview,/4 dice/);
assert.equal((preview.match(/<canvas [^>]*data-casting=/g)||[]).length,6);
assert.ok(!preview.includes('">">'));
assert.equal(r.serialize(s),before);
assert.match(page(s,{battleMini:true}),/Show board/);
assert.doesNotMatch(page(s,{battleMini:true}),/class="dice-tray"/);
order(s,{type:"rollBattle",plans});
assert.equal(s.engagement.attackRolls.length,3);
assert.equal(s.engagement.defenceRolls.length,4);
let n=0;
order(s,{type:"retreat",toId:"germany"},{d6:()=>++n===1?1:6});
assert.equal(n,4);
assert.equal(s.combat.attackRolls.length,0);
assert.equal(s.combat.withdrawal.survivors.infantry,2);
assert.equal(s.territories.germany.units.infantry,5);
assert.match(page(s,{battleResult:s.combat.seq}),/Unanswered roll/);
assert.doesNotMatch(page(s),/id="battle-overlay"/);
s=r.practiceBattle();
order(s,{type:"retreat",toId:"germany"},hit);
assert.equal(s.combat.outcome,"defender");
assert.equal(s.territories.germany.units.infantry,4);
assert.equal(r.recentJourneys(s).some(x=>x.type==="retreat"),false);
s=r.practiceBattle();
s.countries.france.capital="italy";
order(s,{type:"retreat",countryId:"france",toId:"italy"},hit);
assert.equal(s.combat.attackRolls.length,2);
assert.equal(s.combat.defenceRolls.length,0);
assert.equal(s.territories.italy.units.infantry,5);
assert.equal(s.territories.france.ownerId,"germany");
assert.equal(s.combat.defenderLoss.infantry,2);
for (const dice of [hit,miss]) {
  s=r.practiceBattle();
  s.countries.germany.control=s.countries.france.control="ai";
  s.engagement.aiDuel=true;
  const frames=[];
  r.watchAiBattles(s,()=>order(s,{type:"autoResolve"},dice),frames);
  assert.ok(frames.length);
  assert.equal(frames.at(-1).status,"done");
  assert.match(page(s,{replay:frames}),/AI battle/);
  assert.match(page(s,{replay:frames}),/pause-replay/);
  assert.doesNotMatch(page(s,{replay:frames}),/data-act="roll-battle"/);
}
s=r.startCampaign({eraId:"1914",mode:"turn",role:"player",playerCountryId:"britain",countryControl:{germany:"human",france:"human"},passTable:true,clockEnabled:true});
s.order=["britain","germany","france"];
assert.ok(s.awaitingSeat);
assert.equal(r.legalAction(s,{type:"advancePhase",countryId:"britain"}).ok,false);
r.applyClockExpiry(s,miss);
assert.equal(s.activeCountryId,"britain");
assert.ok(r.acceptSeat(s,"britain"));
assert.ok(r.pactAction(s,"britain","offer","germany","france").ok);
assert.ok(r.skipTurn(s,"britain").ok);
s=r.loadFromString(r.serialize(s)).state;
assert.ok(r.acceptSeat(s,"germany"));
const old=units.relation(s,"britain","germany");
assert.ok(r.pactAction(s,"germany","accept").ok);
assert.ok(units.relation(s,"britain","germany")>=1);
s.phase="combatMove";
s.territories.germany.units={infantry:5};
s.territories.france.units={infantry:3};
r.syncUnits(s);
order(s,{type:"attack",fromId:"germany",toId:"france",selection:{infantry:2}});
order(s,{type:"rollBattle",plans:{attacker:"pact"}});
assert.ok(!r.battleChoices(s,"attacker").some(c=>c.id==="pact"));
order(s,{type:"retreat",toId:"germany"});
for(let i=0;i<8 && s.pacts.length;i++){
  if(s.awaitingSeat)r.acceptSeat(s,s.activeCountryId);
  assert.ok(r.skipTurn(s,s.activeCountryId).ok);
}
assert.equal(s.pacts.length,0);
assert.equal(units.relation(s,"britain","germany"),old);
r.acceptSeat(s,s.activeCountryId);
const actor=s.activeCountryId;
assert.ok(r.concede(s,actor).ok);
assert.ok(s.countries[actor].conceded);
console.log("Battle pools, withdrawal, AI playback, handover and treaty checks passed");

for(const autoCasualties of [true,false]){
  const game=r.practiceBattle();
  game.engagement.attackers.armour=1;
  assert.match(page(game),/Casualties · Auto/);
  assert.match(page(game,{manualLosses:true}),/Casualties · Manual/);
  let count=0;
  order(game,{type:"rollBattle",autoCasualties},{d6:()=>++count===4?1:6});
  assert.equal(game.engagement.round,2);
  if(autoCasualties){
    assert.equal(game.engagement.status,"decision");
    assert.deepEqual(game.engagement.attackerLoss,{infantry:1});
    assert.equal(game.engagement.attackers.armour,1);
  }else{
    assert.equal(game.engagement.status,"casualties");
    order(game,{type:"casualties",selection:{armour:1}});
    assert.deepEqual(game.engagement.attackerLoss,{armour:1});
  }
}
console.log("Automatic weakest-first loss per roll and manual override passed");
