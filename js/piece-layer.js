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
    "  color = color * (0.55 + 0.70*vLight) + vec3(1.0,0.89,0.60)*(vGlint*0.4+uSelect*0.26);",
    "  gl_FragColor = vec4(color, uAlpha);",
    "}"
  ].join("\n");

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
      canvas.id = "piece-layer";
    }
    if (canvas.parentNode !== target) target.appendChild(canvas);
    if (gl) return true;
    gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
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
      if (domain === "sea" && !seaZone) return { x: point[0], y: point[1] + 36 };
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
    if (!boot(slot)) return;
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
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.uniform1f(gl.getUniformLocation(program,"uGold"),state.presentation === "admiralty" ? 1 : 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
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
    const modelPx = Math.max(19, Math.min(48, 15 + pixelsPerUnit * 20));
    const scale = (modelPx / Math.max(width, 1)) * 2.4;
    const spread = Math.min(72, (modelPx * 0.9) / Math.max(pixelsPerUnit, 0.05));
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
    pieceIds.forEach(function (id) {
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
      if (!groups.length) return;
      const faction = rules.factionById(state, owner.factionId);
      const color = report && report.status === "last-known" ? [0.45, 0.43, 0.4] : hexToRgb(g.FLRender.countryInk(state,owner,ui) || (faction ? faction.color : "#888888"));
      const spent = state.spent && state.spent[id];
      const carried = groups.some(function (group) { return group.id === "carrier" && !group.estimated; });
      const domainSlot = {};
      groups.forEach(function (group, groupIndex) {
        const slotN = domainSlot[group.domain] || 0;
        domainSlot[group.domain] = slotN + 1;
        let anchor = anchorOf(id, group.domain, state);
        anchor = {
          x: anchor.x + (slotN % 3) * spread * 0.72,
          y: anchor.y + Math.floor(slotN / 3) * spread * 0.48
        };
        if (carried && (group.id === "fighter" || group.id === "bomber")) {
          const sea = anchorOf(id, "sea", state);
          anchor = { x: sea.x + 26, y: sea.y - 18 };
        }
        if (group.id === "submarine") {
          const sea = anchorOf(id, "sea", state);
          anchor = { x: sea.x - 22 - slotN * spread * 0.35, y: sea.y + 16 };
        }
        const slots = layout(group.shown);
        slots.forEach(function (slotAt) {
          const worldX = anchor.x + slotAt.col * spread;
          const worldY = anchor.y + slotAt.row * spread;
          const point = project(worldX, worldY);
          if (!point || point.x < -2*modelPx || point.y < -2*modelPx || point.x > width+2*modelPx || point.y > height+2*modelPx) return;
          const ndcX = (point.x / width) * 2 - 1;
          const ndcY = 1 - (point.y / height) * 2;
          const select = (selected === id ? 0.35 : 0) + (highlight && highlight === group.id ? 0.65 : 0);
          const squash = territory.damaged ? 0.72 : 1;
          const yaw = (spent === "attack" ? 0.5 : spent === "move" ? -0.35 : 0.2) + groupIndex * 0.15;
          const alpha = group.id === "submarine" ? (group.ghost ? 0.34 : 0.72) : (group.ghost ? 0.45 : 0.96);
          drawMesh(group.id, ndcX, ndcY, scale, tilt, yaw, color, select, squash, alpha);
        });
        const revealCount = group.id !== "submarine" || report.status === "confirmed" || report.status === "shared";
        if (revealCount && group.count > group.shown) {
          const point = project(anchor.x, anchor.y);
          if (point) tags.push({ x: point.x, y: point.y - modelPx * 0.85, text: (group.ghost ? "◷" : group.estimated ? "≈" : "×") + group.count });
        }
        const moved = state.moved && state.moved[id] ? (state.moved[id][group.id] | 0) : 0;
        const left = group.count - moved;
        const ownTurn = actor && viewer === actor.id && owner.id === actor.id && report.status === "confirmed";
        if (ownTurn && left > 0 && (phase === "combatMove" || phase === "noncombat") && !group.estimated) {
          const point = project(anchor.x, anchor.y);
          if (point) {
            const spec = unitsApi().byId[group.id];
            handles.push({
              x: point.x,
              y: point.y,
              from: id,
              unit: group.id,
              label: "Drag " + (spec ? spec.name : "unit") + " from " + territory.name
            });
          }
        }
      });
    });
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
            x: homePoint.x + slot * 18,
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
    if (ui?.flights?.length) {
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
      return '<span style="left:' + tag.x.toFixed(1) + "px;top:" + tag.y.toFixed(1) + 'px">' + tag.text + "</span>";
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
      return '<button type="button" class="piece-handle" data-from="' + handle.from + '" data-unit="' + handle.unit + '"' +
        (handle.place ? ' data-place="1"' : "") +
        ' style="left:' + handle.x.toFixed(1) + "px;top:" + handle.y.toFixed(1) + 'px" aria-label="' + handle.label.replace(/"/g, "") + '"></button>';
    }).join("");
  }

  g.FLPieces = { sync: sync };
})(typeof globalThis !== "undefined" ? globalThis : this);
