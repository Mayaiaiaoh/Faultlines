"use strict";
const assert=require("node:assert/strict");
const r=require("../js/rules"), render=require("../js/render");
const miss={d6:()=>6};
function act(s,a,rng=miss) {
  const out=r.applyAction(s,{countryId:s.activeCountryId,...a},rng);
  assert.ok(out.ok,out.reason);
}
function save(s) {
  const out=r.loadFromString(r.serialize(s));
  assert.ok(out.ok,out.reason);
  return out.state;
}
const fresh=capitalGuard=>r.startCampaign({eraId:"1914",mode:"turn",role:"player",playerCountryId:"britain",capitalGuard});
const classic=fresh(false),extra=fresh(true);
assert.equal(classic.territories["british-isles"].units.infantry,undefined);
assert.equal(save(extra).territories["british-isles"].units.infantry,1);
assert.equal(save(classic).territories["british-isles"].units.infantry,undefined);
assert.equal(extra.territories["british-isles"].units.destroyer,1);
assert.equal(new Set(render.paletteNames.filter(id=>id.startsWith("rustic")).map(palette=>
  render.countryInk(extra,extra.countries.britain,{display:{palette}}))).size,4);
const signature=["treasure","lagoon","porcelain","midnight"];
const channel=r.channelPractice();
for (const palette of signature) assert.equal(render.paletteId({palette}),palette);
for (const [campaign,id] of [[channel,"channel"],[extra,"british-isles"]]) {
  const fills=signature.map(palette=>render.atlasData(campaign,{display:{palette,layer:"political"}})[id].fill);
  assert.equal(new Set(fills).size,signature.length);
}
let s=r.channelPractice();
assert.equal(r.battleTerrain(s,"channel").key,"strait");
assert.equal(r.battleTerrain(s,"atlantic").key,"ocean");
const preview=r.battlePools(s,{defender:"terrain"});
const budget=s.countries.england.industry;
act(s,{type:"rollBattle",plans:{defender:"terrain"}});
assert.equal(s.engagement.defenceModifiers,preview.defender.mod);
assert.equal(s.countries.england.industry,budget);
assert.ok(!r.battleChoices(s,"defender").some(c=>c.id==="terrain"));
act(s,{type:"rollBattle",plans:{attacker:"join:biscay:galleon",defender:"join:england:galleon"}});
s=save(s);
assert.equal(s.engagement.attackRolls.length,4);
assert.equal(s.engagement.defenceRolls.length,4);
assert.equal(s.territories.biscay.units.galleon,1);
assert.equal(s.territories.england.units.galleon,1);
assert.ok(!r.battleChoices(s,"defender").some(c=>c.fromId));
act(s,{type:"rollBattle"});
assert.ok(r.battleChoices(s,"defender").some(c=>c.fromId==="england"));
s=r.channelPractice();
let count=0;
act(s,{type:"autoRound"},{d6:()=>++count<=3?1:6});
assert.equal(s.territories.channel.ownerId,"spain");
assert.equal(s.territories.channel.units.galleon,3);
assert.equal(s.engagement,null);
s=r.practiceBattle();
s.territories.germany.units.fighter=1;
r.syncUnits(s);
act(s,{type:"rollBattle",plans:{attacker:"join:germany:fighter"}});
assert.equal(s.engagement.attackers.fighter,1);
assert.equal(s.territories.germany.units.fighter,undefined);
s.order=["germany","france","britain"];
s.turnIndex=0;
s.countries.britain.control="human";
s.settings.passTable=true;
s.settings.clockEnabled=true;
s.pacts=[{from:"britain",to:"france",target:"germany",active:true,used:[],left:4}];
assert.ok(r.holdFront(s));
assert.equal(s.engagement,null);
assert.ok(r.skipTurn(s,"germany").ok);
s=save(s);
assert.ok(s.awaitingSeat);
assert.ok(r.acceptSeat(s,"france"));
s.phase="noncombat";
assert.ok(!r.legalAction(s,{type:"move",countryId:"france",fromId:"france",toId:"italy",selection:{infantry:1}}).ok);
act(s,{type:"move",fromId:"italy",toId:"france",selection:{infantry:1}});
assert.ok(r.skipTurn(s,"france").ok);
assert.ok(r.acceptSeat(s,"britain"));
s.countries.britain.industry=5;
assert.equal(r.aidSide(s),"defender");
assert.ok(r.aidFront(s));
assert.equal(s.countries.britain.industry,3);
assert.ok(!r.aidFront(s));
assert.ok(r.skipTurn(s,"britain").ok);
s=save(s);
assert.ok(s.awaitingSeat && !s.engagement);
assert.ok(r.acceptSeat(s,"germany"));
assert.equal(s.engagement.defenders.infantry,4);
assert.equal(s.engagement.attackers.fighter,1);
assert.ok(!r.canHoldFront(s));
assert.equal(s.front,null);
const mod=r.battlePools(s,{}).defender.mod;
act(s,{type:"rollBattle"});
assert.equal(s.engagement.defenceModifiers,mod);
assert.equal(r.battlePools(s,{}).defender.mod,mod-1);
act(s,{type:"retreat",toId:"germany"});
assert.equal(s.phase,"purchase");
assert.equal(s.territories.germany.units.fighter,1);
assert.equal(s.territories.germany.units.infantry,6);
console.log("Terrain bonuses, garrisons, sea control, support, holds, saved handovers and pact aid passed");

for(const [eraId,scenario] of Object.entries(require("../js/scenarios").ERAS)){
  const seats=scenario.countries.filter(c=>c.id!=="open");
  const state=r.startCampaign({eraId,mode:"turn",playerCountryId:seats[0].id});
  const reversed={...state,order:state.order.slice().reverse()};
  for(const palette of render.paletteNames){
    const ui={display:{palette}};
    const inks=seats.map(c=>render.countryInk(state,c,ui));
    assert.equal(new Set(inks).size,seats.length,eraId+" "+palette);
    assert.deepEqual(inks,seats.map(c=>render.countryInk(reversed,c,ui)));
    const fills=new Map();
    for(const [k,cell] of Object.entries(render.atlasData(state,ui))){
      const owner=state.territories[k].ownerId;
      if(!owner||owner==="open")continue;
      if(fills.has(cell.fill))assert.equal(fills.get(cell.fill),owner,eraId+" "+palette);
      fills.set(cell.fill,owner);
    }
  }
}
{
  const state={eraId:"1914"},ui={display:{colours:{"1914/france":"#cc3152","1914/germany":"#cc3152"}}};
  const inks=["france","germany","britain"].map(id=>render.countryInk(state,{id},ui));
  assert.equal(new Set(inks).size,3);
}
console.log("Distinct political colours and stable turn order across all scenarios and palettes passed");
