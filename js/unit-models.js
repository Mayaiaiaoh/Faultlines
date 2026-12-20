(function (g) {
  "use strict";

  function Mesh() {
    this.pos = [];
    this.nrm = [];
    this.tint = [];
  }

  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  Mesh.prototype.tri = function (a, b, c, tint) {
    const n = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    n[0] /= length;
    n[1] /= length;
    n[2] /= length;
    [a, b, c].forEach(function (point) {
      this.pos.push(point[0], point[1], point[2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.tint.push(tint);
    }, this);
  };

  Mesh.prototype.quad = function (a, b, c, d, tint) {
    this.tri(a, b, c, tint);
    this.tri(a, c, d, tint);
  };

  Mesh.prototype.box = function (x, y, z, w, h, d, tint) {
    // Chamfer the corners and upper rim where a highlight is visible at board scale.
    if (Math.min(w,d) >= .12 && h >= .065) {
      const radius = Math.min(.052,w*.19,d*.19,h*.42);
      const ring = (height,inset) => {
        const a = w/2-inset, b = d/2-inset, c = radius-inset*.55;
        return [[-a+c,b],[a-c,b],[a,b-c],[a,-b+c],[a-c,-b],[-a+c,-b],[-a,-b+c],[-a,b-c]]
          .map(([dx,dz]) => [x+dx,height,z+dz]);
      };
      const low = ring(y,0), rim = ring(y+h-radius*.65,0), top = ring(y+h,radius*.65);
      for (let i=0;i<8;i++) {
        const j = (i+1)%8;
        this.quad(low[i],low[j],rim[j],rim[i],tint);
        this.quad(rim[i],rim[j],top[j],top[i],tint);
        this.tri(top[i],top[j],[x,y+h,z],tint);
        this.tri(low[j],low[i],[x,y,z],tint);
      }
      return;
    }
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y0 = y;
    const y1 = y + h;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tint);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tint);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], tint);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], tint);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tint);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tint);
  };

  // A bow: the +z end comes to a point. Faces are wound so the top points up.
  Mesh.prototype.prism = function (x, y, z, w, h, d, tint) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const y0 = y;
    const y1 = y + h;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const tipLow = [x, y0, z1];
    const tipHigh = [x, y1, z1];
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tint);
    this.tri([x1, y1, z0], [x0, y1, z0], tipHigh, tint);
    this.tri([x0, y0, z0], [x1, y0, z0], tipLow, tint);
    this.quad([x0, y0, z0], tipLow, tipHigh, [x0, y1, z0], tint);
    this.quad([x1, y1, z0], tipHigh, tipLow, [x1, y0, z0], tint);
  };

  Mesh.prototype.pack = function () {
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      tints: new Float32Array(this.tint)
    };
  };

  function base(mesh, w, d) {
    // A bevelled plinth, with a dark foot, brass lip and inset enamel surface.
    const n = 16;
    function point(i,r,y) {
      const a = i*2*Math.PI/n;
      return [Math.cos(a)*w*r/2,y,Math.sin(a)*d*r/2];
    }
    for (let i=0;i<n;i++) {
      for (const [r,y,r2,y2,tint] of [[.93,0,1,.025,3],[1,.025,1,.063,2],[1,.063,.87,.096,2],[.87,.096,.82,.1,3]]) {
        mesh.quad(point(i,r,y),point(i,r2,y2),point(i+1,r2,y2),point(i+1,r,y),tint);
      }
      mesh.tri(point(i,.82,.1),[0,.1,0],point(i+1,.82,.1),3);
    }
  }

  // Extrude a clockwise x/z outline with a tapered foot and a contrasting top.
  function loft(mesh, outline, y, height, foot, side, top) {
    const low = outline.map(([x,z]) => [x*foot,y,z*foot]);
    const high = outline.map(([x,z]) => [x,y+height,z]);
    for (let i=0;i<high.length;i++) {
      const j=(i+1)%high.length;
      mesh.quad(low[i],low[j],high[j],high[i],side);
      if (i>0 && j) mesh.tri(high[0],high[i],high[j],top);
    }
  }

  function round(mesh,x,y,z,w,h,d,tint) {
    const ring=Array.from({length:12},(_,i)=>[x+w*Math.cos(i*Math.PI/6),z-d*Math.sin(i*Math.PI/6)]);
    loft(mesh,ring,y,h,1,tint,tint);
  }

  function figure(mesh,x,z,uniform) {
    for (const side of [-1,1]) {
      mesh.box(x+side*.061,.10,z+side*.025,.103,.23,.12,1);
      mesh.box(x+side*.061,.10,z+side*.025+.028,.11,.08,.17,3);
      mesh.box(x+side*.146,.35,z+.018,.083,.22,.13,0);
    }
    mesh.box(x,.30,z,.255,.295,.195,1);
    mesh.box(x,.35,z,.276,.042,.21,3);
    mesh.box(x,.35,z+.108,.057,.044,.018,2);
    mesh.box(x,.37,z-.124,.20,.19,.086,3);
    round(mesh,x,.587,z,.085,.14,.087,2);
    round(mesh,x,.696,z,.134,.034,.132,3);
    round(mesh,x,.727,z,.106,uniform ? .115 : .063,.105,uniform ? 3 : 1);
    round(mesh,x,uniform ? .842 : .79,z,.073,.023,.074,uniform ? 2 : 1);
  }

  function squad(count,uniform) {
    const mesh=new Mesh();
    base(mesh,count===3 ? 1.24 : .91,.72);
    for(let i=0;i<count;i++) figure(mesh,(i-(count-1)/2)*.36,i%2 ? .055 : -.055,uniform);
    return mesh.pack();
  }
  function infantry() { return squad(2,false); }

  function artillery() {
    const mesh = new Mesh();
    base(mesh, 1.15, 0.72);
    mesh.box(-0.32, 0.06, 0.02, 0.18, 0.18, 0.08, 0);
    mesh.box(0.32, 0.06, 0.02, 0.18, 0.18, 0.08, 0);
    mesh.box(0, 0.16, -0.16, 0.22, 0.16, 0.36, 0);
    mesh.box(0, 0.28, -0.02, 0.62, 0.18, 0.05, 1);
    mesh.box(0, 0.34, 0.28, 0.08, 0.08, 0.78, 1);
    mesh.box(-0.16, 0.1, -0.38, 0.06, 0.06, 0.34, 0);
    mesh.box(0.16, 0.1, -0.38, 0.06, 0.06, 0.34, 0);
    return mesh.pack();
  }

  function armour() {
    const mesh = new Mesh();
    base(mesh, 1.2, 0.82);
    mesh.box(-0.4, 0.06, 0, 0.14, 0.2, 0.78, 0);
    mesh.box(0.4, 0.06, 0, 0.14, 0.2, 0.78, 0);
    mesh.box(0, 0.22, -0.06, 0.58, 0.18, 0.72, 0);
    mesh.prism(0, 0.22, 0.42, 0.5, 0.16, 0.28, 0);
    mesh.box(0, 0.42, -0.08, 0.32, 0.16, 0.36, 1);
    mesh.box(0, 0.5, 0.22, 0.06, 0.06, 0.52, 1);
    return mesh.pack();
  }

  function aircraft(heavy) {
    const mesh=new Mesh();
    const span=heavy ? .80 : .69;
    base(mesh,span*1.8,.94);
    round(mesh,0,.10,0,.048,.23,.048,2);
    // Swept wings and tail are separate from the raised canopy.
    loft(mesh,[[-span,-.12],[0,.21],[span,-.12],[span,-.25],[0,-.12],[-span,-.25]],.32,.055,1,3,0);
    loft(mesh,[[-.31,-.56],[0,-.38],[.31,-.56],[.30,-.63],[-.30,-.63]],.35,.05,1,3,1);
    loft(mesh,[[0,.72],[.106,.35],[.066,-.56],[-.066,-.56],[-.106,.35]],.30,.145,.86,1,4);
    mesh.box(0,.438,.16,.126,.085,.29,3);
    for(const side of [-1,1]) {
      round(mesh,side*span*.72,.377,-.108,.05,.012,.05,2);
      if(heavy) mesh.box(side*.34,.28,-.02,.144,.159,.43,1);
    }
    for(const x of heavy ? [-.2,.2] : [0]) mesh.box(x,.396,-.53,.055,.186,.165,1);
    return mesh.pack();
  }
  function fighter() { return aircraft(false); }
  function bomber() { return aircraft(true); }

  function ship(kind) {
    const mesh=new Mesh();
    const sailing=["galleon","frigate","ship-of-the-line"].includes(kind);
    const large=["carrier","battleship","ship-of-the-line"].includes(kind);
    const length=large ? .83 : .72;
    const beam=kind==="submarine" ? .112 : large ? .238 : .19;
    // Waterline hulls sit directly in the sea.
    const hull=[[-.94,.56],[-.71,1],[.47,1],[.82,.54],[1,0],[.82,-.54],[.47,-1],[-.71,-1],[-.94,-.56]]
      .map(([x,z])=>[x*length,z*beam]);
    loft(mesh,hull,.095,.149,.82,3,1);
    loft(mesh,hull,.244,.033,1,2,sailing ? 2 : 0);
    if(sailing) {
      mesh.box(-.46,.275,0,.24,.12,.31,1);
      for(const x of large ? [-.43,0,.43] : [-.26,.23]) {
        const h=.65-Math.abs(x)*.35;
        mesh.box(x,.27,0,.033,h+.09,.033,3);
        for(let row=0;row<2;row++) {
          const w=(large ? .185 : .217)-row*.04, y=.36+row*h*.46;
          for(const d of [-1,1]) {
            const edge=x+d*w;
            mesh.quad([x,y,.107],[edge,y,d*.071],[edge,y+h*.39,d*.062],[x,y+h*.39,.05],4);
          }
        }
        mesh.tri([x,.27+h,0],[x,.37+h,0],[x+.18,.34+h,0],1);
      }
    } else if(kind==="carrier") {
      mesh.box(0,.28,0,1.57,.055,.54,3);
      for(const z of [-.114,.114]) mesh.box(0,.337,z,1.47,.01,.018,4);
      for(let i=-3;i<=3;i++) mesh.box(i*.20,.337,0,.105,.01,.025,2);
      mesh.box(-.23,.34,-.20,.32,.15,.132,1);
      mesh.box(-.24,.49,-.20,.15,.09,.12,4);
      mesh.box(-.23,.58,-.20,.02,.13,.02,3);
      mesh.box(-.23,.69,-.20,.11,.035,.025,2);
      for(const x of [-.57,-.27,.05]){
        mesh.box(x,.35,.12,.22,.042,.04,4);
        mesh.box(x,.36,.12,.052,.022,.22,1);
        mesh.box(x-.085,.38,.12,.037,.062,.02,2);
      }
    } else if(kind==="submarine") {
      mesh.box(-.11,.27,0,.23,.16,.135,3);
      mesh.box(-.05,.43,0,.033,.135,.03,2);
    } else if(kind==="transport") {
      mesh.box(-.39,.27,0,.25,.24,.295,4);
      mesh.box(-.4,.51,0,.17,.08,.21,3);
      for(const x of [-.09,.126,.342]){
        mesh.box(x,.275,0,.187,.142,.28,x<0 ? 2 : 1);
        mesh.box(x,.417,0,.16,.016,.20,4);
      }
      for(const z of [-.16,.16]) {
        mesh.box(.09,.32,z,.02,.245,.02,2);
        mesh.box(.09,.55,z,.33,.02,.024,2);
        mesh.box(-.38,.36,z,.18,.06,.055,2);
      }
    } else {
      mesh.box(-.07,.27,0,.55,.125,.26,1);
      mesh.box(.065,.388,0,.225,.122,.226,4);
      mesh.box(.065,.50,0,.21,.045,.214,3);
      mesh.box(0,.54,0,.026,.19,.026,2);
      for(const x of large ? [-.32,-.18] : [-.23]) {
        round(mesh,x,.389,0,.062,.166,.066,3);
        round(mesh,x,.51,0,.065,.024,.069,2);
      }
      for(const x of [-.5,.43]) round(mesh,x,.274,0,.116,large ? .128 : .074,.106,1);
    }
    return mesh.pack();
  }

  function tercio() {
    const mesh = new Mesh();
    mesh.box(0, 0, 0, 0.42, 0.28, 0.22, 0);
    mesh.box(0, 0.28, 0, 0.06, 0.55, 0.06, 1);
    mesh.box(-0.14, 0.24, 0, 0.04, 0.46, 0.04, 1);
    mesh.box(0.14, 0.24, 0, 0.04, 0.46, 0.04, 1);
    return mesh.pack();
  }

  function cannon() {
    const mesh = new Mesh();
    mesh.box(0, 0, 0, 0.52, 0.1, 0.3, 0);
    mesh.box(0.06, 0.1, 0, 0.46, 0.12, 0.12, 1);
    mesh.box(-0.16, 0.1, 0.16, 0.08, 0.16, 0.08, 0);
    mesh.box(-0.16, 0.1, -0.16, 0.08, 0.16, 0.08, 0);
    return mesh.pack();
  }

  function lineInfantry() { return squad(3,true); }

  function station() {
    const mesh=new Mesh();
    base(mesh,1.23,1);
    mesh.box(0,.1,0,.89,.21,.65,1);
    for(const x of [-.36,.36]) for(const z of [-.24,.24]) {
      mesh.box(x,.1,z,.22,.34,.22,0);
      mesh.box(x,.44,z,.24,.052,.24,2);
    }
    mesh.box(0,.1,.335,.214,.175,.03,3);
    mesh.box(0,.30,0,.38,.19,.34,4);
    mesh.box(0,.49,0,.037,.455,.037,2);
    mesh.box(.18,.734,0,.35,.203,.038,1);
    return mesh.pack();
  }

  function mass() {
    const mesh = new Mesh();
    base(mesh, 0.8, 0.8);
    mesh.box(0, 0.06, 0, 0.46, 0.28, 0.46, 0);
    mesh.box(0, 0.34, 0, 0.22, 0.12, 0.22, 1);
    return mesh.pack();
  }

  const constructors = {
    infantry: infantry,
    artillery: artillery,
    armour: armour,
    fighter: fighter,
    bomber: bomber,
    transport: () => ship("transport"),
    submarine: () => ship("submarine"),
    destroyer: () => ship("destroyer"),
    carrier: () => ship("carrier"),
    battleship: () => ship("battleship"),
    galleon: () => ship("galleon"),
    frigate: () => ship("frigate"),
    "ship-of-the-line": () => ship("ship-of-the-line"),
    tercio: tercio,
    cannon: cannon,
    "line-infantry": lineInfantry,
    base: station,
    mass: mass
  };

  const api = { constructors: constructors };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLUnitModels = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
