(function (g) {
  "use strict";

  const unitsApi = function () { return g.FLUnits; };
  const modelsApi = function () { return g.FLUnitModels; };
  const geoApi = function () { return g.FLGeo; };

  const VERT = [
    "attribute vec3 aPos;",
    "attribute vec3 aNrm;",
    "attribute float aTint;",
    "uniform vec2 uNdc;",
    "uniform vec2 uScale;",
    "uniform float uTilt;",
    "uniform float uYaw;",
    "uniform float uSquash;",
    "varying float vTint;",
    "varying float vLight;",
    "varying float vGlint;",
    "void main() {",
    "  vec3 p = aPos;",
    "  p.y *= uSquash;",
    "  float cy = cos(uYaw);",
    "  float sy = sin(uYaw);",
    "  float x1 = p.x * cy + p.z * sy;",
    "  float z1 = -p.x * sy + p.z * cy;",
    "  float ct = cos(uTilt);",
    "  float st = sin(uTilt);",
    "  float y2 = p.y * ct - z1 * st;",
    "  float z2 = p.y * st + z1 * ct;",
    "  gl_Position = vec4(uNdc + vec2(x1, y2) * uScale, -z2 * 0.05, 1.0);",
    "  float ny = aNrm.y * ct - (-aNrm.x * sy + aNrm.z * cy) * st;",
    "  vec3 n = vec3(aNrm.x * cy + aNrm.z * sy, ny, aNrm.y * st + (-aNrm.x * sy + aNrm.z * cy) * ct);",
    "  vLight = max(0.0, dot(n, normalize(vec3(-0.52,0.78,0.55))));",
    "  vGlint = pow(max(0.0,dot(n,normalize(vec3(-0.23,0.46,0.86)))),8.0);",
    "  vTint = aTint;",
    "}"
  ].join("\n");

  const FRAG = [
    "precision mediump float;",
    "varying float vTint;",
    "varying float vLight;",
    "varying float vGlint;",
    "uniform vec3 uFaction;",
    "uniform float uSelect;",
    "uniform float uGold;",
    "uniform float uAlpha;",
    "void main() {",
    "  vec3 hull = mix(vec3(0.88, 0.85, 0.78), uFaction, 0.5);",
    "  vec3 base = vec3(0.76, 0.62, 0.38);",
    "  vec3 stripe = mix(vec3(1.0, 0.97, 0.9), uFaction, 0.72);",
    "  vec3 color = vTint > 1.5 ? base : (vTint > 0.5 ? stripe : hull);",
    "  if (vTint > 2.5) color = mix(vec3(0.055,0.09,0.12),uFaction,0.38);",
    "  else if (vTint > 1.5) color = mix(base,vec3(0.97,0.73,0.33),uGold);",
    "  else if (vTint < 0.5) color = mix(hull,vec3(0.96,0.86,0.65),uGold*0.55);",
    "  if (vTint > 3.5) color = vec3(0.97,0.93,0.81);",
    "  color = color * (0.58 + 0.66*vLight) + vec3(1.0,0.89,0.60)*(vGlint*0.32+uSelect*0.17);",
    "  gl_FragColor = vec4(color, uAlpha);",
    "}"
  ].join("\n");

  function renderer(battle=false){
  let gl = null;
  let program = null;
  let cache = {};
  let buffers = {};
  let canvas = null;

  function shader(type, source) {
    const item = gl.createShader(type);
    gl.shaderSource(item, source);
    gl.compileShader(item);
    return item;
  }

  function boot(target) {
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = battle?"battle-models":"piece-layer";
    }
    if (target && canvas.parentNode !== target) target.appendChild(canvas);
    if (gl) return true;
    gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl=null; return false; }
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    cache = {};
    buffers = {};
    return true;
  }

  function meshOf(id) {
    if (cache[id]) return cache[id];
    const builders = modelsApi().constructors;
    const packed = (builders[id] || builders.mass)();
    const position = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, position);
    gl.bufferData(gl.ARRAY_BUFFER, packed.positions, gl.STATIC_DRAW);
    const normal = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normal);
    gl.bufferData(gl.ARRAY_BUFFER, packed.normals, gl.STATIC_DRAW);
    const tint = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tint);
    gl.bufferData(gl.ARRAY_BUFFER, packed.tints, gl.STATIC_DRAW);
    cache[id] = { position: position, normal: normal, tint: tint, count: packed.positions.length / 3 };
    return cache[id];
  }

  function hexToRgb(hex) {
    const raw = (hex || "#888888").replace("#", "");
    const value = parseInt(raw.length === 3 ? raw.split("").map(function (c) { return c + c; }).join("") : raw, 16);
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
  }

  function layout(count) {
    const slots = [];
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    for (let i = 0; i < count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      slots.push({ col: col - (cols - 1) / 2, row: row - (Math.ceil(count / cols) - 1) / 2 });
    }
    return slots;
  }

  function anchorOf(id, domain, state) {
    if (state && state.board && state.board.points && state.board.points[id]) {
      const point = state.board.points[id];
      const seaZone = state.board.kind && state.board.kind[id] === "sea";
      if (domain === "sea" && !seaZone) {
        const adjacent=state.board.neighbours[id].find(k=>state.board.kind[k]==="sea");
        if(adjacent){
          const dest=state.board.points[adjacent];
          return {x:point[0]*.4+dest[0]*.6,y:point[1]*.4+dest[1]*.6};
        }
        return g.FLMap.point(id,"sea")||{x:point[0],y:point[1]+36};
      }
      return { x: point[0], y: point[1] };
    }
    const kind = domain === "sea" ? "sea" : domain === "air" ? "air" : "land";
    const placed = g.FLMap.point ? g.FLMap.point(id, kind) : null;
    if (placed) return placed;
    return geoApi().theatres[id];
  }

  function drawMesh(id, ndcX, ndcY, scale, tilt, yaw, faction, select, squash, alpha) {
    const mesh = meshOf(id);
    const loc = {
      pos: gl.getAttribLocation(program, "aPos"),
      nrm: gl.getAttribLocation(program, "aNrm"),
      tint: gl.getAttribLocation(program, "aTint")
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position);
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal);
    gl.enableVertexAttribArray(loc.nrm);
    gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.tint);
    gl.enableVertexAttribArray(loc.tint);
    gl.vertexAttribPointer(loc.tint, 1, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(program, "uNdc"), ndcX, ndcY);
    gl.uniform2f(gl.getUniformLocation(program, "uScale"), scale, scale * gl.drawingBufferWidth / gl.drawingBufferHeight);
    gl.uniform1f(gl.getUniformLocation(program, "uTilt"), tilt);
    gl.uniform1f(gl.getUniformLocation(program, "uYaw"), yaw);
    gl.uniform1f(gl.getUniformLocation(program, "uSquash"), squash);
    gl.uniform3f(gl.getUniformLocation(program, "uFaction"), faction[0], faction[1], faction[2]);
    gl.uniform1f(gl.getUniformLocation(program, "uSelect"), select);
    gl.uniform1f(gl.getUniformLocation(program, "uAlpha"), alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function formation(ctx,pieces,high) {
    if(!boot(null)) return false;
    canvas.width=1280;canvas.height=300;
    gl.viewport(0,0,1280,300);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const p of pieces.sort((a,b)=>a.y-b.y)){
      gl.clear(gl.DEPTH_BUFFER_BIT);
      drawMesh(p.id,p.x/320-1,1-p.y/75,p.w/555,high?1.08:.43,
        (p.right?Math.PI:0)+(high?.48:-.29),p.colour||(p.right?[.18,.51,.74]:[.96,.24,.09]),0,1,1);
    }
    ctx.drawImage(canvas,0,0,640,150);
    return true;
  }
  if(battle) return formation;

  let coastMask;
  function dry(x,y){
    if(!g.Path2D) return false;
    if(!coastMask){
      const c=document.createElement("canvas");
      c.width=3600;c.height=2800;
      const ctx=c.getContext("2d");
      for(const p of geoApi().places) ctx.fill(new Path2D(p.d),"evenodd");
      const rgba=ctx.getImageData(0,0,c.width,c.height).data;
      coastMask=new Uint8Array(c.width*c.height);
      for(let i=0;i<coastMask.length;i++) coastMask[i]=rgba[i*4+3];
    }
    return coastMask[Math.floor(y)*3600+((Math.floor(x)%3600+3600)%3600)]>100;
  }
  function symbol(id){
    const top={carrier:"M3 3H35V10H3Z M7 6H30",transport:"M5 10V4H12V10M15 10V6H21V10M24 10V6H30V10",
      submarine:"M16 11V6H21V11M19 6V3H22",galleon:"M18 1V10L6 9Z M21 1V10L31 9Z",
      battleship:"M7 10V7H12V10M15 10V3H21V10M25 10V7H31V10M29 7H37"};
    return '<svg viewBox="0 0 38 20" width="100%" aria-hidden="true"><path d="M2 11H36L31 16H7Z" fill="currentColor"/><path d="'+(top[id]||(["frigate","ship-of-the-line"].includes(id)?top.galleon:"M12 10V6H23V10M17 6V2M24 9H33"))+'" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  }
  function appearances(report, many) {
    if (!report || report.status === "unknown") return [];
    const catalogue = unitsApi().byId;
    if (report.status === "confirmed" || (report.status === "shared" && report.units) || (report.status === "last-known" && report.units)) {
      const list = [];
      Object.keys(report.units).forEach(function (id) {
        const spec = catalogue[id];
        if (!spec) return;
        const count = report.units[id] | 0;
        if (count < 1) return;
        const shown = many ? Math.min(count, 3) : 1;
        list.push({ id: id, domain: spec.domain, shown: shown, count: count, ghost: report.status === "last-known" });
      });
      return list;
    }
    const strength = report.forces | 0;
    if (strength < 1) return [];
    const shown = 1;
    return [{ id: "mass", domain: "land", shown: shown, count: strength, ghost: report.status === "last-known", estimated: true }];
  }

  function sync(svg, state, ui, motionOnly) {
    if (!svg || !state) return;
    const slot = svg.parentNode;
    if (!slot) return;
    const gpu=boot(slot);
    const flags=[],wakes=[];
    const links=[];
    const width = Math.max(1, slot.clientWidth);
    const height = Math.max(1, slot.clientHeight);
    const ratio = Math.min(g.devicePixelRatio || 1, 2);
    const pixelWidth = Math.floor(width * ratio);
    const pixelHeight = Math.floor(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    if (gpu) {
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.uniform1f(gl.getUniformLocation(program,"uGold"),state.presentation === "admiralty" ? 1 : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    const rules = g.FLRules;
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : rules.viewerOf(state);
    const many = ui && ui.display && ui.display.pieces === "many";
    const tilt = ui?.display?.tilt >= 0.9 ? 1.38 : state.presentation === "admiralty" ? 0.54 : 0.34;
    // Read the camera once per frame. Each model follows the nearest visible world copy.
    const matrix = svg.querySelector("#world-camera").getScreenCTM();
    if (!matrix || !matrix.a) return;
    const rect = svg.getBoundingClientRect();
    const pixelsPerUnit = Math.abs(matrix.a);
    const center = (rect.left + width/2 - matrix.e) / matrix.a;
    function project(x, y) {
      const wrapped = g.FLRender.nearestX(x, center);
      return {x: wrapped * matrix.a + matrix.e - rect.left, y: y * matrix.d + matrix.f - rect.top};
    }
    const overview = pixelsPerUnit < .155 && (width <= 700 || height <= 320);
    const modelPx = overview ? 15 : Math.max(ui.display?.touch ? 34 : 20, Math.min(59, 16 + pixelsPerUnit * 25));
    const scale = (modelPx / Math.max(width, 1)) * 2.4;
    // Separate stacks in screen space. Geographic offsets alone collapse at low zoom.
    const occupied=[];
    function settle(point,w,h,awayFrom) {
      const offsets=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
      if (awayFrom) {
        const score=([dx,dy])=>dx*(point.x-awayFrom.x)+dy*(point.y-awayFrom.y);
        offsets.splice(1,4,...offsets.slice(1,5).sort((a,b)=>score(b)-score(a)));
      }
      for(let i=0;i<=64;i++) {
        const [dx,dy]=offsets[i] || [(1.1+i*.063)*Math.cos(i*2.4),(1.1+i*.063)*Math.sin(i*2.4)];
        const x=point.x+dx*w*1.05, y=point.y+dy*h*1.05;
        if(i<64 && awayFrom && [-.32,0,.32].some(k=>dry((x+k*w+rect.left-matrix.e)/matrix.a,(y+rect.top-matrix.f)/matrix.d))) continue;
        if (i<64 && occupied.some(b=>Math.abs(x-b.x)<(w+b.w)*.49 && Math.abs(y-b.y)<(h+b.h)*.49)) continue;
        if (i && !motionOnly) links.push({x:point.x,y:point.y,dx:x-point.x,dy:y-point.y});
        occupied.push({x,y,w,h});
        return {x,y};
      }
    }
    const selected = ui && ui.selectedId;
    const highlight = ui && ui.highlightType;
    const tags = [];
    const handles = [];
    const phase = rules.phaseOf(state);
    const actor = state.countries[state.activeCountryId];
    const reports = new Map();
    const incoming = new Map();
    for (const t of ui?.flights || []) {
      if (t.type !== "move" || ui.routesFor && ui.routesFor !== t.countryId) continue;
      for (const [unit,n] of Object.entries(t.selection)) {
        const key=t.toId+"/"+unit;
        incoming.set(key,(incoming.get(key)||0)+n);
      }
    }
    const pieceIds = state.board && state.board.ids ? state.board.ids : mapIds();
    const first=id=>state.territories[id]?.ownerId===viewer ? 0 : 1;
    [...pieceIds].sort((a,b)=>first(a)-first(b)).forEach(function (id) {
      const territory = state.territories[id];
      const owner = state.countries[territory.ownerId];
      if (!owner) return;
      if (!reports.has(owner.id)) reports.set(owner.id,rules.assessVisibility(state,viewer,owner.id).territories);
      const report = reports.get(owner.id).find(item => item.territoryId===id);
      const groups = appearances(report, many).filter(function (group) {
        if (incoming.size && !group.ghost) {
          group.count -= incoming.get(id+"/"+group.id)||0;
          if (group.count<=0) return false;
          group.shown=Math.min(group.count,group.shown);
        }
        if (group.id !== "submarine") return true;
        return report.status === "confirmed" || report.status === "shared" || report.status === "last-known";
      });
      if (state.bases?.[id] && ui.display?.sites!==false && ["confirmed","shared"].includes(report?.status)) {
        groups.push({id:"base",domain:"base",count:1,shown:1});
      }
      if (!groups.length) return;
      const faction = rules.factionById(state, owner.factionId);
      const color = report && report.status === "last-known" ? [0.45, 0.43, 0.4] : hexToRgb(g.FLRender.countryInk(state,owner,ui) || (faction ? faction.color : "#888888"));
      groups.forEach(function (group) {
        const anchor=anchorOf(id,group.domain==="base" ? "land" : group.domain,state);
        if (!anchor) return;
        const origin=project(anchor.x,anchor.y);
        if (origin.x < -3*modelPx || origin.y < -3*modelPx || origin.x>width+3*modelPx || origin.y>height+3*modelPx) return;
        const info=viewer===owner.id && report.status==="confirmed" && ui.fieldStatus?.[id]?.[group.id];
        const picked=info && selected===id ? ui.pick?.[group.id]|0 : 0;
        const status=picked && info.free ? "selected" : info?.status;
        const air=group.domain==="air", sea=group.domain==="sea";
        const troop=["infantry","tercio","line-infantry"].includes(group.id);
        const size=troop ? 1.17 : sea || air ? .84 : group.domain==="base" ? .86 : 1;
        const w=modelPx*(sea || air ? 1.76 : 1.38);
        const h=modelPx*(air ? 1.60 : 1.34);
        const manyWide=group.shown>1;
        const coast=sea && anchorOf(id,"land",state);
        const centerAt=settle({x:origin.x,y:origin.y-modelPx*.26},w*(manyWide?1.52:1),h,
          coast ? project(coast.x,coast.y) : null);
        const raised=air ? .13 : sea ? .15 : .30;
        const yaw=air ? -.51 : sea ? -.27 : .32;
        const angle=air ? Math.max(tilt,1.01) : sea ? Math.max(tilt,.55) : tilt;
        if(sea && (!gpu||!ui.display.hd)){
          flags.push({...centerAt,icon:group.id,w:Math.min(w*.86,52),text:symbol(group.id),color:color.map(c=>Math.round(c*255)).join(",")});
        } else if (!gpu) {
          const name=unitsApi().byId[group.id]?.name || (group.id==="base" ? "Base" : "?");
          flags.push({...centerAt,text:name.slice(0,3),color:color.map(c=>Math.round(c*255)).join(",")});
        } else layout(group.shown).forEach(function (at) {
          const x=centerAt.x+at.col*w*.65;
          const y=centerAt.y+at.row*h*.54+modelPx*raised;
          if(sea && !motionOnly) wakes.push({x,y:y-modelPx*.07,w:modelPx*(manyWide?1.3:1.84)});
          drawMesh(group.id,x*2/width-1,1-y*2/height,scale*size*(manyWide ? .69 : 1),angle,yaw,color,
            picked ? .78 : selected===id || highlight===group.id ? .29 : 0,
            territory.damaged ? .85 : 1,group.ghost ? .45 : 1);
        });
        const reveal=group.id!=="submarine" || ["confirmed","shared"].includes(report.status);
        let text=group.ghost ? "◷" : group.estimated ? "≈" : "×";
        text+=group.count;
        if (info && (info.staged || info.moved) && info.free) text=info.free+"/"+info.total;
        if (picked) text=picked+"✓";
        if (group.id==="base") text="Base";
        if (troop) text=(group.id==="tercio"?"Ter":"Inf")+" "+text;
        if (reveal && (troop || (sea && !ui.display.hd && group.count>1) || group.count>group.shown || picked || group.id==="base" || info && info.free && info.free<info.total)) {
          tags.push({x:centerAt.x+w*.31,y:centerAt.y-h*.17,text,troop});
        }
        const spec=unitsApi().byId[group.id];
        if (!info) {
          const name=group.estimated ? "Estimated strength" : group.id==="base" ? "Base" : spec.name;
          const label=[name,territory.name,owner.name,group.ghost ? "Last known" : "",reveal && group.id!=="base" ? "×"+group.count : ""].filter(Boolean).join(" · ");
          handles.push({...centerAt,from:id,label,status:"identity",width:w*.81,height:h*.81});
          return;
        }
        const meanings={move:"Can move",attack:"Can attack",support:"Needs a group or transport",
          staged:"Order staged",moved:"Already moved",blocked:"No legal destination this phase",selected:"Selected"};
        const label=spec.name+" · "+territory.name+" · "+meanings[status]+" · "+info.free+" unassigned, "+
          info.staged+" staged, "+info.moved+" moved"+(picked ? ", "+picked+" selected" : "");
        handles.push({x:centerAt.x,y:centerAt.y,from:id,unit:group.id,label,status,
          width:w*(manyWide?1.54:1),height:h*(manyWide?1.34:1)});
      });
    });
    if (ui.display?.sites!==false && !state.board) {
      for (const site of rules.sites.list) {
        const held=state.sites?.[site.id];
        const owner=state.countries[held?.ownerId];
        if (!owner || held.install!=="base") continue;
        const p=project(site.x,site.y);
        const centerAt=settle({x:p.x,y:p.y-modelPx*.34},modelPx,modelPx);
        const color=hexToRgb(g.FLRender.countryInk(state,owner,ui) || owner.accent || "#bfa46d");
        if (gpu) drawMesh("base",centerAt.x*2/width-1,1-(centerAt.y+modelPx*.21)*2/height,scale*.67,tilt,.32,color,0,1,1);
        else flags.push({...centerAt,text:"Base",color:color.map(c=>Math.round(c*255)).join(",")});
      }
    }
    if (phase === "mobilize" && actor && viewer === actor.id && actor.control === "human") {
      const bag = state.purchased && state.purchased[actor.id];
      const home = anchorOf(actor.capital, "land", state);
      const homePoint = home ? project(home.x, home.y) : null;
      if (bag && homePoint) {
        let slot = 0;
        Object.keys(bag).forEach(function (unitId) {
          if ((bag[unitId] | 0) < 1) return;
          const spec = unitsApi().byId[unitId];
          handles.push({
            x: homePoint.x + slot * 29,
            y: homePoint.y + 16,
            from: actor.capital,
            unit: unitId,
            place: true,
            label: "Drag " + (spec ? spec.name : "unit") + " to place"
          });
          slot += 1;
        });
      }
    }
    // Project the same meshes over the verified legs, including the wrapped Pacific.
    // No simulation writes occur on animation frames.
    if (gpu && ui?.flights?.length) {
      const now = performance.now();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      for (const flight of ui.flights) {
        if (now<flight.begin || now>=flight.end || ui.routesFor && ui.routesFor!==flight.countryId) continue;
        const points=flight.points;
        const progress=(now-flight.begin)/(flight.end-flight.begin);
        const position=(points.length-1)*progress*progress*(3-2*progress);
        const leg=Math.min(points.length-2,Math.floor(position));
        const a=points[leg], b=points[leg+1], t=position-leg;
        const point=project(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
        const color=hexToRgb(g.FLRender.countryInk(state,state.countries[flight.countryId],ui) || state.countries[flight.countryId].accent || "#dcb272");
        const types=Object.keys(flight.selection);
        types.forEach((id,i)=>{
          const offset=(i-(types.length-1)/2)*modelPx*.78;
          const x=point.x + offset, y=point.y-9*Math.sin(Math.PI*progress);
          drawMesh(id,x*2/width-1,1-y*2/height,scale*1.15,tilt,.32,color,.85,1,1);
        });
      }
    }
    if (motionOnly) return;
    let underlay=slot.querySelector?.(".piece-underlay");
    if (!underlay) {
      underlay=document.createElement("div");
      underlay.className="piece-underlay";
      slot.insertBefore(underlay,canvas);
    }
    underlay.innerHTML=links.map(l=>'<i style="left:'+l.x+'px;top:'+l.y+'px;width:'+Math.hypot(l.dx,l.dy)+'px;transform:rotate('+Math.atan2(l.dy,l.dx)+'rad)"></i>').join("")+
      wakes.map(f=>'<em class="hull-wash" style="left:'+f.x+'px;top:'+f.y+'px;width:'+f.w+'px"></em>').join("")+
      flags.map(f=>'<b '+(f.icon?'data-ship="'+f.icon+'" ':'')+'style="'+(f.w?'width:'+f.w+'px;':'')+'left:'+f.x+'px;top:'+f.y+'px;border-color:rgb('+f.color+')">'+f.text+'</b>').join("");
    paintTags(slot, tags);
    paintHandles(slot, handles);
  }

  function mapIds() {
    return g.FLMap.ids;
  }

  function paintTags(slot, tags) {
    let layer = document.getElementById("piece-tags");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "piece-tags";
      slot.appendChild(layer);
    } else if (layer.parentNode !== slot) {
      slot.appendChild(layer);
    }
    layer.innerHTML = tags.map(function (tag) {
      return '<span class="'+(tag.troop?"troop-count":"")+'" style="left:' + tag.x.toFixed(1) + "px;top:" + tag.y.toFixed(1) + 'px">' + tag.text + "</span>";
    }).join("");
  }

  function paintHandles(slot, handles) {
    let layer = document.getElementById("piece-handles");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "piece-handles";
      slot.appendChild(layer);
    } else if (layer.parentNode !== slot) {
      slot.appendChild(layer);
    }
    layer.innerHTML = handles.map(function (handle) {
      const status=handle.status || "place";
      const symbol={move:"→",attack:"↗",support:"+",selected:"✓",staged:"…",moved:"✓",blocked:"–",place:"+"}[status];
      const inert=["blocked","staged","moved"].includes(status);
      const label=handle.label.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
      const style="left:"+handle.x.toFixed(1)+"px;top:"+handle.y.toFixed(1)+"px;width:"+(handle.width||25)+"px;height:"+(handle.height||25)+"px";
      if (status==="identity") return '<span class="piece-identity" data-home="'+handle.from+'" role="img" style="'+style+'" title="'+label+'" aria-label="'+label+'"></span>';
      const attrs=' data-home="'+handle.from+'" class="piece-ring ring-'+status+(inert ? "" : " piece-handle")+'" style="'+style+'" title="'+label+'" aria-label="'+label+'"';
      const badge='<b aria-hidden="true">'+symbol+'</b>';
      if (inert) return '<span role="img"'+attrs+'>'+badge+'</span>';
      return '<button type="button"'+attrs+' data-from="'+handle.from+'" data-unit="'+handle.unit+'"'+
        (handle.place ? ' data-place="1"' : "")+'>'+badge+'</button>';
    }).join("");
  }

  return sync;
  }
  g.FLPieces = {sync:renderer(),formation:renderer(true)};
})(typeof globalThis !== "undefined" ? globalThis : this);
