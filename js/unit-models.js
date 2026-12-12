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

  function figure(mesh, x, z) {
    mesh.box(x - 0.045, 0.06, z, 0.07, 0.22, 0.07, 0);
    mesh.box(x + 0.045, 0.06, z, 0.07, 0.22, 0.07, 0);
    mesh.box(x, 0.28, z, 0.26, 0.28, 0.16, 0);
    mesh.box(x, 0.55, z, 0.145, 0.13, 0.14, 2);
    mesh.box(x, 0.675, z, 0.2, 0.032, 0.19, 3);
    mesh.box(x, 0.707, z, 0.16, 0.06, 0.15, 1);
    mesh.box(x, 0.32, z, 0.27, 0.045, 0.175, 2);
    mesh.box(x-0.144, 0.33, z, 0.065, 0.2, 0.115, 1);
    mesh.box(x + 0.12, 0.4, z + 0.12, 0.04, 0.04, 0.36, 1);
  }

  function infantry() {
    const mesh = new Mesh();
    base(mesh, 0.72, 0.72);
    figure(mesh, -0.12, -0.02);
    figure(mesh, 0.14, 0.06);
    return mesh.pack();
  }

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

  function fighter() {
    const mesh = new Mesh();
    base(mesh, 1.25, 1.05);
    mesh.box(0, 0.12, -0.08, 0.12, 0.1, 0.72, 0);
    mesh.prism(0, 0.12, 0.42, 0.1, 0.08, 0.28, 0);
    mesh.box(0, 0.16, 0.02, 1.15, 0.035, 0.22, 1);
    mesh.box(0, 0.2, -0.4, 0.48, 0.03, 0.14, 0);
    mesh.box(-0.16, 0.2, -0.48, 0.04, 0.1, 0.12, 1);
    mesh.box(0.16, 0.2, -0.48, 0.04, 0.1, 0.12, 1);
    return mesh.pack();
  }

  function bomber() {
    const mesh = new Mesh();
    base(mesh, 1.45, 1.15);
    mesh.box(0, 0.14, -0.05, 0.18, 0.16, 0.95, 0);
    mesh.prism(0, 0.14, 0.52, 0.16, 0.12, 0.26, 0);
    mesh.box(0, 0.22, 0, 1.4, 0.04, 0.32, 1);
    mesh.box(-0.42, 0.18, 0.02, 0.12, 0.1, 0.22, 0);
    mesh.box(0.42, 0.18, 0.02, 0.12, 0.1, 0.22, 0);
    mesh.box(-0.22, 0.24, -0.48, 0.05, 0.12, 0.16, 1);
    mesh.box(0.22, 0.24, -0.48, 0.05, 0.12, 0.16, 1);
    return mesh.pack();
  }

  function transport() {
    const mesh = new Mesh();
    base(mesh, 1.25, 0.78);
    mesh.box(0, 0.06, 0, 0.9, 0.28, 0.46, 0);
    mesh.prism(0, 0.06, 0.4, 0.7, 0.2, 0.22, 0);
    mesh.box(0, 0.34, 0.02, 0.62, 0.12, 0.28, 1);
    mesh.box(-0.22, 0.46, -0.08, 0.16, 0.14, 0.16, 0);
    mesh.box(0.28, 0.46, 0.08, 0.08, 0.22, 0.08, 1);
    return mesh.pack();
  }

  function submarine() {
    const mesh = new Mesh();
    mesh.box(0, -0.08, 0, 1.2, 0.05, 0.46, 2);
    mesh.box(0, -0.04, -0.02, 0.98, 0.1, 0.16, 0);
    mesh.prism(0, -0.04, 0.52, 0.16, 0.1, 0.34, 0);
    mesh.box(0, -0.04, -0.52, 0.12, 0.08, 0.22, 0);
    mesh.box(-0.04, 0.06, 0.02, 0.14, 0.07, 0.1, 1);
    mesh.box(-0.04, 0.13, 0.02, 0.02, 0.14, 0.02, 1);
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

  function lineInfantry() {
    const mesh = new Mesh();
    mesh.box(0, 0, 0, 0.62, 0.2, 0.12, 0);
    mesh.box(0, 0.2, 0.08, 0.56, 0.06, 0.04, 1);
    return mesh.pack();
  }

  function galleon() {
    const mesh = new Mesh();
    base(mesh, 1.15, 0.46);
    mesh.box(0, 0.05, 0, 0.86, 0.12, 0.26, 0);
    mesh.box(0, 0.16, -0.28, 0.3, 0.16, 0.22, 1);
    mesh.box(0, 0.14, 0.3, 0.22, 0.1, 0.16, 1);
    mesh.box(0, 0.4, -0.02, 0.03, 0.38, 0.03, 0);
    mesh.box(0, 0.34, 0.22, 0.03, 0.28, 0.03, 0);
    return mesh.pack();
  }

  function frigate() {
    const mesh = new Mesh();
    base(mesh, 1.25, 0.4);
    mesh.box(0, 0.05, 0, 1.0, 0.1, 0.2, 0);
    mesh.prism(0, 0.05, 0.5, 0.16, 0.1, 0.24, 0);
    mesh.box(0, 0.32, -0.08, 0.025, 0.36, 0.025, 0);
    mesh.box(0, 0.28, 0.22, 0.025, 0.3, 0.025, 0);
    return mesh.pack();
  }

  function shipOfTheLine() {
    const mesh = new Mesh();
    base(mesh, 1.55, 0.5);
    mesh.box(0, 0.06, 0, 1.2, 0.14, 0.28, 0);
    mesh.prism(0, 0.06, 0.62, 0.2, 0.12, 0.28, 0);
    mesh.box(0, 0.16, -0.34, 0.28, 0.12, 0.22, 1);
    mesh.box(0, 0.38, -0.16, 0.03, 0.36, 0.03, 0);
    mesh.box(0, 0.42, 0.08, 0.03, 0.4, 0.03, 0);
    mesh.box(0, 0.34, 0.32, 0.03, 0.3, 0.03, 0);
    return mesh.pack();
  }

  function destroyer() {
    const mesh = new Mesh();
    base(mesh, 1.4, 0.48);
    mesh.box(0, 0.06, -0.08, 1.05, 0.12, 0.22, 0);
    mesh.prism(0, 0.06, 0.52, 0.22, 0.12, 0.28, 0);
    mesh.box(-0.12, 0.18, -0.06, 0.36, 0.14, 0.16, 1);
    mesh.box(0.28, 0.18, 0.02, 0.1, 0.08, 0.16, 1);
    mesh.box(-0.22, 0.32, -0.06, 0.04, 0.2, 0.04, 0);
    mesh.box(0.02, 0.32, -0.04, 0.08, 0.1, 0.08, 0);
    return mesh.pack();
  }

  function carrier() {
    const mesh = new Mesh();
    base(mesh, 1.5, 0.7);
    mesh.box(0, 0.06, 0, 1.15, 0.14, 0.36, 0);
    mesh.box(0, 0.2, 0.02, 1.42, 0.045, 0.52, 1);
    mesh.box(0.46, 0.245, 0.02, 0.16, 0.18, 0.28, 0);
    mesh.box(0.46, 0.42, -0.02, 0.06, 0.1, 0.06, 1);
    return mesh.pack();
  }

  function battleship() {
    const mesh = new Mesh();
    base(mesh, 1.5, 0.58);
    mesh.box(0, 0.06, -0.04, 1.15, 0.16, 0.32, 0);
    mesh.prism(0, 0.06, 0.58, 0.28, 0.14, 0.26, 0);
    mesh.box(0, 0.22, -0.02, 0.34, 0.18, 0.22, 1);
    mesh.box(0.42, 0.22, 0, 0.24, 0.1, 0.2, 1);
    mesh.box(-0.42, 0.22, 0, 0.24, 0.1, 0.2, 1);
    mesh.box(0.42, 0.32, 0.18, 0.08, 0.06, 0.28, 1);
    mesh.box(-0.42, 0.32, 0.18, 0.08, 0.06, 0.28, 1);
    mesh.box(-0.08, 0.4, -0.02, 0.08, 0.14, 0.08, 0);
    mesh.box(0.1, 0.4, 0.04, 0.08, 0.12, 0.08, 0);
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
    transport: transport,
    submarine: submarine,
    destroyer: destroyer,
    carrier: carrier,
    battleship: battleship,
    galleon: galleon,
    frigate: frigate,
    "ship-of-the-line": shipOfTheLine,
    tercio: tercio,
    cannon: cannon,
    "line-infantry": lineInfantry,
    mass: mass
  };

  const api = { constructors: constructors };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLUnitModels = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
