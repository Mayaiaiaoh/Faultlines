"use strict";
const assert = require("node:assert/strict");
const {ERAS} = require("../js/scenarios");
const rules = require("../js/rules");
const render = require("../js/render");
let checks = 0;
for (const eraId of Object.keys(ERAS)) {
  const country = ERAS[eraId].countries.find(c => c.seat !== false);
  for (const mode of ["turn","timeline"]) {
    const state = rules.startCampaign({ eraId, mode, playerCountryId:country.id, role:"player", clockEnabled:true, clockSeconds:120 });
    state.activeCountryId = country.id;
    const ui = { screen:"game", selectedId:state.countries[country.id].capital, display:{}, map:{x:0,y:0,k:1}, pick:{}, buyQty:{}, notice:"Test <message>" };
    for (const phase of mode === "turn" ? rules.PHASES : ["simulation"]) {
      state.phase = phase;
      for (const panel of [undefined,"intel","map"]) {
        const page = render.game(state,{...ui,tablePanel:panel});
        const view = panel || (mode === "turn" ? "board" : "intel");
        assert.ok(page.includes('class="stage" data-view="'+view+'"'),eraId+" "+phase);
        assert.equal((page.match(/id="map-slot"/g)||[]).length,1);
        assert.ok(page.includes('role="status">Test &lt;message&gt;'));
        if(mode === "turn") {
          assert.equal((page.match(/aria-current="step"/g)||[]).length,1);
          assert.equal((page.match(/data-clock-time/g)||[]).length,1);
          assert.ok(page.includes('class="board-scroll"'));
          assert.ok(page.indexOf('class="turn-actions"') > page.indexOf('class="board-scroll"'));
          assert.ok(page.includes('data-act="advance-phase"'));
          if (phase === "purchase") assert.ok(page.includes('class="btn token-action"'));
          if (phase === "combatMove") assert.ok(page.includes('<details class="turn-fold" open><summary>Deployed forces'));
        } else {
          assert.ok(!page.includes('class="turn-track"'));
          assert.ok(page.includes('data-act="speed"'));
        }
        checks++;
      }
    }
  }
}
console.log(checks+" command table render checks passed");
