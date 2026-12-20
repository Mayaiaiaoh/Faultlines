"use strict";
// Exercise the real client turn dispatcher with a passive UK seat and virtual timers.
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const handlers={},queue=[],orders=[];
let elapsed=0,seed=1000;
const app={addEventListener(name,fn){handlers[name]=fn;}};
const document={body:{dataset:{}},getElementById(id){return id==="app"?app:id==="table-surface"?{dataset:{}}:null;},
 addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}};
const context=vm.createContext({document,console,performance,requestAnimationFrame(){return 1;},cancelAnimationFrame(){},addEventListener(){},clearInterval(){},setInterval(){},
 localStorage:{getItem(){return null;},setItem(){}},matchMedia(){return {matches:false};},
 setTimeout(fn,ms){const token={fn,ms};queue.push(token);return token;},clearTimeout(token){if(token)token.cancel=true;}});
context.window=context;
for(const tag of read("index.html").matchAll(/<script src="([^?"]+)/g)){
 if(tag[1]==="js/main.js"){
  context.FLRules.makeRandomRng=()=>({d6(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return 1+Math.floor(seed*6/4294967296);
  }});
  const choose=context.FLAI.chooseAction;
  context.FLAI.chooseAction=function(s,id,profile){
   let action=choose(s,id,profile);
   // Counterfactual only. The release code remains unchanged.
   if(process.argv.includes("--advance") && action?.type==="endTurn")
    action={type:"advancePhase",countryId:id};
   orders.push([s.round,id,s.phase,action?.type]);
   return action;
  };
 }
 vm.runInContext(read(tag[1]),context,{filename:tag[1]});
}
function click(act,country){
 const target={dataset:{act,country},closest(sel){return sel==="[data-act]"?this:null;}};
 handlers.click({target});
}
const assert=require("node:assert/strict");
if(process.argv.includes("--replay")) {
 handlers.change({target:{dataset:{field:"random-start"},checked:false}});
click("start");
 const s=context.FAULTLINES.read();
 s.order=["britain","germany","france"];
 s.territories.germany.units={infantry:6};
 s.territories.france.units={infantry:1};
 context.FLRules.syncUnits(s);
 let sent=false;
 context.FLAI.chooseAction=(state,id)=>{
   if(id==="germany" && state.phase==="combatMove" && !sent){
     sent=true;
     return {type:"attack",countryId:id,fromId:"germany",toId:"france",selection:{infantry:3}};
   }
   return {type:"advancePhase",countryId:id};
 };
 click("end-turn");
 function runUntil(done) {
   for(let i=0;i<100 && queue.length && !done();i++){
     const task=queue.shift();
     if(!task.cancel)task.fn();
   }
   assert.ok(done(),s.activeCountryId+" "+s.phase);
 }
 runUntil(()=>app.innerHTML.includes('data-act="pause-replay"'));
 const outcome=JSON.stringify(s.combat);
 click("pause-replay");
 assert.ok(app.innerHTML.includes('>Resume</button>'));
 click("pause-replay");
 click("skip-replay");
 assert.equal(JSON.stringify(s.combat),outcome);
 assert.ok(!app.innerHTML.includes('data-act="pause-replay"'));
 runUntil(()=>s.activeCountryId==="britain" || !!s.winner);
 console.log("AI battle playback pauses, skips and resumes without a second roll");
} else if(process.argv.includes("--all")) {
for(const [eraId,era] of Object.entries(context.FLEras.ERAS)){
 const country=era.countries.find(c=>c.seat!==false).id;
 const target={dataset:{act:"era",era:eraId},closest(sel){return sel==="[data-act]"?this:null;}};
 handlers.click({target});
 handlers.change({target:{dataset:{field:"player"},value:country}});
 for(const c of era.countries.filter(c=>c.seat!==false && c.id!==country))handlers.change({target:{dataset:{field:"control",country:c.id},value:"human"}});
 handlers.change({target:{dataset:{field:"random-start"},checked:false}});
click("start");const s=context.FAULTLINES.read();
 const start=s.activeCountryId;
 if(s.awaitingSeat) click("take-seat",start);
 click("full-auto");
 for(let n=0;n<200 && queue.length;n++){
   const t=queue.shift();if(!t.cancel)t.fn();
 }
 console.log(eraId,start,s.activeCountryId,s.phase,!!s.engagement,s.log.at(-1).text.slice(0,65));
 assert.ok(start!==s.activeCountryId || s.engagement || s.winner || s.round>1);
 click("confirm-new");
}
} else {
const full=process.argv.includes("--full");
if(full) handlers.change({target:{dataset:{field:"control",country:"france"},value:"human"}});
handlers.change({target:{dataset:{field:"random-start"},checked:false}});
click("start");
const s=context.FAULTLINES.read();
if(full){
 assert.ok(s.awaitingSeat && !s.clock.deadline);
 click("take-seat",s.activeCountryId);
 assert.ok(app.innerHTML.includes('data-act="full-auto"'));
 const initial=JSON.stringify(s);
 click("full-auto");
 assert.ok(app.innerHTML.includes('data-act="stop-auto"'));
 click("stop-auto");
 assert.equal(JSON.stringify(s),initial);
 const ship=process.argv.includes("--ship");
 if(ship){
  s.phase="noncombat";
  assert.ok(context.FLRules.stageAction(s,{type:"move",countryId:"britain",fromId:"british-isles",toId:"oceania",selection:{transport:1}}).ok);
 } else click("auto-stage");
 assert.equal(s.orderQueue.length,1);
 const planned=s.orderQueue[0];
 click("full-auto");
 for(let n=0;n<100 && queue.length;n++){
  const t=queue.shift();
  if(!t.cancel)t.fn();
 }
 assert.equal(s.activeCountryId,"france");
 assert.ok(s.awaitingSeat && !s.clock.deadline);
 assert.equal(s.countries.britain.control,"human");
 assert.equal(s.countries.france.control,"human");
 assert.ok(!s.orderQueue.length && !s.engagement);
 assert.ok(s.log.some(l=>l.text.includes("Full Auto complete")));
 assert.ok(s.log.some(l=>l.text.includes("collects income")));
 assert.ok(orders.every(o=>o[1]==="britain"));
 assert.ok(planned.type!=="research" || s.research.britain[planned.track]);
 if(ship){
  const trip=context.FLRules.recentJourneys(s)[0];
  assert.equal(trip.selection.transport,1);
  assert.equal(trip.countryId,"britain");
  assert.deepEqual(Array.from(trip.steps),["british-isles","oceania"]);
  console.log("Ship route recorded during Full Auto");
 }
 console.log("Full Auto stops, honours queued orders and hands off to France");
} else for(let step=0;step<400 && !s.winner && s.round<=5;step++){
 if(s.engagement)click("auto-resolve");
 else if(queue.length){
  const t=queue.shift();
  if(!t.cancel){elapsed+=t.ms;t.fn();}
 }else if(s.activeCountryId==="britain"){
  console.log(JSON.stringify({round:s.round,elapsed,orders:orders.splice(0),reserves:s.purchased}));
  if(process.argv.includes("--advance") && s.round===2 && !process.argv.includes("--long"))break;
  elapsed=0;click("end-turn");
 }else {console.log(JSON.stringify({stopped:s.activeCountryId,uk:s.countries.britain.eliminated,last:s.log.slice(-3)}));break;}
}
}
