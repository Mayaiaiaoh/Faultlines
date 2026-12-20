// Conquer uses the atlas and battle renderer, with its own state and save slot.
(function(g){
  "use strict";
  const M=g.FLMap||require("./map");
  const R=g.FLRules||require("./rules");
  const teams=["Amber","Azure","Jade","Rose"];
  const colours=["#efb55e","#74bef6","#6ed5a3","#ee879b"];
  const key="faultlines.conquer.v1";
  const owned=(s,i=s.active)=>M.ids.filter(k=>s.land[k].owner===i);
  const adjacent=(s,k,friendly)=>M.neighbours[k].filter(j=>(s.land[j].owner===s.active)===friendly);
  const score=(s,i)=>owned(s,i).length;
  function log(s,text){
    s.log.unshift({turn:s.round,team:s.active,text});
    s.log.length=Math.min(40,s.log.length);
  }
  function shuffle(items,random){
    for(let n=items.length-1;n>0;n--){
      const j=Math.floor(random()*(n+1));
      [items[n],items[j]]=[items[j],items[n]];
    }
    return items;
  }
  const actor=s=>s.fight?.pendingDefence||s.fight?.review?s.fight.defender:s.active;
  const isHuman=(s,i=actor(s))=>s.mode==="local"||s.mode==="solo"&&i===0;
  // Only pre-roll decisions within the current human turn are reversible.
  function checkpoint(s,label){
    if(!isHuman(s)||s.winner!==null)return;
    const {history=[],...data}=s;
    s.history=[...history.slice(-5),{label,data:JSON.parse(JSON.stringify(data))}];
  }
  function undo(s){
    const last=s.history?.at(-1);
    if(!last||!isHuman(s)||s.winner!==null||s.fight?.pendingDefence||s.fight?.review||
       last.data.active!==s.active||last.data.round!==s.round)return false;
    const history=s.history.slice(0,-1);
    for(const k of Object.keys(s))delete s[k];
    Object.assign(s,last.data,{history});return true;
  }
  function begin(s){
    s.history=[];s.transferred=false;
    s.active=s.order[s.index];
    s.phase="Reinforce";s.reserve=3;s.orders=2;
    s.from=null;s.to=null;s.amount=1;
    log(s,"Turn begins · 3 reinforcements");
  }
  function create(count=4,mode="solo",random=Math.random){
    if(![2,3,4].includes(count)||!["solo","watch","local"].includes(mode)) throw Error("Invalid table");
    const order=shuffle(Array.from({length:count},(_,i)=>i),random);
    const s={version:1,order,index:0,mode,round:1,land:{},log:[],fight:null,winner:null};
    shuffle(M.ids.slice(),random).forEach((k,i)=>s.land[k]={owner:order[i%count],n:2});
    // Equal opening strengths even when 16 sectors do not divide evenly.
    for(const i of order){
      const holdings=owned(s,i);
      const extra=2*(Math.ceil(16/count)-holdings.length);
      for(let j=0;j<extra;j++)s.land[holdings[j]].n++;
    }
    begin(s);return s;
  }
  function finish(s){
    const best=Math.max(...s.order.map(i=>score(s,i)));
    if(best>=10 || (s.round===10 && s.index===s.order.length-1)){
      const top=s.order.filter(i=>score(s,i)===best);
      s.winner=top.length===1?top[0]:-1;
      log(s,s.winner===-1?"Shared victory":teams[s.winner]+" wins with "+best+" sectors");
      return;
    }
    if(++s.index===s.order.length){s.index=0;s.round++;}
    if(!score(s,s.order[s.index])) return finish(s);
    begin(s);
  }
  function choices(s){
    const options=[];
    if(s.winner!==null||s.fight||s.transferred)return options;
    for(const from of owned(s)){
      if(s.phase==="Reinforce"){options.push({from});continue;}
      if(s.land[from].n<=1)continue;
      for(const to of adjacent(s,from,s.phase==="Regroup"))options.push({from,to});
    }
    return options;
  }
  function clear(s){s.from=s.to=null;s.amount=1;}
  function order(s,from,to,n){
    if(!choices(s).some(a=>a.from===from&&a.to===to))return false;
    const a=s.land[from],b=s.land[to];
    if(s.phase==="Reinforce"){
      checkpoint(s,"reinforcement");
      a.n++;log(s,"+1 · "+M.names[from]);
      if(--s.reserve===0){s.phase="Attack";clear(s);}
    }else{
      if(!Number.isInteger(n)||n<1||n>=a.n)return false;
      if(s.phase==="Regroup"){
        checkpoint(s,"transfer");
        a.n-=n;b.n+=n;log(s,"Moved "+n+" · "+M.names[from]+" → "+M.names[to]);
        if(isHuman(s)){s.transferred=true;clear(s);}else finish(s);
      }else{
        if(n>4||s.orders<1)return false;
        checkpoint(s,"assault");
        s.orders--;a.n-=n;
        s.fight={fromId:from,toId:to,defender:b.owner,attackers:{infantry:n},defenders:{infantry:b.n},round:0};
        log(s,"Sent "+n+" · "+M.names[from]+" → "+M.names[to]);
        clear(s);
      }
    }
    return true;
  }
  function skip(s){
    if(s.winner!==null||s.fight||s.phase==="Reinforce")return false;
    if(s.phase==="Attack"){checkpoint(s,"end attack");s.phase="Regroup";clear(s);log(s,"Attack phase closed");}
    else {s.history=[];finish(s);}
    return true;
  }
  function threshold(f){
    const t=R.battleTerrain({},f.toId);
    return [3+Number(!f.round&&t.side==="attacker"),2+Number(!f.round&&t.side==="defender")];
  }
  function roll(s,random=Math.random){
    const f=s.fight;
    if(!f||f.result||f.review)return false;
    s.history=[];
    const [a,d]=threshold(f);
    const dice=(n,need)=>Array.from({length:Math.min(4,n)},()=>{
      const roll=1+Math.floor(random()*6);
      return {id:"infantry",name:"Infantry",need,roll,hit:roll<=need};
    });
    if(!f.pendingDefence){
      f.attackRolls=dice(f.attackers.infantry,a);
      f.attackHits=f.attackRolls.filter(r=>r.hit).length;
      f.defenceRolls=[];f.defenceHits=0;
      f.attackerLoss=f.defenderLoss=null;
      f.pendingDefence=true;
      log(s,"Attack · "+f.attackHits+" hits against "+teams[f.defender]);
      return true;
    }
    f.pendingDefence=false;
    f.defenceRolls=dice(f.defenders.infantry,d);
    f.defenceHits=f.defenceRolls.filter(r=>r.hit).length;
    const lost=Math.min(f.defenceHits,f.attackers.infantry);
    f.attackers.infantry-=lost;
    // A contested last position stays with the defender on simultaneous exhaustion.
    const held=Math.min(f.attackHits,f.defenders.infantry-Number(!f.attackers.infantry));
    f.defenders.infantry-=held;
    f.attackerLoss={infantry:lost};f.defenderLoss={infantry:held};
    const t=s.land[f.toId];
    t.n=f.defenders.infantry;
    f.round++;
    if(!t.n){
      t.owner=s.active;t.n=f.attackers.infantry;
      f.result=teams[s.active]+" took "+M.names[f.toId];
    }else if(!f.attackers.infantry)f.result=teams[f.defender]+" held "+M.names[f.toId];
    log(s,"Volley "+f.round+" · "+lost+" attackers and "+held+" defenders lost");
    if(f.result)log(s,f.result);
    f.review=isHuman(s,f.defender)&&!isHuman(s,s.active);
    return true;
  }
  function leave(s){
    const f=s.fight;if(!f||f.pendingDefence||f.review)return false;
    s.history=[];
    if(!f.result){s.land[f.fromId].n+=f.attackers.infantry;log(s,"Withdrew to "+M.names[f.fromId]);}
    s.fight=null;
    if(score(s,s.active)>=10)finish(s);
    else if(!s.orders||!choices(s).length)s.phase="Regroup";
    return true;
  }
  function step(s,random=Math.random){
    if(s.winner!==null)return;
    const f=s.fight;
    if(f?.review)return false;
    if(f?.pendingDefence)return isHuman(s)?false:roll(s,random);
    if(f)return f.result||f.round>=6||(f.round&&f.attackers.infantry*2<f.defenders.infantry)?leave(s):roll(s,random);
    const ranked=choices(s).map(({from,to})=>{
      const a=s.land[from],b=s.land[to],front=adjacent(s,from,false);
      const n=Math.min(a.n-1,4);
      let value;
      if(!to)value=front.length?8+front.length-Math.abs(a.n-4):0;
      else if(s.phase==="Regroup")value=!front.length&&adjacent(s,to,false).length?n:0;
      else value=n-b.n+1;
      return {from,to,n,value:value+random()*.25};
    }).sort((a,b)=>b.value-a.value);
    const best=ranked[0];
    return best&&(s.phase==="Reinforce"||best.value>=1)?order(s,best.from,best.to,best.n):skip(s);
  }
  const api={actor,isHuman,undo,create,choices,order,skip,roll,leave,step,score,threshold};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;

  const esc=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const btn=(id,label,style="",value="",disabled=false)=>'<button type="button" class="btn '+style+'" data-cq="'+id+'" data-value="'+value+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  const badge=(i,text)=>'<span class="cq-team" style="--team:'+colours[i]+'">'+text+'</span>';
  const modes={solo:["Solo","Command Amber against the computer."],local:["Pass & play","Take turns together on one device."],watch:["Watch AI","Pause or step through every decision."]};
  function read(){
    try{
      const s=JSON.parse(localStorage.getItem(key));
      if(s?.version===1 && Number.isInteger(s.round) && s.round>=1 && s.round<=10 && Array.isArray(s.order) && s.order.every(i=>Number.isInteger(i)&&i>=0&&i<4) && Number.isInteger(s.reserve) && Number.isInteger(s.amount) && Number.isInteger(s.orders) && Object.hasOwn(modes,s.mode) && Array.isArray(s.log) && s.order.includes(s.active) &&
        M.ids.every(k=>s.order.includes(s.land[k].owner)&&Number.isInteger(s.land[k].n)&&s.land[k].n>0) &&
        ["Reinforce","Attack","Regroup"].includes(s.phase))return s;
    }catch{}
    return null;
  }
  function mount(root,casting,exit,defaultHD=false){
    let hd=defaultHD;
    try{hd=JSON.parse(localStorage.getItem("faultlines.conquer.hd"))??defaultHD;}catch{}
    const quality=()=>'<button class="btn cq-hd" aria-pressed="'+hd+'" data-cq="hd" title="Animated water, raised territories and miniatures">HD '+(hd?'On':'Off')+'</button>';
    const render=g.FLRender;
    let s=null,mode="solo",count=4,paused=false,speed=1,timer,high=false,zoom=1,saved=read(),warning="",confirm=false;
    const human=()=>isHuman(s);
    const rules='<p>Control <b>10 of 16 sectors</b> or lead after ten rounds. Equal leaders share victory.</p>'+
      '<p><b>01 &nbsp; Reinforce</b> &nbsp; Place three troops, one at a time.</p>'+
      '<p><b>02 &nbsp; Attack</b> &nbsp; Make up to two assaults along land or sea links. Send up to four troops and leave one behind.</p>'+
      '<p><b>03 &nbsp; Regroup</b> &nbsp; Make one transfer to a neighbouring friendly sector, or end your turn.</p>';
    function menu(){
      const symbols={
        solo:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 7 0 0 1 16 0v2"/>',
        local:'<circle cx="9" cy="8" r="3.5"/><path d="M2 21v-2a7 6 0 0 1 14 0v2 M16 5a3 3 0 0 1 0 6 M18 14q5 1 4 7"/>',
        watch:'<path d="M1 12Q12 -4 23 12Q12 28 1 12Z"/><circle cx="12" cy="12" r="4"/>'
      };
      root.innerHTML='<main class="cq cq-menu"><header>'+btn("exit","‹ &nbsp; Faultlines")+'<small>WORLD STRATEGY &nbsp; / &nbsp; 16 SECTORS</small>'+quality()+'</header>'+
        '<div class="cq-hero"><small>FAULTLINES &nbsp; / &nbsp; WORLD COMMAND</small><h1>Conquer</h1><p>Take ten sectors. Hold the lead.</p></div>'+
        '<div class="cq-options"><section><h2>Choose your table</h2>'+
        Object.entries(modes).map(([id,[title,desc]])=>btn("mode",'<svg viewBox="0 0 24 24" aria-hidden="true">'+symbols[id]+'</svg><b>'+title+'</b><span>'+desc+'</span>',"cq-mode "+(mode===id?"on":""),id)).join("")+
        '<h3>Players</h3><div class="cq-row">'+[2,3,4].map(n=>btn("count",n+" players",n===count?"on":"",n)).join("")+'</div></section>'+
        '<section class="cq-brief"><small>YOUR OBJECTIVE</small><h2>Ten sectors to win</h2><p>Or lead after round 10. Tied leaders share victory.</p>'+
        '<div class="cq-lineup">'+teams.slice(0,count).map((t,i)=>badge(i,t)).join("")+'</div>'+
        '<p>Reinforce with three troops. Launch up to two attacks. Regroup with one transfer.</p>'+
        (saved?btn("resume","Resume Conquer · Round "+saved.round,"cq-wide resume-beacon"):"")+
        (confirm?'<p>Replace the current Conquer save?</p>'+btn("replace","Start new game","primary")+btn("cancel","Cancel"):btn("new","Start Conquer &nbsp; →","primary cq-wide"))+
        '<small>Random turn order · Separate campaign save</small></section></div></main>';
    }
    function schedule(){
      clearTimeout(timer);
      if(!paused&&s.winner===null&&!human()&&!document.hidden){
        timer=setTimeout(()=>{step(s);refresh();},(s.fight?2700:1750)/speed);
      }
    }
    let pan=null,drag=null,moved=false;
    function bindPan(){
      const svg=root.querySelector(".cq-map");
      svg.onpointerdown=e=>{
        moved=false;
        if(zoom===1||e.button!==0)return;
        const scale=svg.getScreenCTM()?.a;
        if(!scale)return;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale,start:pan};
      };
      svg.onpointermove=e=>{
        if(!drag||e.pointerId!==drag.id)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!moved&&Math.hypot(dx,dy)<6)return;
        moved=true;svg.setPointerCapture(e.pointerId);
        svg.classList.add("dragging");
        pan=[drag.start[0]-dx/(zoom*drag.scale),drag.start[1]-dy/(zoom*drag.scale)];
        pan.focus=drag.start.focus;camera();
      };
      svg.onpointerup=svg.onpointercancel=svg.onpointerleave=()=>{drag=null;svg.classList.remove("dragging");};
    }
    function camera(){
      const svg=root.querySelector(".cq-map");
      svg.classList.toggle("magnified",zoom>1);
      const [x,y]=pan;
      const clamp=(n,len)=>Math.min(0,Math.max(len*(1-zoom),n));
      const tx=clamp(1800-x*zoom,3600),ty=600*(1-zoom)+clamp(1025-(y-600)*zoom,2050);
      root.querySelector(".cq-camera").style.transform='translate('+tx+'px,'+ty+'px) scale('+zoom+')';
    }
    // Reuse the battle renderer without allocating a WebGL context per sector.
    function miniatures(){
      const defs=root.querySelector("#cq-models");
      if(!hd||defs.innerHTML||!document.createElement)return;
      const c=document.createElement("canvas");c.width=300;c.height=300;
      const ctx=c.getContext("2d");
      if(!ctx)return;
      defs.innerHTML=colours.map((hex,i)=>{
        ctx.clearRect(0,0,300,300);ctx.setTransform(2,0,0,2,0,0);
        const colour=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255);
        if(!g.FLPieces.formation(ctx,[{id:"infantry",x:75,y:133,w:160,colour}],false))
          ctx.drawImage(casting("infantry",false),0,20,150,105);
        return '<image id="cq-man-'+i+'" width="162" height="162" href="'+c.toDataURL()+'"/>';
      }).join("");
    }
    function stopSea(){
      g.FLOcean?.mount(null);
      root.querySelector(".cq-chart .sea-surface")?.remove?.();
    }
    function setQuality(){
      const field=root.querySelector(".cq-chart");
      stopSea();
      field.classList.toggle("is-hd",hd);
      field.classList.toggle("is-rising",hd);
      field.onanimationend=e=>{
        if(e.animationName==="cq-lift")field.classList.toggle("is-rising",false);
      };
      if(hd){g.FLOcean?.mount(field);miniatures();}
    }
    function board(){
      const groups=Object.fromEntries(M.ids.map(k=>[k,[]]));
      for(const p of g.FLGeo.places) if(groups[p.territory])groups[p.territory].push(p.d);
      root.innerHTML='<main class="cq cq-game"><header>'+btn("exit","‹ &nbsp; Home")+'<h2>Conquer</h2><div id="cq-clock"></div></header>'+
       '<div class="cq-layout"><section class="cq-world"><div id="cq-scores"></div><div class="cq-chart">'+
       '<svg class="cq-map" viewBox="0 600 3600 2050" aria-label="Conquer world map"><defs id="cq-models"></defs><g class="cq-camera"><path class="cq-grid" d="'+g.FLGeo.graticule+'"/><g class="cq-shelf">'+M.ids.map(k=>'<use href="#cq-terrain-'+k+'"/>').join("")+'</g>'+
       M.ids.map(k=>'<g data-cq="pick" data-value="'+k+'"><title>'+M.names[k]+'</title><path id="cq-terrain-'+k+'" fill-rule="evenodd" d="'+groups[k].join("")+'"/></g>').join("")+
       '<g id="cq-routes"></g><g id="cq-pins"></g></g></svg>'+
       '<div class="cq-zoom">'+btn("zoom","−","","out")+btn("zoom","World","","reset")+btn("zoom","+","","in")+'</div></div>'+
       '<div id="cq-log"></div></section><aside id="cq-panel"></aside></div></main>';
      bindPan();setQuality();refresh();
    }
    // Offset the crowded European counters without moving the coastlines.
    const pins={"british-isles":[1550,1030],france:[1650,1250],italy:[1830,1375],germany:[1890,1140],
      scandinavia:[1980,890],balkans:[2100,1260],"north-africa":[1780,1590]};
    const xy=k=>pins[k]||M.stations[k].land;
    function route(a,b){
      const [x,y]=xy(a),[u,v]=xy(b);
      if(Math.abs(x-u)<1800)return 'M'+x+' '+y+'L'+u+' '+v;
      const dx=x<u?-3600:3600;
      return 'M'+x+' '+y+'L'+(u+dx)+' '+v+'M'+u+' '+v+'L'+(x-dx)+' '+y;
    }
    function chart(){
      const f=s.fight,from=f?.fromId||s.from,to=f?.toId||s.to;
      const enabled=choices(s);
      const legal=new Set(enabled.filter(a=>!from||a.from===from).map(a=>from?a.to:a.from));
      let markers="";
      for(const k of M.ids){
        const t=s.land[k],c=colours[t.owner],[x,y]=xy(k);
        const area=root.querySelector('.cq-camera > [data-value="'+k+'"]');
        area.setAttribute("fill",c);
        area.classList.toggle("cq-active",t.owner===s.active);
        area.setAttribute("opacity",k===from||k===to?1:legal.has(k) ? .84 : .56);
        const selected=k===from||k===to;
        const model=hd?'<use href="#cq-man-'+t.owner+'" x="-81" y="-159" pointer-events="none"/>':"";
        markers+='<g data-cq="pick" data-value="'+k+'" transform="translate('+x+' '+y+')"><title>'+M.names[k]+' · '+teams[t.owner]+' · '+t.n+'</title>'+
          '<path d="M0 0L'+(M.stations[k].land[0]-x)+' '+(M.stations[k].land[1]-y)+'" stroke="'+c+'" stroke-width="6"/>'+
          model+(selected||legal.has(k)?'<circle r="71" fill="none" stroke="#fff" stroke-width="'+(selected?12:5)+'" '+(selected?"":'stroke-dasharray="12 9"')+'/>':"")+
          '<circle r="56" fill="#0d1922" stroke="'+c+'" stroke-width="12"/><text y="21" font-size="65" text-anchor="middle" font-weight="750" fill="white">'+t.n+'</text></g>';
      }
      root.querySelector("#cq-pins").innerHTML=markers;
      root.querySelector("#cq-routes").innerHTML=M.links.filter(([a,b,sea])=>from?a===from||b===from:sea).map(([a,b,sea])=>
        '<path d="'+route(a,b)+'" fill="none" stroke="'+(to&&(a===to||b===to)?"#ffdd92":"#f3f8fc")+'" opacity="'+(from ? .9 : .29)+'" stroke-width="'+(from?9:5)+'" '+(sea?'stroke-dasharray="24 18"':"")+'/>').join("");
      const focus=to||from||owned(s)[0]||M.ids[0];
      if(!pan||pan.focus!==focus){pan=[...xy(focus)];pan.focus=focus;}
      camera();
    }
    function battle(){
      const f=s.fight,[a,d]=f.review?[f.attackRolls[0].need,f.defenceRolls[0].need]:threshold(f),terrain=R.battleTerrain({},f.toId);
      const pools={attacker:{bag:{infantry:Math.min(4,f.attackers.infantry)}},defender:{bag:{infantry:Math.min(4,f.defenders.infantry)}}};
      const waiting=f.pendingDefence;
      const dice=pools.defender.bag.infantry;
      const danger=f.attackHits>=f.defenders.infantry;
      const need=f.attackers.infantry;
      const goal=need>dice?"You can inflict up to "+dice+" losses.":need+" hit"+(need===1?"":"s")+" will stop the assault.";
      const report=waiting?'<div class="cq-call" role="status"><b>'+teams[s.active]+' scored '+f.attackHits+' hit'+(f.attackHits===1?'':'s')+'</b><br>'+teams[f.defender]+' rolls '+dice+(dice===1?' die':' dice')+'. Each '+(d===1?'1':'roll of '+d+' or less')+' hits. '+(danger&&need>dice?'The position will fall, but you can still strike back.':goal)+'</div>':"";
      const rank=(side,i,bag,need)=>'<section class="'+side+'">'+badge(i,teams[i])+
        render.battleRanks(bag,null,side,f[side+"Loss"])+(!f.result?'<small>Hit on '+need+' or less</small>':'')+'</section>';
      return '<section class="cq-battle"><small>BATTLE BOARD &nbsp; / &nbsp; '+terrain.name+'</small><h2>'+M.names[f.toId]+'</h2><p>From '+M.names[f.fromId]+'</p>'+
       '<div class="landscape"><button data-cq="angle">'+(high?"Side view":"Overhead view")+' ↗</button><canvas width="1280" height="300" aria-label="Battle formations"></canvas></div>'+
       '<div class="opponents">'+rank("attacker",s.active,f.attackers,a)+rank("defender",f.defender,f.defenders,d)+'</div>'+
       '<div class="'+(waiting?'cq-defending':'toss')+'">'+render.diceTray(f,pools)+'</div>'+report+
       (f.result?'<h3>'+esc(f.result)+'</h3>':waiting?'':'<p>Up to four dice per side. '+(f.round?"":"First volley gives +1 to the "+terrain.side+". ")+'The defender keeps the last post on a simultaneous wipeout.</p>')+
       '<div class="cq-controls">'+(human()?(waiting?btn("defend","Roll defence · "+teams[f.defender],"primary cq-wide"):f.review?btn("review","Continue","primary cq-wide"):f.result?btn("leave","Continue","primary cq-wide"):btn("roll","Roll attack","primary")+btn("leave","Withdraw")):waiting?"Waiting for "+teams[f.defender]+" to defend…":"")+'</div></section>';
    }
    function panel(){
      if(s.fight)return battle();
      if(s.winner!==null)return '<h2>'+(s.winner<0?"Shared victory":teams[s.winner]+" wins")+'</h2><p>'+Math.max(...s.order.map(i=>score(s,i)))+' sectors · Round '+s.round+'</p>'+btn("again","New game","primary")+btn("exit","Home");
      const list=choices(s),deploy=s.phase==="Reinforce",attack=s.phase==="Attack";
      const prompt=deploy?"Place "+s.reserve+" more":attack?s.orders+" assaults available":"Move once or end turn";
      let html='<small>ROUND '+esc(s.round)+' / 10 &nbsp; · &nbsp; '+teams[s.active]+'</small><h2>'+s.phase+'</h2><p>'+prompt+'</p>';
      if(!human())return html+'<p>'+(paused?"Paused. Step through the next decision.":"Computer in command")+'</p>'+rules;
      const sources=[...new Set(list.map(a=>a.from))];
      const row=k=>btn("pick",M.names[k]+' <b>'+s.land[k].n+'</b>',[s.from,s.to].includes(k)?"on":"",k);
      html+='<p>'+(deploy?"Select a sector to add one troop.":s.from?"Choose a linked "+(attack?"opponent":"friendly sector")+".":"Choose a starting sector.")+'</p>';
      if(s.transferred)return html+'<p>Transfer complete. Undo to change it or end your turn.</p>'+btn("skip","End turn →","primary cq-wide");
      if(!sources.length)html+='<p>No legal orders this phase.</p>';
      if(!s.from)html+='<div class="cq-list">'+sources.map(row).join("")+'</div>';
      else {
        html+=btn("clear","‹ "+M.names[s.from]+" · Change source","cq-wide")+'<div class="cq-list">'+list.filter(a=>a.from===s.from).map(a=>row(a.to)).join("")+'</div>';
        if(s.to){
          const limit=Math.min(s.land[s.from].n-1,attack?4:Infinity);
          html+='<div class="cq-row">'+btn("less","−","","",s.amount<=1)+'<b>'+s.amount+(s.amount===1?' troop':' troops')+'</b>'+btn("more","+","","",s.amount>=limit)+'</div>'+
          btn("commit",attack?"Open battle board":"Transfer troops","primary cq-wide");
        }
      }
      return html+(!deploy?btn("skip",attack?"End attack →":"End turn →","cq-wide"):"");
    }
    function refresh(){
      try{localStorage.setItem(key,JSON.stringify(s));saved=s;warning="";}
      catch{warning="Browser save unavailable";}
      root.querySelector("#cq-clock").innerHTML=quality()+(s.winner!==null?"":human()?badge(actor(s),teams[actor(s)]+(s.fight?.pendingDefence?" to defend":s.fight?.review?" · Review":" to play")):
        btn("pause",paused?"Play":"Pause","on")+btn("step","Step","","",!paused)+btn("speed",speed+"×"))+btn("help","Rules");
      root.querySelector("#cq-scores").innerHTML=s.order.map(i=>'<span class="'+(actor(s)===i?"current":"")+'">'+badge(i,teams[i]+" · "+score(s,i))+'</span>').join("");
      chart();
      const panelEl=root.querySelector("#cq-panel");
      const phases=["Reinforce","Attack","Regroup"].map((phase,i)=>'<span class="'+(phase===s.phase?"now":"")+'">'+(i+1)+' '+phase+'</span>').join("");
      panelEl.innerHTML='<div class="cq-phases">'+phases+'</div>'+(human()&&s.history?.length&&s.winner===null?btn("undo","↶ Undo "+esc(s.history.at(-1).label),"cq-undo"):"")+panel()+'<div class="cq-warning">'+warning+'</div>';
      panelEl.scrollTop=0;
      if(s.fight){
        g.FLBattleScene.paint(panelEl.querySelector(".landscape canvas"),{},s.fight,casting,high);
        for(const node of panelEl.querySelectorAll("[data-casting]"))
          node.getContext("2d").drawImage(casting(node.dataset.casting,!!node.closest(".defender")),0,0);
      }
      root.querySelector("#cq-log").innerHTML='<small>TURN LOG</small>'+s.log.map(l=>'<div>'+badge(l.team,esc(l.turn)+' · '+teams[l.team])+' '+esc(l.text)+'</div>').join("");
      root.querySelector("#cq-log").scrollTop=0;
      schedule();
    }
    function click(e){
      const node=e.target.closest("[data-cq]");
      if(!node||node.disabled)return;
      const {cq:id,value:k}=node.dataset;
      if(id==="pick"&&moved&&e.target.closest(".cq-map")){moved=false;return;}
      if(id==="exit"){
        stopSea();clearTimeout(timer);root.removeEventListener("click",click);
        document.removeEventListener("visibilitychange",scheduleVisible);exit();return;
      }
      if(id==="hd"){
        hd=!hd;
        try{localStorage.setItem("faultlines.conquer.hd",JSON.stringify(hd));}catch{}
        if(s){setQuality();refresh();}else menu();
        return;
      }
      if(id==="again"){stopSea();s=null;confirm=false;menu();return;}
      if(!s){
        if(id==="mode")mode=k;
        if(id==="count")count=Number(k);
        if(id==="cancel")confirm=false;
        if(id==="new"&&saved){confirm=true;menu();return;}
        if(id==="new"||id==="replace"||id==="resume"){
          s=id==="resume"?saved:create(count,mode);mode=s.mode;count=s.order.length;
          paused=id==="resume"&&!human();zoom=1;pan=null;board();return;
        }
        menu();return;
      }
      if(id==="help"){
        clearTimeout(timer);
        const d=document.createElement("dialog");
        d.className="cq cq-help";
        d.innerHTML='<h2>Conquer</h2>'+rules+'<p>Solid links cross land. Dashed links cross water. Numbers show troops. White rings show valid choices.</p><p>Roll attack first, then defence. Both groups fire before losses apply. Undo is available before dice or a handover.</p><p>Each troop rolls one die, up to four per side. Attack hits on 1–3 and defence on 1–2. Terrain improves one side by one on the first volley. Each hit removes one opposing troop. Withdraw to return survivors to the starting sector.</p>'+btn("close","Done","primary");
        root.appendChild(d);d.onclose=()=>{d.remove();schedule();};d.showModal();return;
      }
      if(id==="close"){node.closest("dialog").close();return;}
      if(id==="zoom"){zoom=k==="reset"?1:Math.min(4,Math.max(1,zoom+(k==="in" ? .75 : -.75)));camera();return;}
      if(id==="angle")high=!high;
      else if(!human()&&s.winner===null){
        if(id==="pause")paused=!paused;
        else if(id==="step"&&paused)step(s);
        else if(id==="speed")speed=speed===1?2:speed===2 ? .5 : 1;
        else return;
      }else if(s.winner===null){
        if(id==="pick"&&!s.fight){
          const list=choices(s);
          if(s.phase==="Reinforce"){if(!order(s,k))return;}
          else if(s.from&&list.some(a=>a.from===s.from&&a.to===k)){
            s.to=k;s.amount=Math.min(s.land[s.from].n-1,s.phase==="Attack"?4:Infinity);
          }else if(list.some(a=>a.from===k)){s.from=k;s.to=null;}
          else return;
        }else if(id==="commit")order(s,s.from,s.to,s.amount);
        else if(id==="less")s.amount--;
        else if(id==="more")s.amount++;
        else if(id==="clear")clear(s);
        else if(id==="skip")skip(s);
        else if(id==="undo")undo(s);
        else if(id==="roll"&&s.fight&&!s.fight.pendingDefence)roll(s);
        else if(id==="defend"&&s.fight?.pendingDefence)roll(s);
        else if(id==="review"&&s.fight?.review){s.fight.review=false;if(s.fight.result)leave(s);}
        else if(id==="leave")leave(s);
        else return;
      }
      refresh();
    }
    function scheduleVisible(){if(s&&!root.querySelector("dialog"))schedule();}
    root.addEventListener("click",click);
    document.addEventListener("visibilitychange",scheduleVisible);
    menu();
  }
  g.FLConquer={...api,mount};
})(globalThis);
