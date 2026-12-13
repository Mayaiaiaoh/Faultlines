"use strict";
const assert = require("node:assert/strict");
const rules = require("../js/rules");
const render = require("../js/render");
const ai = require("../js/ai");
const geo = require("../js/geography");

function campaign(options) {
  return rules.startCampaign({
    eraId:"1914", mode:"turn", role:"player", playerCountryId:"britain",
    countryControl:{france:"human"}, clockEnabled:true, clockSeconds:120, ...options
  });
}
const state = campaign();
state.clock.remaining = 9;
assert.ok(rules.restartClock(state, 120).ok);
assert.equal(state.clock.remaining, 120);
assert.ok(!rules.restartClock(state, 120).ok);
const restored = rules.loadFromString(rules.serialize(state)).state;
assert.ok(!rules.restartClock(restored, 60).ok);
assert.ok(!rules.skipTurn(state, "france").ok);
assert.ok(ai.stageSuggested(state).ok);
assert.ok(state.orderQueue.length);
const infantry = () => Object.values(state.territories).reduce((n,t) => n+(t.units?.infantry||0),0);
const before = infantry();
state.purchased.britain = {infantry:1};
assert.ok(rules.skipTurn(state, "britain").ok);
assert.equal(infantry(), before+1);
assert.equal(state.activeCountryId, "france");
assert.equal(state.orderQueue.length, 0);
assert.ok(!rules.skipTurn(state, "britain").ok);
assert.ok(rules.restartClock(state, 120).ok);
const untimed = campaign({clockEnabled:false});
assert.ok(!rules.restartClock(untimed,120).ok);
assert.ok(rules.skipTurn(untimed,"britain").ok);
for (const blocked of [campaign({mode:"timeline"}),campaign({role:"observer"}),
  Object.assign(campaign(),{engagement:{}}),Object.assign(campaign(),{clock:{remaining:9,deadline:Date.now()-1}})]) {
  assert.ok(!rules.skipTurn(blocked, "britain").ok);
  assert.ok(!rules.restartClock(blocked, 120).ok);
}
assert.equal(new Set(render.paletteNames).size, 17);
const svg = render.mapSvg(campaign({presentation:"admiralty"}));
assert.ok(svg.includes('class="ocean-fill" x="-'+geo.width+'" y="-400" width="'+3*geo.width+'"'));
assert.ok(svg.indexOf('class="ocean-fill"') < svg.indexOf('id="world-body"'));
assert.equal(svg.match(/href="#world-body"/g).length,2);
assert.equal(svg.match(/href="#network"/g).length,2);
assert.equal(svg.match(/>PACIFIC</g).length,1);
console.log("Turn controls and wraparound chart passed");
