const vm=require("node:vm"),assert=require("node:assert/strict"),fs=require("node:fs");
// Exercise the release HTML using a small DOM and timer test double.
const path=require("node:path"),os=require("node:os"),cp=require("node:child_process");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"conquer-"));
const file=path.join(dir,"game.html");
let html;
try {
  cp.execFileSync(process.execPath,["tools/standalone.js",file]);
  html=fs.readFileSync(file,"utf8");
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
const store=new Map(),listeners={},nodes={},timers=new Map();
let timer=0,paints=0;
function mock(q){return nodes[q]??={innerHTML:"",classList:{toggle(){}},style:{},setAttribute(){},querySelector:mock,querySelectorAll:()=>[],getContext:()=>null}}
const app={...mock("app"),addEventListener(k,f){(listeners[k]??=new Set()).add(f)},removeEventListener(k,f){listeners[k].delete(f)}};
const c=vm.createContext({console,performance,setTimeout(f){timers.set(++timer,f);return timer},clearTimeout(i){timers.delete(i)},setInterval(){},clearInterval(){},addEventListener(){},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},document:{body:{dataset:{}},getElementById(id){return id==="app"?app:null},addEventListener(){},removeEventListener(){},querySelector(){return null},querySelectorAll(){return []}}});
c.window=c;
for(const block of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(block[1],c);
const saved=c.FLRules.startCampaign({eraId:"1914",mode:"turn",playerCountryId:"britain"});
c.FLRules.storage.save(saved);
const original=[...store.entries()][0];
function press(cq,value){
  const target={dataset:cq==='open'?{act:"conquer"}:{cq,value},closest(sel){return sel===(cq==="open"?"[data-act]":"[data-cq]")?this:null;}};
  for(const click of [...listeners.click])click({target})
}
const game=()=>JSON.parse(store.get("faultlines.conquer.v1"));
assert.match(app.innerHTML,/data-act="conquer"/);
press("open");assert.match(app.innerHTML,/Watch AI/);
press("mode","watch");press("count","3");press("new");
assert.equal(game().order.length,3);assert.equal(timers.size,1);
press("pause");assert.equal(timers.size,0);
const board=c.FLBattleScene.paint;
c.FLBattleScene.paint=(...args)=>{paints++;board(...args)};
for(let i=0;i<100&&!game().fight;i++)press("step");
assert.ok(game().fight);assert.ok(paints>0);assert.match(nodes["#cq-panel"].innerHTML,/dice-tray/);
press("step");assert.ok(game().fight.pendingDefence);assert.equal(game().fight.round,0);
press("step");assert.equal(game().fight.round,1);assert.match(nodes["#cq-panel"].innerHTML,/data-face/);
const round=game();press("exit");assert.match(app.innerHTML,/data-act="conquer"/);
press("open");press("resume");assert.deepEqual(game(),round);assert.equal(timers.size,0);
press("pause");assert.equal(timers.size,1);press("exit");assert.equal(timers.size,0);
press("open");press("mode","local");press("new");press("replace");
assert.equal(game().mode,"local");
for(let i=0;i<3;i++)press("pick",c.FLConquer.choices(game())[0].from);
assert.equal(game().phase,"Attack");
press("hd");press("hd");
press("skip");assert.equal(game().phase,"Regroup");press("undo");assert.equal(game().phase,"Attack");
const {from,to}=c.FLConquer.choices(game())[0];press("pick",from);press("pick",to);press("commit");assert.ok(game().fight);press("roll");assert.ok(game().fight.pendingDefence);press("defend");press("leave");press("exit");
const C=c.FLConquer,sim=C.create(2,"solo",()=>0);
assert.equal(sim.active,1);
for(let i=0;i<3;i++)C.step(sim);
const attack=C.choices(sim)[0];C.order(sim,attack.from,attack.to,1);
store.set("faultlines.conquer.v1",JSON.stringify(sim));
press("open");press("resume");press("pause");
const [id,fn]=[...timers][0];timers.delete(id);fn();
assert.ok(game().fight.pendingDefence);assert.equal(timers.size,0);
assert.match(nodes["#cq-panel"].innerHTML,/Roll defence · Amber/);
const dice=game().fight.attackRolls;assert.ok(dice.length);
press("exit");press("open");press("resume");
assert.deepEqual(game().fight.attackRolls,dice);assert.equal(timers.size,0);
press("defend");assert.ok(game().fight.review);assert.equal(timers.size,0);
press("review");assert.equal(timers.size,1);press("exit");
assert.equal(store.get(original[0]),original[1]);
console.log("Conquer launch, AI pause, step, battle tray, resume, pass and play and campaign save isolation passed")
