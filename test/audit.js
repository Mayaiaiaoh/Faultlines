"use strict";
// Invoke in a separate Node process. Observe AI orders without changing game behaviour.
const r=require("../js/rules"), ai=require("../js/ai"), {ERAS}=require("../js/scenarios");
const games=Number(process.argv[2]||20), cap=Number(process.argv[3]||30);
const apply=r.applyAction;
function trial(eraId,seed){
 const s=r.startCampaign({eraId,mode:"turn",role:"spectator",clockEnabled:false,aiEnabled:true,risk:40});
 let x=seed;
 const rng=process.argv[4]==="high" ? {d6(){
  x=(Math.imul(1664525,x)+1013904223)>>>0;
  return 1+Math.floor(x*6/4294967296);
 }} : r.makeSeededRng(seed);
 const row={eraId,seed,turns:0,attacks:0,captures:0,fronts:0,supported:0,bilateral:0,first:null,orders:{},failed:{}};
 r.applyAction=function(state,a,...args){
  const old=state.combat?.seq;
  const result=apply(state,a,...args);
  const group=result.ok?row.orders:row.failed;
  group[a.type]=(group[a.type]||0)+1;
  if(result.ok && a.type==="attack"){
   row.first??=s.round;
   row.attacks++;
   if(s.territories[a.toId].ownerId===a.countryId) row.captures++;
   const c=s.combat;
   if(c && c.seq!==old && c.faultline){
    row.fronts++;
    const sides=new Set((c.support||[]).map(x=>x.side));
    if(sides.size)row.supported++;
    if(sides.size===2)row.bilateral++;
   }
  }
  return result;
 };
 try {
  while(!s.winner && s.round<=cap && row.turns<cap*s.order.length+4){
   ai.runAiTurn(s,rng);row.turns++;
  }
 } finally {r.applyAction=apply;}
 return {...row,round:s.round,outcome:s.winner?.factionId||(s.round>cap?"cap":"guard"),reason:s.winner?.reason};
}
for(let n=0;n<games;n++)for(const id of Object.keys(ERAS))console.log(JSON.stringify(trial(id,1000+17*n)));
