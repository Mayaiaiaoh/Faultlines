// Directional swell and wind ripples, sampled as a seamless normal field.
// One shared tile keeps the amount of work independent of the map's zoom.
(function (g) {
  "use strict";
  let canvas, ctx, pixels, waves, timer, host;
  const W=384, H=256, tau=Math.PI*2;
  function create() {
    canvas=document.createElement("canvas");
    canvas.width=W; canvas.height=H;
    ctx=canvas.getContext("2d",{alpha:false});
    if (!ctx) return false;
    pixels=ctx.createImageData(W,H);
    let seed=83;
    function random(){seed=seed*16807%2147483647;return seed/2147483647;}
    waves=Array.from({length:24},(_,i)=>{
      const frequency=2*Math.pow(42,i/23);
      // Long-crested swell, crossing waves and short wind chop.
      const angle=(i%4===0 ? -.78 : 1.27)+(random()-.5)*(i<9?.48:1.2);
      const kx=Math.round(Math.cos(angle)*frequency*1.5);
      const ky=Math.round(Math.sin(angle)*frequency);
      const phase=random()*tau;
      const a=new Float32Array(W*H), b=new Float32Array(W*H);
      for (let y=0,n=0;y<H;y++) for(let x=0;x<W;x++,n++) {
        const p=tau*(kx*x/W+ky*y/H)+phase;
        a[n]=Math.sin(p);b[n]=Math.cos(p);
      }
      const slope=i<8?.052:i<17?.039:.026;
      return {a,b,x:Math.cos(angle)*slope,y:Math.sin(angle)*slope,speed:Math.sqrt(frequency)*.38};
    });
    return true;
  }
  const dx=new Float32Array(W*H),dy=new Float32Array(W*H);
  function frame() {
    clearTimeout(timer);
    if(!host?.isConnected || document.hidden) return;
    const t=performance.now()/1000;
    dx.fill(0);dy.fill(0);
    for(const w of waves) {
      const c=Math.cos(t*w.speed),s=Math.sin(t*w.speed);
      for(let n=0;n<dx.length;n++){
        const slope=w.a[n]*c-w.b[n]*s;
        dx[n]+=slope*w.x;dy[n]+=slope*w.y;
      }
    }
    const data=pixels.data;
    for(let n=0,j=0;n<dx.length;n++,j+=4){
      const x=dx[n],y=dy[n],u=x-.13,v=y+.38;
      const reflection=Math.max(0,.42-y*.93+x*.32);
      const glint=1/(1+104*(u*u+v*v));
      data[j]=10+reflection*22+glint*110;
      data[j+1]=53+reflection*54+glint*105;
      data[j+2]=69+reflection*52+glint*90;
      data[j+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    const out=host.getContext("2d");
    if(!out) return;
    out.fillStyle=out.createPattern(canvas,"repeat");out.fillRect(0,0,host.width,host.height);
    if(!g.matchMedia?.("(prefers-reduced-motion: reduce)").matches) timer=setTimeout(frame,65);
  }
  function mount(slot) {
    clearTimeout(timer);
    host=null;
    if(!slot || !slot.clientWidth) return;
    if(!ctx && !create()) return;
    host=document.createElement("canvas");
    host.className="sea-surface";
    host.setAttribute("aria-hidden","true");
    host.width=Math.min(1920,slot.clientWidth);
    host.height=Math.min(1200,slot.clientHeight);
    slot.prepend(host);
    frame();
  }
  document.addEventListener?.("visibilitychange",()=>{if(host)frame();});
  g.FLOcean={mount};
})(window);
