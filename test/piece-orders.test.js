"use strict";
const assert=require("node:assert/strict");
const rules=require("../js/rules");
const campaign=(playerCountryId="britain")=>rules.startCampaign({
  mode:"turn",eraId:"1914",role:"player",playerCountryId,clockEnabled:false
});
const s=campaign(), home="british-isles";
assert.deepEqual(rules.fieldStatus(s,home),{});
s.phase="combatMove";
assert.equal(rules.fieldStatus(s,home).transport.status,"blocked");
assert.deepEqual(rules.fieldStatus(s,"germany"),{});

// Create a reachable hostile coast to exercise grouped transport and reservations.
s.territories.oceania.ownerId="germany";
s.territories[home].units.infantry=3;
const status=()=>rules.fieldStatus(s,home);
assert.equal(status().destroyer.status,"support");
assert.equal(status().infantry.status,"support");
assert.deepEqual(rules.fieldOrders(s,home,{infantry:3}),{});
const attack=rules.fieldOrders(s,home,{infantry:2,destroyer:1}).oceania;
assert.deepEqual(attack.selection,{infantry:2,destroyer:1,transport:1});
const order={countryId:"britain",type:"attack",fromId:home,toId:"oceania",selection:attack.selection};
assert.ok(rules.stageAction(s,order).ok);
assert.equal(status().transport.status,"staged");
assert.equal(status().infantry.free,1);
assert.equal(status().infantry.status,"blocked");
assert.ok(!rules.stageAction(s,{...order,selection:{infantry:1,transport:1}}).ok);
s.orderQueue.pop();
assert.equal(status().infantry.status,"support");

const fleet=campaign();
fleet.phase="noncombat";
const travel=rules.fieldOrders(fleet,home,{transport:1,destroyer:1}).oceania;
assert.equal(travel.kind,"move");
assert.equal(rules.fieldStatus(fleet,home).transport.status,"move");
assert.ok(rules.stageAction(fleet,{type:"move",countryId:"britain",fromId:home,toId:"oceania",selection:travel.selection}).ok);
assert.ok(rules.commitQueue(fleet).ok);
const sea=rules.fieldStatus(fleet,"oceania");
assert.equal(sea.destroyer.status,"moved");
assert.equal(sea.transport.moved,1);
assert.equal(sea.transport.free,1);
assert.equal(sea.transport.status,"move");
fleet.seats.role="spectator";
assert.deepEqual(rules.fieldStatus(fleet,"oceania"),{});
const land=campaign("germany");
land.phase="combatMove";
assert.equal(rules.fieldStatus(land,"germany").infantry.status,"attack");
const targets=Object.values(rules.fieldOrders(land,"germany",{infantry:1,armour:1}));
assert.ok(targets.length);
for (const t of targets) assert.deepEqual(t.selection,{infantry:1,armour:1});
console.log("Piece rings, group orders, shared lift, partial stacks and spectator checks passed");
