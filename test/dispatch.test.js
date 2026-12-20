"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const rules = require("../js/rules");
const render = require("../js/render");
const eras = require("../js/scenarios").ERAS;
let count = 0;
for (const eraId of Object.keys(eras)) {
  const playerCountryId = eras[eraId].countries.find(c=>c.seat!==false).id;
  for (const role of ["player","spectator"]) {
    const state = rules.startCampaign({eraId,role,playerCountryId,mode:"turn"});
    const before = JSON.stringify(state);
    for (const layer of ["political","strength","supply","production"]) {
      const ui = {display:{layer},map:{x:0,y:0,k:1},pick:{},buyQty:{},tablePanel:"map"};
      const cells = render.atlasData(state,ui);
      assert.deepEqual(Object.keys(cells).sort(),Object.keys(state.territories).sort());
      for (const [id,cell] of Object.entries(cells)) {
        if (role==="spectator") assert.equal(cell.strength,"?");
        if (layer==="production") assert.equal(cell.badge,String(state.territories[id].production));
        if (layer==="supply" && cell.badge!=="–") assert.equal(cell.badge,rules.inSupply(state,id)?"✓":"×");
      }
      const html = render.game(state,ui);
      assert.ok(html.includes('data-layer="'+layer+'" aria-pressed="true"'));
      assert.equal(html.split('id="table-compose"').length,2);
      assert.equal(html.split('id="move-history"').length,2);
      assert.ok(!render.game(state,ui,true).includes('id="table-compose"'));
      count++;
    }
    assert.equal(JSON.stringify(state),before);
  }
}
// Exercise real event handlers with a minimal DOM stub. No simulated layout.
const handlers = {}, store = new Map(), nodes = {}, status = {};
let timerStarts = 0;
const app = {addEventListener(name,fn){handlers[name]=fn;}};
const bar = {dataset:{size:"compact"}};
const document = {
  body:{dataset:{}},addEventListener(){},
  getElementById(id){return nodes[id]||null;},
  querySelectorAll(){return [];},
  querySelector(sel){return sel===".dispatch .move-line"?status:null;}
};
nodes.app=app;
const context=vm.createContext({
  document,console,addEventListener(){},clearInterval(){},clearTimeout(){},setInterval(){return ++timerStarts;},
  localStorage:{getItem(k){return store.get(k)||null;},setItem(k,v){store.set(k,v);}}
});
context.window=context;
const read = name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
for (const tag of read("index.html").matchAll(/<script src="([^?"]+)/g)) vm.runInContext(read(tag[1]),context,{filename:tag[1]});
assert.ok(app.innerHTML.includes("Begin campaign"));
nodes["table-surface"]={dataset:{}};
nodes["move-history"]={scrollTop:0,scrollHeight:0,closest(){return bar;}};
nodes["chat-history"]={};
nodes["chat-seat"]={value:"britain",dataset:{turn:"britain"}};
const field=nodes["table-message"]={value:"",focus(){document.activeElement=this;}};
function click(act) {
  const target = {dataset:{act},closest(s){return s==="[data-act]"?this:null;}};
  handlers.click({target});
}
context.matchMedia=query=>({matches:query.includes("max-width: 700px")});
handlers.change({target:{dataset:{field:"random-start"},checked:false}});
click("start");
assert.match(app.innerHTML,/class="stage" data-view="map"/);
assert.match(app.innerHTML,/data-panel="map" aria-pressed="true"/);
assert.match(app.innerHTML,/id="game-menu-toggle".*aria-expanded="false"/);
assert.ok(app.innerHTML.includes("table-compose"));
const state=context.FAULTLINES.read();
function send(text) {
  field.value=text;
  handlers.submit({target:{id:"table-compose"},preventDefault(){}});
}
const before=JSON.stringify(state), timers=timerStarts;
send("    ");
assert.equal(JSON.stringify(state),before);
send("  <test> & chat ");
assert.equal(field.value,"");
assert.ok(nodes["chat-history"].innerHTML.includes("&lt;test&gt; &amp; chat"));
assert.equal(state.tableChat[0].name,"United Kingdom");
assert.equal(JSON.stringify({...state,tableChat:undefined}),before);
assert.equal(timerStarts,timers);
field.value="unfinished";
click("rules");
assert.equal(field.value,"unfinished");
assert.equal(document.activeElement,field);
click("close-modal");
for(let i=1;i<=82;i++) send("Message "+i);
assert.equal(state.tableChat.length,80);
assert.equal(state.tableChat[0].text,"Message 3");
const replay=rules.loadFromString(store.get(rules.SAVE_KEY));
assert.ok(replay.ok);
assert.equal(replay.state.tableChat.at(-1).text,"Message 82");
assert.ok(!render.moveEntries(state,{}).includes("Message 82"));
assert.ok(!render.chatEntries(state).includes("Message 2<"));
const human=rules.startCampaign({eraId:"1914",mode:"turn",role:"player",playerCountryId:"britain",countryControl:{france:"human"}});
assert.deepEqual(render.chatSeats(human).map(s=>s.id).sort(),["britain","france"]);
assert.ok(!render.chatEntries(human).includes("Message 82"));
human.orderQueue=[{type:"move",fromId:"british-isles",toId:"india",selection:{transport:1}}];
const moves=render.moveEntries(human,{aiPreview:{text:"Thinking <test>"}});
assert.ok(moves.includes("Thinking &lt;test&gt;") && moves.includes("Staged") && moves.includes("British Isles"));
console.log(count+" atlas render checks and chat, move history and save tests passed");
for (const pair of [["japan","north-america"],["north-america","japan"]]) {
  const [a,b]=render.routePoints(pair,human);
  assert.equal(Math.abs(a.x-b.x),1208);
}
const lane=render.mapSvg(human).match(/<line class="sea-lane" data-a="north-america" data-b="japan" x1="([^"]+)" y1="[^"]+" x2="([^"]+)"/);
assert.ok(Math.abs(Number(lane[1])-Number(lane[2]))<1800);
console.log("Pacific route and lane checks passed");
const campaignCopy=store.get(rules.SAVE_KEY);
click("confirm-new");
assert.ok(app.innerHTML.includes("Try a Faultline"));
click("practice");
const demo=context.FAULTLINES.read();
assert.equal(demo.engagement.round,1);
assert.ok(demo.engagement.faultline && demo.practice);
assert.equal(demo.presentation,"admiralty");
for(const side of ["attacker","defender"]) assert.ok(rules.battleChoices(demo,side).some(c=>c.fromId));
click("auto-round");
assert.equal((demo.engagement||demo.combat).round,2);
assert.equal(store.get(rules.SAVE_KEY),campaignCopy);
console.log("Practice and Auto leave browser campaign intact");
const untouched=JSON.stringify(demo);
click("colours");
assert.ok(nodes["table-surface"].innerHTML.includes('data-field="country-ink"') || app.innerHTML.includes('data-field="country-ink"'));
const paletteTarget={dataset:{act:"palette",value:"lagoon"},closest(sel){return sel==="[data-act]"?this:null;}};
handlers.click({target:paletteTarget});
assert.equal(document.body.dataset.palette,"lagoon");
handlers.change({target:{dataset:{field:"country-ink",country:"germany"},value:"#aabbcc"}});
const pref=JSON.parse(store.get("faultlines.display.v1"));
assert.equal(render.countryInk(demo,demo.countries.germany,{display:pref}),"#aabbcc");
assert.equal(render.paletteId({palette:"__proto__"}),"classic");
click("reset-ink");
assert.equal(document.body.dataset.palette,"rustic");
assert.deepEqual(JSON.parse(store.get("faultlines.display.v1")).colours,{});
assert.equal(JSON.stringify(demo),untouched);
assert.equal(store.get(rules.SAVE_KEY),campaignCopy);
console.log("Local colours preserve the saved campaign and practice state");
