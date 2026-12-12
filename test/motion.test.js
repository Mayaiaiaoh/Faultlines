"use strict";
// Inspect draw calls at controlled times. This tests projection, not GPU output.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const draw=[];
let now=0,location,highlight;
const gl=new Proxy({
 drawingBufferWidth:1200,drawingBufferHeight:700,getProgramParameter(){return true;},
 getUniformLocation(_,name){return name;},
 uniform1f(name,n){if(name==="uSelect")highlight=n;},
 uniform2f(name,x,y){if(name==="uNdc")location=[x,y];},
 drawArrays(){if(highlight===.85)draw.push(location);}
},{get(target,k){return target[k]??(()=>{});}});
const ctx=vm.createContext({console,performance:{now:()=>now},document:{createElement(){return {style:{},getContext(){return gl;}};}}});
ctx.window=ctx;
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
for(const tag of read("index.html").matchAll(/<script src="([^?"]+)/g)){
 if(tag[1]!=="js/main.js")vm.runInContext(read(tag[1]),ctx,{filename:tag[1]});
}
const s=ctx.FLRules.startCampaign({mode:"turn",eraId:"1914",role:"player",playerCountryId:"britain"});
const svg={parentNode:{clientWidth:1200,clientHeight:700,appendChild(c){c.parentNode=this;}},
 querySelector(){return {getScreenCTM:()=>({a:.4,d:.4,e:0,f:0})};},getBoundingClientRect:()=>({left:0,top:0})};
for(const id of ["transport","infantry"]){
 const flights=[{countryId:"britain",selection:{[id]:1},points:[{x:1000,y:500},{x:2000,y:500},{x:2000,y:1500}],begin:0,end:1000}];
 draw.length=0;
 for(now of [0,500,900,1000])ctx.FLPieces.sync(svg,s,{flights,display:{}},true);
 assert.equal(draw.length,3);
 assert.ok(draw.flat().every(Number.isFinite));
 assert.ok(draw[0][0]<draw[1][0] && draw[1][0]===draw[2][0] && draw[2][1]<draw[1][1]);
}
console.log("Transport and land models follow both route legs, then stop");
