(function () {
  "use strict";

  const rules = window.FLRules;
  const ai = window.FLAI;
  const renderApi = window.FLRender;
  const eras = window.FLEras;

  const rng = rules.makeRandomRng();
  let state = null;
  let session = 0;
  let pumping = false;
  let clockHandle = null;
  let timelineHandle = null;
  let aiHandle = null;
  let cameraFrame = 0;

  const ui = {
    screen: "setup",
    setup: {
      tableNames:{}, passTable:true,
      eraId: "1914",
      startYear: 1914,
      startSeason: 0,
      mode: "turn",
      role: "player",
      playerCountryId: "britain",
      strategistCountryId: "germany",
      strategistProfile: "diplomatic",
      presentation: "admiralty",
      aiEnabled: true,
      risk: 40,
      clockEnabled: true,
      clockSeconds: 120,
      clockRule: "ai",
      allowSpectators: true,
      allowStrategists: true,
      countryControl: {},
      doctrines: {}
    },
    selectedId: "british-isles",
    amount: 1,
    stage: false,
    inspectOpen: false,
    inspectTheatreId: "",
    inspectSiteId: "",
    destId: "",
    pick: {},
    buyQty: {},
    diploTarget: "italy",
    diploFaction: "entente",
    commandId: null,
    notice: "",
    modal: null,
    hideSeq: 0,
    resumeOk: false,
    resumeError: "",
    map: { x: 0, y: 0, k: 1 },
    suppressMapClick: false,
    display: { palette:"rustic", layer: "political", rail: true, allLanes: false, pieces: "single", names: true, lanes: true, grid: true, sites: true, camera: true, tilt: 0.22 },
    cameraHeld: false,
    frameOnDraw: null,
    casualtyPick: {},
    casualtyToken: "",
    advisor: [],
    advisorDraft: "",
    foldField: false,
    foldHistory: false,
    clockChoice: 0,
    strategy: "",
    strategyFor: "",
    strategyDrop: {},
    dock: ""
  };
  let pieceDrag = null;

  const DISPLAY_KEY = "faultlines.display.v1";

  const MAP_MIN = 1;
  const MAP_MAX = 140;

  let replayTimer;
  let battleView=null, arrival=null, cameraGoal=null;
  // A redraw can replace the map window in flight. Reveal the current node only.
  function showBattle() {
    arrival=null;
    const board=document.getElementById("battle-overlay");
    if (!board) return;
    board.classList.remove("approaching");
    board.removeAttribute("inert");
    board.classList.add("arrived");
    paintBattle();
    if (ui.replay) scheduleReplay();
  }

  function returnFromBattle() {
    const saved=battleView;
    battleView=null;
    ui.battleResult=null;
    ui.battleMini=false;
    ui.frameOnDraw=null;
    draw();
    if (saved) {
      ui.cameraHeld=saved.held;
      animateCamera(saved.map);
    }
    if (state?.countries[state.activeCountryId]?.control==="ai") {
      const token=session;
      setTimeout(()=>{ if(token===session) pumpAi(); },saved && !motionReduced()?1650:0);
    }
  }

  function scheduleReplay() {
    clearTimeout(replayTimer);
    if (!ui.replay || ui.replayPaused || arrival) return;
    replayTimer=setTimeout(()=>{
      ui.replay.shift();
      if (!ui.replay.length) return endReplay();
      ui.frameOnDraw="battle";
      draw();
      scheduleReplay();
    },state.mode==="timeline"?Math.max(900,3200/state.timeline.speed):3200);
  }

  function endReplay() {
    clearTimeout(replayTimer);
    ui.replay=null;
    ui.replayPaused=false;
    returnFromBattle();
  }

  function observeAi(play) {
    const frames=[];
    const result=rules.watchAiBattles(state,play,frames);
    if (frames.length && !state.engagement) {
      ui.replay=frames;
      ui.replayPaused=false;
      ui.battleMini=false;
      ui.battleResult=null;
      ui.lastBattleSeq=state.combat?.seq;
      ui.frameOnDraw="battle";
      scheduleReplay();
    }
    return result;
  }

  function fitBoard(board) {
    if (!board || board.classList.contains("folded")) return;
    const frame=board.parentElement;
    const w=frame.clientWidth-14,h=frame.clientHeight-14;
    const r=ui.boardBox||{};
    const width=Math.min(w,r.width||(ui.compactBattle?420:Math.min(616,Math.max(425,w*.56))));
    board.style.width=width+"px";
    board.style.height=Math.min(h,r.height||(ui.compactBattle?360:730))+"px";
    board.style.left=Math.max(7,Math.min(w-width+7,r.x??w-width+7))+"px";
    board.style.top=Math.max(7,Math.min(h-board.offsetHeight+7,r.y??7))+"px";
  }

  function bindBoard(board) {
    fitBoard(board);
    board.onpointerdown=event=>{
      const resize=event.target.closest("[data-resize-board]");
      if (event.button!==0 || !(resize || event.target.closest("[data-drag-board]"))) return;
      event.preventDefault();
      const handle=event.target;
      handle.setPointerCapture(event.pointerId);
      const x=board.offsetLeft,y=board.offsetTop,width=board.offsetWidth,height=board.offsetHeight;
      handle.onpointermove=move=>{
        if (event.pointerId!==move.pointerId) return;
        const dx=move.clientX-event.clientX,dy=move.clientY-event.clientY;
        ui.boardBox=resize?{x:x+width-Math.max(310,Math.min(x+width-7,width-dx)),y,
          width:Math.max(310,Math.min(x+width-7,width-dx)),
          height:Math.max(210,Math.min(board.parentElement.clientHeight-y-7,height+dy))}:
          {x:x+dx,y:y+dy,width,height};
        fitBoard(board);
      };
      handle.onlostpointercapture=()=>{handle.onpointermove=null;};
    };
  }

  function halt() {
    arrival=null; battleView=null;stopCamera();
    clearTimeout(replayTimer);
    ui.replay=null;
    ui.battleMini=false;
    ui.fullAuto = null;
    ui.routesFor = "";
    ui.lastJourney = 0;
    ui.flights = [];
    session += 1;
    pumping = false;
    clearTimeout(aiHandle);
    clearInterval(clockHandle);
    clearInterval(timelineHandle);
    clockHandle = null;
    timelineHandle = null;
  }

  function syncLoops() {
    clearInterval(clockHandle);
    clearInterval(timelineHandle);
    clockHandle = null;
    timelineHandle = null;
    if (!state || ui.replay || state.awaitingSeat || ui.screen !== "game" || state.engagement) return;
    if (state.mode === "turn" && state.settings.clockEnabled && !(state.winner && !state.winner.continued)) {
      const active = state.countries[state.activeCountryId];
      if (active && active.control === "human") clockHandle = setInterval(tickClock, 1000);
    }
    if (state.mode === "timeline" && state.timeline.playing && !(state.winner && !state.winner.continued)) {
      const speed = [1, 2, 4, 8].indexOf(state.timeline.speed) === -1 ? 1 : state.timeline.speed;
      timelineHandle = setInterval(tickTimeline, 1600 / speed);
    }
  }

  function capture() {
    const side = document.getElementById("side");
    const log = document.getElementById("log-list");
    const board = document.querySelector(".board-scroll");
    const folds = new Map();
    document.querySelectorAll(".stage details:not(.retreat-options)").forEach(function (el) {
      if (el.firstElementChild) folds.set(el.firstElementChild.textContent, el.open);
    });
    return { launch:document.querySelector(".launch-list")?.scrollTop||0,tab:document.querySelector(".launch-nav [aria-pressed=true]")?.dataset.value,side: side ? side.scrollTop : 0, log: log ? log.scrollTop : 0,
      board: board ? board.scrollTop : 0, context: board && board.dataset.context, folds: folds };
  }

  function restore(saved) {
    const side = document.getElementById("side");
    const log = document.getElementById("log-list");
    const board = document.querySelector(".board-scroll");
    if (!board || board.dataset.context === saved.context) {
      document.querySelectorAll(".stage details:not(.retreat-options)").forEach(function (el) {
        const label = el.firstElementChild && el.firstElementChild.textContent;
        if (saved.folds.has(label)) el.open = saved.folds.get(label);
      });
      if (board) board.scrollTop = saved.board;
    }
    const launch=document.querySelector(".launch-list");
    if(launch && saved.tab===ui.setup.tab) launch.scrollTop=saved.launch;
    if (side) side.scrollTop = saved.side;
    if (log) log.scrollTop = saved.log;
  }

  function mapSvgEl() {
    return document.getElementById("world-map");
  }

  function clampMap() {
    const view = window.FLGeo && window.FLGeo.view;
    if (!view) return;
    if (ui.map.k > MAP_MAX) ui.map.k = MAP_MAX;
    if (ui.map.k < MAP_MIN) ui.map.k = MAP_MIN;
    if (ui.cameraFlying) return;
    if (ui.map.k <= MAP_MIN) {
      ui.map.k = MAP_MIN;
      ui.map.x = 0;
      ui.map.y = 0;
      return;
    }
    wrapMapX();
    const k = ui.map.k;
    const margin = 140;
    const minY = view.y + margin - 3900 * k;
    const maxY = view.y + view.h - margin + 400 * k;
    ui.map.y = Math.min(maxY, Math.max(minY, ui.map.y));
  }

  function wrapMapX() {
    const geo = window.FLGeo;
    if (!geo || !geo.view || !geo.width || !(ui.map.k > 0)) return;
    const width = geo.width;
    const view = geo.view;
    const center = (view.x + view.w / 2 - ui.map.x) / ui.map.k;
    let shifted = center % width;
    if (shifted < 0) shifted += width;
    const delta = center - shifted;
    if (Math.abs(delta) > 0.01) ui.map.x += delta * ui.map.k;
  }

  function applyMapView() {
    const svg = mapSvgEl();
    const camera = document.getElementById("world-camera");
    if (!camera) return;
    clampMap();
    camera.setAttribute("transform", "translate(" + ui.map.x + " " + ui.map.y + ") scale(" + ui.map.k + ")");
    const readout = document.getElementById("zoom-readout");
    if (readout) readout.textContent = Math.round(ui.map.k * 100) + "%";
    if (state) renderApi.syncMapZoom(svg, ui.map.k);
    if (state && window.FLPieces && svg.dataset.layer === "political") {
      try { window.FLPieces.sync(svg, state, ui); }
      catch (error) { console.error(error); }
    }
    if (state && renderApi.placeBattle) renderApi.placeBattle(svg, state);
  }

  function viewPoint(svg, clientX, clientY) {
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    return point.matrixTransform(ctm.inverse());
  }

  function zoomAt(factor, clientX, clientY) {
    const svg = mapSvgEl();
    if (!svg) return;
    const next = Math.max(MAP_MIN, Math.min(MAP_MAX, ui.map.k * factor));
    let vx;
    let vy;
    if (clientX == null || clientY == null) {
      const box = svg.viewBox.baseVal;
      vx = box.x + box.width / 2;
      vy = box.y + box.height / 2;
    } else {
      const hit = viewPoint(svg, clientX, clientY);
      if (!hit) return;
      vx = hit.x;
      vy = hit.y;
    }
    const wx = (vx - ui.map.x) / ui.map.k;
    const wy = (vy - ui.map.y) / ui.map.k;
    stopCamera();
    ui.cameraHeld = true;
    ui.map.k = next;
    ui.map.x = vx - wx * next;
    ui.map.y = vy - wy * next;
    applyMapView();
  }

  function clearDragMarks() {
    const svg = mapSvgEl();
    if (!svg) return;
    svg.querySelectorAll(".territory").forEach(function (node) {
      node.classList.remove("drag-move", "drag-attack", "drag-place");
    });
    const route = svg.querySelector("#drag-route");
    if (route) route.remove();
  }

  function territoryIdAt(clientX, clientY) {
    const stack = document.elementsFromPoint ? document.elementsFromPoint(clientX, clientY) : [];
    const target = stack[0] || document.elementFromPoint(clientX, clientY);
    const counter=target?.closest?.("#piece-handles [data-home]");
    if (counter && !counter.dataset.place) return counter.dataset.home;
    for (let i = 0; i < stack.length; i += 1) {
      const direct = stack[i] && stack[i].closest && stack[i].closest(".territory");
      if (direct) return direct.getAttribute("data-id");
    }
    const copy = target && target.closest && target.closest("use.world-copy, #world-map");
    if (!copy) return null;
    const svg = mapSvgEl();
    const pt = viewPoint(svg, clientX, clientY);
    const body = document.getElementById("world-body");
    if (!svg || !pt || !body || !svg.getIntersectionList || !window.FLGeo) return null;
    const width = window.FLGeo.width || 3600;
    const worldX = (pt.x - ui.map.x) / ui.map.k;
    const worldY = (pt.y - ui.map.y) / ui.map.k;
    const x = ((worldX % width) + width) % width;
    const rect = svg.createSVGRect();
    rect.x = ui.map.x + x * ui.map.k;
    rect.y = ui.map.y + worldY * ui.map.k;
    rect.width = 2;
    rect.height = 2;
    const hits = svg.getIntersectionList(rect, body);
    for (let i = 0; i < hits.length; i += 1) {
      const node = hits[i].closest && hits[i].closest(".territory");
      if (node && body.contains(node)) return node.getAttribute("data-id");
    }
    return null;
  }

  function territoryAt(clientX, clientY) {
    const id = territoryIdAt(clientX, clientY);
    if (!id) return null;
    const svg = mapSvgEl();
    return svg ? svg.querySelector('.territory[data-id="' + id + '"]') : null;
  }

  function freeUnits(fromId, unitId) {
    return rules.unitBalance(state,fromId,unitId).free;
  }

  function pickPiece(from,unit) {
    const free=freeUnits(from,unit);
    if (!free) return;
    if (ui.selectedId!==from) {
      ui.pick={};
      ui.destId="";
    }
    ui.selectedId=from;
    ui.highlightType=unit;
    ui.pick=ui.pick || {};
    const next=(ui.pick[unit]|0)+1;
    if (next>free) delete ui.pick[unit];
    else ui.pick[unit]=next;
    const total=Object.values(ui.pick).reduce((sum,n)=>sum+n,0);
    const options=rules.fieldOrders(state,from,ui.pick);
    const count=Object.keys(options).length;
    ui.notice=!total ? "Selection cleared." : total+" selected in "+state.territories[from].name+". "+
      (count ? count+" destination"+(count===1?"":"s")+(ui.display.touch ? ". Tap a destination or use the list." : ". Drag a selected piece to stage the group.") :
        "No shared destination. Check transport or change the group.");
    draw();
  }

  function legalDrops(drag, actorId) {
    const found = {};
    if (!state || !drag || !actorId) return found;
    const amount = Math.max(1, drag.amount | 0);
    const ids = state.board && state.board.ids ? state.board.ids : window.FLMap.ids;
    if (drag.place) {
      if (rules.phaseOf(state) !== "mobilize") return found;
      ids.forEach(function (id) {
        const check = rules.legalAction(state, {
          type: "place",
          countryId: actorId,
          territoryId: id,
          unitId: drag.unit,
          amount: amount
        });
        if (check.ok) found[id] = { kind: "place", toId: id };
      });
      return found;
    }
    return rules.fieldOrders(state,drag.from,drag.selection || {[drag.unit]:amount});
  }

  function paintDragRoute(option) {
    const svg = mapSvgEl();
    if (!svg) return;
    let route = svg.querySelector("#drag-route");
    if (!option || !option.steps || !option.steps.length) {
      if (route) route.remove();
      return;
    }
    if (!route) {
      route = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      route.id = "drag-route";
      const overlay = svg.querySelector("#network") || svg.querySelector("#world-camera");
      if (overlay) overlay.appendChild(route);
    }
    route.setAttribute("class", option.kind === "attack" ? "attack" : "move");
    route.setAttribute("points", renderApi.routePoints(option.steps, state).map(function (at) {
      return at.x + "," + at.y;
    }).join(" "));
  }

  function previewPieceDrag(clientX, clientY) {
    if (!pieceDrag || !state) return;
    const svg = mapSvgEl();
    if (!svg) return;
    const legal = pieceDrag.options ||= legalDrops(pieceDrag, renderApi.actingId(state, ui));
    svg.querySelectorAll(".territory").forEach(function (node) {
      const id = node.getAttribute("data-id");
      const hit = legal[id];
      node.classList.toggle("drag-move", !!(hit && hit.kind === "move"));
      node.classList.toggle("drag-attack", !!(hit && hit.kind === "attack"));
      node.classList.toggle("drag-place", !!(hit && hit.kind === "place"));
    });
    const under = territoryAt(clientX, clientY);
    const underId = under && under.getAttribute("data-id");
    paintDragRoute(underId && legal[underId]);
  }

  function dropPieceDrag(clientX, clientY) {
    const drag = pieceDrag;
    const hover = territoryAt(clientX, clientY);
    const actorId = state ? renderApi.actingId(state, ui) : null;
    const legal = legalDrops(drag, actorId);
    clearDragMarks();
    const nudged = Math.hypot(clientX - (drag.x || clientX), clientY - (drag.y || clientY));
    const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === drag.unit; })[0];
    const unitName = spec ? spec.name : drag.unit;
    const amount = Math.max(1, drag.amount | 0);
    if (nudged < 8 && !drag.place && !drag.card) {
      if (ui.touchOrders?.[drag.from]) {ui.touchTarget=drag.from;draw();return;}
      pickPiece(drag.from,drag.unit);
      return;
    }
    if (nudged < 8 && drag.card) {
      ui.highlightType = drag.unit;
      if (drag.from) {
        ui.selectedId = drag.from;
        ui.frameOnDraw = drag.from;
      }
      ui.notice = drag.place
        ? (rules.phaseOf(state) === "mobilize"
          ? "Drag the reserve onto a highlighted territory, then confirm with Place. It stays off the map until then."
          : "Purchased units are waiting in reserve. They cannot be placed until Place units.")
        : "Drag onto a highlighted destination to stage the order, or choose a destination and press Stage. The unit stays in place and the treasury does not change.";
      draw();
      return;
    }
    if (drag.place) {
      const phase = rules.phaseOf(state);
      if (phase !== "mobilize") {
        ui.highlightType = drag.unit;
        ui.notice = "Purchased units are waiting in reserve. They cannot be placed until Place units.";
        draw();
        return;
      }
      const territoryId = hover ? hover.getAttribute("data-id") : "";
      const territory = territoryId && state.territories[territoryId];
      const check = territory ? rules.legalAction(state, {
        type: "place",
        countryId: actorId,
        territoryId: territoryId,
        unitId: drag.unit,
        amount: amount
      }) : { ok: false, reason: "Drop the reserve on a friendly territory, port, or base." };
      if (!check.ok) {
        ui.notice = check.reason;
        draw();
        return;
      }
      ui.selectedId = territoryId;
      ui.highlightType = drag.unit;
      ui.placeDraft = { unitId: drag.unit, territoryId: territoryId, amount: amount };
      ui.frameOnDraw = territoryId;
      ui.notice = "Place " + amount + " " + unitName + " in " + territory.name + ". Confirm with Place. The unit stays in reserve until then.";
      draw();
      return;
    }
    if (amount > freeUnits(drag.from, drag.unit)) {
      const from = state.territories[drag.from];
      ui.notice = "Those units are already staged or have moved. They stay in " + (from ? from.name : "place") + " until the order is removed or resolved.";
      draw();
      return;
    }
    const option = hover && legal[hover.getAttribute("data-id")];
    if (!option) {
      const phase = rules.phaseOf(state);
      if (ui.fieldStatus?.[drag.from]?.[drag.unit]?.status==="support" && !drag.selection && !Object.keys(legal).length) {
        ui.notice="Select a land unit and transport here, then drag a selected piece to stage the group.";
        draw();
        return;
      }
      let reason = hover ? "That destination is not a legal order." : "Drop on a highlighted destination.";
      if (hover && drag.from && actorId) {
        const toId = hover.getAttribute("data-id");
        const selection = drag.selection || {[drag.unit]:amount};
        const wanted = phase === "noncombat" ? "move" : "attack";
        const check = rules.legalAction(state, {
          type: wanted,
          countryId: actorId,
          fromId: drag.from,
          toId: toId,
          selection: selection
        });
        if (!check.ok) reason = check.reason;
      }
      ui.notice = reason;
      draw();
      return;
    }
    const from = state.territories[drag.from];
    const to = state.territories[option.toId];
    const result = rules.stageAction(state, {
      type: option.kind,
      countryId: actorId,
      fromId: drag.from,
      toId: option.toId,
      selection: option.selection
    });
    const route = option.steps && option.steps.length
      ? option.steps.map(function (id) { return state.territories[id] ? state.territories[id].name : id; }).join(" → ")
      : (from ? from.name : drag.from) + " → " + (to ? to.name : option.toId);
    const manifest=Object.entries(option.selection).map(([id,n])=>n+" × "+window.FLUnits.byId[id].name).join(", ");
    ui.notice = result.ok
      ? "Staged " + (option.kind === "attack" ? "attack" : "move") + ": " + manifest + ", " + route + ". Resolve to carry out this order."
      : result.reason;
    if (result.ok) {
      ui.selectedId = drag.from;
      ui.highlightType = drag.unit;
      ui.pick = {};
      ui.destId = option.toId;
      autosave();
    }
    draw();
  }

  function bindMap(frame) {
    if (!frame || frame.dataset.mapBound) return;
    frame.dataset.mapBound = "1";
    const pointers = new Map();
    let drag = null;
    let pinch = null;

    const controls = ".zoom-bar, .inspect-hud, .battle-overlay, .map-menu, .touch-order";
    const readout = frame.querySelector(".atlas-readout");
    function resetReadout() {
      if (readout) readout.hidden = true;
    }
    frame.addEventListener("pointerleave", resetReadout);
    frame.addEventListener("pointermove", function (event) {
      if (!readout || event.buttons || event.pointerType === "touch") return resetReadout();
      const cell = event.target.closest(".territory[data-caption]");
      if (!cell) return resetReadout();
      if (readout.hidden || readout.dataset.id !== cell.dataset.id) {
        readout.dataset.id = cell.dataset.id;
        const name = document.createElement("strong");
        name.textContent = cell.dataset.caption;
        readout.replaceChildren(name, document.createTextNode(cell.dataset.detail));
        readout.hidden = false;
      }
    });

    frame.addEventListener("wheel", function (event) {
      if (event.target.closest(controls)) return;
      resetReadout();
      if (!mapSvgEl()) return;
      event.preventDefault();
      let dy = event.deltaY;
      if (event.deltaMode === 1) dy *= 16;
      if (event.deltaMode === 2) dy *= 160;
      const factor = Math.exp(Math.max(-0.7, Math.min(0.7, -dy * 0.0015)));
      zoomAt(factor, event.clientX, event.clientY);
    }, { passive: false });

    frame.addEventListener("pointerdown", function (event) {
      if (event.button !== 0) return;
      const handle = event.target.closest && event.target.closest(".piece-handle");
      if (handle && ui.fullAuto) return;
      if (handle && state) {
        event.preventDefault();
        stopCamera();
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        frame.setPointerCapture(event.pointerId);
        pieceDrag = {
          id: event.pointerId,
          from: handle.getAttribute("data-from"),
          unit: handle.getAttribute("data-unit"),
          place: handle.getAttribute("data-place") === "1",
          x: event.clientX,
          y: event.clientY
        };
        if (!pieceDrag.place && ui.selectedId===pieceDrag.from && ui.pick?.[pieceDrag.unit]>0) {
          pieceDrag.selection={...ui.pick};
        }
        ui.suppressMapClick = true;
        previewPieceDrag(event.clientX, event.clientY);
        return;
      }
      if (event.target.closest(controls)) return;
      stopCamera();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      frame.setPointerCapture(event.pointerId);
      if (pointers.size >= 2) {
        const pts = Array.from(pointers.values());
        const svg = mapSvgEl();
        const mid = viewPoint(svg, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
        pinch = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
          k: ui.map.k,
          wx: mid ? (mid.x - ui.map.x) / ui.map.k : 0,
          wy: mid ? (mid.y - ui.map.y) / ui.map.k : 0
        };
        drag = null;
        frame.classList.add("dragging");
      } else {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: ui.map.x, oy: ui.map.y, moved: false };
      }
    });

    frame.addEventListener("pointermove", function (event) {
      if (pieceDrag && event.pointerId === pieceDrag.id) {
        previewPieceDrag(event.clientX, event.clientY);
        return;
      }
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const svg = mapSvgEl();
      if (!svg) return;
      if (pointers.size >= 2 && pinch) {
        stopCamera();
        ui.cameraHeld = true;
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        const mid = viewPoint(svg, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
        if (!mid) return;
        ui.map.k = Math.max(MAP_MIN, Math.min(MAP_MAX, pinch.k * (dist / pinch.dist)));
        ui.map.x = mid.x - pinch.wx * ui.map.k;
        ui.map.y = mid.y - pinch.wy * ui.map.k;
        wrapMapX();
        applyMapView();
        ui.suppressMapClick = true;
        return;
      }
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) {
        drag.moved = true;
        stopCamera();
        ui.cameraHeld = true;
        frame.classList.add("dragging");
      }
      const rect = svg.getBoundingClientRect();
      const scale = Math.min(rect.width / svg.viewBox.baseVal.width, rect.height / svg.viewBox.baseVal.height);
      if (!scale) return;
      ui.map.x = drag.ox + dx / scale;
      ui.map.y = drag.oy + dy / scale;
      wrapMapX();
      drag.ox = ui.map.x - dx / scale;
      drag.oy = ui.map.y - dy / scale;
      applyMapView();
    });

    function endPointer(event) {
      pointers.delete(event.pointerId);
      if (pieceDrag && event.pointerId === pieceDrag.id) {
        if (event.type === "pointerup") dropPieceDrag(event.clientX, event.clientY);
        else clearDragMarks();
        pieceDrag = null;
      }
      if (drag && event.pointerId === drag.id) {
        if (drag.moved) ui.suppressMapClick = true;
        drag = null;
      }
      if (pointers.size < 2) pinch = null;
      if (!pointers.size) frame.classList.remove("dragging");
    }

    frame.addEventListener("pointerup", endPointer);
    frame.addEventListener("pointercancel", endPointer);
  }

  function motionReduced() {
    if (ui.display && ui.display.camera === false) return true;
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (error) {
      return false;
    }
  }

  function stopCamera() {
    if (cameraFrame) cancelAnimationFrame(cameraFrame);
    cameraFrame = 0;
    ui.cameraFlying=false;
    cameraGoal=null;
    if (arrival) showBattle();
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function frameTarget(ids) {
    const view = window.FLGeo && window.FLGeo.view;
    if (!view || !ids.length) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    ids.forEach(function (id) {
      const at = state && state.board && state.board.points && state.board.points[id]
        ? { x: state.board.points[id][0], y: state.board.points[id][1] }
        : (window.FLMap.point(id, "land") || (window.FLGeo && window.FLGeo.theatres && window.FLGeo.theatres[id]));
      if (!at) return;
      const x = ids.length === 2 && isFinite(minX) ? renderApi.nearestX(at.x, minX) : at.x;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, at.y);
      maxY = Math.max(maxY, at.y);
    });
    if (!isFinite(minX)) return null;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const marks = state && state.board && state.board.marks;
    const naval=!!eras.ERAS[state.eraId].terrain;
    const tight = naval || !!(marks && ids.length && spanX < 80 && spanY < 80 && ids.every(function (id) {
      return marks[id] && marks[id] < 8;
    }));
    const padX = tight ? Math.max(spanX * 0.85, 3) : Math.max(280, spanX * 0.35);
    const padY = tight ? Math.max(spanY * 0.85, 2.4) : Math.max(200, spanY * 0.35);
    const bw = tight ? Math.max(spanX + padX * 2, 8) : Math.max(420, spanX + padX * 2);
    const bh = tight ? Math.max(spanY + padY * 2, 6) : Math.max(280, spanY + padY * 2);
    let k = Math.min(view.w / bw, view.h / bh);
    const cap = tight ? 120 : (ids.length === 1 ? 2.35 : 2.05);
    k = Math.max(tight ? 8 : 1.15, Math.min(cap, k));
    if(naval){
      const radius=marks.prize;
      k=Math.min(MAP_MAX,view.w/Math.max(spanX*1.52,radius*6),view.h/Math.max(spanY*1.8,radius*4));
    } else if(ids.length===1 && !tight) {
      const levels={"british-isles":10.5,england:11,ireland:14,germany:8,france:8,italy:7,balkans:7.8,japan:7,
        russia:2.8,"north-america":3.1,subsahara:3.2,"north-africa":4,"latin-america":2.9,oceania:3.1,china:4.2};
      k=levels[ids[0]]||5.8;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return {
      k: k,
      x: (view.x + view.w / 2) - cx * k,
      y: (view.y + view.h / 2) - cy * k
    };
  }

  function viewFocus(mapState) {
    const view = window.FLGeo && window.FLGeo.view;
    const k = mapState.k > 0 ? mapState.k : 1;
    if (!view) return { x: 0, y: 0, k: k };
    return {
      x: (view.x + view.w / 2 - mapState.x) / k,
      y: (view.y + view.h / 2 - mapState.y) / k,
      k: k
    };
  }

  function focusToMap(focus) {
    const view = window.FLGeo && window.FLGeo.view;
    if (!view) return { x: 0, y: 0, k: focus.k };
    return {
      k: focus.k,
      x: (view.x + view.w / 2) - focus.x * focus.k,
      y: (view.y + view.h / 2) - focus.y * focus.k
    };
  }

  function animateCamera(target,opening=false) {
    if (!target) return;
    stopCamera();
    if (opening) {
      arrival=true;
      clearTimeout(replayTimer);
    }
    cameraGoal={...target};
    function arrived() {
      cameraGoal=null;
      if (opening) showBattle();
    }
    const geo = window.FLGeo;
    const saved = { x: ui.map.x, y: ui.map.y, k: ui.map.k };
    ui.map.x = target.x;
    ui.map.y = target.y;
    ui.map.k = target.k;
    ui.cameraFlying = false;
    clampMap();
    const to = viewFocus(ui.map);
    const from = viewFocus(saved);
    ui.map.x = saved.x;
    ui.map.y = saved.y;
    ui.map.k = saved.k;
    const width = geo && geo.width || 0;
    let dx = to.x - from.x;
    if (width) {
      if (dx > width / 2) dx -= width;
      if (dx < -width / 2) dx += width;
    }
    const dy = to.y - from.y;
    const far = Math.abs(dx) > 8 || Math.abs(dy) > 8 || Math.abs(to.k - from.k) > 0.04;
    if (!far || motionReduced()) {
      ui.map.x = target.x;
      ui.map.y = target.y;
      ui.map.k = target.k;
      applyMapView();
      arrived();
      return;
    }
    const duration = Math.max(1800, Math.min(3600, 1600 + Math.hypot(dx, dy) * 1.1));
    const started = performance.now();
    ui.cameraFlying = true;
    function tick(now) {
      const t = Math.max(0,Math.min(1, (now - started) / duration));
      const e = t*t*(3-2*t);
      const at = focusToMap({
        x: from.x + dx * e,
        y: from.y + dy * e,
        k: Math.exp(Math.log(from.k)*(1-e)+Math.log(to.k)*e)
      });
      ui.map.x = at.x;
      ui.map.y = at.y;
      ui.map.k = at.k;
      applyMapView();
      if (t < 1) cameraFrame = requestAnimationFrame(tick);
      else {
        ui.cameraFlying = false;
        cameraFrame = 0;
        applyMapView();
        arrived();
      }
    }
    cameraFrame = requestAnimationFrame(tick);
  }

  function frameIds(ids) {
    const unique = [];
    const seen = {};
    (ids || []).forEach(function (id) {
      if (!id || seen[id]) return;
      seen[id] = true;
      unique.push(id);
    });
    animateCamera(frameTarget(unique));
  }

  // Render the map meshes once per type and side, without another WebGL context.
  const portraits=new Map();
  function casting(id,defending) {
    const key=id+":"+defending;
    if (portraits.has(key)) return portraits.get(key);
    const mesh=window.FLUnitModels.constructors[id]();
    const canvas=document.createElement("canvas");
    canvas.width=160; canvas.height=112;
    const ctx=canvas.getContext("2d");
    function project(x,y,z) {
      const depth=-.4*x+.916*z;
      return [.916*x+.4*z,.44*depth-.898*y,.44*y+.898*depth];
    }
    const vertices=[], faces=[];
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(let i=0;i<mesh.positions.length;i+=3) {
      const v=project(...mesh.positions.subarray(i,i+3));
      left=Math.min(left,v[0]);right=Math.max(right,v[0]);
      top=Math.min(top,v[1]);bottom=Math.max(bottom,v[1]);
      vertices.push(v);
    }
    const scale=Math.min(154/(right-left),106/(bottom-top));
    ctx.translate(80,56);
    ctx.scale(defending?-scale:scale,scale);
    ctx.translate(-(right+left)/2,-(top+bottom)/2);
    ctx.lineWidth=.65/scale;
    for(let i=0;i<vertices.length;i+=3) {
      const normal=project(...mesh.normals.subarray(i*3,i*3+3));
      const light=.58+.65*Math.max(0,-.45*normal[0]-.7*normal[1]+.55*normal[2]);
      const tint=mesh.tints[i];
      const rgb=tint>3.5?[255,240,198]:tint>2.5?[63,42,29]:tint>1.5?[193,139,67]:
        defending?(tint>.5?[134,146,69]:[218,219,148]):(tint>.5?[185,66,31]:[250,152,93]);
      faces.push({i,depth:vertices[i][2]+vertices[i+1][2]+vertices[i+2][2],ink:"rgb("+rgb.map(c=>Math.round(c*light)).join(",")+")"});
    }
    for(const {i,ink} of faces.sort((a,b)=>a.depth-b.depth)) {
      ctx.fillStyle=ctx.strokeStyle=ink;
      ctx.beginPath();
      for(let j=i;j<i+3;j++) ctx.lineTo(vertices[j][0],vertices[j][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    portraits.set(key,canvas);
    return canvas;
  }

  let lastThrow=null;
  function paintBattle() {
    const board=document.getElementById("battle-overlay");
    if (!board) return;
    bindBoard(board);
    for (const node of board.querySelectorAll("[data-casting]")) {
      const id=node.dataset.casting;
      if (Object.hasOwn(window.FLUnitModels.constructors,id))
        node.getContext("2d").drawImage(casting(id,!!node.closest(".defender")),0,0);
    }
    const item=state.engagement||ui.replay?.[0]||state.combat;
    const scene=board.querySelector(".landscape canvas");
    if (scene) window.FLBattleScene.paint(scene,state,item,casting,ui.highAngle);
    const rolls=item?.attackRolls?.length?item.attackRolls:item?.defenceRolls;
    const tray=board.querySelector(".dice-tray");
    const fresh=rolls?.length && rolls!==lastThrow && (lastThrow || !state.practice);
    if (tray && (fresh || item.pending)) {
      if (fresh) tray.classList.add("toss");
      const region=tray.parentElement;
      const header=region.querySelector(".front-title").offsetHeight+8;
      const offset=tray.getBoundingClientRect().top-region.getBoundingClientRect().top;
      const actions=region.querySelector("[data-act=casualties]")?.parentElement;
      const end=(actions||tray).getBoundingClientRect().bottom-region.getBoundingClientRect().top;
      // Keep losses reachable when changing the casualty count redraws the window.
      const desired=Math.max(0,end-region.clientHeight+12);
      region.scrollTop=item.pending && !fresh?desired:Math.max(0,Math.min(offset-header,desired));
    }
    lastThrow=rolls;
  }

  function frameBattle(opening=false) {
    const id = (state.engagement || ui.replay?.[0] || state.combat)?.toId;
    const frame = document.querySelector(".map-frame");
    const svg = mapSvgEl();
    if (!id || !frame || !svg) return opening && showBattle();
    const target = frameTarget([id]);
    if (!target) return opening && showBattle();
    const view = window.FLGeo.view;
    const scale = Math.min(frame.clientWidth / view.w,frame.clientHeight / view.h);
    if (!scale) return opening && showBattle();
    const zoom = Math.max(4.1,target.k);
    const centerX = view.x + view.w/2, centerY = view.y + view.h/2;
    const board=document.getElementById("battle-overlay");
    let dx=0;
    if (board && frame.clientWidth>=720 && !ui.battleMini) {
      const left=board.offsetLeft, right=frame.clientWidth-left-board.offsetWidth;
      dx=right>left ? (frame.clientWidth-right)/2 : (left-frame.clientWidth)/2;
    }
    const dy = frame.clientWidth >= 720 ? 0 : -frame.clientHeight * 0.29;
    animateCamera({k:zoom, x:centerX - (centerX-target.x)*zoom/target.k + dx/scale,
      y:centerY - (centerY-target.y)*zoom/target.k + dy/scale},opening);
  }

  function frameTurn() {
    if (!state) return;
    if(eras.ERAS[state.eraId].terrain) return frameIds(state.board.frame);
    const ids = [];
    const country = state.countries[state.activeCountryId];
    if (country) {
      Object.keys(state.territories).forEach(function (id) {
        const territory = state.territories[id];
        if (!territory || territory.ownerId !== country.id) return;
        if (state.board && state.board.kind && state.board.kind[id] === "sea") return;
        ids.push(id);
      });
    }
    if (!ids.length && ui.selectedId) ids.push(ui.selectedId);
    frameIds(ids);
  }

  function followOrder(action) {
    if (!action || ui.cameraHeld || state.engagement || ui.battleResult) return;
    if (action.type === "move" || action.type === "attack") frameIds([action.fromId, action.toId]);
    if ((action.type === "escort" || action.type === "reopen") && state && state.lanes) {
      const lane = state.lanes.filter(function (item) { return item.id === action.laneId; })[0];
      if (lane) frameIds([lane.a, lane.b]);
    }
  }

  function draw() {
    document.body.dataset.hd=ui.display.hd?"on":"off";
    document.body.dataset.touch=ui.display.touch ? "on" : "off";
    if (ui.battleResult && state?.activeCountryId!==ui.seenActive) {
      ui.battleResult=null;
      battleView=null;
    }
    if (state?.awaitingSeat && ui.screen==="game") {
      const field=document.getElementById("table-message");
      const speaker=document.getElementById("chat-seat")?.value;
      if (field && speaker) ui.drafts[speaker]=field.value;
      stopCamera();
      pieceDrag=null;
      ui.modal=null;
      ui.inspectOpen=false;
      ui.suppressMapClick=false;
      document.getElementById("app").innerHTML=renderApi.passScreen(state);
      syncLoops();
      return;
    }
    if (state) syncJourneys();
    if (state && ui.seenActive !== state.activeCountryId) {
      const previous = ui.seenActive;
      ui.seenActive = state.activeCountryId;
      if (ui.modal==="holdings") ui.modal=null;
      if (previous && !state.engagement) {
        const current=state.countries[state.activeCountryId];
        const home=state.territories[current?.capital];
        ui.selectedId=(home?.ownerId===current?.id ? home : Object.values(state.territories).find(t=>t.ownerId===current?.id))?.id || "";
        ui.destId="";ui.inspectOpen=false;
      }
      ui.pick={};
      ui.clockChoice=0;
      if (["skip","concede"].includes(ui.modal)) ui.modal=null;
      ui.inspectId = state.activeCountryId;
      ui.privacyAck = state.settings.passTable && state.countries[state.activeCountryId]?.control==="human" ? state.activeCountryId : "";
      ui.highlightType = "";
      if (previous && !ui.replay && !ui.cameraHeld && !state.engagement && !Array.isArray(ui.frameOnDraw)) ui.frameOnDraw = "turn";
    }
    if (state && state.engagement !== ui.openBattle) {
      ui.openBattle = state.engagement;
      ui.battlePlans = {};
      ui.rollGuard = "";
      if (state.engagement) {
        ui.battleMini=false;
        ui.openedManual = true;
        ui.mapMenu = false;
        ui.inspectOpen = false;
        ui.battleResult = null;
        ui.frameOnDraw = "battle";
      }
    }
    if (state?.combat?.status === "done" && state.combat.toId && state.combat.seq !== ui.lastBattleSeq) {
      ui.lastBattleSeq = state.combat.seq;
      const automatic = ui.fullAuto || state.countries[state.activeCountryId]?.control==="ai" && !ui.openedManual;
      ui.battleResult = automatic ? null : state.combat.seq;
      if (!automatic && !battleView) ui.frameOnDraw = "battle";
      if (automatic && !ui.replay && battleView) {
        ui.frameOnDraw={returnTo:battleView.map};
        battleView=null;
      }
      ui.openedManual = false;
    }
    if (state && state.engagement && state.engagement.pending) {
      const token = state.engagement.round + ":" + state.engagement.pending.side + ":" + state.engagement.pending.must;
      if (ui.casualtyToken !== token) {
        ui.casualtyToken = token;
        const e = state.engagement;
        const bag = e.pending.side === "defender" ? e.defenders : e.attackers;
        // A save from an earlier release may already be waiting for losses.
        ui.casualtyPick = ui.manualLosses ? {} : window.FLUnits.removeHits(bag, e.pending.must).lost;
      }
    } else if (ui.casualtyToken) {
      ui.casualtyToken = "";
      ui.casualtyPick = {};
    }
    if (state && ui.lastPhase!==rules.phaseOf(state)) {
      ui.lastPhase=rules.phaseOf(state);
      ui.pick={};
    }
    ui.fieldStatus={};
    if (state && !ui.fullAuto && rules.viewerFor(state,ui)===state.activeCountryId &&
        ["combatMove","noncombat"].includes(rules.phaseOf(state))) {
      for (const t of Object.values(state.territories)) {
        if (t.ownerId===state.activeCountryId) ui.fieldStatus[t.id]=rules.fieldStatus(state,t.id);
      }
    }
    ui.touchOrders=null;
    if (state && ui.display.touch && ui.fieldStatus[ui.selectedId] && ui.display.layer==="political" &&
        Object.values(ui.pick||{}).some(n=>n>0)) {
      ui.touchOrders=rules.fieldOrders(state,ui.selectedId,ui.pick);
    }
    if (!ui.touchOrders?.[ui.touchTarget]) ui.touchTarget="";
    const saved = capture();
    const presentation = state ? state.presentation : ui.setup.presentation;
    const mode = ["anime","admiralty"].includes(presentation) ? presentation : "board";
    document.body.dataset.presentation = mode;
    document.body.dataset.palette = renderApi.paletteId(ui.display);
    const existing = document.getElementById("world-map");
    const existingSurface = document.getElementById("table-surface");
    const held = existing && existingSurface?.dataset.session === String(session) && state && ui.screen === "game" && existing.getAttribute("data-presentation") === mode ? existing : null;
    if (held) held.remove();
    const app = document.getElementById("app");
    try {
      if (state && ui.screen === "game") {
        const surface = existingSurface;
        // Preserve the actual composer DOM, including focus and IME composition, through AI ticks.
        if (surface && surface.dataset.session === String(session)) {
          surface.innerHTML = renderApi.game(state, ui, true);
          refreshFeed();
        } else {
          app.innerHTML = renderApi.game(state, ui);
          document.getElementById("table-surface").dataset.session = String(session);
          const field=document.getElementById("table-message");
          const speaker=document.getElementById("chat-seat")?.value;
          if (field && ui.drafts?.[speaker]) field.value=ui.drafts[speaker];
        }
      } else app.innerHTML = renderApi.setup(ui);
      const slot = document.getElementById("map-slot");
      if (slot && state && ui.screen === "game") {
        if (held) slot.appendChild(held);
        else slot.innerHTML = renderApi.mapSvg(state);
        window.FLOcean?.mount(ui.display.hd ? slot : null);
        renderApi.paintMap(slot.querySelector("#world-map"), state, ui);
        const overlay=document.getElementById("battle-overlay");
        const fight=state.engagement||ui.replay?.[0]||state.combat;
        const opening=overlay && ui.frameOnDraw==="battle" && battleView?.id!==fight.toId;
        if (opening) {
          battleView={id:fight.toId,map:battleView?.map||{...(cameraGoal||ui.map)},held:battleView?.held??ui.cameraHeld};
        }
        if (overlay && (opening || arrival)) {
          overlay.classList.add("approaching");
          overlay.setAttribute("inert","");
          fitBoard(overlay);
        } else paintBattle();
        bindMap(slot.parentNode);
        applyMapView();
        if (ui.frameOnDraw) {
          const intent = ui.frameOnDraw;
          ui.frameOnDraw = null;
          if (intent === "battle") frameBattle(!!opening);
          else if (intent.returnTo) animateCamera(intent.returnTo);
          else if (intent === "turn") frameTurn();
          else frameIds(Array.isArray(intent) ? intent : [intent]);
        }
      }
    } catch (error) {
      app.textContent = "The table failed to draw. " + (error && error.message ? error.message : "Unknown error.");
      console.error(error);
      return;
    }
    restore(saved);
    syncLoops();
  }

  function refreshFeed() {
    const list = document.getElementById("move-history");
    const entries = renderApi.moveEntries(state, ui);
    if (list.previousEntries !== entries) {
      const offset = list.scrollTop;
      const oldHeight = list.scrollHeight;
      list.innerHTML = entries;
      list.previousEntries = entries;
      list.scrollTop = offset > 2 ? Math.max(0, offset + list.scrollHeight - oldHeight) : 0;
    }
    const status = document.querySelector(".dispatch .move-line");
    const latest = state.log?.[state.log.length-1]?.text || "";
    const summary = ui.notice || ui.aiPreview?.text || (list.closest(".dispatch").dataset.size === "small" ? latest : "");
    if (status.textContent !== summary) status.textContent = summary;
    status.title = summary;
    const seat = document.getElementById("chat-seat");
    const field = document.getElementById("table-message");
    if (seat.dataset.turn !== state.activeCountryId && !field.value && document.activeElement !== seat && document.activeElement !== field) {
      if (state.countries[state.activeCountryId]?.control === "human") seat.value = state.activeCountryId;
      seat.dataset.turn = state.activeCountryId;
    }
  }

  function submitChat(event) {
    if (event.target.id !== "table-compose") return;
    event.preventDefault();
    const field = document.getElementById("table-message");
    const speaker = document.getElementById("chat-seat").value;
    sendLine(speaker,field.value,"",true);
  }

  function sendLine(speaker,raw,where,typed) {
    if (!state || state.awaitingSeat) return;
    const field=document.getElementById("table-message");
    const text = raw.trim().slice(0,240);
    const seat = renderApi.chatSeats(state).find(function (s) { return s.id === speaker; });
    if (!text || !seat) return;
    state.tableChat = (state.tableChat || []).slice(-79);
    const pin=where && Object.hasOwn(state.territories,where) ? {where} : {};
    state.tableChat.push({ name: seat.name, text, round:state.round, ...pin });
    const history = document.getElementById("chat-history");
    history.innerHTML = renderApi.chatEntries(state);
    history.scrollTop = 0;
    if (typed) {
      field.value = "";
      delete ui.drafts[speaker];
      if (!ui.display.touch) field.focus({ preventScroll: true });
    }
    autosave();
    refreshFeed();
  }

  function autosave() {
    if (!state || state.practice || state.battleDay) return;
    const result = rules.storage.save(state);
    if (!result.ok) ui.notice = result.reason;
    else {
      ui.resumeOk = true;
      ui.resumeError = "";
    }
  }

  function clockLabel(seconds) {
    const s = Math.max(0, seconds | 0);
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (days > 0) return days + "d " + hours + "h " + minutes + "m";
    if (hours > 0) return hours + ":" + String(minutes).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
    return minutes + ":" + String(secs).padStart(2, "0");
  }

  function adopt(next) {
    halt();
    state = next;
    lastThrow=null;
    ui.seenActive=null;
    ui.drafts={};
    ui.touchTarget="";
    ui.pick={};
    ui.destId="";
    ui.inspectOpen=false;
    ui.screen = "game";
    const phone = window.matchMedia?.("(max-width: 700px), (max-height: 510px) and (max-width: 960px)")?.matches;
    ui.tablePanel = phone ? "map" : null;
    ui.openBattle = null;
    ui.openedManual = false;
    ui.battleResult = null;
    ui.lastBattleSeq = state.combat?.seq;
    ui.mapMenu = false;
    ui.modal = null;
    ui.notice = "";
    ui.hideSeq = 0;
    const player = state.countries[state.activeCountryId] || state.countries[state.seats.playerCountryId];
    ui.selectedId = player ? player.capital : state.countries[state.order[0]].capital;
    ui.commandId = state.seats.playerCountryId||null;
    ui.amount = 1;
    ui.cameraHeld = false;
    ui.map = { x: 0, y: 0, k: 1 };
    ui.aiPreview = null;
    ui.frameOnDraw = state.board && state.board.frame && state.board.frame.length ? state.board.frame.slice() : phone ? null : ui.selectedId;
    const actor = renderApi.actingId(state, ui);
    if (actor) {
      ui.diploFaction = state.countries[actor].factionId;
    }
    draw();
    pumpAi();
  }

  function buildSetup() {
    const setup = ui.setup;
    return {
      capitalGuard:setup.capitalGuard!==false,
      passTable:setup.passTable && Object.keys(setup.countryControl).some(id=>id!==setup.playerCountryId && setup.countryControl[id]==="human"),
      tableNames:setup.tableNames,
      randomStart:setup.randomStart!==false,
      eraId: setup.eraId,
      mode: eras.ERAS[setup.eraId].battleDays?"turn":setup.mode,
      role: setup.role,
      playerCountryId: setup.playerCountryId,
      strategistCountryId: setup.strategistCountryId,
      strategistProfile: setup.strategistProfile,
      presentation: setup.presentation,
      aiEnabled: setup.aiEnabled,
      risk: Number(setup.risk),
      clockEnabled: setup.mode === "turn" && !!setup.clockEnabled,
      clockSeconds: Number(setup.clockSeconds),
      clockRule: setup.clockRule,
      startYear: setup.startYear,
      startSeason: setup.startSeason,
      allowSpectators: setup.allowSpectators,
      allowStrategists: setup.allowStrategists,
      countryControl: Object.assign({}, setup.countryControl),
      doctrines: Object.assign({ [setup.playerCountryId]: "defensive" }, setup.doctrines || {})
    };
  }

  function orderAmount(kind, actor, territory) {
    let amount = ui.amount | 0;
    if (amount < 1) amount = 1;
    if (kind === "reinforce") {
      const cap = Math.floor(actor.industry / 2);
      return Math.max(1, Math.min(amount, cap || 1));
    }
    return Math.max(1, Math.min(amount, territory && territory.forces ? territory.forces : 1));
  }

  function issue(action, opts) {
    opts = opts || {};
    const battle = action.type === "casualties" || action.type === "continueBattle" || action.type === "rollBattle" || action.type === "retreat" || action.type === "autoResolve";
    let followed = null;
    let result;
    if (opts.stage && state.mode === "turn" && !battle) {
      result = rules.stageAction(state, action);
      if (result.ok && action.selection) ui.pick={};
      ui.notice = result.ok ? "Staged. It is not resolved until you resolve the queue or advance the phase." : result.reason;
    } else {
      result = rules.applyAction(state, action, rng);
      ui.notice = result.ok ? "" : result.reason;
      if (result.ok) {
        ui.hideSeq = 0;
        followed = action;

      }
    }
    autosave();
    draw();
    if (followed) followOrder(followed);
    if (!state.engagement && !ui.battleResult && state.countries[state.activeCountryId]?.control === "ai") pumpAi();
    return result;
  }

  function stepCount(current, max, dir) {
    const cap = Math.max(0, max | 0);
    let n = current | 0;
    if (cap < 1) return 0;
    if (n < 0) n = 0;
    if (n > cap) n = cap;
    if (dir === "up") return n >= cap ? 0 : n + 1;
    return n <= 0 ? cap : n - 1;
  }

  function openInspect(id) {
    const picked = state.territories[id];
    if (!picked) return;
    ui.inspectOpen = true;
    ui.inspectSiteId = "";
    ui.inspectTheatreId = id;
    ui.inspectId = picked.ownerId;
    const actorId = renderApi.actingId(state, ui);
    if (actorId && picked.ownerId === actorId && ui.selectedId !== id) {
      ui.selectedId = id;
      ui.destId = "";
      ui.pick = {};
      ui.frameOnDraw = id;
    } else if (actorId && picked.ownerId === actorId) {
      ui.selectedId = id;
      ui.frameOnDraw = id;
    } else if (actorId && ui.selectedId && state.territories[ui.selectedId] && state.territories[ui.selectedId].ownerId === actorId) {
      ui.destId = id;
      ui.frameOnDraw = id;
    } else ui.frameOnDraw=id;
    ui.notice = "";
  }

  function syncJourneys() {
    const trips = rules.recentJourneys(state).filter(t => t.seq > ui.lastJourney);
    if (!trips.length) return;
    ui.lastJourney = trips.at(-1).seq;
    if (!mapSvgEl() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    ui.flights = ui.flights.filter(f=>f.end > start);
    trips.filter(t=>!ui.routesFor || t.countryId===ui.routesFor).slice(-12).forEach((t,i) => {
      const points = renderApi.routePoints(t.steps,state);
      if (points.length<2) return;
      const begin = start + i*110;
      ui.flights.push({...t,points,begin,end:begin+1050});
    });
    const token = session;
    if (ui.animating === token || !mapSvgEl()) return;
    ui.animating = token;
    function tick(now) {
      if (token !== session || !state) return;
      ui.flights = ui.flights.filter(f=>f.end > now);
      const svg = mapSvgEl();
      if (svg?.dataset.layer === "political") window.FLPieces?.sync(svg,state,ui,!!ui.flights.length);
      if (ui.flights.length) requestAnimationFrame(tick);
      else ui.animating = null;
    }
    requestAnimationFrame(tick);
  }

  function stopAuto(message) {
    ui.fullAuto = null;
    ui.aiPreview = null;
    ui.notice = message;
    clearTimeout(aiHandle);
    pumping = false;
  }

  function pumpAi() {
    if (!state || ui.replay || state.awaitingSeat || state.engagement || state.mode !== "turn" || ui.screen !== "game" || pumping) return;
    if (state.winner && !state.winner.continued) return;
    const current = state.countries[state.activeCountryId];
    const auto = ui.fullAuto;
    if (!current || (auto ? auto.id !== current.id || current.control !== "human" : current.control !== "ai")) return;
    if (!Object.values(state.countries).some(c=>c.control==="human" && !c.eliminated)) return;
    const token = session;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    pumping = true;
    aiHandle = setTimeout(function step(){
      if (token !== session || !state || auto !== ui.fullAuto) return;
      if(ui.cameraFlying && !reduced){aiHandle=setTimeout(step,120);return;}
      pumping = false;
      if (state.activeCountryId !== current.id || state.engagement || (state.winner && !state.winner.continued)) return;
      const id = current.id;
      const queued = auto && state.orderQueue?.length;
      const original = queued ? state.orderQueue.shift() : null;
      let action = original;
      if (!action && !auto) {
        const offer = rules.eventOffers(state)[0];
        if (offer?.actor === id) {
          const choice = rules.chooseEventChoice(state,id,offer);
          if (choice) action={type:"eventChoice",countryId:id,eventId:offer.id,choiceId:choice.id};
        }
      }
      if (!action) {
        action = ai.chooseAction(state,id,auto ? current.doctrine || "defensive" : ai.consult(state,id,rng));
        // A delegated turn never initiates a new war or changes allegiance on its own.
        if (auto && ["openHostilities","allegiance"].includes(action?.type))
          action = ai.proposals(state,id,current.doctrine).find(p=>!["openHostilities","allegiance"].includes(p.action.type))?.action;
      }
      if (!action || action.type === "endTurn") action={type:"advancePhase",countryId:id};
      if (action.type === "attack") action={...action,autoResolve:true};
      const opts={fromAi:true,interactive:true};
      let result=observeAi(()=>rules.applyAction(state,action,rng,opts));
      if (!result.ok) {
        if (auto) {
          if (queued) state.orderQueue.unshift(original);
          stopAuto("Full Auto paused. " + result.reason);
          autosave(); draw(); return;
        }
        rules.pushLog(state,{kind:"ai",text:current.name+" stands down. "+result.reason});
        result=rules.applyAction(state,{type:"advancePhase",countryId:id},rng,opts);
        if (!result.ok) {ui.notice=result.reason;draw();return;}
      }
      const handoff = state.activeCountryId !== id || action.type === "advancePhase" && state.phase === "purchase";
      if (auto && (handoff || state.engagement || state.winner && !state.winner.continued)) {
        const message = current.name + (state.engagement ? " · Full Auto paused for the defending player." : " · Full Auto complete.");
        stopAuto(message);
        rules.pushLog(state,{kind:"system",text:message,countryId:id});
      }
      ui.hideSeq=0;
      const moved = ["move","attack"].includes(action.type);
      if (moved && !ui.replay && !ui.cameraHeld && !state.engagement) ui.frameOnDraw=[action.fromId,action.toId];
      const phaseStep = action.type==="advancePhase" && !handoff && !state.winner && !state.engagement;
      autosave();draw();
      if (ui.replay || state.engagement || state.winner && !state.winner.continued) return;
      pumping = true;
      aiHandle=setTimeout(()=>{
        if (token!==session) return;
        pumping=false;
        pumpAi();
      },handoff ? 2800 : moved ? 2100 : phaseStep ? 780 : 1100);
    },auto && !auto.started ? 850 : 220);
    if (auto) auto.started=true;
  }

  function tickClock() {
    if (!state || ui.replay || state.awaitingSeat || state.engagement || state.mode !== "turn" || !state.settings.clockEnabled) return;
    const active = state.countries[state.activeCountryId];
    if (!active || active.control !== "human" || active.inactive) return;
    if (state.clock && state.clock.deadline) {
      state.clock.remaining = Math.max(0, Math.ceil((state.clock.deadline - Date.now()) / 1000));
    } else if (state.clock) {
      state.clock.remaining -= 1;
    }
    const warnAt = state.clock && state.clock.warnAt || 10;
    if (state.clock && !state.clock.warned && state.clock.remaining <= warnAt && state.clock.remaining > 0) {
      state.clock.warned = true;
      rules.pushLog(state, { kind: "system", text: clockLabel(state.clock.remaining) + " remain on the play clock." });
      autosave();
      draw();
      return;
    }
    if (state.clock && state.clock.remaining <= 0) {
      if (["skip","concede"].includes(ui.modal)) ui.modal=null;
      if (ui.fullAuto) stopAuto("Clock expired.");
      rules.applyClockExpiry(state, rng, function (current, id) {
        const doctrine = (current.countries[id] && current.countries[id].doctrine) || "defensive";
        return ai.chooseAction(current, id, doctrine);
      });
      autosave();
      draw();
      pumpAi();
      return;
    }
    if (state.clock) {
      const label = clockLabel(state.clock.remaining);
      const warn = state.clock.remaining <= warnAt;
      const urgent = state.clock.remaining <= (rules.CLOCK_URGENT || 30);
      document.querySelectorAll("[data-clock-time]").forEach(function (node) {
        node.textContent = label;
        if (node.parentElement) node.parentElement.classList.toggle("warn", warn);
      });
      const panel = document.getElementById("clock-panel");
      if (panel) {
        panel.classList.toggle("urgent", urgent);
        panel.setAttribute("aria-label", panel.title + " · " + label);
      }
      const turnClock = document.querySelector(".turn-clock");
      if (turnClock) turnClock.classList.toggle("urgent", urgent);

    }
  }

  function tickTimeline() {
    if (!state || ui.replay || state.engagement || !state.timeline.playing) return;
    observeAi(()=>rules.advanceTimeline(state, rng, function (current, id) {
      return ai.chooseAction(current, id, ai.consult(current, id, rng));
    }, true));
    ui.hideSeq = 0;
    autosave();
    draw();
  }

  function download(campaign) {
    const blob = new Blob([rules.serialize(campaign)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "faultlines-" + campaign.eraId + "-" + campaign.year + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  }

  function setEra(id) {
    if (!eras.ERAS[id]) return;
    if(eras.ERAS[ui.setup.eraId].battleDays) ui.setup.lastBattle=ui.setup.eraId;
    else ui.setup.lastCampaign=ui.setup.eraId;
    ui.setup.eraId = id;
    ui.setup.tab=eras.ERAS[id].battleDays?"battles":"campaigns";
    const era = eras.ERAS[id];
    const playable = era.countries.filter(function (country) { return country.seat !== false; });
    if (!playable.some(function (country) { return country.id === ui.setup.playerCountryId; })) {
      ui.setup.playerCountryId = playable[0].id;
    }
    if (!playable.some(function (country) { return country.id === ui.setup.strategistCountryId; })) {
      ui.setup.strategistCountryId = playable[0].id;
    }
    ui.setup.countryControl = {};
    ui.setup.tableNames={};
    ui.setup.startYear = era.startYear;
    ui.setup.startSeason = era.fixedSeason != null ? era.fixedSeason : 0;
    ui.diploFaction = era.countries[0].factionId;
  }

  function onClick(event) {
    if(ui.screen==="conquer")return;
    if(ui.screen==="setup"&&event.target.closest("[data-act]")?.dataset.act==="conquer"){
      halt();
      ui.screen="conquer";
      window.FLConquer.mount(document.getElementById("app"),casting,()=>{
        ui.screen="setup";draw();
      },!!ui.display.hd);
      return;
    }
    const piece=event.target.closest?.(".piece-handle");
    if (piece && !event.detail && !piece.dataset.place && !ui.fullAuto) {
      ui.suppressMapClick=false;
      pickPiece(piece.dataset.from,piece.dataset.unit);
      document.querySelectorAll(".piece-handle").forEach(button=>{
        if (button.dataset.from===piece.dataset.from && button.dataset.unit===piece.dataset.unit) button.focus();
      });
      return;
    }
    if (ui.suppressMapClick) {
      ui.suppressMapClick = false;
      if (event.target.closest?.(".map-frame") && !event.target.closest?.("[data-act]")) return;
    }
    if (event.target.classList && event.target.classList.contains("modal-back")) {
      ui.modal = null;
      draw();
      return;
    }
    const chatAction=event.target.closest("[data-act]");
    const social=chatAction?.dataset.act;
    const menu=document.getElementById("game-menu-toggle");
    if (menu && social==="game-menu") {
      menu.setAttribute("aria-expanded",String(menu.getAttribute("aria-expanded")!=="true"));
      return;
    }
    if (menu && !event.target.closest(".top-actions.utility")) menu.setAttribute("aria-expanded","false");
    const list=document.getElementById("banter-list");
    if (list && social==="banter") {
      list.hidden=!list.hidden;
      document.querySelector(".banter-open").setAttribute("aria-expanded",String(!list.hidden));
      if (!list.hidden) list.querySelector(".banter-lines").innerHTML=renderApi.banter(state,ui);
      return;
    }
    if (list && !list.hidden) {
      list.hidden=true;
      document.querySelector(".banter-open").setAttribute("aria-expanded","false");
      if (social==="say") {
        sendLine(document.getElementById("chat-seat").value,chatAction.dataset.line,chatAction.dataset.where,false);
        return;
      }
    }
    if (social==="chat-pin" && state?.territories[chatAction.dataset.id]) {
      const id=chatAction.dataset.id;
      frameIds([id]);
      const region=document.querySelector('.territory[data-id="'+id+'"]');
      if (region) {
        region.classList.add("chat-focus");
        setTimeout(()=>region.classList.remove("chat-focus"),3200);
      }
      return;
    }
    if (event.target.closest("#table-compose, .dispatch-log")) return;
    const node = event.target.closest("[data-act]");
    if (!node) {
      if (event.target.closest(".dispatch, .map-menu, .inspect-hud, .battle-overlay, .zoom-bar, .touch-order")) return;
      const territoryId = territoryIdAt(event.clientX, event.clientY);
      if (territoryId && ui.touchOrders?.[territoryId]) {
        ui.touchTarget=territoryId;draw();return;
      }
      if (territoryId && state && ui.screen === "game") {
        openInspect(territoryId);
        ui.frameOnDraw=territoryId;
        draw();
        return;
      }
      if (state && ui.inspectOpen && event.target.closest(".map-frame") && !event.target.closest(".inspect-hud")) {
        ui.inspectOpen = false;
        draw();
      }
      return;
    }
    const act = node.dataset.act;
    if (act==="pause-replay" && ui.replay) {
      ui.replayPaused=!ui.replayPaused;draw();scheduleReplay();return;
    }
    if (act==="toggle-hd") {
      ui.display.hd=!ui.display.hd;
      saveDisplay();draw();
      document.querySelector("[data-act=toggle-hd]")?.focus({preventScroll:true});
      return;
    }
    if (act==="holdings" && state) {
      ui.modal="holdings";draw();
      document.querySelector(".territory-sheet [data-act=close-modal]")?.focus();
      return;
    }
    if (act==="locate-holding" && state) {
      const t=state.territories[node.dataset.id];
      if(!t || t.ownerId!==state.activeCountryId) return;
      ui.modal=null;ui.mapMenu=false;ui.inspectOpen=false;
      ui.selectedId=t.id;ui.destId="";ui.pick={};ui.highlightType="";
      ui.frameOnDraw=t.id;
      if(renderApi.commandReport(state,ui).own) ui.tablePanel="board";
      draw();
      const panel=document.querySelector(".board-scroll");
      const place=panel?.querySelector(".selected-place");
      if(place) panel.scrollTop+=place.getBoundingClientRect().top-panel.getBoundingClientRect().top-10;
      return;
    }
    if (act==="skip-replay" && ui.replay) { endReplay();return; }
    if(act==="angle"){ui.highAngle=!ui.highAngle;draw();return;}
    if (act==="landscape") {ui.hideTerrain=!ui.hideTerrain;draw();return;}
    if (act==="fold-battle") { ui.battleMini=!ui.battleMini;draw();return; }
    if (act==="size-battle") { ui.compactBattle=!ui.compactBattle;ui.boardBox=null;draw();return; }
    if (act==="concede" && state && !ui.fullAuto && rules.turnControl(state).ok) {
      ui.modal="concede";draw();document.querySelector(".skip-sheet [data-act=close-modal]")?.focus();return;
    }
    if (act==="confirm-concede" && state && ui.modal==="concede" && !ui.fullAuto) {
      ui.modal=null;
      const result=rules.concede(state,node.dataset.country);
      if (result.ok) {autosave();adopt(state);}
      else {ui.notice=result.reason;draw();}
      return;
    }
    if (act==="pact" && state && !ui.fullAuto) {
      const result=rules.pactAction(state,state.activeCountryId,node.dataset.verb,
        document.querySelector('[data-field="partner"]')?.value,document.getElementById("pact-rival")?.value);
      ui.notice=result.ok ? state.log.at(-1).text : result.reason;
      if (result.ok) autosave();
      draw();return;
    }
    if (act==="take-seat" && state && rules.acceptSeat(state,node.dataset.country)) {
      ui.privacyAck=state.activeCountryId;
      ui.selectedId=state.countries[state.activeCountryId].capital;
      ui.cameraHeld=false;
      ui.tablePanel="board";
      ui.pick={};
      ui.destId="";
      ui.notice="";
      ui.frameOnDraw="turn";
      autosave();draw();return;
    }
    if (act==="drop-seat") {
      delete ui.setup.countryControl[node.dataset.country];
      delete ui.setup.tableNames[node.dataset.country];
      draw();return;
    }
    if (act==="touch-mode") {
      ui.display.touch=!ui.display.touch;
      saveDisplay();draw();return;
    }
    if (act==="touch-clear") {
      ui.pick={};ui.touchTarget="";ui.notice="Selection cleared.";draw();return;
    }
    if (act==="touch-stage" && state && !ui.fullAuto) {
      const order=rules.fieldOrders(state,ui.selectedId,ui.pick)[ui.touchTarget];
      if (order) issue({countryId:state.activeCountryId,type:order.kind,fromId:ui.selectedId,
        toId:order.toId,selection:order.selection},{stage:true});
      else {ui.notice="That order is no longer available.";draw();}
      return;
    }
    if (act === "close-modal" && ui.modal==="colours") {
      ui.modal=null;draw();document.querySelector(".colour-open")?.focus();return;
    }
    if (act === "colours") {
      ui.modal="colours"; draw();
      document.querySelector(".palette-choice[aria-pressed=true]")?.focus();
      return;
    }
    if (act === "palette" || act === "reset-ink") {
      ui.display.palette=act==="reset-ink"?"rustic":renderApi.paletteId({palette:node.dataset.value});
      if (act==="reset-ink" && state) {
        for (const key of Object.keys(ui.display.colours || {}))
          if (key.startsWith(state.eraId+"/")) delete ui.display.colours[key];
      }
      saveDisplay();draw();
      document.querySelector(".palette-choice[aria-pressed=true]")?.focus();
      return;
    }
    if (act === "stop-auto" && ui.fullAuto) {
      stopAuto("Full Auto stopped. Completed orders stand.");
      autosave(); draw(); return;
    }
    if (ui.fullAuto && !["feed-page","feed-size","zoom","atlas","focus-battle","close-battle","close-modal"].includes(act)) return;
    if (act==="hold-front" && state && rules.holdFront(state)) {
      autosave();returnFromBattle();return;
    }
    if (act==="locate-front" && state?.front) {frameIds([state.front.toId]);return;}
    if (act==="aid-front" && state && rules.aidFront(state)) {autosave();draw();return;}
    if (act==="reset-time" && state) {
      const result=rules.restartClock(state,state.settings.clockSeconds);
      ui.notice=result.ok ? "Clock reset to "+clockLabel(state.clock.remaining)+". Next reset available on your next turn." : result.reason;
      if (result.ok) autosave();
      draw();return;
    }
    if (act==="skip-turn" && state && rules.turnControl(state).ok) {
      ui.modal="skip";
      ui.skipClock=state.clock;
      draw();
      document.querySelector(".skip-sheet [data-act=close-modal]")?.focus();
      return;
    }
    if (act==="confirm-skip" && state && ui.modal==="skip") {
      ui.modal=null;
      if (ui.skipClock!==state.clock) {draw();return;}
      const result=rules.skipTurn(state,node.dataset.country);
      ui.notice=result.ok ? "" : result.reason;
      if (result.ok) {
        ui.pick={};ui.placeDraft=null;ui.destId="";ui.clockChoice=0;ui.battleResult=null;
        autosave();
      }
      draw();pumpAi();return;
    }
    if (act === "full-auto" && state?.mode === "turn" && rules.canActAs(state,state.activeCountryId).ok) {
      if (state.engagement && (state.engagement.countryId !== state.activeCountryId ||
          state.countries[state.engagement.defenderId].control === "human")) return;
      const id=state.activeCountryId;
      clearTimeout(aiHandle); pumping=false;
      ui.fullAuto={id};
      ui.notice="Full Auto · "+state.countries[id].name+" · "+rules.doctrineName(state.countries[id].doctrine || "defensive");
      if (state.engagement) {
        const result=rules.applyAction(state,{type:"autoResolve",countryId:id},rng);
        if (!result.ok || state.engagement || state.winner && !state.winner.continued)
          stopAuto(result.reason || "Full Auto finished at the battle.");
        autosave();
      }
      draw();pumpAi();return;
    }
    if (act === "feed-page" || act === "feed-size") {
      const bar = node.closest(".dispatch");
      let size = bar.dataset.size;
      if (act === "feed-page") {
        bar.dataset.page = node.dataset.page;
        if (size === "small") size = "compact";
        bar.querySelectorAll('[data-act="feed-page"]').forEach(function (button) {
          button.setAttribute("aria-pressed", String(button === node));
        });
      } else size = size === node.dataset.size ? "compact" : node.dataset.size;
      bar.dataset.size = size;
      refreshFeed();
      bar.querySelector('button[data-size="large"]').textContent = size === "large" ? "Compact" : "Expand";
      const small = bar.querySelector('button[data-size="small"]');
      small.textContent = size === "small" ? "+" : "−";
      small.setAttribute("aria-label", size === "small" ? "Restore activity" : "Minimise activity");
      applyMapView();
      if (node.dataset.page === "chat") document.getElementById("table-message").focus({ preventScroll: true });
      if (node.dataset.page === "moves") {
        const moves = document.getElementById("move-history");
        moves.scrollTop = 0;
        moves.focus({ preventScroll: true });
      }
      return;
    }
    if (act === "focus-battle") { frameBattle(); return; }
    if (act === "close-battle") { returnFromBattle(); return; }
    if (act === "auto-stage" && state) {
      const suggestion = ai.stageSuggested(state);
      ui.notice = suggestion.ok ? "Auto staged · " + renderApi.orderLabel(state,suggestion.action) : suggestion.reason;
      if (suggestion.ok) {
        const a = suggestion.action;
        if (a.fromId) ui.frameOnDraw = [a.fromId,a.toId];
        autosave();
      }
      draw();
      const panel = document.querySelector(".board-scroll");
      if (panel) panel.scrollTop = 0;
      return;
    }
    if (act === "auto-round" && state?.engagement) {
      const e = state.engagement;
      const id = state.countries[e.countryId].control === "human" ? e.countryId : e.defenderId;
      ui.battlePlans = {};
      issue({type:"autoRound",countryId:id});
      return;
    }
    if (act === "atlas" && state) {
      ui.display.layer = node.dataset.layer;
      ui.mapMenu = false;
      saveDisplay();
      draw();
      const tab = document.querySelector('.atlas-tools [aria-pressed="true"]');
      if (tab) tab.focus({ preventScroll: true });
      return;
    }
    if (act === "table-panel") {
      ui.tablePanel = node.dataset.panel;
      document.querySelector(".stage").dataset.view = ui.tablePanel;
      document.querySelectorAll(".table-tabs [data-panel]").forEach(function (button) {
        button.setAttribute("aria-pressed", String(button === node));
      });
      applyMapView();
      return;
    }
    if(act==="setup-tab"){
      const tab=node.dataset.value;
      if(tab==="battles"&&!eras.ERAS[ui.setup.eraId].battleDays) setEra(ui.setup.lastBattle||"coral");
      if(tab==="campaigns"&&eras.ERAS[ui.setup.eraId].battleDays) setEra(ui.setup.lastCampaign||"1914");
      ui.setup.tab=tab;
    } else if (act === "era") setEra(node.dataset.era);
    else if (act === "library") {
      setEra(node.dataset.era);
      if (node.dataset.year) ui.setup.startYear = Number(node.dataset.year);
      if (node.dataset.season != null && node.dataset.season !== "") ui.setup.startSeason = Number(node.dataset.season);
    } else if (act === "event-choice" && state) {
      const result = rules.applyAction(state, {
        type: "eventChoice",
        countryId: state.activeCountryId,
        eventId: node.dataset.event,
        choiceId: node.dataset.choice
      });
      ui.notice = result.ok ? "The decision is recorded. No unit moved and no die was rolled." : result.reason;
      if (result.ok) autosave();
    }
    else if (act === "mode") ui.setup.mode = node.dataset.value === "timeline" ? "timeline" : "turn";
    else if (act === "role") {
      const role = node.dataset.value;
      if (role === "spectator" && !ui.setup.allowSpectators) return;
      if (role === "strategist" && !ui.setup.allowStrategists) return;
      ui.setup.role = role;
    } else if (act === "presentation") {
      if (node.dataset.value) ui.setup.presentation = node.dataset.value;
      else if (state) {
        state.presentation = state.presentation === "anime" ? "board" : "anime";
        autosave();
      }
    } else if (act === "channel-practice") {
      adopt(rules.channelPractice());
    } else if (act === "practice") {
      adopt(rules.practiceBattle());
      return;
    } else if (act === "start") {
      try {
        adopt(rules.startCampaign(buildSetup()));
        autosave();
      } catch (error) {
        ui.notice = error.message || "The campaign could not start.";
      }
      draw();
      return;
    } else if (act === "resume") {
      const loaded = rules.storage.load();
      if (!loaded.ok) {
        ui.resumeOk = false;
        ui.resumeError = loaded.reason;
        ui.notice = loaded.reason;
      } else adopt(loaded.state);
      draw();
      return;
    } else if (act === "rules") ui.modal = "rules";
    else if (act === "online") ui.modal = "online";
    else if (act === "close-modal") ui.modal = null;
    else if (act === "load-open") ui.modal = "load";
    else if (act === "new-game") ui.modal = state ? "abandon" : null;
    else if (act === "confirm-new") {
      halt();
      state = null;
      ui.screen = "setup";
      ui.modal = null;
      ui.notice = "";
    } else if (act === "save" && state) {
      const stored = state.practice || state.battleDay ? {ok:false,reason:"Battle copy downloaded. Your browser save is unchanged."} : rules.storage.save(state);
      download(state);
      ui.notice = stored.ok ? "Saved in this browser, and a JSON copy was downloaded." : stored.reason;
    } else if (act === "select" && state) {
      ui.selectedId = node.dataset.id;
      ui.highlightType = node.dataset.type || "";
      if (state.territories[ui.selectedId]) ui.frameOnDraw = ui.selectedId;
      const picked = state.territories[ui.selectedId];
      if (picked && rules.viewerFor) {
        const owner = state.countries[picked.ownerId];
        const report = owner ? rules.assessVisibility(state, rules.viewerFor(state, ui), owner.id) : null;
        const known = report && report.territories.filter(function (item) { return item.territoryId === picked.id; })[0];
        if (known && known.status !== "unknown" && known.forces != null) ui.amount = Math.max(1, known.forces);
      }
    } else if (act === "inspect" && state) {
      ui.inspectId = node.dataset.country || "";
      const country = state.countries[ui.inspectId];
      ui.inspectOpen = true;
      ui.inspectSiteId = "";
      ui.inspectTheatreId = country ? country.capital : "";
    } else if (act === "inspect-site" && state) {
      ui.inspectOpen = true;
      ui.inspectSiteId = node.dataset.site || "";
      ui.inspectTheatreId = "";
    } else if (act === "close-inspect") {
      ui.inspectOpen = false;
      ui.inspectSiteId = "";
    } else if (act === "locate" && state) {
      openInspect(node.dataset.id);
      ui.highlightType = node.dataset.type || "";
    } else if (act === "buy-qty" || act === "move-qty") {
      const bag = act === "buy-qty" ? (ui.buyQty = ui.buyQty || {}) : (ui.pick = ui.pick || {});
      bag[node.dataset.unit] = stepCount(bag[node.dataset.unit], Number(node.dataset.max) || 0, node.dataset.dir);
    } else if (act === "highlight-type") {
      ui.highlightType = node.dataset.type || "";
    } else if (act === "reveal-turn" && state) {
      ui.privacyAck = state.activeCountryId;
    } else if (act === "tilt") {
      ui.display.tilt = node.dataset.tilt === "top" ? 1.38 : 0.22;
      saveDisplay();
    } else if (act === "dismiss" && state) {
      ui.hideSeq = Math.max(state.combat && state.combat.seq || 0, state.diplomacy && state.diplomacy.seq || 0);
    } else if (act === "pause" && state) state.timeline.playing = false;
    else if (act === "play" && state) {
      if (state.engagement) return;
      if (state.winner && !state.winner.continued) ui.notice = "Continue this era, or start the next one, before the timeline runs.";
      else state.timeline.playing = true;
    } else if (act === "speed" && state) {
      const speed = Number(node.dataset.speed);
      if ([1, 2, 4, 8].indexOf(speed) !== -1) state.timeline.speed = speed;
    } else if (act === "continue" && state && state.winner) state.winner.continued = true;
    else if (act === "ask-next") ui.modal = "next";
    else if (act === "confirm-next" && state) {
      const shifted = rules.startNextEra(state);
      if (!shifted.ok) ui.notice = shifted.reason;
      else {
        adopt(shifted.state);
        autosave();
      }
      draw();
      return;
    } else if (act === "veto" && state) {
      const veto = rules.castVeto(state, node.dataset.country);
      ui.notice = veto.ok ? "" : veto.reason;
      if (veto.ok) autosave();
    } else if (act === "restore" && state) {
      const restored = rules.restoreCountry(state, node.dataset.country);
      ui.notice = restored.ok ? "" : restored.reason;
      if (restored.ok) autosave();
    } else if (act === "leave" && state) {
      const left = rules.leaveSeat(state);
      ui.notice = left.ok ? "" : left.reason;
      if (left.ok) {
        autosave();
        draw();
        pumpAi();
        return;
      }
    } else if (act === "rejoin" && state) {
      const back = rules.rejoinSeat(state);
      ui.notice = back.ok ? "" : back.reason;
      if (back.ok) autosave();
    } else if (act === "recommend" && state) {
      const filed = rules.setRecommendation(state, node.dataset.profile);
      ui.notice = filed.ok ? "" : filed.reason;
      if (filed.ok) autosave();
    } else if (act === "advance-ai" && state) {
      const active = state.countries[state.activeCountryId];
      if (active && active.control === "human") ui.notice = "It is still a human turn.";
      else {
        if (ui.replay) return;
        observeAi(()=>ai.runAiTurn(state, rng));
        ui.hideSeq = 0;
        autosave();
      }
    } else if (act === "restart-clock" && state) {
      const allowance = state.settings.clockSeconds || 120;
      const chosen = ui.clockChoice && ui.clockChoice <= allowance ? ui.clockChoice : allowance;
      const restarted = rules.restartClock(state, chosen);
      ui.notice = restarted.ok ? "" : restarted.reason;
      if (restarted.ok) autosave();
      draw();
    } else if (act === "advance-phase" && state) {
      const stepped = rules.applyAction(state, { type: "advancePhase", countryId: state.activeCountryId }, rng);
      ui.notice = stepped.ok ? "" : stepped.reason;
      if (stepped.ok) {
        ui.hideSeq = 0;
        autosave();
        draw();
        pumpAi();
      }
    } else if (act === "place" && state) {
      const actorId = renderApi.actingId(state, ui);
      ui.placeDraft = null;
      issue({
        type: "place",
        countryId: actorId,
        territoryId: ui.selectedId,
        unitId: node.dataset.unit || "infantry",
        amount: Number(node.dataset.count) || 1
      });
    } else if (act === "end-turn" && state) {
      const ended = rules.endHumanTurn(state, rng);
      ui.notice = ended.ok ? ((ended.notes && ended.notes[0]) || "") : ended.reason;
      if (ended.ok) {
        autosave();
        draw();
        pumpAi();
        return;
      }
    } else if (act === "toggle-losses") {
      ui.manualLosses = !ui.manualLosses;
    } else if (act === "casualty-add" && state && state.engagement && state.engagement.pending) {
      const bag = state.engagement.pending.side === "defender" ? state.engagement.defenders : state.engagement.attackers;
      const id = node.dataset.unit;
      ui.casualtyPick = ui.casualtyPick || {};
      if ((ui.casualtyPick[id] | 0) < (bag[id] | 0)) ui.casualtyPick[id] = (ui.casualtyPick[id] | 0) + 1;
    } else if (act === "casualty-clear") ui.casualtyPick = {};
    else if (act === "casualties" && state && state.engagement) {
      const selection = {};
      Object.keys(ui.casualtyPick || {}).forEach(function (id) {
        if (ui.casualtyPick[id] > 0) selection[id] = ui.casualtyPick[id];
      });
      issue({ type: "casualties", countryId: node.dataset.country, selection: selection });
      return;
    } else if ((act === "roll-battle" || act === "continue-battle") && state && state.engagement) {
      const engagement = state.engagement;
      const key = engagement.fromId + ":" + engagement.toId + ":" + engagement.round + ":" + engagement.status;
      if (ui.rollGuard === key || engagement.rolling) return;
      ui.rollGuard = key;
      if (node && node.disabled !== undefined) node.disabled = true;
      const plans = ui.battlePlans || {};
      ui.battlePlans = {};
      issue({ type: "rollBattle", countryId: engagement.countryId, plans:plans, autoCasualties: !ui.manualLosses });
      const after = state.engagement;
      ui.rollGuard = after ? after.fromId + ":" + after.toId + ":" + after.round + ":" + after.status : key;
      window.setTimeout(function () {
        const current = state && state.engagement;
        const now = current ? current.fromId + ":" + current.toId + ":" + current.round + ":" + current.status : "";
        if (ui.rollGuard === now || ui.rollGuard === key) ui.rollGuard = "";
      }, 350);
      return;
    } else if (act === "retreat" && state && state.engagement) {
      issue({ type: "retreat", countryId: node.dataset.country || state.engagement.countryId, toId: node.dataset.to });
      return;
    } else if (act === "auto-resolve" && state && state.engagement) {
      issue({ type: "autoResolve", countryId: state.engagement.countryId });
      return;
    } else if (act === "commit" && state) {

      const committed = rules.commitQueue(state, rng);
      ui.notice = committed.notes && committed.notes[0] ? committed.notes[0] : "";
      ui.hideSeq = 0;
      autosave();
    } else if (act === "pieces") {
      ui.display.pieces = node.dataset.value === "many" ? "many" : "single";
      saveDisplay();
    } else if (act === "roster") {
      ui.highlightType = node.dataset.unit || "";
    } else if (act === "force-focus" && state) {
      openInspect(node.dataset.id);
      ui.highlightType = node.dataset.unit || "";
      ui.selectedId = node.dataset.id;
      ui.frameOnDraw = node.dataset.id;
    } else if (act === "force-qty" && state) {
      ui.forceQty = ui.forceQty || {};
      const key = node.dataset.from + ":" + node.dataset.unit;
      const current = ui.forceQty[key] == null ? 1 : ui.forceQty[key];
      ui.forceQty[key] = stepCount(current, Number(node.dataset.max) || 0, node.dataset.dir);
    } else if (act === "drag-hint" && state) {
      ui.highlightType = node.dataset.unit || "";
      if (node.dataset.from) {
        ui.selectedId = node.dataset.from;
        ui.frameOnDraw = node.dataset.from;
      }
      if (node.getAttribute("data-drag") === "reserve" && rules.phaseOf(state) !== "mobilize") {
        ui.notice = "Purchased units are waiting in reserve. They cannot be placed until Place units.";
      } else if (node.getAttribute("data-drag") === "reserve") {
        ui.notice = "Drag the reserve onto a highlighted territory, then confirm with Place. It stays off the map until then.";
      } else {
        ui.notice = "Drag onto a highlighted destination to stage the order, or choose a destination and press Stage. The unit stays in place and the treasury does not change.";
      }
    } else if (act === "force-stage" && state) {
      const actorId = renderApi.actingId(state, ui);
      const fromId = node.dataset.from;
      const unitId = node.dataset.unit;
      const key = fromId + ":" + unitId;
      const toId = (ui.forceDest && ui.forceDest[key]) || "";
      const amount = Number(node.dataset.count) || 1;
      const phase = rules.phaseOf(state);
      const type = phase === "noncombat" ? "move" : "attack";
      if (!toId) ui.notice = "Choose a destination, then Stage.";
      else if (amount > freeUnits(fromId, unitId)) ui.notice = "Those units are already staged or have moved. They stay in place until the order is removed or resolved.";
      else {
        const selection = {};
        selection[unitId] = amount;
        const board = rules.destinations(state, fromId);
        const option = (board.legal || []).filter(function (item) { return item.toId === toId; })[0];
        if (option && option.routes && option.routes[unitId] && option.routes[unitId].amphibious && unitId !== "transport") selection.transport = Math.ceil(amount/2);
        issue({ type: type, countryId: actorId, fromId: fromId, toId: toId, selection: selection }, { stage: true });
        return;
      }
    } else if (act === "map-menu") {
      ui.mapMenu = !ui.mapMenu;
    } else if (act === "feed-tab") {
      const tab = node.dataset.tab;
      ui.feedTab = ui.feedTab === tab ? "" : tab;
    } else if (act === "display-toggle") {
      const key = node.dataset.key;
      if (key === "names" || key === "lanes" || key === "grid" || key === "sites" || key === "camera" || key === "rail" || key === "allLanes") {
        ui.display[key] = !ui.display[key];
        saveDisplay();
      }
    } else if (act === "zoom-in") {
      zoomAt(1.4);
      return;
    } else if (act === "zoom-out") {
      zoomAt(1 / 1.4);
      return;
    } else if (act === "zoom-fit") {
      ui.cameraHeld = false;
      animateCamera({ x: 0, y: 0, k: 1 });
      return;
    } else if (act === "focus") {
      ui.cameraHeld = false;
      frameTurn();
      return;
    }     else if (act === "clear-queue" && state) state.orderQueue = [];
    else if (act === "unstage" && state) {
      state.orderQueue.splice(Number(node.dataset.index), 1);
      ui.notice = "Removed from the staged orders. It was not resolved.";
    } else if (act === "amend-order" && state) {
      const index = Number(node.dataset.index);
      const queued = (state.orderQueue || [])[index];
      if (queued) {
        state.orderQueue.splice(index, 1);
        if (queued.territoryId) openInspect(queued.territoryId);
        if (queued.fromId) openInspect(queued.fromId);
        if (queued.toId) ui.destId = queued.toId;
        if (queued.selection) ui.pick = Object.assign({}, queued.selection);
        if (queued.type === "reinforce") {
          ui.buyQty = ui.buyQty || {};
          ui.buyQty[queued.unitId || "infantry"] = queued.amount | 0;
        }
        ui.notice = "Returned to the order sheet. It has not been resolved.";
      }
    } else if (act === "strategy" && state) {
      const choice = node.dataset.strategy;
      const actor = state.countries[state.activeCountryId];
      if (!actor || (choice !== "defensive" && choice !== "balanced" && choice !== "offensive")) return;
      actor.doctrine = choice;
      ui.strategy = choice;
      ui.strategyFor = actor.id + ":" + state.round;
      ui.strategyDrop = {};
      ui.dock = "strategy";
      ui.notice = actor.name + " will use " + rules.doctrineName(choice) + " for Full Auto and clock takeover.";
    } else if (act === "stage-proposal" && state) {
      const actor = state.countries[state.activeCountryId];
      const intent = actor && actor.doctrine ? actor.doctrine : "defensive";
      const match = actor && ai.proposals(state, actor.id, intent).filter(function (item) {
        const action = item.action;
        const key = [action.type, action.fromId || "", action.toId || "", action.territoryId || "", action.unitId || "", action.track || "", action.targetCountryId || ""].join(":");
        return key === node.dataset.key;
      })[0];
      if (!match) ui.notice = "That proposal is no longer legal.";
      else {
        const staged = rules.stageAction(state, match.action);
        ui.notice = staged.ok ? "Staged from the strategy. Nothing is resolved yet." : staged.reason;
      }
    } else if (act === "drop-proposal") {
      ui.strategyDrop = ui.strategyDrop || {};
      ui.strategyDrop[node.dataset.key] = true;
      ui.notice = "Removed from the preview. It was not staged.";
    } else if ((act === "research" || act === "stage-research") && state) {
      const actorId = renderApi.actingId(state, ui);
      if (!actorId) ui.notice = "You cannot research on this turn.";
      else {
        issue({ type: "research", countryId: actorId, track: node.dataset.track }, { stage: act === "stage-research" });
        return;
      }
    } else if (act === "ask-advisor" && state) {
      askAdvisor();
    } else if ((act === "buy" || act === "stage-buy") && state) {
      const actorId = renderApi.actingId(state, ui);
      const territory = state.territories[node.dataset.place || ui.selectedId] || state.territories[ui.selectedId];
      const unitId = node.dataset.unit || "infantry";
      const amount = Number(node.dataset.count) || 0;
      if (!actorId || !territory) ui.notice = "Select a theatre you hold.";
      else {
        const action = { type: "reinforce", countryId: actorId, territoryId: territory.id, unitId: unitId, amount: amount };
        const check = rules.legalAction(state, action);
        if (!check.ok) ui.notice = check.reason;
        else {
          if (ui.buyQty) ui.buyQty[unitId] = 0;
          issue(action, { stage: act === "stage-buy" });
          return;
        }
      }
    } else if (act === "dock") {
      const next = node.dataset.dock || "";
      ui.dock = ui.dock === next ? "" : next;
    } else if ((act === "order-move" || act === "order-attack" || act === "order-stage") && state) {
      const actorId = renderApi.actingId(state, ui);
      const actor = actorId && state.countries[actorId];
      const draft = renderApi.orderDraft(state, ui, actor);
      if (!draft.ok) ui.notice = draft.reason;
      else {
        const action = Object.assign({}, draft.action);
        if (act === "order-move" || node.dataset.kind === "move") action.type = "move";
        if (act === "order-attack" || node.dataset.kind === "attack") action.type = "attack";
        issue(action, { stage: act === "order-stage" });
        return;
      }
    }
    else if ((act === "escort" || act === "reopen") && state) {
      const actorId = renderApi.actingId(state, ui);
      issue({ type: act, countryId: actorId, laneId: node.dataset.lane });
      return;
    } else if (["reinforce", "fortify", "move", "attack", "propose", "open-war", "port", "base", "explore"].indexOf(act) !== -1 && state) {
      const actorId = renderApi.actingId(state, ui);
      const actor = actorId && state.countries[actorId];
      const territory = state.territories[ui.selectedId];
      if (!actor) {
        ui.notice = state.mode === "timeline" && state.timeline.playing ? "Pause the timeline before issuing orders." : "You cannot give that order now.";
      } else if ((act === "reinforce" || act === "fortify" || act === "move" || act === "attack" || act === "port" || act === "base" || act === "explore") && !territory) {
        ui.notice = "Select a territory first.";
      } else if (act === "reinforce") issue({ type: "reinforce", countryId: actor.id, territoryId: territory.id, unitId: node.dataset.unit || "infantry", amount: Number(node.dataset.count) || 1 });
      else if (act === "fortify") issue({ type: "fortify", countryId: actor.id, territoryId: territory.id });
      else if (act === "port") issue({ type: "port", countryId: actor.id, territoryId: territory.id });
      else if (act === "base") issue({ type: "base", countryId: actor.id, territoryId: territory.id });
      else if (act === "explore") issue({ type: "explore", countryId: actor.id, territoryId: territory.id, siteId: node.dataset.site });
      else if (act === "move") {
        const moved = {};
        moved[node.dataset.unit] = Number(node.dataset.count) || 1;
        issue({ type: "move", countryId: actor.id, fromId: territory.id, toId: node.dataset.to, selection: moved });
      } else if (act === "attack") {
        const committed = {};
        committed[node.dataset.unit] = Number(node.dataset.count) || 1;
        issue({ type: "attack", countryId: actor.id, fromId: territory.id, toId: node.dataset.to, selection: committed });
      }
      else if (act === "propose") issue({ type: "allegiance", countryId: actor.id, targetCountryId: ui.diploTarget, proposedFactionId: ui.diploFaction });
      else if (act === "open-war") issue({ type: "openHostilities", countryId: actor.id, targetCountryId: ui.diploTarget });
    }
    draw();
  }

  function onChange(event) {
    const field = event.target.dataset ? event.target.dataset.field : "";
    if (event.target.id === "file-load") {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        const loaded = rules.loadFromString(String(reader.result || ""));
        if (!loaded.ok) {
          ui.notice = loaded.reason;
          draw();
          return;
        }
        adopt(loaded.state);
        autosave();
      };
      reader.readAsText(file);
      return;
    }
    if (event.target.id === "amount") {
      ui.amount = Number(event.target.value) || 1;
      draw();
      return;
    }
    if (!field || field==="table-name") return;
    if (field==="partner") {ui.partner=event.target.value;draw();return;}
    if (field==="touch-target") {ui.touchTarget=event.target.value;draw();return;}
    if (field==="pass-table") {ui.setup.passTable=event.target.checked;return;}
    if (field==="add-seat" && event.target.value) {
      const id=event.target.value;
      ui.setup.countryControl[id]="human";
      draw();
      document.querySelector('[data-field="table-name"][data-country="'+id+'"]')?.focus();
      return;
    }
    if (field === "battle-plan" && state?.engagement) {
      const side=event.target.dataset.side;
      ui.battlePlans[side] = event.target.value;
      const board=document.getElementById("battle-overlay");
      const scroll=board.querySelector(".board-contents").scrollTop;
      draw();
      document.querySelector(".board-contents").scrollTop=scroll;
      document.querySelector('[data-field="battle-plan"][data-side="'+side+'"]')?.focus({preventScroll:true});
      return;
    }
    if (field === "routes-for" && state) {
      ui.routesFor=event.target.value;
      const latest=rules.recentJourneys(state).filter(t=>t.countryId===ui.routesFor).at(-1);
      if (latest) {
        ui.frameOnDraw=[latest.fromId,latest.toId];
        ui.lastJourney=latest.seq-1;
        ui.flights=[];
      }
      draw();return;
    }
    if (field === "country-ink" && state) {
      const id=event.target.dataset.country;
      if (!state.countries[id] || !/^#[0-9a-f]{6}$/i.test(event.target.value)) return;
      ui.display.colours ||= {};
      ui.display.colours[state.eraId+"/"+id]=event.target.value;
      const scroll=document.querySelector(".colour-sheet")?.scrollTop;
      saveDisplay();draw();
      const panel=document.querySelector(".colour-sheet");
      if (panel) panel.scrollTop=scroll||0;
      return;
    }
    if (field === "theme" && state) {
      state.presentation = event.target.value;
      autosave();
      draw();
      return;
    }
    if (field === "find-theatre" && state) {
      const id = event.target.value;
      event.target.value = "";
      if (id && state.territories[id]) {
        ui.cameraHeld = true;
        frameIds([id]);
      }
      return;
    }
    if(field==="random-start") ui.setup.randomStart=event.target.checked;
    else if (field === "player") ui.setup.playerCountryId = event.target.value;
    else if (field === "control") ui.setup.countryControl[event.target.dataset.country] = event.target.value;
    else if (field === "doctrine") {
      ui.setup.doctrines = ui.setup.doctrines || {};
      ui.setup.doctrines[event.target.dataset.country] = event.target.value;
    }
    else if (field === "strategist") ui.setup.strategistCountryId = event.target.value;
    else if (field === "strategist-profile") ui.setup.strategistProfile = event.target.value;
    else if (field === "clock-seconds") {
      ui.setup.clockSeconds = Number(event.target.value);
      ui.setup.clockEnabled = true;
    }
    else if (field === "clock-rule") ui.setup.clockRule = event.target.value;
    else if (field === "capital-guard") ui.setup.capitalGuard=event.target.checked;
    else if (field === "ai") ui.setup.aiEnabled = event.target.checked;
    else if (field === "clock") ui.setup.clockEnabled = event.target.checked;
    else if (field === "clock-restart") ui.clockChoice = Number(event.target.value) || 0;
    else if (field === "allow-spectators") {
      ui.setup.allowSpectators = event.target.checked;
      if (!ui.setup.allowSpectators && ui.setup.role === "spectator") ui.setup.role = "player";
    } else if (field === "allow-strategists") {
      ui.setup.allowStrategists = event.target.checked;
      if (!ui.setup.allowStrategists && ui.setup.role === "strategist") ui.setup.role = "player";
    } else if (field === "stage") ui.stage = event.target.checked;
    else if (field === "dest") {
      ui.destId = event.target.value;
      if (ui.destId && ui.selectedId) ui.frameOnDraw = [ui.selectedId, ui.destId];
    } else if (field === "force-dest") {
      ui.forceDest = ui.forceDest || {};
      ui.forceDest[event.target.dataset.from + ":" + event.target.dataset.unit] = event.target.value;
      if (event.target.dataset.from) ui.frameOnDraw = event.target.value ? [event.target.dataset.from, event.target.value] : event.target.dataset.from;
    }
    else if (field === "diplo-target") ui.diploTarget = event.target.value;
    else if (field === "diplo-faction") ui.diploFaction = event.target.value;
    else if (field === "command") ui.commandId = event.target.value;
    else if (field === "risk") ui.setup.risk = Number(event.target.value);
    else if (field === "start-year") ui.setup.startYear = Number(event.target.value);
    else if (field === "start-season") ui.setup.startSeason = Number(event.target.value);
    draw();
  }

  function onInput(event) {
    if (event.target.dataset?.field==="table-name") {
      ui.setup.tableNames[event.target.dataset.country]=event.target.value;
      return;
    }
    if (event.target.id === "amount") {
      ui.amount = Number(event.target.value) || 1;
      const label = document.getElementById("amount-label");
      if (label) label.textContent = String(ui.amount);
      return;
    }
    if (event.target.dataset && event.target.dataset.field === "advisor") {
      ui.advisorDraft = event.target.value;
      return;
    }
    if (event.target.dataset && event.target.dataset.field === "risk") {
      ui.setup.risk = Number(event.target.value);
      const label = event.target.parentNode;
      if (label && label.firstChild) label.firstChild.textContent = "AI risk " + ui.setup.risk + " ";
    }
  }

  function onKey(event) {
    if(ui.screen==="conquer")return;
    if (state?.awaitingSeat) return;
    if (event.key==="Escape" && document.getElementById("banter-list")?.hidden===false) {
      document.querySelector(".banter-open").click();return;
    }
    if (event.target.closest?.(".dispatch")) return;
    if (event.key==="Escape" && ui.modal==="concede") {ui.modal=null;draw();return;}
    if (event.key==="Escape" && ui.modal==="skip") {
      ui.modal=null;draw();document.querySelector("[data-act=skip-turn]")?.focus();return;
    }
    if (event.key === "Escape" && ui.modal==="colours") {
      ui.modal=null;draw();document.querySelector(".colour-open")?.focus();return;
    }
    if (event.key === "Escape" && ui.mapMenu && !ui.modal) {
      ui.mapMenu = false;
      draw();
      return;
    }
    if (event.key === "Escape" && ui.inspectOpen) {
      ui.inspectOpen = false;
      ui.inspectSiteId = "";
      draw();
      return;
    }
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" && event.target.dataset && event.target.dataset.field === "advisor" && event.key === "Enter") {
      event.preventDefault();
      if (state) askAdvisor();
      return;
    }
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (state && ui.screen === "game" && (event.key === "+" || event.key === "=" || event.key === "-" || event.key === "_" || event.key === "0")) {
      event.preventDefault();
      if (event.key === "0") ui.map = { x: 0, y: 0, k: 1 };
      else zoomAt(event.key === "-" || event.key === "_" ? 1 / 1.4 : 1.4);
      if (event.key === "0") applyMapView();
      return;
    }
    if (event.code !== "Space" || !state || state.mode !== "timeline" || ui.screen !== "game") return;
    event.preventDefault();
    if (state.winner && !state.winner.continued) return;
    state.timeline.playing = !state.timeline.playing;
    draw();
  }

  function peekSave() {
    try {
      const raw = localStorage.getItem(rules.SAVE_KEY);
      if (!raw) return { ok: false, empty: true };
      return rules.loadFromString(raw);
    } catch (error) {
      return { ok: false, reason: "The saved campaign could not be read." };
    }
  }

  function saveDisplay() {
    try {
      localStorage.setItem(DISPLAY_KEY, JSON.stringify(ui.display));
    } catch (error) {
      ui.notice = "This browser refused to store the display settings.";
    }
  }

  function loadDisplay() {
    try {
      const raw = JSON.parse(localStorage.getItem(DISPLAY_KEY) || "null");
      if (!raw || typeof raw !== "object") return;
      ui.display.hd = raw.hd===true;
      ui.display.touch = raw.touch===true;
      ui.display.palette = raw.palette ? renderApi.paletteId(raw) : "rustic";
      ui.display.colours = Object.fromEntries(Object.entries(raw.colours||{}).filter(([k,v])=>/^\d{4}\/[a-z0-9-]+$/i.test(k) && /^#[0-9a-f]{6}$/i.test(v)));
      ui.display.pieces = raw.pieces === "many" ? "many" : "single";
      ui.display.layer = ["strength","supply","production"].includes(raw.layer) ? raw.layer : "political";
      ui.display.rail = raw.rail !== false;
      ui.display.allLanes = !!raw.allLanes;
      ui.display.names = raw.names !== false;
      ui.display.lanes = raw.lanes !== false;
      ui.display.grid = raw.grid !== false;
      ui.display.sites = raw.sites !== false;
      ui.display.camera = raw.camera !== false;
      if (typeof raw.tilt === "number") ui.display.tilt = raw.tilt >= 0.9 ? 1.38 : 0.22;
    } catch (error) {
      ui.display = { layer: "political", rail: true, allLanes: false, pieces: "single", names: true, lanes: true, grid: true, sites: true, camera: true, tilt: 0.22 };
    }
  }

  function askAdvisor() {
    const question = ui.advisorDraft || "";
    const before = state ? JSON.stringify({
      industry: state.countries[state.activeCountryId] && state.countries[state.activeCountryId].industry,
      queue: state.orderQueue,
      engagement: state.engagement && state.engagement.status
    }) : "";
    const answer = renderApi.advise(state, question);
    ui.advisor = ui.advisor || [];
    ui.advisor.push({ q: question || "(empty)", a: answer });
    if (ui.advisor.length > 8) ui.advisor.shift();
    ui.advisorDraft = "";
    ui.foldField = true;
    const after = state ? JSON.stringify({
      industry: state.countries[state.activeCountryId] && state.countries[state.activeCountryId].industry,
      queue: state.orderQueue,
      engagement: state.engagement && state.engagement.status
    }) : "";
    if (before !== after) ui.notice = "The advisor changed the campaign. That should not happen.";
    draw();
  }

  function showDragChip(x, y) {
    if (!pieceDrag) return;
    let chip = document.getElementById("drag-chip");
    if (!chip) {
      chip = document.createElement("div");
      chip.id = "drag-chip";
      document.body.appendChild(chip);
    }
    const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === pieceDrag.unit; })[0];
    const name = spec ? spec.name : pieceDrag.unit;
    const from = pieceDrag.from && state && state.territories[pieceDrag.from];
    const phase = state ? rules.phaseOf(state) : "";
    const verb = pieceDrag.place ? "Reserve" : (phase === "noncombat" ? "Move" : "Attack");
    chip.textContent = verb + " " + (pieceDrag.amount || 1) + " " + name + (from ? " — " + from.name : "");
    chip.style.left = (x + 14) + "px";
    chip.style.top = (y + 14) + "px";
  }

  function hideDragChip() {
    const chip = document.getElementById("drag-chip");
    if (chip) chip.remove();
  }

  function endCardDrag(event) {
    if (!pieceDrag || !pieceDrag.card || event.pointerId !== pieceDrag.id) return;
    hideDragChip();
    if (event.type === "pointerup") dropPieceDrag(event.clientX, event.clientY);
    else clearDragMarks();
    pieceDrag = null;
  }

  function boot() {
    loadDisplay();
    const app = document.getElementById("app");
    app.addEventListener("click", onClick);
    app.addEventListener("submit", submitChat);
    app.addEventListener("toggle", function (event) {
      const node = event.target;
      if (!node || !node.dataset || !node.dataset.fold) return;
      if (node.dataset.fold === "field") ui.foldField = node.open;
      if (node.dataset.fold === "history") ui.foldHistory = node.open;
    }, true);
    app.addEventListener("keydown", function (event) {
      const roll = event.target && event.target.closest ? event.target.closest("[data-act='roll-battle']") : null;
      if (roll && !roll.disabled && (event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault();
        roll.click();
        return;
      }
      const row = event.target && event.target.closest ? event.target.closest(".force-row") : null;
      if (!row || (event.key !== "ArrowUp" && event.key !== "ArrowDown") || event.repeat) return;
      const dir = event.key === "ArrowUp" ? "up" : "down";
      const qty = row.querySelector('[data-act="force-qty"][data-dir="' + dir + '"]');
      if (!qty) return;
      event.preventDefault();
      qty.click();
    });
    document.addEventListener("pointerdown", function (event) {
      const handle = event.target && event.target.closest && event.target.closest("[data-drag]");
      if (ui.fullAuto || !handle || !app.contains(handle) || event.button !== 0 || handle.disabled) return;
      pieceDrag = {
        id: event.pointerId,
        from: handle.getAttribute("data-from") || "",
        unit: handle.getAttribute("data-unit") || "",
        amount: Math.max(1, Number(handle.getAttribute("data-count")) || 1),
        place: handle.getAttribute("data-drag") === "reserve",
        x: event.clientX,
        y: event.clientY,
        card: true
      };
      ui.suppressMapClick = true;
      showDragChip(event.clientX, event.clientY);
      previewPieceDrag(event.clientX, event.clientY);
    }, true);
    document.addEventListener("pointermove", function (event) {
      if (!pieceDrag || !pieceDrag.card || event.pointerId !== pieceDrag.id) return;
      showDragChip(event.clientX, event.clientY);
      previewPieceDrag(event.clientX, event.clientY);
    }, true);
    document.addEventListener("pointerup", endCardDrag, true);
    document.addEventListener("pointercancel", endCardDrag, true);
    app.addEventListener("change", onChange);
    app.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", function () {
      if (state && ui.screen === "game") {fitBoard(document.getElementById("battle-overlay"));applyMapView();}
    });
    const saved = peekSave();
    ui.resumeOk = !!saved.ok;
    ui.resumeError = saved.ok || saved.empty ? "" : saved.reason;
    draw();
    window.FAULTLINES = { rules: rules, ai: ai, read: function () { return state; } };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
