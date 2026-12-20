// A seeded miniature landscape for each theatre. Its random stream is independent of the dice.
(function(g){
  "use strict";
  function paint(canvas,state,item,casting,high=false) {
    const terrain=g.FLRules.battleTerrain(state,item.toId);
    const {key,sea}=terrain;
    let seed=73;
    for(const ch of item.toId) seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const ctx=canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2,0,0,2,0,0);
    function shape(col,...pts) {
      ctx.beginPath();
      for (const [x,y] of pts) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=col;
      ctx.lineWidth=.45;ctx.fill();ctx.stroke();
    }
    function oval(x,y,w,h,c) {
      ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
    }
    const gradient=ctx.createLinearGradient(0,0,0,150);
    gradient.addColorStop(0,"#ac7951");gradient.addColorStop(.28,"#ffe1a0");
    gradient.addColorStop(.36,sea?"#9acad4":"#d7bd77");
    gradient.addColorStop(1,sea?"#103754":"#7d763c");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,640,150);
    oval(312,32,22,22,"#ffedb7");
    for(let i=0;i<28;i++) oval(rand()*640,rand()*35,12+rand()*44,rand()*2,"#ffebba44");
    for(let layer=0;layer<3;layer++) {
      const profile=[[0,58]];
      for(let x=0;x<=650;x+=10) {
        const h=key==="ridge"?39:key==="ocean"?3:17;
        profile.push([x,48+layer*3-h*(.48+.22*Math.cos(.04*x+layer)+rand()*.38)]);
      }
      shape(["#bd895f","#9b7850","#76633d"][layer],...profile,[650,58]);
    }
    const sand=key==="desert";
    // Perspective ground grid. Distant rows are narrow, with ridges rising behind the pieces.
    const project=(x,z,y=0)=>[320+x*360/z,40+(121-y*15)/z];
    const grid=[];
    for(let row=0;row<=24;row++) {
      const z=1+row*.29;
      grid[row]=[];
      for(let col=-22;col<=22;col++) {
        const x=col*.36;
        const rise=sea?rand()*.12:((key==="ridge"?3:1)*Math.sin(x*2+z)*.5+rand()*.55)*Math.min(1,(z-1)*.6);
        grid[row].push(project(x,z,rise));
      }
    }
    const tones=sea?["#235779","#386e85","#1c4d69","#336780"]:sand?["#cf9252","#e6b26a","#dca258","#ba8244"]:
      ["#8f904b","#ae9d53","#99984a","#bca657","#887f3b"];
    for(let row=23;row>=0;row--) for(let i=0;i<44;i++) {
      const a=grid[row],b=grid[row+1];
      if (a[i][0]>650 || a[i+1][0]<-10) continue;
      shape(tones[Math.floor(rand()*tones.length)],a[i],a[i+1],b[i+1],b[i]);
    }
    if(sea) {
      for(let i=0;i<630;i++) {
        const y=55+rand()*96,x=rand()*640;
        ctx.fillStyle=Math.abs(x-310)<rand()*65?"#ffe9a2ae":"#ffedba61";
        ctx.fillRect(x,y,rand()*17,(y-20)/115);
      }
      if(key!=="ocean") for(const side of [0,1]) {
        ctx.save(); if(side){ctx.translate(640,0);ctx.scale(-1,1)}
        const n=side?133:93;
        shape("#eed59b",[0,27],[n,46],[n+4,62],[190,69],[0,82]);
        shape("#74533b",[0,26],[n,45],[n-12,63],[0,80]);
        shape("#50522b",[0,20],[n,45],[n-35,44],[0,32]);
        for(let i=0;i<14;i++) {const x=rand()*n;shape("#9c744b",[x,32+x*.18],[x+6,33+x*.18],[x,69-x*.1]);}
        if(side) {
          shape("#f5dcab",[38,32],[43,9],[49,9],[54,34]);
          shape("#7c3824",[39,8],[46,2],[53,8]);
          ctx.fillStyle="#723421";ctx.fillRect(41,18,10,5);
        }
        ctx.restore();
      }
    } else {
      shape("#d6b67b",[270,150],[350,113],[294,85],[343,58],[349,58],[308,85],[384,113],[329,150]);
      const trees=key==="woods"?200:54;
      for(let i=0;i<trees && !sand;i++){
        const x=rand()*640,y=55+i/trees*26,h=6+rand()*16;
        shape("#444321",[x-6,y],[x,y-h],[x+6,y]);
        shape("#69682e",[x-6,y],[x,y-h],[x,y-4]);
      }
      if(["town","plains","islands"].includes(key)) for(let i=0;i<(key==="town"?15:5);i++) {
        const x=246+rand()*144,y=55+i*1.7,h=i===4?34:9+rand()*9;
        shape("#f1cd88",[x,y],[x,y-h],[x+13,y-h],[x+13,y]);
        shape("#76482e",[x+13,y],[x+13,y-h],[x+21,y-h-4],[x+21,y-4]);
        shape("#9c4324",[x-2,y-h],[x+5,y-h-(i===4?17:7)],[x+16,y-h]);
        shape("#61371f",[x+5,y-h-(i===4?17:7)],[x+17,y-h-8],[x+22,y-h-4],[x+15,y-h]);
        ctx.fillStyle="#623e23";ctx.fillRect(x+4,y-7,4,7);
      }
    }
    const fleet=[];
    for(const [side,right] of [["attacker",false],["defender",true]]) {
      const bag=item[side+"sLeft"]||item[side+"s"]||{};
      const ids=Object.keys(bag).filter(id=>bag[id]>0 && Object.hasOwn(g.FLUnitModels.constructors,id));
      const pieces=ids.slice(0,7);
      for(let n=1;n<7;n++) for(const id of ids) if(bag[id]>n && pieces.length<7) pieces.push(id);
      pieces.forEach((id,i)=>{
        const row=i%2, x0=pieces.length===1?170:66+205*i/(pieces.length-1);
        const x=right?640-x0:x0,y=(row?99:131)-(g.FLUnits.byId[id]?.domain==="air"?30:0);
        const w=(row?81:104)*(pieces.length>4?.76:1);
        oval(x,y-3,w*.42,6,"#281c15a6");
        fleet.push({id,right,x,y,w});
        if(sea) {
          const d=right?1:-1;
          for(const side of [-1,1]) shape("#bdfaff99",[x,y-2],[x+d*w*.6,y+side*8],[x+d*w*.36,y+side*3]);
        }
      });
    }
    if(!g.FLPieces?.formation?.(ctx,fleet,high)){
      for(const {id,right,x,y,w} of fleet) ctx.drawImage(casting(id,right),x-w/2,y-w*.7,w,w*.7);
    }
    const shade=ctx.createLinearGradient(0,115,0,150);
    shade.addColorStop(0,"#21150600");shade.addColorStop(1,"#21150699");
    ctx.fillStyle=shade;ctx.fillRect(0,115,640,35);
  }
  g.FLBattleScene={paint};
})(globalThis);
