(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      return require(path);
    }
    return g[key];
  }

  const map = load("./map", "FLMap");
  const sites = load("./sites", "FLSites");
  const units = load("./units", "FLUnits");
  const eras = load("./scenarios", "FLEras");

  const VERSION = 2;
  const SAVE_KEY = "faultlines.campaign.v1";
  const PROFILES = ["defensive", "expansionist", "industrial", "diplomatic", "opportunistic"];
  const CLOCK_CHOICES = [
    { seconds: 30, label: "30 seconds" },
    { seconds: 60, label: "1 minute" },
    { seconds: 120, label: "2 minutes" },
    { seconds: 300, label: "5 minutes" },
    { seconds: 900, label: "15 minutes" },
    { seconds: 3600, label: "1 hour" },
    { seconds: 28800, label: "8 hours" },
    { seconds: 86400, label: "1 day" },
    { seconds: 259200, label: "3 days" },
    { seconds: 604800, label: "1 week" }
  ];
  const CLOCK_SECONDS = CLOCK_CHOICES.map(function (choice) { return choice.seconds; });
  const CLOCK_URGENT = 30;
  const CLOCK_DEFAULT = 120;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function relKey(a, b) {
    return a < b ? a + "|" + b : b + "|" + a;
  }

  function makeRandomRng() {
    return {
      d6: function () {
        return 1 + Math.floor(Math.random() * 6);
      }
    };
  }

  function makeSeededRng(seed) {
    let s = (seed >>> 0) || 1;
    return {
      d6: function () {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s % 6) + 1;
      }
    };
  }

  function validDie(n) {
    return n === 1 || n === 2 || n === 3 || n === 4 || n === 5 || n === 6;
  }

  function pushLog(state, entry) {
    if (entry.round == null) entry.round = state.round;
    if (entry.year == null) entry.year = state.year;
    if (!entry.countryId) entry.countryId = state.activeCountryId || "";
    state.log.push(entry);
    if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
  }

  function factionById(state, id) {
    return (state.factions || []).filter(function (f) { return f.id === id; })[0] || null;
  }

  function factionName(state, id) {
    const faction = factionById(state, id);
    return faction ? faction.name : id;
  }

  function isWarFaction(state, id) {
    const faction = factionById(state, id);
    return !!(faction && faction.war);
  }

  function relation(state, a, b) {
    if (a === b) return 2;
    return units.relation(state,a,b);
  }

  function setRelation(state, a, b, value) {
    if (a === b) return;
    state.relations[relKey(a, b)] = value;
  }

  function sameFaction(state, a, b) {
    const left = state.countries[a];
    const right = state.countries[b];
    return !!(left && right && left.factionId === right.factionId);
  }

  function hostile(state, a, b) {
    if (!a || !b || a === b) return false;
    if (sameFaction(state, a, b)) return false;
    return relation(state, a, b) <= -1;
  }

  function defaultRelation(state, a, b) {
    const left = state.countries[a];
    const right = state.countries[b];
    if (!left || !right) return 0;
    if (left.factionId === right.factionId) return 2;
    if (isWarFaction(state, left.factionId) && isWarFaction(state, right.factionId)) return -2;
    return 0;
  }

  function rebuildRelationsFor(state, countryId) {
    Object.keys(state.countries).forEach(function (otherId) {
      if (otherId === countryId) return;
      setRelation(state, countryId, otherId, defaultRelation(state, countryId, otherId));
    });
  }

  function neighboursOf(territoryId, state) {
    if (state && state.board && state.board.neighbours) return state.board.neighbours[territoryId] || [];
    return map.neighbours[territoryId] || [];
  }

  function roundPoint(value) {
    return Math.round(value * 10) / 10;
  }

  function compileOverlay(spec) {
    const replaced = {};
    (spec.replace || []).forEach(function (id) { replaced[id] = true; });
    const extra = spec.areas || {};
    const ids = map.ids.filter(function (id) { return !replaced[id]; });
    Object.keys(extra).forEach(function (id) {
      if (ids.indexOf(id) < 0) ids.push(id);
    });
    const names = {};
    const kind = {};
    const points = {};
    const fine = {};
    ids.forEach(function (id) {
      const area = extra[id];
      names[id] = area && area.name ? area.name : map.names[id];
      kind[id] = area && area.kind ? area.kind : "land";
      if (area && area.lon != null) {
        const at = sites.project(area.lon, area.lat);
        points[id] = [roundPoint(at.x), roundPoint(at.y)];
        fine[id] = true;
      } else if (map.point) {
        const at = map.point(id, "land");
        if (at) points[id] = [at.x, at.y];
      }
    });
    const neighbours = {};
    const sea = {};
    ids.forEach(function (id) { neighbours[id] = []; });
    function add(a, b, isSea) {
      if (!neighbours[a] || !neighbours[b] || a === b) return;
      if (neighbours[a].indexOf(b) < 0) neighbours[a].push(b);
      if (neighbours[b].indexOf(a) < 0) neighbours[b].push(a);
      if (isSea) {
        const key = a < b ? a + "|" + b : b + "|" + a;
        sea[key] = true;
      }
    }
    map.links.forEach(function (link) {
      if (replaced[link[0]] || replaced[link[1]]) return;
      add(link[0], link[1], !!link[2]);
    });
    (spec.links || []).forEach(function (link) { add(link[0], link[1], !!link[2]); });
    const coastal = {};
    ids.forEach(function (id) {
      coastal[id] = kind[id] === "sea" || neighbours[id].some(function (next) {
        const key = id < next ? id + "|" + next : next + "|" + id;
        return kind[next] === "sea" || !!sea[key];
      });
    });
    const marks = {};
    ids.forEach(function (id) {
      const area = extra[id];
      if (area && area.mark) marks[id] = area.mark;
    });
    const capitals = {};
    Object.keys(spec.capitals || {}).forEach(function (id) {
      const item = spec.capitals[id];
      if (item.lon == null) return;
      const at = sites.project(item.lon, item.lat);
      capitals[id] = { city: item.city, x: roundPoint(at.x), y: roundPoint(at.y), note: item.note || "" };
    });
    const ports = {};
    Object.keys(spec.ports || {}).forEach(function (id) {
      const item = spec.ports[id];
      const at = sites.project(item.lon, item.lat);
      ports[id] = {
        city: item.city,
        territory: item.territory,
        sea: item.sea,
        x: roundPoint(at.x),
        y: roundPoint(at.y),
        note: item.note || ""
      };
    });
    return {
      overlay: true,
      ids: ids,
      names: names,
      kind: kind,
      links: (spec.links || []).slice(),
      neighbours: neighbours,
      sea: sea,
      coastal: coastal,
      points: points,
      places: spec.places || {},
      replaced: replaced,
      fine: fine,
      marks: marks,
      ports: ports,
      capitals: capitals,
      frame: (spec.frame || []).slice()
    };
  }

  function compileBoard(spec) {
    if (!spec) return null;
    if (spec.overlay) return compileOverlay(spec);
    const neighbours = {};
    const sea = {};
    spec.ids.forEach(function (id) { neighbours[id] = []; });
    (spec.links || []).forEach(function (link) {
      neighbours[link[0]].push(link[1]);
      neighbours[link[1]].push(link[0]);
      if (link[2]) {
        const key = link[0] < link[1] ? link[0] + "|" + link[1] : link[1] + "|" + link[0];
        sea[key] = true;
      }
    });
    const coastal = {};
    spec.ids.forEach(function (id) {
      coastal[id] = spec.kind[id] === "sea" || neighbours[id].some(function (next) {
        const key = id < next ? id + "|" + next : next + "|" + id;
        return spec.kind[next] === "sea" || !!sea[key];
      });
    });
    return {
      ids: spec.ids.slice(),
      names: spec.names,
      kind: spec.kind,
      links: (spec.links || []).slice(),
      neighbours: neighbours,
      sea: sea,
      coastal: coastal,
      points: spec.points,
      ports: spec.ports || {},
      capitals: spec.capitals || {}
    };
  }

  function seaLink(state, a, b) {
    if (state && state.board && state.board.sea) {
      const key = a < b ? a + "|" + b : b + "|" + a;
      return !!state.board.sea[key];
    }
    return map.isSea(a, b);
  }

  function coastOf(state, id) {
    if (state && state.board && state.board.coastal) return !!state.board.coastal[id];
    return sites.coastal(id);
  }

  function placedOk(state, unitId, territoryId) {
    if (state && state.board) return units.canPlace(unitId, territoryId, coastOf(state, territoryId));
    return units.canPlace(unitId, territoryId);
  }

  function portBlockaded(state, territoryId) {
    if (!state || !state.board || !state.board.kind || state.board.kind[territoryId] === "sea") return false;
    if (!state.board.coastal[territoryId]) return false;
    const territory = state.territories[territoryId];
    if (!territory) return false;
    return (state.board.neighbours[territoryId] || []).some(function (id) {
      if (state.board.kind[id] !== "sea") return false;
      const zone = state.territories[id];
      if (!zone || !(units.countOf(zone.units) > 0)) return false;
      return hostile(state, territory.ownerId, zone.ownerId);
    });
  }

  function ownedTerritories(state, countryId) {
    return Object.keys(state.territories).filter(function (id) {
      return state.territories[id].ownerId === countryId;
    }).map(function (id) {
      return state.territories[id];
    });
  }

  function laneKey(a, b) {
    return a < b ? a + "|" + b : b + "|" + a;
  }

  function buildLanes(era) {
    return (era && era.disruptions ? era.disruptions : []).map(function (row) {
      return {
        id: laneKey(row.a, row.b),
        a: row.a,
        b: row.b,
        name: row.name,
        reason: row.reason,
        status: "shut",
        escortId: null
      };
    });
  }

  function laneById(state, id) {
    if (!state.lanes) return null;
    for (let i = 0; i < state.lanes.length; i += 1) {
      if (state.lanes[i].id === id) return state.lanes[i];
    }
    return null;
  }

  function findLane(state, a, b) {
    return laneById(state, laneKey(a, b));
  }

  function escortCovers(state, lane, countryId) {
    if (!lane || lane.status !== "escorted" || !lane.escortId) return false;
    if (lane.escortId === countryId) return true;
    const escort = state.countries[lane.escortId];
    const country = state.countries[countryId];
    return !!(escort && country && escort.factionId === country.factionId);
  }

  function seaLaneClosed(state, a, b, countryId) {
    if (!map.isSea(a, b)) return false;
    const lane = findLane(state, a, b);
    if (!lane || lane.status === "open") return false;
    if (escortCovers(state, lane, countryId)) return false;
    return true;
  }

  function tradeHits(state, territoryId) {
    if (!state.lanes) return [];
    const territory = state.territories[territoryId];
    if (!territory) return [];
    return state.lanes.filter(function (lane) {
      if (lane.a !== territoryId && lane.b !== territoryId) return false;
      if (lane.status === "open") return false;
      if (escortCovers(state, lane, territory.ownerId)) return false;
      return true;
    });
  }

  function inSupply(state, territoryId) {
    const territory = state.territories[territoryId];
    if (!territory) return false;
    const country = state.countries[territory.ownerId];
    if (!country || country.eliminated) return false;
    const capital = state.territories[country.capital];
    if (!capital || capital.ownerId !== country.id) return false;
    const seen = {};
    const queue = [country.capital];
    while (queue.length) {
      const id = queue.shift();
      if (seen[id]) continue;
      seen[id] = true;
      if (id === territoryId) return true;
      neighboursOf(id, state).forEach(function (nextId) {
        const next = state.territories[nextId];
        if (!next || seen[nextId]) return;
        if (state.board && state.board.kind) {
          const zoneId = state.board.kind[nextId] === "sea" ? nextId : (state.board.kind[id] === "sea" ? id : null);
          if (zoneId) {
            const zone = state.territories[zoneId];
            const holder = zone && state.countries[zone.ownerId];
            if (holder && holder.id !== country.id && holder.id !== "open" && hostile(state, country.id, holder.id)) return;
            if (state.board.kind[nextId] !== "sea" && next.ownerId !== country.id && relation(state, country.id, next.ownerId) < 1) return;
          } else if (next.ownerId !== country.id && relation(state, country.id, next.ownerId) < 1) return;
        } else if (next.ownerId !== country.id && relation(state, country.id, next.ownerId) < 1) return;
        if (seaLaneClosed(state, id, nextId, country.id)) return;
        queue.push(nextId);
      });
    }
    return false;
  }

  function portIncome(state, countryId) {
    if (!state.ports) return 0;
    let extra = 0;
    Object.keys(state.ports).forEach(function (id) {
      if (!state.ports[id]) return;
      const territory = state.territories[id];
      if (!territory || territory.ownerId !== countryId) return;
      if (!inSupply(state, id)) return;
      extra += 1;
    });
    return extra;
  }

  function claimLinked(state, site) {
    const held = state.sites && state.sites[site.id];
    if (!held || !held.ownerId) return false;
    const gate = state.territories[site.gateway];
    if (!gate || gate.ownerId !== held.ownerId) return false;
    if (!state.ports || !state.ports[site.gateway]) return false;
    return inSupply(state, site.gateway);
  }

  function claimIndustry(state, countryId) {
    if (!state.sites) return 0;
    let extra = 0;
    sites.list.forEach(function (site) {
      const held = state.sites[site.id];
      if (!held || held.ownerId !== countryId) return;
      if (site.resource === "strategic") return;
      if (!claimLinked(state, site)) return;
      extra += site.yield;
    });
    return extra;
  }

  function claimInfluence(state, countryId) {
    if (!state.sites) return 0;
    let extra = 0;
    sites.list.forEach(function (site) {
      if (site.resource !== "strategic") return;
      const held = state.sites[site.id];
      if (!held || held.ownerId !== countryId) return;
      if (!claimLinked(state, site)) return;
      extra += 1;
    });
    return extra;
  }

  function productionOf(state, countryId) {
    return incomeLines(state, countryId).reduce(function (sum, line) {
      return sum + line.contribution;
    }, 0);
  }

  function incomeLines(state, countryId) {
    const lines = [];
    ownedTerritories(state, countryId).forEach(function (territory) {
      const supplied = inSupply(state, territory.id);
      const cut = supplied && tradeHits(state, territory.id).length ? 1 : 0;
      const block = supplied && portBlockaded(state, territory.id) ? 1 : 0;
      const contribution = supplied ? Math.max(0, territory.production - cut - block) : 0;
      let note = supplied ? "Supplied. Guaranteed while the theatre stays held and in supply." : "Out of supply. It adds no income and its forces cannot attack.";
      if (cut) note = "A shut sea lane withholds 1.";
      if (block) note = (cut ? note + " " : "") + "A blockade withholds 1.";
      lines.push({
        id: territory.id,
        name: territory.name,
        kind: "territory",
        raw: territory.production | 0,
        contribution: contribution,
        guaranteed: true,
        note: note
      });
    });
    if (state.ports) {
      Object.keys(state.ports).forEach(function (id) {
        if (!state.ports[id]) return;
        const territory = state.territories[id];
        if (!territory || territory.ownerId !== countryId) return;
        const ok = inSupply(state, id);
        lines.push({
          id: id + ":port",
          name: territory.name + " port",
          kind: "port",
          raw: 1,
          contribution: ok ? 1 : 0,
          guaranteed: false,
          note: ok ? "Conditional. A built port adds 1 only while that theatre is in supply." : "The port is out of supply, so its bonus is not due."
        });
      });
    }
    if (state.sites) {
      sites.list.forEach(function (site) {
        const held = state.sites[site.id];
        if (!held || held.ownerId !== countryId || site.resource === "strategic") return;
        const ok = claimLinked(state, site);
        lines.push({
          id: site.id,
          name: site.name,
          kind: "claim",
          raw: site.yield | 0,
          contribution: ok ? site.yield | 0 : 0,
          guaranteed: false,
          note: ok ? "Conditional. The claim pays only while the gateway port is yours and in supply." : "The claim is not linked, so it pays nothing."
        });
      });
    }
    return lines;
  }

  const OBJECTIVE_BOOK = {
    "1914": {
      germany: ["arsenal", "lines", "front"],
      austria: ["arsenal", "lines", "front"],
      ottoman: ["arsenal", "lines", "lanes"],
      britain: ["arsenal", "overseas", "lanes"],
      france: ["arsenal", "lines", "front"],
      russia: ["arsenal", "lines", "front"],
      japan: ["arsenal", "overseas", "lanes"]
    },
    "1939": {
      germany: ["foundry", "lines", "front"],
      italy: ["arsenal", "lines", "lanes"],
      japan: ["arsenal", "overseas", "lanes"],
      britain: ["arsenal", "overseas", "lanes"],
      france: ["arsenal", "lines", "front"],
      soviet: ["arsenal", "lines", "front"]
    }
  };

  const OBJECTIVE_COPY = {
    arsenal: { name: "Home arsenal", payout: 1, detail: "Your capital theatre is still yours and in supply." },
    foundry: { name: "War foundry", payout: 2, detail: "Your capital theatre is still yours and in supply. The extra point is the foundry bonus, not territory production." },
    lines: { name: "Intact lines", payout: 1, detail: "Every theatre you hold is in supply. One cut theatre loses this bonus before income." },
    front: { name: "Active front", payout: 1, detail: "A supplied theatre you hold borders a hostile country." },
    overseas: { name: "Overseas station", payout: 1, detail: "You hold a supplied theatre that is not your capital." },
    lanes: { name: "Open approaches", payout: 1, detail: "No shut sea lane touches a theatre you hold." }
  };

  function objectiveIdsFor(state, countryId) {
    const eraBook = OBJECTIVE_BOOK[state.eraId] || {};
    if (eraOf(state) && eraOf(state).battleDays) return [];
    return eraBook[countryId] || ["arsenal", "lines"];
  }

  function objectiveStatus(state, countryId, id) {
    const country = state.countries[countryId];
    const owned = ownedTerritories(state, countryId);
    if (!country) return { met: false, progress: "No country" };
    if (id === "arsenal" || id === "foundry") {
      const capital = state.territories[country.capital];
      const met = !!(capital && capital.ownerId === countryId && inSupply(state, country.capital));
      return { met: met, progress: met ? "Capital in supply" : "Capital lost or cut" };
    }
    if (id === "lines") {
      const cut = owned.filter(function (territory) { return !inSupply(state, territory.id); });
      return { met: owned.length > 0 && !cut.length, progress: cut.length ? cut.length + " cut" : owned.length + " in supply" };
    }
    if (id === "front") {
      const edges = owned.filter(function (territory) {
        if (!inSupply(state, territory.id)) return false;
        return neighboursOf(territory.id, state).some(function (nextId) {
          const next = state.territories[nextId];
          return next && hostile(state, countryId, next.ownerId);
        });
      });
      return { met: edges.length > 0, progress: edges.length ? edges.map(function (territory) { return territory.name; }).join(", ") : "No supplied hostile border" };
    }
    if (id === "overseas") {
      const away = owned.filter(function (territory) { return territory.id !== country.capital && inSupply(state, territory.id); });
      return { met: away.length > 0, progress: away.length ? away.length + " overseas" : "No supplied theatre beyond the capital" };
    }
    if (id === "lanes") {
      const shut = owned.filter(function (territory) { return tradeHits(state, territory.id).length; });
      return { met: !shut.length, progress: shut.length ? shut.map(function (territory) { return territory.name; }).join(", ") : "No shut lane on your theatres" };
    }
    return { met: false, progress: "Not in this scenario" };
  }

  function nationalObjectives(state, countryId) {
    return objectiveIdsFor(state, countryId).map(function (id) {
      const copy = OBJECTIVE_COPY[id];
      const status = objectiveStatus(state, countryId, id);
      return {
        id: id,
        name: copy.name,
        detail: copy.detail,
        payout: copy.payout,
        met: status.met,
        progress: status.progress
      };
    });
  }

  function objectivePayout(state, countryId) {
    return nationalObjectives(state, countryId).reduce(function (sum, item) {
      return sum + (item.met ? item.payout : 0);
    }, 0);
  }

  function noteLedger(state, countryId, entry) {
    state.ledger = state.ledger || [];
    state.ledger.push({
      countryId: countryId,
      year: state.year,
      round: state.round,
      kind: entry.kind,
      delta: entry.delta | 0,
      text: entry.text
    });
    if (state.ledger.length > 80) state.ledger.splice(0, state.ledger.length - 80);
  }

  function totalForces(state, countryId) {
    return ownedTerritories(state, countryId).reduce(function (sum, territory) {
      return sum + territory.forces;
    }, 0);
  }

  function borders(state, a, b) {
    return ownedTerritories(state, a).some(function (territory) {
      return neighboursOf(territory.id, state).some(function (nextId) {
        return state.territories[nextId] && state.territories[nextId].ownerId === b;
      });
    });
  }

  function opposingFaction(state, actorId) {
    const actor = state.countries[actorId];
    const wars = state.factions.filter(function (faction) {
      return faction.war && faction.id !== actor.factionId;
    });
    if (!wars.length) return null;
    let best = wars[0];
    let bestCount = -1;
    wars.forEach(function (faction) {
      const count = Object.keys(state.territories).filter(function (id) {
        const owner = state.countries[state.territories[id].ownerId];
        return owner && !owner.eliminated && owner.factionId === faction.id;
      }).length;
      if (count > bestCount) {
        bestCount = count;
        best = faction;
      }
    });
    return best.id;
  }

  function clockWarnAt(seconds) {
    if (seconds <= 45) return 10;
    if (seconds <= 300) return CLOCK_URGENT;
    return Math.min(3600, Math.max(60, Math.floor(seconds / 10)));
  }

  function armClock(state, inactive) {
    const seconds = state.settings.clockSeconds || CLOCK_DEFAULT;
    if (inactive || !state.settings.clockEnabled) {
      return { remaining: seconds, warned: false, warnAt: clockWarnAt(seconds), deadline: null, vetoes: [], restarted: false, allowance: seconds };
    }
    return {
      remaining: seconds,
      warned: false,
      warnAt: clockWarnAt(seconds),
      deadline: Date.now() + seconds * 1000,
      vetoes: [],
      restarted: false,
      allowance: seconds
    };
  }

  function restartClock(state, seconds) {
    if (!state || !state.settings || !state.settings.clockEnabled || state.mode !== "turn") {
      return { ok: false, reason: "The play clock is not running." };
    }
    const gate = turnControl(state);
    if (!gate.ok) return gate;
    const active = state.countries[state.activeCountryId];
    if (!active || active.control !== "human" || active.inactive) {
      return { ok: false, reason: "Only the player on the clock can restart it." };
    }
    const allowance = state.settings.clockSeconds || CLOCK_DEFAULT;
    if (state.clock && state.clock.restarted) {
      return { ok: false, reason: "The clock can be restarted once this turn." };
    }
    const chosen = seconds | 0;
    if (chosen < 1 || chosen > allowance) {
      return { ok: false, reason: "A restart cannot grant more than the turn allowance." };
    }
    state.clock = state.clock || armClock(state, false);
    state.clock.remaining = chosen;
    state.clock.warned = false;
    state.clock.warnAt = clockWarnAt(chosen);
    state.clock.deadline = Date.now() + chosen * 1000;
    state.clock.restarted = true;
    state.clock.allowance = allowance;
    pushLog(state, { kind: "system", text: active.name + " restarts the play clock at " + chosen + " seconds." });
    return { ok: true };
  }

  const PHASES = ["purchase", "combatMove", "combat", "noncombat", "mobilize", "collect"];
  const PHASE_LABELS = {
    purchase: "Purchase and repair",
    combatMove: "Combat movement",
    combat: "Resolve combat",
    noncombat: "Non-combat movement",
    mobilize: "Place units",
    collect: "Collect income"
  };

  function phaseLabel(phase) {
    return PHASE_LABELS[phase] || "Purchase and repair";
  }

  function phaseOf(state) {
    if (!state) return "purchase";
    if (state.mode === "timeline") return "simulation";
    if (state.engagement) return "combat";
    if (PHASES.indexOf(state.phase) !== -1) return state.phase;
    return "purchase";
  }

  function phaseAllows(phase, type) {
    if (type === "casualties" || type === "continueBattle" || type === "retreat" || type === "autoResolve" || type === "rollBattle") return true;
    if (phase === "simulation") return type !== "advancePhase" && type !== "place";
    if (phase === "purchase") return type === "reinforce" || type === "place" || type === "fortify" || type === "port" || type === "base" || type === "research" || type === "allegiance" || type === "openHostilities" || type === "escort" || type === "reopen" || type === "eventChoice";
    if (phase === "combatMove") return type === "attack";
    if (phase === "combat") return false;
    if (phase === "noncombat") return type === "move" || type === "explore" || type === "escort";
    if (phase === "mobilize") return type === "place";
    return false;
  }

  function doctrineName(id) {
    if (id === "balanced") return "Balanced";
    if (id === "offensive") return "Offensive";
    if (id === "diplomatic") return "Diplomatic";
    if (id === "expansionist") return "Expansionist";
    return "Defensive";
  }

  function collectIncome(state, id, verb) {
    const country = state.countries[id];
    if (!country || country.eliminated) return;
    const income = productionOf(state, id);
    const claims = claimInfluence(state, id);
    const trade = [];
    const blockaded = [];
    ownedTerritories(state, id).forEach(function (territory) {
      if (!inSupply(state, territory.id)) return;
      const hits = tradeHits(state, territory.id);
      if (hits.length) trade.push(territory.name + " loses 1 (" + hits.map(function (lane) { return lane.name; }).join(", ") + ")");
      if (portBlockaded(state, territory.id)) blockaded.push(territory.name);
    });
    const works = researchOwned(state, id, "works") ? 1 : 0;
    const objectives = nationalObjectives(state, id).filter(function (item) { return item.met; });
    const bonus = objectives.reduce(function (sum, item) { return sum + item.payout; }, 0);
    const before = country.industry;
    const incoming = income + works + bonus;
    const received = Math.min(incoming, Math.max(0, 12 - before));
    const lost = incoming - received;
    country.industry = before + received;
    const gained = received;
    country.influence = Math.min(6, country.influence + 1 + claims);
    const objectiveText = bonus ? ". Objectives add " + bonus + " (" + objectives.map(function (item) { return item.name + " +" + item.payout; }).join(", ") + ")" : ". No objective bonus";
    const capText = lost > 0 ? ". Incoming " + incoming + ", received " + received + ", lost " + lost + " to the treasury cap of 12" : "";
    const text = country.name + " " + (verb || "collects") + " " + income + " industry from supplied territories" + (works ? ". " + researchName(state, "works") + " adds 1" : "") + objectiveText + capText + (claims ? ". Strategic holdings add " + claims + " influence" : "") + (trade.length ? ". Shut lanes cut trade: " + trade.join("; ") : "") + (blockaded.length ? ". Blockade cuts a port: " + blockaded.join(", ") : "") + ". Influence is " + country.influence + ".";
    pushLog(state, { kind: "system", text: text });
    noteLedger(state, id, { kind: "income", delta: gained, text: text });
  }

  function grantOpening(state) {
    state.paid = {};
    state.order.forEach(function (id) {
      const country = state.countries[id];
      if (!country || country.eliminated || country.control === "dormant") return;
      collectIncome(state, id, "opens with");
      state.paid[id] = 1;
    });
  }

  function takeIncome(state, id) {
    const country = state.countries[id];
    if (!country || country.eliminated) return;
    state.paid = state.paid || {};
    if ((state.paid[id] || 0) < 2) {
      state.paid[id] = 2;
      pushLog(state, { kind: "system", text: country.name + " already holds this turn's industry." });
      return;
    }
    collectIncome(state, id);
  }

  function readyUnits(state, territory) {
    if (state.front?.toId===territory.id) return {};
    const moved = (state.moved && state.moved[territory.id]) || {};
    const bag = {};
    Object.keys(territory.units || {}).forEach(function (id) {
      const n = (territory.units[id] | 0) - (moved[id] | 0);
      if (n > 0) bag[id] = n;
    });
    return bag;
  }

  function rememberMoved(state, territoryId, selection) {
    state.moved = state.moved || {};
    const bag = state.moved[territoryId] || (state.moved[territoryId] = {});
    Object.keys(selection || {}).forEach(function (id) {
      bag[id] = (bag[id] | 0) + (selection[id] | 0);
    });
  }

  function domainCounts(selection) {
    let land = 0;
    let sea = 0;
    let air = 0;
    Object.keys(selection || {}).forEach(function (id) {
      const spec = units.byId[id];
      const n = selection[id] | 0;
      if (!spec || n < 1) return;
      if (spec.domain === "land") land += n;
      else if (spec.domain === "sea") sea += n;
      else air += n;
    });
    return { land: land, sea: sea, air: air, transports: selection.transport | 0 };
  }

  function splitDomains(bag) {
    const land = {};
    const sea = {};
    const air = {};
    Object.keys(bag || {}).forEach(function (id) {
      const n = bag[id] | 0;
      if (n < 1 || !units.byId[id]) return;
      const domain = units.byId[id].domain;
      if (domain === "land") land[id] = n;
      else if (domain === "sea") sea[id] = n;
      else air[id] = n;
    });
    return { land: land, sea: sea, air: air };
  }

  function passable(state, ownerId) {
    return function (id) {
      const territory = state.territories[id];
      if (!territory) return false;
      if (territory.ownerId === ownerId) return true;
      if (state.board && state.board.kind && state.board.kind[id] === "sea" && territory.ownerId === "open") return true;
      return relation(state, ownerId, territory.ownerId) >= 1;
    };
  }

  function airAnchors(state, ownerId, fromId) {
    const anchors = [];
    if (!state.bases) return anchors;
    if (state.bases[fromId] && state.territories[fromId] && state.territories[fromId].ownerId === ownerId) anchors.push(fromId);
    neighboursOf(fromId, state).forEach(function (id) {
      if (!state.bases[id]) return;
      const holder = state.territories[id] && state.territories[id].ownerId;
      if (holder && relation(state, ownerId, holder) >= 1) anchors.push(id);
    });
    return anchors;
  }

  function airRoute(state, fromId, toId, unitId, ownerId, friendly, graph) {
    const spec = units.byId[unitId];
    if (!spec || spec.domain !== "air" || !fromId || !toId || fromId === toId) return null;
    const anchors = {};
    airAnchors(state, ownerId, fromId).forEach(function (id) { anchors[id] = true; });
    const budget = spec.move + (Object.keys(anchors).length ? 1 : 0);
    const seen = {};
    const queue = [{ id: fromId, dist: 0, steps: [fromId], helped: !!anchors[fromId] }];
    seen[fromId + (anchors[fromId] ? ":y" : ":n")] = true;
    while (queue.length) {
      const step = queue.shift();
      const nexts = graph ? (graph.neighbours[step.id] || []) : (map.neighbours[step.id] || []);
      for (let i = 0; i < nexts.length; i += 1) {
        const next = nexts[i];
        const dist = step.dist + 1;
        if (dist > budget) continue;
        const helped = step.helped || !!anchors[next];
        if (dist > spec.move && !helped) continue;
        const steps = step.steps.concat(next);
        if (next === toId) {
          if (dist <= spec.move || helped) return { distance: dist, steps: steps };
          continue;
        }
        const key = next + (helped ? ":y" : ":n");
        if (seen[key]) continue;
        seen[key] = true;
        queue.push({ id: next, dist: dist, steps: steps, helped: helped });
      }
    }
    return null;
  }

  function canTravel(state, fromId, toId, unitId, selection, friendly) {
    const spec = units.byId[unitId];
    const graph = state && state.board;
    const ownerId = state.territories[fromId] && state.territories[fromId].ownerId;
    const through = passable(state, ownerId);
    if (graph && graph.kind && graph.kind[toId] === "sea" && spec && spec.domain === "land") {
      return { ok: false, reason: "Land units do not occupy a sea zone." };
    }
    const path = spec && spec.domain === "air"
      ? airRoute(state, fromId, toId, unitId, ownerId, through, graph || null)
      : units.routePath(fromId, toId, unitId, through, undefined, graph || null);
    if (path) return { ok: true, path: path };
    if (!spec || spec.domain !== "land") return { ok: false };
    const transports = selection.transport | 0;
    if (transports < 1) return { ok: false };
    if (!coastOf(state, toId) || (graph && graph.kind && graph.kind[toId] === "sea")) return { ok: false, reason: "Land units cross the sea only with a transport, and only onto a coast." };
    const counts = domainCounts(selection);
    if (counts.land > transports * 2) return { ok: false, reason: "Each transport carries two land units." };
    const lift = units.routePath(fromId, toId, "transport", through, undefined, graph || null);
    if (!lift) return { ok: false, reason: "No transport route reaches that coast." };
    return { ok: true, path: lift };
  }

  function attackDomains(state, selection, territoryId) {
    const counts = domainCounts(selection);
    if (state.board && state.board.kind && state.board.kind[territoryId] === "sea") {
      if (counts.land > 0) return "Land units do not fight in a sea zone.";
      if (counts.sea < 1 && counts.air < 1) return "A fleet battle needs ships.";
      return null;
    }
    if (counts.sea > 0 && counts.land < 1) return "Ships cannot attack or occupy a land theatre on their own.";
    if (counts.sea > 0 && counts.land > 0) {
      if (counts.transports < 1) return "Land units cross the sea only aboard a transport.";
      if (counts.land > counts.transports * 2) return "Each transport carries two land units.";
      if (!coastOf(state, territoryId)) return "An amphibious landing needs a coastal theatre.";
    }
    if (counts.land < 1 && counts.air < 1) return "Choose a unit that can fight for this theatre.";
    return null;
  }

  function parkPurchases(state, countryId) {
    const country = state.countries[countryId];
    const bag = state.purchased && state.purchased[countryId];
    if (!country || !bag) return;
    Object.keys(bag).forEach(function (unitId) {
      const n = bag[unitId] | 0;
      if (n < 1) return;
      let home = null;
      ownedTerritories(state, countryId).forEach(function (territory) {
        if (home || !inSupply(state, territory.id) || !placedOk(state, unitId, territory.id)) return;
        if (territory.id === country.capital) home = territory;
      });
      if (!home) {
        ownedTerritories(state, countryId).forEach(function (territory) {
          if (!home && inSupply(state, territory.id) && placedOk(state, unitId, territory.id)) home = territory;
        });
      }
      const spec = units.byId[unitId];
      if (spec && spec.domain === "land") {
        let carrier = null;
        ownedTerritories(state, countryId).forEach(function (territory) {
          if (carrier || !inSupply(state, territory.id) || !placedOk(state, unitId, territory.id)) return;
          const pile = territory.units || {};
          const ashore = (pile.infantry | 0) + (pile.artillery | 0) + (pile.armour | 0);
          if ((pile.transport | 0) > 0 && sites.coastal(territory.id) && ashore < 1) carrier = territory;
        });
        if (carrier) home = carrier;
      }
      if (!home) return;
      const pile = {};
      pile[unitId] = n;
      home.units = units.addTo(home.units, pile);
      units.deriveTerritory(home);
      bag[unitId] = 0;
      pushLog(state, { kind: "system", text: country.name + " places " + n + " " + units.byId[unitId].name + " in " + home.name + "." });
    });
  }

  // One campaign front may span the interval between two attacking turns.
  // Attackers are off the map. Defenders remain on the territory, which can receive help.
  function canHoldFront(state) {
    const e=state.engagement;
    return !!(e && e.status==="decision" && e.faultline && !e.held && !state.front &&
      state.mode==="turn" && !state.battleDay && !state.awaitingSeat && e.countryId===state.activeCountryId &&
      humanChooses(state,e,"attacker") && state.seats.role==="player");
  }

  function holdFront(state) {
    if (!canHoldFront(state)) return false;
    const e=state.engagement;
    e.held=true;
    state.front=e;
    state.engagement=null;
    state.phase=state.afterBattle||"combatMove";
    if (e.clockPaused) state.clock.deadline=Date.now()+state.clock.remaining*1000;
    pushLog(state,{kind:"battle",text:state.territories[e.toId].name+" remains contested. The defenders can reinforce it before "+state.countries[e.countryId].name+" returns."});
    return true;
  }

  function reviewFront(state) {
    const e=state.front;
    if (!e) return;
    const a=state.countries[e.countryId],d=state.countries[e.defenderId],t=state.territories[e.toId];
    if (a.eliminated || a.inactive || a.control!=="human" || d.eliminated || t.ownerId!==d.id || !hostile(state,a.id,d.id)) {
      const home=state.territories[e.fromId];
      const returned=!a.eliminated && home.ownerId===a.id;
      if (returned) {
        home.units=units.addTo(home.units,e.attackers);
        units.deriveTerritory(home);
      }
      state.front=null;
      pushLog(state,{kind:"battle",text:"The front at "+t.name+" closes. "+(returned?"Attackers return to "+home.name+".":"The attacking force has no home route and disbands.")});
    }
  }

  function resumeFront(state) {
    reviewFront(state);
    const e=state.front;
    if (!e || e.countryId!==state.activeCountryId || state.awaitingSeat || state.engagement) return;
    state.front=null;
    e.defenders=units.addTo({},state.territories[e.toId].units);
    state.engagement=e;
    state.afterBattle="purchase";
    state.phase="battle";
    if (e.clockPaused) state.clock.deadline=null;
    pushLog(state,{kind:"battle",text:"The Faultline at "+state.territories[e.toId].name+" resumes before purchases. Round "+(e.round+1)+" is ready."});
  }

  function aidSide(state) {
    const e=state.front,id=state.activeCountryId;
    if (!e || !turnControl(state).ok || e.aid || [e.countryId,e.defenderId].includes(id)) return null;
    const pact=pactFor(state,id);
    if (!pact?.active || spendable(state,state.countries[id]).industry<2) return null;
    if (units.pactBetween(state,id,e.countryId) && pact.target===e.defenderId) return "attacker";
    if (units.pactBetween(state,id,e.defenderId) && pact.target===e.countryId) return "defender";
    return null;
  }

  function aidFront(state) {
    const side=aidSide(state);
    if (!side) return false;
    const donor=state.countries[state.activeCountryId];
    donor.industry-=2;
    state.front.aid=side;
    noteLedger(state,donor.id,{kind:"spend",delta:-2,text:"Faultline support"});
    pushLog(state,{kind:"diplomacy",text:donor.name+" sends pact support to "+state.territories[state.front.toId].name+" (+1 next round)."});
    return true;
  }

  function beginTurn(state) {
    const id = state.order[state.turnIndex];
    const country = state.countries[id];
    state.activeCountryId = id;
    state.spent = {};
    state.moved = {};
    state.orderQueue = [];
    state.phase = "purchase";
    if (!country || country.eliminated || country.control === "dormant") return state;
    if (state.timeoutReport && state.timeoutReport.returned && state.timeoutReport.countryId !== country.id) {
      state.timeoutReport = null;
    }
    if (country.returning) {
      pushLog(state, { kind: "system", text: country.name + " has the seat again. The local clock takeover has ended." });
      country.returning = false;
      const prior = state.timeoutReport;
      state.timeoutReport = {
        countryId: country.id,
        name: country.name,
        doctrine: (prior && prior.countryId === country.id && prior.doctrine) || country.doctrine || "defensive",
        returned: true
      };
    }
    state.clock = armClock(state, !!country.inactive);
    state.awaitingSeat = !!(state.settings.passTable && state.mode==="turn" && state.seats.role==="player" &&
      country.control==="human" && !country.inactive &&
      Object.values(state.countries).filter(c=>c.control==="human" && !c.eliminated && !c.inactive).length>1);
    if (state.awaitingSeat) state.clock.deadline=null;
    else resumeFront(state);
    if (country.inactive) {
      takeIncome(state, id);
      pushLog(state, {
        kind: "system",
        text: country.name + " is inactive. Income was collected. No orders are issued. If this country is attacked, the defence die is still rolled."
      });
      advanceTurn(state);
    }
    return state;
  }

  function ensureYearIncome(state) {
    state.timeline = state.timeline || { playing: false, speed: 1, cursor: 0 };
    if (state.timeline.incomeYear === state.year) return state;
    state.timeline.incomeYear = state.year;
    const bits = [];
    state.order.forEach(function (id) {
      const country = state.countries[id];
      if (!country || country.eliminated || country.control === "dormant") return;
      const income = productionOf(state, id);
      const claims = claimInfluence(state, id);
      const bonus = objectivePayout(state, id);
      const before = country.industry;
      const incoming = income + bonus;
      const received = Math.min(incoming, Math.max(0, 12 - before));
      const lost = incoming - received;
      country.industry = before + received;
      country.influence = Math.min(6, country.influence + 1 + claims);
      const gained = received;
      const capText = lost > 0 ? ". Incoming " + incoming + ", received " + received + ", lost " + lost + " to the treasury cap of 12" : "";
      noteLedger(state, id, { kind: "income", delta: gained, text: country.name + " spring income " + income + (bonus ? ", objectives +" + bonus : "") + capText });
      bits.push(country.name + " +" + gained + (lost ? " lost " + lost + " to the cap" : "") + (bonus ? " objectives +" + bonus : "") + (claims ? " influence +" + claims : ""));
    });
    pushLog(state, {
      kind: "system",
      text: "Spring " + state.year + " production: " + bits.join(", ") + "."
    });
    return state;
  }

  function applySetupSeats(state, setup) {
    let role = setup.role || "player";
    if (role === "spectator" && !state.settings.allowSpectators) role = "player";
    if (role === "strategist" && !state.settings.allowStrategists) role = "player";
    state.seats.role = role;
    const controls = setup.countryControl || {};
    const opening = (eras.ERAS[state.eraId] && eras.ERAS[state.eraId].opening) || {};
    Object.keys(state.countries).forEach(function (id) {
      let control = controls[id] || opening[id] || "ai";
      if (!state.settings.aiEnabled && control === "ai") control = "dormant";
      if (control !== "human" && control !== "ai" && control !== "dormant") control = "ai";
      state.countries[id].control = control;
      const doctrine = (setup.doctrines || {})[id];
      if (doctrine === "balanced" || doctrine === "diplomatic" || doctrine === "expansionist" || doctrine === "defensive" || doctrine === "offensive") {
        state.countries[id].doctrine = doctrine;
      }
    });
    if (role === "player") {
      const playerId = setup.playerCountryId;
      if (!state.countries[playerId]) throw new Error("Choose a country to command.");
      state.countries[playerId].control = "human";
      state.seats.playerCountryId = playerId;
      state.seats.originalPlayerCountryId = playerId;
      (setup.humanCountryIds || []).forEach(function (id) {
        if (state.countries[id]) state.countries[id].control = "human";
      });
    } else if (role === "strategist") {
      const strategistId = setup.strategistCountryId || setup.playerCountryId;
      if (!state.countries[strategistId]) throw new Error("Choose a country to advise.");
      state.seats.strategistCountryId = strategistId;
      state.seats.strategistProfile = PROFILES.indexOf(setup.strategistProfile) === -1 ? "defensive" : setup.strategistProfile;
      state.seats.playerCountryId = null;
      if (state.countries[strategistId].control === "human") {
        state.countries[strategistId].control = state.settings.aiEnabled ? "ai" : "dormant";
      }
    } else {
      state.seats.playerCountryId = null;
      Object.keys(state.countries).forEach(function (id) {
        if (state.countries[id].control === "human") {
          state.countries[id].control = state.settings.aiEnabled ? "ai" : "dormant";
        }
      });
    }
  }

  // A seat may command several countries. Keep their individual treasuries and phases.
  function itinerary(state,ids,origin) {
    const remaining=new Set(ids), route=[];
    const point=id=>state.board?.points?.[id] || map.stations?.[id]?.land ||
      (p=>[p.x,p.y])(map.point(id,"land")||{x:0,y:0});
    let here=origin;
    while(remaining.size) {
      const [x,y]=point(here);
      let best,score=Infinity;
      for(const id of remaining) {
        const [u,v]=point(id), dx=Math.abs(x-u);
        const d=Math.min(dx,3600-dx)**2+(y-v)**2;
        if(d<score){score=d;best=id;}
      }
      route.push(best);remaining.delete(best);here=best;
    }
    return route;
  }

  function drawOrder(state,names,random=Math.random){
    const groups=new Map(), waiting=[];
    for(const id of state.order){
      const c=state.countries[id];
      if(c.control==="dormant" || c.eliminated){waiting.push(id);continue;}
      const player=c.control==="human" && names[id]?.trim().toLowerCase();
      const key=player?"player:"+player:"country:"+id;
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(id);
    }
    const seats=[...groups.values()];
    for(let i=seats.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [seats[i],seats[j]]=[seats[j],seats[i]];
    }
    state.order=seats.flatMap(ids=>{
      const capital=id=>state.countries[id].capital;
      const home=ids.includes(state.seats.playerCountryId)?state.seats.playerCountryId:ids[0];
      return itinerary(state,ids.map(capital),capital(home)).flatMap(k=>ids.filter(id=>capital(id)===k));
    }).concat(waiting);
  }

  function rotateOrder(state) {
    if (state.seats.role !== "player" || !state.seats.playerCountryId) return;
    const index = state.order.indexOf(state.seats.playerCountryId);
    if (index > 0) state.order = state.order.slice(index).concat(state.order.slice(0, index));
  }

  function firstActingIndex(state) {
    for (let i = 0; i < state.order.length; i += 1) {
      const country = state.countries[state.order[i]];
      if (country && !country.eliminated && country.control !== "dormant") return i;
    }
    return 0;
  }

  function openingYear(era, setup) {
    const end = era.endYear || era.startYear;
    const year = Number(setup && setup.startYear);
    if (!year || year !== Math.floor(year)) return era.startYear;
    if (year < era.startYear) return era.startYear;
    if (year > end) return end;
    return year;
  }

  function openingSeason(era, setup) {
    if (era && era.fixedSeason != null) return era.fixedSeason;
    const season = Number(setup && setup.startSeason);
    if (season !== 0 && season !== 1 && season !== 2 && season !== 3) return 0;
    return season;
  }

  function copyStack(raw) {
    const copy = {};
    Object.keys(raw || {}).forEach(function (id) {
      const count = raw[id] | 0;
      if (count > 0 && units.byId[id]) copy[id] = count;
    });
    return copy;
  }

  function validateEra(era) {
    const problems = [];
    if (!era || !era.territories) return ["That scenario has no theatres."];
    const compiled = era.board && era.board.overlay ? compileBoard(era.board) : null;
    const boardIds = compiled ? compiled.ids : (era.board && era.board.ids ? era.board.ids : map.ids);
    const boardNames = compiled ? compiled.names : (era.board && era.board.names ? era.board.names : map.names);
    boardIds.forEach(function (id) {
      const spec = era.territories[id];
      const name = boardNames[id] || id;
      if (!spec) {
        problems.push((era.name || era.id) + " is missing " + name + ".");
        return;
      }
      if (!spec.units || typeof spec.units !== "object" || !Object.keys(spec.units).length && (spec.forces | 0) > 0) {
        problems.push(name + " has no unit stack.");
        return;
      }
      if (!spec.units || typeof spec.units !== "object") {
        problems.push(name + " has no unit stack.");
        return;
      }
      Object.keys(spec.units).forEach(function (unitId) {
        const count = spec.units[unitId];
        if (!units.byId[unitId] || count !== (count | 0) || count < 1) problems.push(name + " has an invalid " + unitId + " count.");
      });
      if (typeof spec.forces === "number" && spec.forces !== units.strengthOf(spec.units)) {
        problems.push(name + " lists forces " + spec.forces + " but the stack strength is " + units.strengthOf(spec.units) + ".");
      }
    });
    return problems;
  }

  function startCampaign(setup) {
    const era = eras.ERAS[setup.eraId];
    if (!era) throw new Error("Unknown era.");
    const scenarioProblems = validateEra(era);
    if (scenarioProblems.length) throw new Error(scenarioProblems[0]);
    const state = {
      version: VERSION,
      id: "fl-" + Date.now().toString(36),
      mode: setup.mode === "timeline" ? "timeline" : "turn",
      presentation: ["anime","admiralty"].includes(setup.presentation) ? setup.presentation : "board",
      eraId: era.id,
      eraName: era.name,
      year: openingYear(era, setup),
      endYear: era.endYear,
      nextEraId: era.next || null,
      round: 1,
      season: openingSeason(era, setup),
      seasons: ["Spring", "Summer", "Autumn", "Winter"],
      turnIndex: 0,
      activeCountryId: null,
      phase: "purchase",
      factions: clone(era.factions),
      countries: {},
      territories: {},
      relations: {},
      order: era.order.slice(),
      combatRules: clone(era.combat),
      political: era.political,
      techNote: era.techNote,
      log: [],
      combat: null,
      diplomacy: null,
      orderQueue: [],
      research: {},
      spent: {},
      moved: {},
      purchased: {},
      settings: {
        passTable: setup.passTable===true,
        aiEnabled: setup.aiEnabled !== false,
        risk: clamp(setup.risk == null ? 40 : setup.risk, 0, 100),
        clockEnabled: !!setup.clockEnabled,
        clockSeconds: CLOCK_SECONDS.indexOf(setup.clockSeconds) === -1 ? CLOCK_DEFAULT : setup.clockSeconds,
        clockRule: setup.clockRule === "pass" || setup.clockRule === "queue" || setup.clockRule === "ai" ? setup.clockRule : "ai",
        allowSpectators: setup.allowSpectators !== false,
        allowStrategists: setup.allowStrategists !== false
      },
      seats: {
        role: "player",
        playerCountryId: null,
        strategistCountryId: null,
        strategistProfile: null,
        originalPlayerCountryId: null
      },
      clock: { remaining: CLOCK_DEFAULT, warned: false },
      timeline: { playing: false, speed: 1, cursor: 0, incomeYear: null },
      chronicle: [],
      legacyNote: setup.legacyNote || "",
      winner: null,
      consult: null,
      consultMemory: {},
      eventSeq: 0,
      history: { flags: {}, departures: [] },
      battleDay: era.battleDays ? 1 : null,
      pendingEvents: [],
      ledger: []
    };

    era.countries.forEach(function (spec) {
      state.countries[spec.id] = {
        id: spec.id,
        name: spec.name,
        factionId: spec.factionId,
        capital: spec.capital,
        profile: spec.profile,
        doctrine: "defensive",
        loyalty: spec.loyalty,
        accent: spec.accent,
        industry: 0,
        influence: 1,
        eliminated: false,
        control: "ai"
      };
    });

    state.board = compileBoard(era.board);
    const territoryIds = state.board ? state.board.ids : map.ids;
    territoryIds.forEach(function (id) {
      const spec = era.territories[id];
      if (!spec) throw new Error("Era " + era.id + " is missing " + id + ".");
      state.territories[id] = {
        id: id,
        name: state.board ? state.board.names[id] : map.names[id],
        ownerId: spec.owner,
        defence: spec.defence,
        units: copyStack(spec.units),
        forces: 0,
        production: spec.production,
        strategic: spec.strategic
      };
    });

    const countryIds = Object.keys(state.countries);
    for (let i = 0; i < countryIds.length; i += 1) {
      for (let j = i + 1; j < countryIds.length; j += 1) {
        setRelation(state, countryIds[i], countryIds[j], defaultRelation(state, countryIds[i], countryIds[j]));
      }
    }
    (era.relationOverrides || []).forEach(function (override) {
      setRelation(state, override.a, override.b, override.value);
    });

    // Opt-in for new campaigns. Saved stacks and standalone scenarios stay intact.
    if (setup.capitalGuard && Number(era.id)>=1914 && !era.battleDays) {
      state.settings.capitalGuard=true;
      for (const c of Object.values(state.countries)) {
        const home=state.territories[c.capital];
        if (home?.ownerId===c.id && c.id!=="open") home.units.infantry=(home.units.infantry||0)+1;
      }
    }
    applySetupSeats(state, setup);
    if(setup.randomStart && state.mode==="turn") drawOrder(state,setup.tableNames||{},setup.orderRandom);
    else rotateOrder(state);
    ensureWorks(state);
    pushLog(state, {
      kind: "system",
      text: era.name + " opens in " + state.seasons[state.season] + " " + state.year + ". " + era.political
    });
    if (state.legacyNote) pushLog(state, { kind: "system", text: state.legacyNote });
    state.lanes = buildLanes(era);
    state.lanes.forEach(function (lane) {
      const a = state.territories[lane.a];
      const b = state.territories[lane.b];
      const who = [a, b].filter(Boolean).map(function (territory) {
        const owner = state.countries[territory.ownerId];
        return territory.name + " (" + (owner ? owner.name : "unheld") + ")";
      }).join(" and ");
      pushLog(state, {
        kind: "system",
        text: lane.name + " is shut. " + lane.reason + " Affected: " + who + ". Supply cannot cross it until it is escorted or reopened. Land borders still connect. A shut lane also withholds 1 industry from each supplied end."
      });
    });

    if (state.mode === "timeline") {
      state.turnIndex = 0;
      state.activeCountryId = null;
      state.phase = "simulation";
      if (state.season === 0) ensureYearIncome(state);
      else state.timeline.incomeYear = state.year;
    } else {
      state.tableNames=tableNames(setup.tableNames,state.countries);
      state.turnIndex = firstActingIndex(state);
      grantOpening(state);
      beginTurn(state);
    }
    syncUnits(state);
    state.pendingEvents = eventOffers(state);
    return state;
  }

  function acceptSeat(state,id) {
    if (!state.awaitingSeat || id!==state.activeCountryId || state.countries[id]?.control!=="human") return false;
    state.awaitingSeat=false;
    if (state.settings.clockEnabled) state.clock.deadline=Date.now()+state.clock.remaining*1000;
    resumeFront(state);
    return true;
  }

  function tableNames(names,countries) {
    return Object.fromEntries(Object.entries(names||{}).filter(([id,name])=>
      countries[id]?.control==="human" && typeof name==="string" && name.trim()
    ).map(([id,name])=>[id,name.trim().slice(0,22)]));
  }

  function canActAs(state, countryId) {
    if (state.awaitingSeat) return {ok:false,reason:"Pass the table to the next player."};
    if (state.winner && !state.winner.continued) {
      return { ok: false, reason: "The era has a victor. Continue the era or start the next one." };
    }
    const country = state.countries[countryId];
    if (!country || country.eliminated) return { ok: false, reason: "That country has been conquered." };
    if (state.seats.role === "spectator") return { ok: false, reason: "Spectators watch. They cannot issue orders." };
    if (state.seats.role === "strategist") return { ok: false, reason: "A strategist files a recommendation. The AI may accept, adapt, or ignore it." };
    if (country.control !== "human") return { ok: false, reason: "That country is not under your control." };
    if (country.inactive) return { ok: false, reason: country.name + " is inactive. Two players vetoed the clock, so this seat gives no orders. A defence roll is still made if it is attacked." };
    if (state.mode === "turn" && state.activeCountryId !== countryId) {
      const active = state.countries[state.activeCountryId];
      return { ok: false, reason: "It is " + (active ? active.name : "another country") + "'s turn." };
    }
    if (state.mode === "timeline" && state.timeline.playing) {
      return { ok: false, reason: "Pause the timeline before issuing orders." };
    }
    return { ok: true };
  }

  const RESEARCH_COST = { strike: 4, screen: 4, works: 3 };
  const RESEARCH_ERA = {
    "1588": { strike: ["Gun tables", "Attack +1 in battle."], screen: ["Shore batteries", "Defence +1 in battle."], works: ["Dockyards", "Collect 1 extra industry."] },
    "1775": { strike: ["Line of battle", "Attack +1 in battle."], screen: ["Coast forts", "Defence +1 in battle."], works: ["Naval stores", "Collect 1 extra industry."] },
    "1914": { strike: ["Artillery tables", "Attack +1 in battle."], screen: ["Trenches", "Defence +1 in battle."], works: ["War industry", "Collect 1 extra industry."] },
    "1939": { strike: ["Combined arms", "Attack +1 in battle."], screen: ["Radar watch", "Defence +1 in battle."], works: ["War economy", "Collect 1 extra industry."] },
    "1947": { strike: ["Forward defence", "Attack +1 in battle."], screen: ["Early warning", "Defence +1 in battle."], works: ["Civil industry", "Collect 1 extra industry."] },
    "2000": { strike: ["Precision kits", "Attack +1 in battle."], screen: ["Air patrol", "Defence +1 in battle."], works: ["Energy trade", "Collect 1 extra industry."] },
    "2020": { strike: ["Convoy doctrine", "Attack +1 in battle."], screen: ["Port security", "Defence +1 in battle."], works: ["Emergency production", "Collect 1 extra industry."] },
    "2045": { strike: ["Precision fires", "Attack +1 in battle."], screen: ["Point defence", "Defence +1 in battle."], works: ["Lattice industry", "Collect 1 extra industry."] },
    "1863": { strike: ["Napoleon guns", "Attack +1 in battle."], screen: ["Breastworks", "Defence +1 in battle."], works: ["Depots", "Collect 1 extra industry."] }
  };

  function availableUnits(state) {
    const era = state && eras.ERAS[state.eraId];
    return units.forEra(era);
  }

  function researchTracks(state) {
    const eraId = state && state.eraId;
    const copy = RESEARCH_ERA[eraId] || RESEARCH_ERA["1939"];
    return ["strike", "screen", "works"].map(function (id) {
      return { id: id, cost: RESEARCH_COST[id], name: copy[id][0], effect: copy[id][1] };
    });
  }

  function researchTrack(state, id) {
    return researchTracks(state).filter(function (track) { return track.id === id; })[0] || null;
  }

  function researchCost(id) {
    return RESEARCH_COST[id] || 0;
  }

  function researchOwned(state, countryId, track) {
    return !!(state && state.research && state.research[countryId] && state.research[countryId][track]);
  }

  function researchName(state, track) {
    const item = researchTrack(state, track);
    return item ? item.name : track;
  }

  function queuedSpend(state, countryId) {
    let industry = 0;
    let influence = 0;
    (state.orderQueue || []).forEach(function (action) {
      if (!action || action.countryId !== countryId) return;
      if (action.type === "reinforce") {
        const spec = units.byId[action.unitId || "infantry"];
        industry += (spec ? spec.cost : 0) * Math.max(0, action.amount | 0);
      } else if (action.type === "fortify") industry += 3;
      else if (action.type === "port") industry += sites.PORT_COST;
      else if (action.type === "base") industry += sites.BASE_COST;
      else if (action.type === "explore") industry += sites.EXPLORE_COST;
      else if (action.type === "research") industry += researchCost(action.track);
      else if (action.type === "allegiance") influence += 2;
      else if (action.type === "openHostilities") influence += 1;
      else if (action.type === "reopen") influence += 2;
    });
    return { industry: industry, influence: influence };
  }

  function spendable(state, actor) {
    const reserved = queuedSpend(state, actor.id);
    return {
      industry: actor.industry - reserved.industry,
      influence: actor.influence - reserved.influence,
      reserved: reserved
    };
  }

  function legalAction(state, action) {
    if (state.awaitingSeat) return {ok:false,reason:"Pass the table to the next player."};
    if (!action || !action.type) return { ok: false, reason: "That order is empty." };
    if (state.front && (action.fromId===state.front.toId || action.type==="attack" && action.toId===state.front.toId))
      return {ok:false,reason:"This Faultline can receive reinforcements. Its forces are committed until the battle resumes."};
    if (action.type === "autoRound") return battleOrderLegal(state, action);
    if (state.engagement && action.type !== "casualties" && action.type !== "continueBattle" && action.type !== "retreat" && action.type !== "autoResolve" && action.type !== "rollBattle") {
      const where = state.territories[state.engagement.toId];
      return { ok: false, reason: "A battle is still open in " + (where ? where.name : "the field") + "." };
    }
    if (action.type === "endTurn") {
      if (state.mode !== "turn") return { ok: false, reason: "Timeline mode has no end-turn step." };
      return { ok: true };
    }
    if (action.type === "advancePhase") {
      if (state.mode !== "turn") return { ok: false, reason: "Timeline mode advances by the season, not by phases." };
      if (state.engagement) return { ok: false, reason: "A battle is still open." };
      return { ok: true };
    }
    const phase = phaseOf(state);
    if (state.mode === "turn" && !phaseAllows(phase, action.type)) {
      return { ok: false, reason: "That order belongs to a different phase. This phase is " + phaseLabel(phase) + "." };
    }
    const actor = state.countries[action.countryId];
    if (!actor || actor.eliminated) return { ok: false, reason: "That country cannot act." };
    if (action.type === "reinforce") {
      const territory = state.territories[action.territoryId];
      const unitId = action.unitId || "infantry";
      const spec = units.byId[unitId];
      const amount = action.amount | 0;
      if (!territory || territory.ownerId !== actor.id) return { ok: false, reason: "Reinforce a territory you own." };
      if (!spec) return { ok: false, reason: "Unknown unit." };
      if (!availableUnits(state).some(function (item) { return item.id === unitId; })) return { ok: false, reason: spec.name + " is not used in this era." };
      if (!inSupply(state, territory.id)) return { ok: false, reason: territory.name + " is out of supply." };
      if (!placedOk(state, unitId, territory.id)) return { ok: false, reason: spec.name + " needs a port or a sea zone." };
      if (spec.domain === "sea" && portBlockaded(state, territory.id)) return { ok: false, reason: territory.name + " is blockaded. Ships cannot refit here until the adjacent sea zone is cleared." };
      if (amount < 1) return { ok: false, reason: "Choose at least one unit." };
      const purse = spendable(state, actor);
      const cost = spec.cost * amount;
      if (purse.industry < cost) {
        const staged = purse.reserved.industry ? " Staged orders already reserve " + purse.reserved.industry + "." : "";
        return { ok: false, reason: amount + " " + spec.name + " costs " + cost + " industry. " + Math.max(0, purse.industry) + " remains." + staged };
      }
      return { ok: true };
    }
    if (action.type === "fortify") {
      const territory = state.territories[action.territoryId];
      if (!territory || territory.ownerId !== actor.id) return { ok: false, reason: "Fortify a territory you own." };
      if (!inSupply(state, territory.id)) return { ok: false, reason: territory.name + " is out of supply." };
      if (territory.defence >= 3) return { ok: false, reason: "Defence is already at 3." };
      const fortPurse = spendable(state, actor);
      if (fortPurse.industry < 3) return { ok: false, reason: "Fortify costs 3 industry. " + Math.max(0, fortPurse.industry) + " remains." };
      return { ok: true };
    }
    if (action.type === "research") {
      const track = researchTrack(state, action.track);
      if (!track) return { ok: false, reason: "That research track is not available." };
      if (researchOwned(state, actor.id, track.id)) return { ok: false, reason: track.name + " is already researched." };
      const already = (state.orderQueue || []).some(function (queued) {
        return queued && queued.type === "research" && queued.countryId === actor.id && queued.track === track.id;
      });
      if (already) return { ok: false, reason: track.name + " is already staged." };
      const labPurse = spendable(state, actor);
      if (labPurse.industry < track.cost) {
        const staged = labPurse.reserved.industry ? " Staged orders already reserve " + labPurse.reserved.industry + "." : "";
        return { ok: false, reason: track.name + " costs " + track.cost + " industry. " + Math.max(0, labPurse.industry) + " remains." + staged };
      }
      return { ok: true };
    }
    if (action.type === "casualties" || action.type === "continueBattle" || action.type === "rollBattle" || action.type === "retreat" || action.type === "autoResolve") {
      return battleOrderLegal(state, action);
    }
    if (action.type === "move" || action.type === "attack") {
      const from = state.territories[action.fromId];
      const to = state.territories[action.toId];
      const selection = cleanSelection(action.selection);
      const attacking = action.type === "attack";
      if (!from || from.ownerId !== actor.id) return { ok: false, reason: attacking ? "Attack from a territory you own." : "Move from a territory you own." };
      if (!to) return { ok: false, reason: "That destination is not on the map." };
      const openWater = !!(state.board && state.board.kind && state.board.kind[to.id] === "sea" && to.ownerId === "open");
      if (!attacking && to.ownerId !== actor.id && !openWater) return { ok: false, reason: "Units move only into your own territory." };
      if (!attacking && openWater) {
        const sailing = domainCounts(selection);
        if (sailing.land > 0 || sailing.air > 0 || sailing.sea < 1) return { ok: false, reason: "Only ships sail into open water." };
      }
      if (attacking && to.ownerId === actor.id) return { ok: false, reason: "That territory is already yours." };
      if (!units.countOf(selection)) return { ok: false, reason: "Choose the units for this order." };
      const ready = readyUnits(state, from);
      if (!units.subtractFrom(ready, selection)) return { ok: false, reason: "Those units have already moved, or they are not in " + from.name + "." };
      const ids = Object.keys(selection);
      const friendly = friendlyOwner(state, actor.id);
      for (let i = 0; i < ids.length; i += 1) {
        const spec = units.byId[ids[i]];
        const trip = canTravel(state, from.id, to.id, ids[i], selection, friendly);
        if (!trip.ok) {
          return { ok: false, reason: trip.reason || (spec.name + " cannot reach " + to.name + " by " + (spec.domain === "sea" ? "sea" : spec.domain === "air" ? "air" : "land") + ".") };
        }
      }
      if (attacking) {
        const domain = attackDomains(state, selection, to.id);
        if (domain) return { ok: false, reason: domain };
      }
      if (attacking) {
        if (!inSupply(state, from.id)) return { ok: false, reason: "Out-of-supply units cannot attack." };
        const defender = state.countries[to.ownerId];
        if (!defender || defender.eliminated) return { ok: false, reason: "There is no defender." };
        if (units.pactBetween(state,actor.id,defender.id)) return {ok:false,reason:"You cannot attack a pact partner."};
        if (!hostile(state, actor.id, defender.id)) {
          return { ok: false, reason: "Not hostile to " + defender.name + ". Open hostilities first. That costs 1 influence." };
        }
      }
      return { ok: true };
    }
    if (action.type === "place") {
      const territory = state.territories[action.territoryId];
      const spec = units.byId[action.unitId || "infantry"];
      const amount = action.amount | 0;
      const bag = (state.purchased && state.purchased[actor.id]) || {};
      if (!territory || territory.ownerId !== actor.id) return { ok: false, reason: "Place units on a territory you own." };
      if (!spec) return { ok: false, reason: "Unknown unit." };
      if (!inSupply(state, territory.id)) return { ok: false, reason: territory.name + " is out of supply." };
      if (!placedOk(state, spec.id, territory.id)) return { ok: false, reason: spec.name + " needs a port or a sea zone." };
      if (spec.domain === "sea" && portBlockaded(state, territory.id)) return { ok: false, reason: territory.name + " is blockaded. Ships cannot refit here until the adjacent sea zone is cleared." };
      if (amount < 1 || (bag[spec.id] | 0) < amount) return { ok: false, reason: "Those units have not been purchased." };
      return { ok: true };
    }
    if (action.type === "eventChoice") return legalEventChoice(state, action);
    if (action.type === "openHostilities") {
      if (units.pactBetween(state,actor.id,action.targetCountryId)) return {ok:false,reason:"Your pact is still in force."};
      const target = state.countries[action.targetCountryId];
      if (!target || target.eliminated) return { ok: false, reason: "That country is not available." };
      if (target.id === actor.id) return { ok: false, reason: "You cannot open hostilities with yourself." };
      if (sameFaction(state, actor.id, target.id)) return { ok: false, reason: "You share an allegiance." };
      if (hostile(state, actor.id, target.id)) return { ok: false, reason: "Hostilities are already open." };
      if (spendable(state, actor).influence < 1) return { ok: false, reason: "Opening hostilities costs 1 influence." };
      if (!borders(state, actor.id, target.id)) return { ok: false, reason: "You can open hostilities only with a neighbour." };
      return { ok: true };
    }
    if (action.type === "allegiance") {
      const target = state.countries[action.targetCountryId];
      const faction = factionById(state, action.proposedFactionId);
      if (!target || target.eliminated) return { ok: false, reason: "That country is not available." };
      if (target.id === actor.id) return { ok: false, reason: "Choose another country." };
      if (!faction) return { ok: false, reason: "Unknown allegiance." };
      if (target.factionId === faction.id) return { ok: false, reason: target.name + " is already " + faction.name + "." };
      if (spendable(state, actor).influence < 2) return { ok: false, reason: "An allegiance proposal costs 2 influence." };
      if (!borders(state, actor.id, target.id) && relation(state, actor.id, target.id) < 0) {
        return { ok: false, reason: "You need a shared border, or a relation that is not hostile." };
      }
      return { ok: true };
    }
    if (action.type === "port") {
      const territory = state.territories[action.territoryId];
      if (!territory || territory.ownerId !== actor.id) return { ok: false, reason: "Build a port on a theatre you own." };
      if (!sites.coastal(territory.id)) return { ok: false, reason: territory.name + " has no coast to harbour a port." };
      if (!inSupply(state, territory.id)) return { ok: false, reason: territory.name + " is out of supply." };
      if (state.ports && state.ports[territory.id]) return { ok: false, reason: territory.name + " already has a port." };
      if (spendable(state, actor).industry < sites.PORT_COST) return { ok: false, reason: "A port costs " + sites.PORT_COST + " industry. " + Math.max(0, spendable(state, actor).industry) + " remains." };
      return { ok: true };
    }
    if (action.type === "base") {
      const territory = state.territories[action.territoryId];
      if (!territory || territory.ownerId !== actor.id) return { ok: false, reason: "Build a base on a theatre you own." };
      if (!inSupply(state, territory.id)) return { ok: false, reason: territory.name + " is out of supply." };
      if (state.bases && state.bases[territory.id]) return { ok: false, reason: territory.name + " already has a base." };
      if (spendable(state, actor).industry < sites.BASE_COST) return { ok: false, reason: "A base costs " + sites.BASE_COST + " industry. " + Math.max(0, spendable(state, actor).industry) + " remains." };
      return { ok: true };
    }
    if (action.type === "explore") {
      const site = sites.byId[action.siteId];
      const from = state.territories[action.territoryId];
      if (!site) return { ok: false, reason: "That ground is not on the map." };
      if (!from || from.id !== site.gateway) return { ok: false, reason: site.name + " is reached from " + (state.territories[site.gateway] ? state.territories[site.gateway].name : "its gateway") + "." };
      if (from.ownerId !== actor.id) return { ok: false, reason: "You need to hold " + from.name + " to reach " + site.name + "." };
      if (!inSupply(state, from.id)) return { ok: false, reason: from.name + " is out of supply." };
      if (!state.ports || !state.ports[from.id]) return { ok: false, reason: "Establish a port on " + from.name + " before exploring " + site.name + "." };
      const held = state.sites && state.sites[site.id];
      if (held && held.ownerId === actor.id) return { ok: false, reason: "You already hold " + site.name + "." };
      if (from.forces < 1 || !units.takeOne(from.units)) return { ok: false, reason: "Exploration sends 1 unit from " + from.name + "." };
      if (from.id === actor.capital && from.forces < 2) return { ok: false, reason: "The capital keeps a garrison. Reinforce it before exploring." };
      if (spendable(state, actor).industry < sites.EXPLORE_COST) return { ok: false, reason: "Exploration costs " + sites.EXPLORE_COST + " industry. " + Math.max(0, spendable(state, actor).industry) + " remains." };
      if (held && held.ownerId) {
        const holder = state.countries[held.ownerId];
        if (!holder || holder.eliminated) return { ok: false, reason: "That ground has no holder." };
        if (sameFaction(state, actor.id, holder.id)) return { ok: false, reason: holder.name + " shares your allegiance and holds " + site.name + "." };
        if (!hostile(state, actor.id, holder.id)) return { ok: false, reason: "Not hostile to " + holder.name + ". Open hostilities before seizing " + site.name + "." };
      }
      return { ok: true };
    }
    if (action.type === "escort" || action.type === "reopen") {
      const lane = laneById(state, action.laneId);
      if (!lane) return { ok: false, reason: "That shipping lane is not on this map." };
      if (lane.status === "open") return { ok: false, reason: lane.name + " is already open." };
      const endA = state.territories[lane.a];
      const endB = state.territories[lane.b];
      const ownsA = !!(endA && endA.ownerId === actor.id);
      const ownsB = !!(endB && endB.ownerId === actor.id);
      if (!ownsA && !ownsB) return { ok: false, reason: "You need to hold one end of " + lane.name + "." };
      if (action.type === "reopen") {
        if (spendable(state, actor).influence < 2) return { ok: false, reason: "Reopening " + lane.name + " costs 2 influence. You have " + actor.influence + "." };
        const otherId = ownsA ? endB && endB.ownerId : endA && endA.ownerId;
        if (otherId && otherId !== actor.id && relation(state, actor.id, otherId) < 0) {
          return { ok: false, reason: "The other end of " + lane.name + " is hostile. Escort it, or settle the relation, before reopening it." };
        }
        return { ok: true };
      }
      if (escortCovers(state, lane, actor.id)) return { ok: false, reason: lane.name + " is already escorted for you." };
      const ends = [];
      if (ownsA) ends.push(endA);
      if (ownsB) ends.push(endB);
      const warship = ends.some(function (territory) {
        const stack = territory.units || {};
        return (stack.submarine | 0) + (stack.destroyer | 0) + (stack.carrier | 0) + (stack.battleship | 0) > 0;
      });
      if (!warship) return { ok: false, reason: "A submarine, destroyer, carrier, or battleship at your end of " + lane.name + " can escort it." };
      return { ok: true };
    }
    return { ok: false, reason: "Unknown order." };
  }

  function friendlyOwner(state, ownerId) {
    return function (id) {
      const territory = state.territories[id];
      return !!(territory && territory.ownerId === ownerId);
    };
  }

  function cleanSelection(raw) {
    const selection = {};
    if (!raw) return selection;
    Object.keys(raw).forEach(function (id) {
      const count = raw[id] | 0;
      if (count > 0 && units.byId[id]) selection[id] = count;
    });
    return selection;
  }

  function stackText(bag) {
    const parts = units.CATALOGUE.filter(function (spec) { return bag && bag[spec.id]; }).map(function (spec) {
      return spec.name + " " + bag[spec.id];
    });
    return parts.length ? parts.join(", ") : "none";
  }

  function stamp(state) {
    state.eventSeq = (state.eventSeq || 0) + 1;
    return state.eventSeq;
  }

  function resolveUnitCombat(input, rng) {
    const attackers = units.expand(input.attackers || {});
    const defenders = units.expand(input.defenders || {});
    const roller = rng || makeRandomRng();
    const provided = input.useProvidedRolls === true;
    function dieAt(list, index) {
      if (!provided) return roller.d6();
      if (!list || !validDie(list[index])) throw new Error("Combat dice must be whole numbers from 1 to 6.");
      return list[index];
    }
    const attackMod = input.attackModifiers || 0;
    const defenceMod = input.defenceModifiers || 0;
    const attackRolls = [];
    const defenceRolls = [];
    let attackHits = 0;
    let defenceHits = 0;
    attackers.forEach(function (spec, index) {
      const roll = dieAt(input.attackRolls, index);
      const need = Math.min(6, spec.attack + attackMod);
      const hit = need >= 1 && roll <= need;
      if (hit) attackHits += 1;
      attackRolls.push({ id: spec.id, name: spec.name, roll: roll, need: Math.max(need, 0), hit: hit });
    });
    defenders.forEach(function (spec, index) {
      const roll = dieAt(input.defenceRolls, index);
      const need = Math.min(6, spec.defence + defenceMod);
      const hit = need >= 1 && roll <= need;
      if (hit) defenceHits += 1;
      defenceRolls.push({ id: spec.id, name: spec.name, roll: roll, need: Math.max(need, 0), hit: hit });
    });
    const attackerLoss = units.removeHits(input.attackers || {}, defenceHits);
    const defenderLoss = units.removeHits(input.defenders || {}, attackHits);
    const attackersLeft = units.countOf(attackerLoss.units);
    const defendersLeft = units.countOf(defenderLoss.units);
    let outcome = "defender";
    if (attackersLeft > 0 && defendersLeft === 0) outcome = "attacker";
    else if (attackersLeft > 0) outcome = "exchange";
    return {
      attackRolls: attackRolls,
      defenceRolls: defenceRolls,
      attackRoll: attackRolls.length ? attackRolls[0].roll : 0,
      defenceRoll: defenceRolls.length ? defenceRolls[0].roll : 0,
      attackHits: attackHits,
      defenceHits: defenceHits,
      attackStrength: units.strengthOf(input.attackers || {}),
      defenceStrength: units.strengthOf(input.defenders || {}),
      attackModifiers: attackMod,
      defenceModifiers: defenceMod,
      attackTotal: attackHits,
      defenceTotal: defenceHits,
      outcome: outcome,
      attackersLeft: attackerLoss.units,
      defendersLeft: defenderLoss.units,
      attackerLoss: attackerLoss.lost,
      defenderLoss: defenderLoss.lost,
      modifierNotes: input.modifierNotes || []
    };
  }

  // Single combat resolver. Local play rolls here once. A server must pass
  // useProvidedRolls with dice it generated. This function never rerolls.
  function resolveCombat(input, rng) {
    if (input.attackers || input.defenders) return resolveUnitCombat(input, rng);
    let attackRoll;
    let defenceRoll;
    if (input.useProvidedRolls) {
      if (!validDie(input.attackRoll) || !validDie(input.defenceRoll)) {
        throw new Error("Combat dice must be whole numbers from 1 to 6.");
      }
      attackRoll = input.attackRoll;
      defenceRoll = input.defenceRoll;
    } else {
      const roller = rng || makeRandomRng();
      attackRoll = roller.d6();
      defenceRoll = roller.d6();
    }
    const attackModifiers = input.attackModifiers || 0;
    const defenceModifiers = input.defenceModifiers || 0;
    const attackTotal = input.attackStrength + attackRoll + attackModifiers;
    const defenceTotal = input.defenceStrength + defenceRoll + defenceModifiers;
    let outcome = "tie";
    if (attackTotal > defenceTotal) outcome = "attacker";
    else if (defenceTotal > attackTotal) outcome = "defender";
    return {
      attackRoll: attackRoll,
      defenceRoll: defenceRoll,
      attackStrength: input.attackStrength,
      defenceStrength: input.defenceStrength,
      attackModifiers: attackModifiers,
      defenceModifiers: defenceModifiers,
      attackTotal: attackTotal,
      defenceTotal: defenceTotal,
      outcome: outcome,
      modifierNotes: input.modifierNotes || []
    };
  }

  function combatInput(state, action) {
    const to = state.territories[action.toId];
    const rules = state.combatRules;
    const defender = state.countries[to.ownerId];
    const notes = [];
    let attackModifiers = rules.attackerBonus || 0;
    let defenceModifiers = 0;
    if (attackModifiers) notes.push("Era attack bonus +" + attackModifiers);
    const committed = units.strengthOf(cleanSelection(action.selection));
    if (rules.massAttackAt && committed >= rules.massAttackAt) {
      attackModifiers += rules.massAttackBonus || 0;
      notes.push("Mass commitment +" + (rules.massAttackBonus || 0));
    }
    const fortFactor = rules.fortFactor == null ? 1 : rules.fortFactor;
    const fort = Math.floor(to.defence * fortFactor);
    if (fort) notes.push("Fortification +" + fort);
    defenceModifiers += fort;
    if (!inSupply(state, to.id)) {
      const penalty = rules.oosPenalty || 1;
      defenceModifiers -= penalty;
      notes.push("Defender out of supply -" + penalty);
    }
    if (defender && defender.capital === to.id) {
      const bonus = rules.capitalBonus == null ? 1 : rules.capitalBonus;
      defenceModifiers += bonus;
      notes.push("Capital +" + bonus);
    }
    if (state.bases && state.bases[to.id]) {
      defenceModifiers += 1;
      notes.push("Base +1");
    }
    const attackerId = action.countryId || (state.engagement && state.engagement.countryId);
    const strike = researchOwned(state, attackerId, "strike") ? 1 : 0;
    if (strike) {
      attackModifiers += 1;
      notes.push(researchName(state, "strike") + " +1");
    }
    if (defender && researchOwned(state, defender.id, "screen")) {
      defenceModifiers += 1;
      notes.push(researchName(state, "screen") + " +1");
    }
    return {
      attackers: cleanSelection(action.selection),
      defenders: units.addTo({}, to.units),
      attackModifiers: attackModifiers,
      defenceModifiers: defenceModifiers,
      modifierNotes: notes,
      useProvidedRolls: action.useProvidedRolls === true,
      attackRolls: action.attackRolls,
      defenceRolls: action.defenceRolls
    };
  }

  function markTaken(state, ids) {
    const list = [];
    (ids || []).forEach(function (id) {
      if (id && list.indexOf(id) === -1) list.push(id);
    });
    if (!list.length) return;
    state.takenSeq = (state.takenSeq || 0) + 1;
    state.takenIds = list;
  }

  function conquer(state, victimId, conquerorId) {
    const victim = state.countries[victimId];
    const conqueror = state.countries[conquerorId];
    victim.eliminated = true;
    victim.industry = 0;
    victim.influence = 0;
    victim.control = "dormant";
    const transferred = [];
    const takenIds = [];
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (territory.ownerId !== victimId) return;
      territory.ownerId = conquerorId;
      territory.units = units.capStrength(territory.units, 2);
      units.deriveTerritory(territory);
      releaseWork(state, id);
      transferred.push(territory.name);
      takenIds.push(id);
    });
    if (transferred.length) {
      pushLog(state, {
        kind: "system",
        text: conqueror.name + " takes the rest of " + victim.name + ": " + transferred.join(", ") + "."
      });
    }
    return takenIds;
  }

  function rollPhrase(rolls) {
    if (!rolls || !rolls.length) return "no units rolled";
    return rolls.map(function (item) {
      return item.name + " " + item.roll + (item.hit ? " hit" : " miss") + " (needs " + item.need + ")";
    }).join(", ");
  }

  function battleManual(action, opts) {
    if (action && action.autoResolve === true) return false;
    if (opts && opts.fromAi && !(action && action.autoResolve === false)) return false;
    return true;
  }

  function sideOwner(engagement, side) {
    return side === "defender" ? engagement.defenderId : engagement.countryId;
  }

  function sideBag(engagement, side) {
    return side === "defender" ? engagement.defenders : engagement.attackers;
  }

  function humanChooses(state, engagement, side) {
    if (!engagement.manual) return false;
    const country = state.countries[sideOwner(engagement, side)];
    return !!(country && country.control === "human" && !country.inactive);
  }

  function retreatOptions(state, engagement, side="attacker") {
    const options = [];
    if (!engagement) return options;
    const owner=sideOwner(engagement,side);
    const types = Object.keys(sideBag(engagement,side) || {});
    if (!types.length) return options;
    const friendly = friendlyOwner(state, owner);
    const retreatIds = state.board ? state.board.ids : map.ids;
    retreatIds.forEach(function (id) {
      if (id === engagement.toId || id===state.front?.toId) return;
      if (!state.territories[id] || state.territories[id].ownerId !== owner) return;
      const routes = {};
      let cost = 0;
      for (let i = 0; i < types.length; i += 1) {
        const path = units.routePath(engagement.toId, id, types[i], friendly, undefined, state.board || null);
        if (!path) return;
        routes[types[i]] = path;
        if (path.distance > cost) cost = path.distance;
      }
      options.push({ id: id, name: state.territories[id].name, cost: cost, routes: routes });
    });
    return options;
  }

  function pickRetreat(engagement, options) {
    let best = options[0];
    options.forEach(function (option) {
      if (option.cost < best.cost) best = option;
      else if (option.cost === best.cost && option.id === engagement.fromId) best = option;
    });
    return best;
  }

  function syncDefenders(state, engagement) {
    const territory = state.territories[engagement.toId];
    territory.units = units.addTo({}, engagement.defenders);
    units.deriveTerritory(territory);
  }

  // Playback is transient. Never roll twice or put the display queue into a save.
  const observers=new WeakMap();
  function watchAiBattles(state,play,frames) {
    observers.set(state,frames);
    try { return play(); } finally { observers.delete(state); }
  }

  function publishBattle(state, summary, withRolls) {
    const engagement = state.engagement;
    const attacker = state.countries[engagement.countryId];
    const defender = state.countries[engagement.defenderId];
    const to = state.territories[engagement.toId];
    const from = state.territories[engagement.fromId];
    if (defender && defender.inactive && summary.indexOf("Forced defence") === -1) {
      summary += " Forced defence roll. " + defender.name + " is inactive and does not choose casualties.";
    }
    if (engagement.withdrawal) summary=engagement.withdrawal.text+" "+summary;
    engagement.summary = summary;
    state.combat = {
      attackRolls: engagement.attackRolls || [],
      defenceRolls: engagement.defenceRolls || [],
      attackRoll: engagement.attackRolls && engagement.attackRolls.length ? engagement.attackRolls[0].roll : 0,
      defenceRoll: engagement.defenceRolls && engagement.defenceRolls.length ? engagement.defenceRolls[0].roll : 0,
      attackHits: engagement.attackHits || 0,
      defenceHits: engagement.defenceHits || 0,
      attackModifiers: engagement.attackModifiers || 0,
      defenceModifiers: engagement.defenceModifiers || 0,
      modifierNotes: engagement.modifierNotes || [],
      toId: engagement.toId, fromId: engagement.fromId,
      faultline: !!engagement.faultline,
      support: (engagement.support || []).slice(),
      history: (engagement.history || []).slice(),
      withdrawal:engagement.withdrawal,
      retreatTo:engagement.retreatTo,
      attackersLeft: units.addTo({}, engagement.attackers),
      defendersLeft: units.addTo({}, engagement.defenders),
      attackerLoss: engagement.attackerLoss || {},
      defenderLoss: engagement.withdrawal?.side==="defender"?engagement.withdrawal.loss:engagement.defenderLoss || {},
      outcome: engagement.outcome || "round",
      round: engagement.round,
      status: engagement.status,
      summary: summary,
      attackerName: attacker.name,
      defenderName: defender.name,
      fromName: from.name,
      toName: to.name,
      kind: "battle",
      seq: stamp(state)
    };
    const rolls = withRolls === false ? "" : " Attack rolls: " + rollPhrase(engagement.attackRolls) + ". Defence rolls: " + rollPhrase(engagement.defenceRolls) + ". Hits " + (engagement.attackHits || 0) + " to " + (engagement.defenceHits || 0) + ".";
    const source = engagement.withdrawal ? " Retreat roll." : withRolls === false ? "" : (engagement.rollSource === "human" ? " Human roll." : " AI roll.");
    pushLog(state, { kind: "battle", text: "Round " + engagement.round + ". " + summary + rolls + source });
    if (state.combat) state.combat.rollSource = engagement.rollSource || "ai";
    const frames=observers.get(state);
    if (frames && engagement.aiDuel &&
        ["decision","done"].includes(engagement.status) && engagement.round) {
      // A retreat can settle the same round immediately after its decision.
      if (!engagement.withdrawal && frames.at(-1)?.status==="decision" && frames.at(-1).round===engagement.round) frames.pop();
      frames.push(state.combat);
    }
  }

  function closeBattle(state) {
    if (state.engagement?.clockPaused && state.clock) state.clock.deadline = Date.now() + state.clock.remaining * 1000;
    for (const id of [state.engagement?.fromId,state.engagement?.toId]) {
      const t=state.territories[id];
      if (t && state.board?.kind?.[id]==="sea" && !units.countOf(t.units)) t.ownerId="open";
    }
    state.engagement = null;
    if (state.mode === "timeline") state.phase = "simulation";
    else if (state.afterBattle && PHASES.indexOf(state.afterBattle) !== -1) state.phase = state.afterBattle;
    else state.phase = "combatMove";
  }

  function finishRound(state) {
    const engagement = state.engagement;
    const to = state.territories[engagement.toId];
    const attacker = state.countries[engagement.countryId];
    const defender = state.countries[engagement.defenderId];
    syncDefenders(state, engagement);
    units.deriveTerritory(state.territories[engagement.fromId]);
    let lostNote = (units.countOf(engagement.attackerLoss) ? " " + attacker.name + " loses " + stackText(engagement.attackerLoss) + "." : "") +
      (units.countOf(engagement.defenderLoss) ? " " + defender.name + " loses " + stackText(engagement.defenderLoss) + "." : "");
    if (!units.countOf(engagement.attackers)) {
      engagement.outcome = "defender";
      engagement.status = "done";
      publishBattle(state, defender.name + " holds " + to.name + "." + lostNote);
      closeBattle(state);
      return;
    }
    if (!units.countOf(engagement.defenders)) {
      const parts = splitDomains(engagement.attackers);
      if (state.board?.kind?.[to.id]==="sea" && units.countOf(parts.sea)) {
        to.ownerId=attacker.id;
        to.units=units.addTo({},engagement.attackers);
        units.deriveTerritory(to);
        rememberMoved(state,to.id,to.units);
        engagement.outcome="attacker";
        engagement.status="done";
        publishBattle(state,attacker.name+" controls "+to.name+" with "+stackText(to.units)+"."+lostNote);
        closeBattle(state);
        return;
      }
      if (!units.countOf(parts.land)) {
        const options = retreatOptions(state, engagement);
        if (options.length) {
          finishRetreat(state, pickRetreat(engagement, options).id);
          pushLog(state, { kind: "battle", text: "Ships and aircraft cannot occupy " + to.name + " alone, so the survivors retreat." });
          return;
        }
        engagement.attackers = {};
        engagement.outcome = "defender";
        engagement.status = "done";
        publishBattle(state, defender.name + " holds " + to.name + ". Ships and aircraft cannot occupy a land theatre alone." + lostNote);
        closeBattle(state);
        return;
      }
      const capitalFell = defender.capital === to.id;
      to.ownerId = attacker.id;
      to.units = units.addTo({}, parts.land);
      if (units.countOf(parts.air)) to.units = units.addTo(to.units, parts.air);
      if (units.countOf(parts.sea)) {
        if (sites.coastal(to.id)) to.units = units.addTo(to.units, parts.sea);
        else lostNote += " Sea units could not base inland and are lost.";
      }
      to.defence = Math.max(0, to.defence - 1);
      units.deriveTerritory(to);
      releaseWork(state, to.id);
      let summary = attacker.name + " takes " + to.name + " with " + stackText(to.units) + "." + lostNote;
      if (capitalFell) {
        summary += " " + defender.name + " is conquered.";
        const rest = conquer(state, defender.id, attacker.id) || [];
        markTaken(state, [to.id].concat(rest));
      } else markTaken(state, [to.id]);
      engagement.outcome = "attacker";
      engagement.status = "done";
      publishBattle(state, summary);
      closeBattle(state);
      return;
    }
    if (!engagement.faultline) {
      engagement.faultline = true;
      pushLog(state, {kind:"battle", text:"A Faultline has formed in " + to.name + ". Both sides can now call for support."});
    }
    engagement.outcome = "round";
    engagement.status = "decision";
    publishBattle(state, "Both sides still have units in " + to.name + ". " + attacker.name + " has " + stackText(engagement.attackers) + ". " + defender.name + " has " + stackText(engagement.defenders) + "." + lostNote);
  }

  function commitCasualty(state, side, picked) {
    const engagement = state.engagement;
    if (side === "defender") {
      engagement.defenders = picked.units;
      engagement.defenderLoss = units.addTo(engagement.defenderLoss, picked.lost);
      if (units.countOf(picked.lost)) state.territories[engagement.toId].damaged = true;
    } else {
      engagement.attackers = picked.units;
      engagement.attackerLoss = units.addTo(engagement.attackerLoss, picked.lost);
    }
    if (units.countOf(picked.lost)) {
      const who = state.countries[sideOwner(engagement, side)];
      const where = state.territories[engagement.toId];
      noteLedger(state, who ? who.id : "", {
        kind: "loss",
        delta: 0,
        text: stackText(picked.lost) + " lost in " + (where ? where.name : "the battle")
      });
    }
    syncDefenders(state, engagement);
  }

  function applyNextCasualty(state, auto = false) {
    const engagement = state.engagement;
    while (engagement.casualtyQueue && engagement.casualtyQueue.length) {
      const side = engagement.casualtyQueue[0];
      const hits = side === "defender" ? engagement.attackHits : engagement.defenceHits;
      const bag = sideBag(engagement, side);
      if (!auto && humanChooses(state, engagement, side) && units.countOf(bag) > 0 && hits > 0) {
        engagement.status = "casualties";
        engagement.pending = { side: side, hits: hits, must: Math.min(hits, units.countOf(bag)) };
        state.phase = "battle";
        const who = state.countries[sideOwner(engagement, side)];
        publishBattle(state, who.name + " chooses " + engagement.pending.must + (engagement.pending.must === 1 ? " casualty." : " casualties."));
        return;
      }
      commitCasualty(state, side, units.removeHits(bag, hits));
      engagement.casualtyQueue.shift();
    }
    engagement.pending = null;
    finishRound(state);
  }

  // Build the choices from live board state. A selection is only charged on a roll.
  // Theatre-scale terrain, not a claim of exact local topography.
  function battleTerrain(state,id) {
    const sea=state.board?.kind?.[id]==="sea";
    let key="plains";
    if (sea) key=["channel","irish-sea","american-coast","mediterranean"].includes(id)?"strait":id==="caribbean"?"islands":"ocean";
    else if (["balkans","scandinavia","cashtown","chambersburg","india","spain"].includes(id)) key="ridge";
    else if (["british-isles","japan","oceania","england","ireland","cuba"].includes(id)) key="islands";
    else if (["north-africa","middle-east"].includes(id)) key="desert";
    else if (["russia","subsahara","vietnam","hanoi","china"].includes(id)) key="woods";
    else if (["gettysburg","france","germany","flanders","saigon","westminster"].includes(id)) key="town";
    if(eraOf(state)?.terrain) key=eraOf(state).terrain;
    const [name,side,order]={
      plains:["Open country","attacker","Open ground"],
      ridge:["High ground","defender","Ridge cover"],
      islands:["Island approaches","defender","Island shelter"],
      desert:["Desert","attacker","Clear horizon"],
      woods:["Woodland","defender","Forest cover"],
      town:["Town & fields","defender","Town cover"],
      strait:["Narrow waters","defender","Channel shelter"],
      ocean:["Open sea","attacker","Fair wind"]
    }[key];
    return {key,name,side,order,sea};
  }

  function battleChoices(state, side) {
    const e = state.engagement;
    if (!e || !["attacker","defender"].includes(side) || !["awaitRoll","decision"].includes(e.status)) return [];
    const owner = state.countries[sideOwner(e,side)];
    const options = [{id:"hold", label:"Hold · no cost"}];
    if (!owner || owner.inactive || owner.eliminated || owner.control === "dormant") return options;
    const terrain=battleTerrain(state,e.toId);
    if (side===terrain.side && !e.terrainUsed)
      options.push({id:"terrain",label:terrain.order+" · +1 to hit · free once",cost:0});
    const rival=sideOwner(e,side==="attacker" ? "defender" : "attacker");
    const pact=pactFor(state,owner.id);
    if (pact?.active && pact.target===rival && !pact.used.includes(owner.id)) {
      options.push({id:"pact",label:"Pact guard · −1 to enemy hit thresholds · free once",cost:0});
    }
    if (spendable(state,owner).industry >= 2) {
      options.push({id:"press", label:"Press · +1 to own hit thresholds · 2 industry", cost:2});
      options.push({id:"guard", label:"Guard · −1 to enemy hit thresholds · 2 industry", cost:2});
    }
    if (e.round < 1 || e.status !== "decision") return options;
    const narrow=["ridge","woods","strait"].includes(terrain.key);
    for (const id of neighboursOf(e.toId,state)) {
      const t=state.territories[id];
      if (!t || id===e.toId || id===state.front?.toId || t.ownerId!==owner.id || !inSupply(state,id) ||
          state.orderQueue?.some(a=>a.fromId===id)) continue;
      const ready=readyUnits(state,t);
      const reserve=domainCounts(t.units);
      for (const unitId of Object.keys(ready)) {
        const spec=units.byId[unitId];
        if (!spec) continue;
        if (spec.domain==="air") {
          if (terrain.sea && !sideBag(e,side).carrier) continue;
        } else {
          if (terrain.sea !== (spec.domain==="sea")) continue;
          if (!terrain.sea && (reserve.land<2 || seaLink(state,id,e.toId))) continue;
          if (terrain.sea && state.board.kind[id]==="sea" && reserve.sea<2) continue;
          if (narrow && e.support?.some(c=>c.side===side && c.round===e.round && units.byId[c.unitId]?.domain!=="air")) continue;
        }
        if (!canTravel(state,id,e.toId,unitId,{[unitId]:1},friendlyOwner(state,owner.id)).ok) continue;
        options.push({id:"join:"+id+":"+unitId,fromId:id,unitId,
          label:"Bring 1 "+spec.name+" from "+t.name+" · "+(units.countOf(t.units)-1)+" stay"});
      }
    }
    return options;
  }

  function chooseBattlePlan(state,side,auto) {
    const e = state.engagement;
    const choices = battleChoices(state,side);
    const owner = state.countries[sideOwner(e,side)];
    if (!owner || owner.inactive || !choices.length) return "hold";
    const own = units.countOf(sideBag(e,side));
    const enemy = units.countOf(sideBag(e,side === "attacker" ? "defender" : "attacker"));
    const help = choices.find(c => c.fromId);
    if (help && (own <= enemy || owner.doctrine === "offensive")) return help.id;
    if (!auto && e.round>0 && choices.some(c=>c.id==="terrain")) return "terrain";
    // Automated human rounds never spend the player's treasury.
    if (auto || e.round === 0 || own > enemy || owner.industry < 4) return "hold";
    const tactic = owner.doctrine === "defensive" ? "guard" : "press";
    return choices.some(c => c.id === tactic) ? tactic : "hold";
  }

  // Forecast the two pools without spending industry, moving pieces or consuming dice.
  function battlePools(state,plans) {
    const e=state.engagement;
    if (!e || e.pending) return null;
    const pools={attacker:{bag:{...e.attackers},mod:0},defender:{bag:{...e.defenders},mod:0}};
    for (const side of ["attacker","defender"]) {
      const owner=state.countries[sideOwner(e,side)];
      const id=owner.control==="ai" ? chooseBattlePlan(state,side,false) : plans?.[side];
      const pick=battleChoices(state,side).find(c=>c.id===id);
      if (!pick) continue;
      const pool=pools[side];
      if (pick.fromId) {
        pool.join=pick.unitId;
        pool.bag[pick.unitId]=(pool.bag[pick.unitId]||0)+1;
      } else if (id==="press" || id==="terrain") pool.mod++;
      else if (id==="guard" || id==="pact") pools[side==="attacker"?"defender":"attacker"].mod--;
    }
    if (e.aid) pools[e.aid].mod++;
    const input=combatInput(state,{toId:e.toId,selection:pools.attacker.bag});
    pools.attacker.mod+=input.attackModifiers;
    pools.defender.mod+=input.defenceModifiers;
    return pools;
  }

  function prepareRound(state,action) {
    const e = state.engagement;
    const mods = {attacker:0,defender:0,notes:[]};
    if (e.aid) {
      mods[e.aid]++;
      mods.notes.push("Pact support +1 for "+e.aid);
      delete e.aid;
    }
    ["attacker","defender"].forEach(function (side) {
      const owner = state.countries[sideOwner(e,side)];
      const ai = owner.control === "ai";
      const id = ai ? (action?.useProvidedRolls ? "hold" : chooseBattlePlan(state,side,false)) :
        action?.type === "autoRound" ? chooseBattlePlan(state,side,true) : action?.plans?.[side];
      if (!id || id === "hold") return;
      const choice = battleChoices(state,side).find(c => c.id === id);
      if (!choice) return;
      let note;
      if (choice.fromId) {
        const source = state.territories[choice.fromId];
        const one = {[choice.unitId]:1};
        recordJourney(state,{type:"support",countryId:owner.id,fromId:source.id,toId:e.toId,selection:one},true);
        source.units = units.subtractFrom(source.units,one);
        units.deriveTerritory(source);
        if (side === "defender") {
          e.defenders = units.addTo(e.defenders,one);
          syncDefenders(state,e);
        } else e.attackers = units.addTo(e.attackers,one);
        e.support = e.support || [];
        e.support.push({side:side, round:e.round+1, fromId:source.id, unitId:choice.unitId});
        note = owner.name + " draws 1 " + units.byId[choice.unitId].name + " from " + source.name;
      } else if (id==="terrain") {
        e.terrainUsed=true;
        mods[side]++;
        note=owner.name+" uses "+battleTerrain(state,e.toId).order+" (+1)";
      } else if (id==="pact") {
        pactFor(state,owner.id).used.push(owner.id);
        mods[side==="attacker" ? "defender" : "attacker"]-=1;
        note=owner.name+" calls in Pact guard (opponent −1)";
      } else {
        owner.industry -= choice.cost;
        const other = side === "attacker" ? "defender" : "attacker";
        if (id === "press") mods[side] += 1;
        else mods[other] -= 1;
        note = owner.name + (id === "press" ? " presses (+1)" : " guards (opponent −1)") + " for 2 industry";
        noteLedger(state,owner.id,{kind:"battle",delta:-2,text:note});
      }
      mods.notes.push(note);
      pushLog(state,{kind:"battle",countryId:owner.id,text:state.territories[e.toId].name + " · Round " + (e.round+1) + ". " + note + "."});
    });
    return mods;
  }

  function playRound(state, action, rng) {
    const engagement = state.engagement;
    const mods = prepareRound(state,action);
    engagement.round += 1;
    engagement.attackerLoss = {};
    engagement.defenderLoss = {};
    const input = combatInput(state, {
      toId: engagement.toId,
      selection: engagement.attackers,
      useProvidedRolls: !!(action && action.useProvidedRolls),
      attackRolls: action && action.attackRolls,
      defenceRolls: action && action.defenceRolls
    });
    input.attackModifiers += mods.attacker;
    input.defenceModifiers += mods.defender;
    input.modifierNotes.push(...mods.notes);
    input.attackers = units.addTo({}, engagement.attackers);
    input.defenders = units.addTo({}, engagement.defenders);
    const resolved = resolveCombat(input, rng);
    engagement.attackRolls = resolved.attackRolls;
    engagement.defenceRolls = resolved.defenceRolls;
    engagement.attackHits = resolved.attackHits;
    engagement.defenceHits = resolved.defenceHits;
    engagement.attackModifiers = resolved.attackModifiers;
    engagement.defenceModifiers = resolved.defenceModifiers;
    engagement.modifierNotes = resolved.modifierNotes;
    engagement.history = (engagement.history || []).slice(-39);
    engagement.history.push({round:engagement.round, attackHits:resolved.attackHits, defenceHits:resolved.defenceHits,
      orders:mods.notes, attackCount:units.countOf(engagement.attackers), defenceCount:units.countOf(engagement.defenders)});
    engagement.casualtyQueue = [];
    if (resolved.attackHits > 0 && units.countOf(engagement.defenders)) engagement.casualtyQueue.push("defender");
    if (resolved.defenceHits > 0 && units.countOf(engagement.attackers)) engagement.casualtyQueue.push("attacker");
    applyNextCasualty(state, action.autoCasualties === true);
  }

  // The side staying in place alone rolls. Round tactics and queued reinforcements have expired.
  function withdraw(state,side,toId,rng) {
    const e=state.engagement;
    const defending=side==="defender";
    const owner=state.countries[sideOwner(e,side)];
    const staying=state.countries[defending?e.countryId:e.defenderId];
    const input=combatInput(state,{toId:e.toId,selection:e.attackers});
    input.attackers=defending?e.attackers:{};
    input.defenders=defending?{}:e.defenders;
    const roll=resolveCombat(input,rng);
    const hits=defending?roll.attackHits:roll.defenceHits;
    e.attackerLoss={}; e.defenderLoss={};
    e.modifierNotes=input.modifierNotes;
    e.rollSource="ai";
    for (const field of ["attackRolls","defenceRolls","attackHits","defenceHits","attackModifiers","defenceModifiers"]) e[field]=roll[field];
    commitCasualty(state,side,units.removeHits(sideBag(e,side),hits));
    const survivors=sideBag(e,side);
    const count=units.countOf(survivors);
    const dest=state.territories[toId];
    const loss=units.countOf(e[side+"Loss"]);
    const text=staying.name+" gets one unanswered roll. "+owner.name+" loses "+loss+
      (count?" and retreats to "+dest.name+" with "+stackText(survivors)+".":". No pieces escape.");
    e.withdrawal={side,text,loss:e[side+"Loss"],survivors:units.addTo({},survivors)};
    if (count) {
      e.retreatTo=toId;
      recordJourney(state,{type:"retreat",countryId:owner.id,fromId:e.toId,toId,selection:survivors},true);
      dest.units=units.addTo(dest.units,survivors);
      rememberMoved(state,toId,survivors);
      units.deriveTerritory(dest);
    }
    units.deriveTerritory(state.territories[e.fromId]);
    if (defending) {
      e.defenders={};
      e.defenderLoss={};
      finishRound(state);
      return;
    }
    e.outcome=count?"retreat":"defender";
    e.status="done";
    publishBattle(state,staying.name+" holds "+state.territories[e.toId].name+".");
    closeBattle(state);
  }

  function finishRetreat(state, toId) {
    const engagement = state.engagement;
    const dest = state.territories[toId];
    recordJourney(state,{type:"retreat",countryId:engagement.countryId,fromId:engagement.toId,toId,selection:engagement.attackers},true);
    dest.units = units.addTo(dest.units, engagement.attackers);
    rememberMoved(state, toId, engagement.attackers);
    units.deriveTerritory(dest);
    units.deriveTerritory(state.territories[engagement.fromId]);
    syncDefenders(state, engagement);
    engagement.outcome = "retreat";
    engagement.status = "done";
    engagement.retreatTo = toId;
    publishBattle(state, state.countries[engagement.countryId].name + " retreats to " + dest.name + " with " + stackText(engagement.attackers) + ".", false);
    closeBattle(state);
  }

  function loseStranded(state) {
    const engagement = state.engagement;
    const defender = state.countries[engagement.defenderId];
    const to = state.territories[engagement.toId];
    engagement.attackers = {};
    engagement.outcome = "defender";
    engagement.status = "done";
    publishBattle(state, defender.name + " holds " + to.name + ". The attackers had no legal retreat after " + engagement.round + " rounds, so those units are lost.", false);
    closeBattle(state);
  }

  function driveEngagement(state, rng) {
    let guard = 0;
    while (state.engagement && guard < 12) {
      guard += 1;
      const engagement = state.engagement;
      if (engagement.status === "casualties" && engagement.pending) {
        const pending = engagement.pending;
        commitCasualty(state, pending.side, units.removeHits(sideBag(engagement, pending.side), pending.hits));
        engagement.casualtyQueue.shift();
        engagement.pending = null;
        applyNextCasualty(state);
        continue;
      }
      if (state.engagement.status === "awaitRoll") {
        state.engagement.rollSource = "ai";
        playRound(state, {}, rng);
        continue;
      }
      if (!state.engagement || state.engagement.status !== "decision") break;
      const atk = units.strengthOf(state.engagement.attackers);
      const def = units.strengthOf(state.engagement.defenders);
      const options = retreatOptions(state, state.engagement);
      if (atk >= def && state.engagement.round < 8) {
        state.engagement.rollSource = "ai";
        playRound(state, {}, rng);
        continue;
      }
      if (options.length) {
        withdraw(state,"attacker",pickRetreat(state.engagement, options).id,rng);
        break;
      }
      if (state.engagement.round < 8) {
        state.engagement.rollSource = "ai";
        playRound(state, {}, rng);
        continue;
      }
      loseStranded(state);
      break;
    }
  }

  function battleOrderLegal(state, action) {
    const engagement = state.engagement;
    if (!engagement) return { ok: false, reason: "No battle is open." };
    if (state.seats && state.seats.role === "spectator") return { ok: false, reason: "Spectators watch. They cannot direct a battle." };
    if (action.type === "autoRound") {
      const participant = ["attacker","defender"].some(side => sideOwner(engagement,side) === action.countryId && humanChooses(state,engagement,side));
      return participant && !engagement.rolling && ["awaitRoll","decision","casualties"].includes(engagement.status)
        ? {ok:true} : {ok:false, reason:"Only a participating player can delegate a round."};
    }
    if (action.type === "casualties") {
      if (engagement.status !== "casualties" || !engagement.pending) return { ok: false, reason: "No casualty choice is waiting." };
      if (action.countryId !== sideOwner(engagement, engagement.pending.side)) return { ok: false, reason: "That country does not choose these casualties." };
      const selection = cleanSelection(action.selection);
      if (units.countOf(selection) !== engagement.pending.must) return { ok: false, reason: "Choose exactly " + engagement.pending.must + " units to lose." };
      if (!units.subtractFrom(sideBag(engagement, engagement.pending.side), selection)) return { ok: false, reason: "Those units are not in the battle." };
      return { ok: true };
    }
    const defendingRetreat=action.type==="retreat" && action.countryId===engagement.defenderId && humanChooses(state,engagement,"defender");
    if (!defendingRetreat && action.countryId !== engagement.countryId) return { ok: false, reason: "Only the attacker can continue or auto-resolve." };
    if (action.type === "autoResolve") return { ok: true };
    if (action.type === "rollBattle" || action.type === "continueBattle") {
      if (action.plans) {
        for (const side of Object.keys(action.plans)) {
          if (!["attacker","defender"].includes(side) || !humanChooses(state,engagement,side) ||
              !battleChoices(state,side).some(c => c.id === action.plans[side])) {
            return {ok:false, reason:"That battle order is unavailable. Check supply, available industry and the units left behind."};
          }
        }
      }
      if (engagement.rolling) return { ok: false, reason: "That roll is already being resolved." };
      if (engagement.status !== "awaitRoll" && engagement.status !== "decision") {
        return { ok: false, reason: "Resolve the casualties before the next roll." };
      }
      return { ok: true };
    }
    if (engagement.status !== "decision") return { ok: false, reason: "Resolve the casualties before the next order." };
    if (action.type === "retreat") {
      const match = retreatOptions(state, engagement,defendingRetreat?"defender":"attacker").filter(function (option) { return option.id === action.toId; })[0];
      if (!match) {
        const name = state.territories[action.toId] ? state.territories[action.toId].name : "that theatre";
        return { ok: false, reason: "Those units have no legal retreat to " + name + "." };
      }
      return { ok: true };
    }
    return { ok: false, reason: "Unknown battle order." };
  }

  function applyAttack(state, action, rng, opts) {
    const from = state.territories[action.fromId];
    const to = state.territories[action.toId];
    const attacker = state.countries[action.countryId];
    const defender = state.countries[to.ownerId];
    const selection = cleanSelection(action.selection);
    recordJourney(state,action);
    from.units = units.subtractFrom(from.units, selection);
    units.deriveTerritory(from);
    from.damaged = true;
    state.afterBattle = state.mode === "timeline" ? "simulation" : "combatMove";
    state.engagement = {
      fromId: from.id,
      toId: to.id,
      countryId: attacker.id,
      defenderId: defender.id,
      aiDuel: attacker.control==="ai" && defender.control==="ai",
      attackers: selection,
      defenders: units.addTo({}, to.units),
      round: 0,
      status: "round",
      pending: null,
      casualtyQueue: [],
      attackerLoss: {},
      defenderLoss: {},
      attackRolls: [],
      defenceRolls: [],
      manual: battleManual(action, opts),
      rolling: false,
      rollSource: null,
      outcome: null
    };
    state.phase = "battle";
    const defend = opts?.interactive && opts.fromAi && defender.control === "human" && !defender.inactive && state.seats.role === "player";
    if (defend) state.engagement.manual = true;
    if (defend || holdForHumanRoll(state, action, opts)) {
      if (state.mode === "turn" && state.settings.clockEnabled && attacker.control === "human" && state.clock) {
        state.engagement.clockPaused = true;
        state.clock.deadline = null;
      }
      state.engagement.status = "awaitRoll";
      announceAwait(state);
      return;
    }
    state.engagement.rollSource = "ai";
    playRound(state, action, rng);
    if (state.engagement && !state.engagement.manual) driveEngagement(state, rng);
  }

  function holdForHumanRoll(state, action, opts) {
    if (!battleManual(action, opts)) return false;
    if (opts && opts.fromAi) return false;
    const attacker = state.countries[action.countryId];
    return !!(attacker && attacker.control === "human" && !attacker.inactive);
  }

  function announceAwait(state) {
    const engagement = state.engagement;
    const input = combatInput(state, { toId: engagement.toId, selection: engagement.attackers });
    engagement.attackModifiers = input.attackModifiers;
    engagement.defenceModifiers = input.defenceModifiers;
    engagement.modifierNotes = input.modifierNotes;
    engagement.attackRolls = [];
    engagement.defenceRolls = [];
    const attacker = state.countries[engagement.countryId];
    const defender = state.countries[engagement.defenderId];
    const to = state.territories[engagement.toId];
    const from = state.territories[engagement.fromId];
    const notes = input.modifierNotes.length ? input.modifierNotes.join(". ") : "No modifiers";
    engagement.summary = attacker.name + " is ready to fight in " + to.name + ". No dice have been rolled.";
    state.combat = {
      kind: "battle",
      awaitingRoll: true,
      status: "awaitRoll",
      attackRolls: [],
      defenceRolls: [],
      attackHits: 0,
      defenceHits: 0,
      attackModifiers: input.attackModifiers,
      defenceModifiers: input.defenceModifiers,
      modifierNotes: input.modifierNotes.slice(),
      withdrawal:engagement.withdrawal,
      retreatTo:engagement.retreatTo,
      attackersLeft: units.addTo({}, engagement.attackers),
      defendersLeft: units.addTo({}, engagement.defenders),
      attackerLoss: {},
      defenderLoss: {},
      outcome: "await",
      round: 0,
      summary: engagement.summary,
      attackerName: attacker.name,
      defenderName: defender.name,
      fromName: from.name,
      toName: to.name,
      rollSource: null,
      seq: stamp(state)
    };
    pushLog(state, {
      kind: "battle",
      text: "Battle is open in " + to.name + ". " + attacker.name + " (" + stackText(engagement.attackers) + ") against " + defender.name + " (" + stackText(engagement.defenders) + "). " + notes + ". Dice wait for a human roll."
    });
  }

  function markRollSource(state, opts) {
    const engagement = state.engagement;
    if (!engagement) return;
    const attacker = state.countries[engagement.countryId];
    const human = attacker && attacker.control === "human" && !attacker.inactive && !(opts && opts.fromAi);
    engagement.rollSource = human ? "human" : "ai";
  }

  function requestRoll(state, action, rng, opts) {
    const engagement = state.engagement;
    engagement.rolling = true;
    markRollSource(state, opts);
    playRound(state, action, rng);
    if (state.engagement) state.engagement.rolling = false;
  }

  function applyBattleOrder(state, action, rng, opts) {
    const engagement = state.engagement;
    if (action.type === "casualties") {
      const side = engagement.pending.side;
      const selection = cleanSelection(action.selection);
      commitCasualty(state, side, { units: units.subtractFrom(sideBag(engagement, side), selection), lost: selection });
      engagement.casualtyQueue.shift();
      engagement.pending = null;
      applyNextCasualty(state);
      if (state.engagement && !state.engagement.manual) driveEngagement(state, rng);
      return;
    }
    if (action.type === "autoResolve") {
      engagement.manual = false;
      driveEngagement(state, rng);
      return;
    }
    if (action.type === "continueBattle" || action.type === "rollBattle") {
      requestRoll(state, action, rng, opts);
      return;
    }
    if (action.type === "retreat") withdraw(state,action.countryId===engagement.defenderId?"defender":"attacker",action.toId,rng);
  }

  function changeAllegiance(state, targetId, factionId, because) {
    const target = state.countries[targetId];
    const before = target.factionId;
    target.factionId = factionId;
    rebuildRelationsFor(state, targetId);
    pushLog(state, {
      kind: "diplomacy",
      text: target.name + " leaves " + factionName(state, before) + " and joins " + factionName(state, factionId) + ". " + (because || "")
    });
  }

  function applyOpenHostilities(state, action) {
    const actor = state.countries[action.countryId];
    const target = state.countries[action.targetCountryId];
    actor.influence -= 1;
    let joined = "";
    if (!isWarFaction(state, target.factionId) && isWarFaction(state, actor.factionId)) {
      const join = opposingFaction(state, actor.id);
      if (join) {
        target.factionId = join;
        rebuildRelationsFor(state, target.id);
        joined = target.name + " leaves non-alignment and joins " + factionName(state, join) + ".";
      }
    }
    setRelation(state, actor.id, target.id, -2);
    const text = actor.name + " opens hostilities with " + target.name + "." + (joined ? " " + joined : "");
    pushLog(state, { kind: "diplomacy", text: text });
    state.diplomacy = {
      kind: "hostilities",
      seq: stamp(state),
      success: true,
      summary: text,
      from: target.factionId,
      to: target.factionId
    };
  }

  function applyAllegiance(state, action, rng) {
    const actor = state.countries[action.countryId];
    const target = state.countries[action.targetCountryId];
    actor.influence -= 2;
    const rel = relation(state, actor.id, target.id);
    const diplomatic = actor.profile === "diplomatic" ? 1 : 0;
    const proposed = action.proposedFactionId;
    let attackRoll;
    let defenceRoll;
    if (action.useProvidedRolls) {
      if (!validDie(action.attackRoll) || !validDie(action.defenceRoll)) {
        throw new Error("Diplomacy dice must be whole numbers from 1 to 6.");
      }
      attackRoll = action.attackRoll;
      defenceRoll = action.defenceRoll;
    } else {
      const roller = rng || makeRandomRng();
      attackRoll = roller.d6();
      defenceRoll = roller.d6();
    }
    const persuasion = 2 + rel + attackRoll + diplomatic;
    const advantage = Math.max(0, Math.min(3, Math.round((totalForces(state, target.id) - totalForces(state, actor.id)) / 4)));
    const targetFaction = factionById(state, target.factionId);
    const warBond = targetFaction && targetFaction.war && proposed !== target.factionId ? 2 : 0;
    const resistance = target.loyalty + defenceRoll + advantage + warBond;
    const notes = ["Spent influence +2", "Relation " + rel];
    if (diplomatic) notes.push("Diplomatic profile +1");
    if (advantage) notes.push("Target strength +" + advantage + " resistance");
    if (warBond) notes.push("Leaving a war alliance +" + warBond + " resistance");
    const success = persuasion > resistance;
    const summary = success
      ? target.name + " accepts. Persuasion " + persuasion + " against resistance " + resistance + "."
      : target.name + " refuses. Persuasion " + persuasion + " against resistance " + resistance + ". The influence is spent.";
    if (success) changeAllegiance(state, target.id, proposed, summary);
    else pushLog(state, { kind: "diplomacy", text: actor.name + " proposes that " + target.name + " join " + factionName(state, proposed) + ". " + summary });
    state.diplomacy = {
      kind: "allegiance",
      seq: stamp(state),
      success: success,
      summary: summary,
      attackRoll: attackRoll,
      defenceRoll: defenceRoll,
      persuasion: persuasion,
      resistance: resistance,
      notes: notes,
      actorName: actor.name,
      targetName: target.name,
      from: success ? proposed : target.factionId,
      proposed: proposed,
      proposedName: factionName(state, proposed)
    };
  }

  function ensureWorks(state) {
    state.ports = state.ports && typeof state.ports === "object" ? state.ports : {};
    state.bases = state.bases && typeof state.bases === "object" ? state.bases : {};
    const next = {};
    sites.list.forEach(function (site) {
      const held = state.sites && state.sites[site.id];
      const ownerId = held && held.ownerId && state.countries[held.ownerId] ? held.ownerId : null;
      next[site.id] = {
        ownerId: ownerId,
        install: ownerId && (held.install === "port" || held.install === "base") ? held.install : null,
        garrison: ownerId && held.garrison > 0 ? held.garrison | 0 : 0
      };
    });
    state.sites = next;
    Object.keys(state.ports).forEach(function (id) {
      if (!state.ports[id] || !state.territories[id]) delete state.ports[id];
    });
    Object.keys(state.bases).forEach(function (id) {
      if (!state.bases[id] || !state.territories[id]) delete state.bases[id];
    });
    return state;
  }

  function releaseWork(state, territoryId) {
    const territory = state.territories[territoryId];
    if (!territory) return;
    const hadPort = !!(state.ports && state.ports[territoryId]);
    const hadBase = !!(state.bases && state.bases[territoryId]);
    if (hadPort) delete state.ports[territoryId];
    if (hadBase) delete state.bases[territoryId];
    const dropped = [];
    if (hadPort && state.sites) {
      sites.list.forEach(function (site) {
        if (site.gateway !== territoryId) return;
        const held = state.sites[site.id];
        if (!held || !held.ownerId) return;
        dropped.push(site.name);
        held.ownerId = null;
        held.install = null;
        held.garrison = 0;
      });
    }
    if (!hadPort && !hadBase && !dropped.length) return;
    const bits = [];
    if (hadPort) bits.push("the port");
    if (hadBase) bits.push("the base");
    let text = territory.name + " loses " + bits.join(" and ") + ".";
    if (dropped.length) text += " " + dropped.join(", ") + " return to unclaimed ground. Their garrisons are lost.";
    pushLog(state, { kind: "system", text: text });
  }

  function applyPort(state, action, opts) {
    const territory = state.territories[action.territoryId];
    const actor = state.countries[action.countryId];
    actor.industry -= sites.PORT_COST;
    noteLedger(state, actor.id, { kind: "spend", delta: -sites.PORT_COST, text: "Port on " + territory.name });
    state.ports[territory.id] = true;
    const opened = sites.forGateway(territory.id).map(function (site) { return site.name; });
    pushLog(state, {
      kind: opts.fromAi ? "ai" : "player",
      text: actor.name + " establishes a port on " + territory.name + ". It adds 1 industry while supplied" + (opened.length ? " and opens " + opened.join(", ") : "") + "." + (action.blurb ? " " + action.blurb : "")
    });
  }

  function applyBase(state, action, opts) {
    const territory = state.territories[action.territoryId];
    const actor = state.countries[action.countryId];
    actor.industry -= sites.BASE_COST;
    noteLedger(state, actor.id, { kind: "spend", delta: -sites.BASE_COST, text: "Base on " + territory.name });
    state.bases[territory.id] = true;
    pushLog(state, {
      kind: opts.fromAi ? "ai" : "player",
      text: actor.name + " establishes a base on " + territory.name + ". It adds +1 defence in battle and is lost if the theatre falls." + (action.blurb ? " " + action.blurb : "")
    });
  }

  function resourceLine(site) {
    if (site.resource === "oil") return "Oil pays " + site.yield + " industry";
    if (site.resource === "minerals") return "Minerals pay " + site.yield + " industry";
    return "Strategic value " + site.strategic + " pays 1 influence";
  }

  function applyExplore(state, action, rng, opts) {
    const site = sites.byId[action.siteId];
    const held = state.sites[site.id];
    const from = state.territories[site.gateway];
    const actor = state.countries[action.countryId];
    const kind = site.kind === "base" ? "base" : "port";
    actor.industry -= sites.EXPLORE_COST;
    const sentId = units.takeOne(from.units);
    const sent = {};
    sent[sentId] = 1;
    from.units = units.subtractFrom(from.units, sent);
    units.deriveTerritory(from);
    if (!held.ownerId) {
      held.ownerId = actor.id;
      held.install = kind;
      held.garrison = 1;
      pushLog(state, {
        kind: opts.fromAi ? "ai" : "player",
        text: actor.name + " explores " + site.name + " from the port on " + from.name + " and establishes a " + kind + ". One " + units.byId[sentId].name + " garrisons it. " + resourceLine(site) + " while that port stays supplied." + (action.blurb ? " " + action.blurb : "")
      });
      return;
    }
    const defender = state.countries[held.ownerId];
    const notes = [];
    let defenceModifiers = 0;
    if (held.install === "base") {
      defenceModifiers += 1;
      notes.push("Base +1");
    }
    let attackModifiers = state.combatRules.attackerBonus || 0;
    if (attackModifiers) notes.push("Era attack bonus +" + attackModifiers);
    if (researchOwned(state, action.countryId, "strike")) {
      attackModifiers += 1;
      notes.push(researchName(state, "strike") + " +1");
    }
    const garrison = Math.max(1, held.garrison | 0);
    const defenders = { infantry: garrison };
    const defenceRolls = action.defenceRolls || (action.defenceRoll ? Array.from({ length: garrison }, function () { return action.defenceRoll; }) : null);
    const resolved = resolveUnitCombat({
      attackers: sent,
      defenders: defenders,
      attackModifiers: attackModifiers,
      defenceModifiers: defenceModifiers,
      modifierNotes: notes,
      useProvidedRolls: action.useProvidedRolls === true,
      attackRolls: action.attackRolls || (action.attackRoll ? [action.attackRoll] : null),
      defenceRolls: defenceRolls
    }, rng);
    let summary;
    if (resolved.outcome === "attacker") {
      held.ownerId = actor.id;
      held.install = kind;
      held.garrison = 1;
      summary = actor.name + " seizes " + site.name + " and establishes a " + kind + ". The previous installation is wrecked.";
    } else {
      if (units.countOf(resolved.attackersLeft)) {
        from.units = units.addTo(from.units, resolved.attackersLeft);
        units.deriveTerritory(from);
      }
      held.garrison = Math.max(0, units.countOf(resolved.defendersLeft));
      summary = defender.name + " holds " + site.name + ". " + (units.countOf(resolved.attackersLeft) ? "The " + units.byId[sentId].name + " returns to " + from.name + "." : "The " + units.byId[sentId].name + " is lost.");
    }
    resolved.summary = summary;
    resolved.attackerName = actor.name;
    resolved.defenderName = defender.name;
    resolved.fromName = from.name;
    resolved.toName = site.name;
    resolved.kind = "battle";
    resolved.seq = stamp(state);
    state.combat = resolved;
    pushLog(state, {
      kind: "battle",
      text: summary + " Attack rolls: " + rollPhrase(resolved.attackRolls) + ". Defence rolls: " + rollPhrase(resolved.defenceRolls) + "." + (action.blurb ? " " + action.blurb : "")
    });
  }

  function applyAdvance(state, rng) {
    if (state.orderQueue && state.orderQueue.length) commitQueue(state, rng || makeRandomRng());
    if (state.engagement) return;
    const phase = phaseOf(state);
    const actor = state.countries[state.activeCountryId];
    const idx = PHASES.indexOf(phase);
    if (phase === "mobilize") parkPurchases(state, state.activeCountryId);
    if (phase === "collect" || idx === -1) {
      if (actor && !actor.eliminated && actor.control !== "dormant") takeIncome(state, actor.id);
      const name = actor ? actor.name : "The turn";
      pushLog(state, { kind: "system", text: name + " collects income and hands off the turn." });
      advanceTurn(state);
      return;
    }
    state.phase = PHASES[idx + 1];
    pushLog(state, { kind: "system", text: (actor ? actor.name : "The turn") + " advances to " + phaseLabel(state.phase) + "." });
  }

  // Record only executed journeys, outside the save and the simulation state.
  const journeys = new WeakMap();
  function recentJourneys(state) { return journeys.get(state) || []; }
  function recordJourney(state, action, direct) {
    const {countryId,fromId,toId,type,selection} = action;
    const routes = new Map();
    for (const [id,n] of Object.entries(selection || {})) {
      if (!units.byId[id] || n < 1) continue;
      const path = direct ? null : canTravel(state,fromId,toId,id,selection).path;
      const steps = path?.steps || [fromId,toId];
      const key = steps.join(">");
      if (!routes.has(key)) routes.set(key,{countryId,fromId,toId,type,steps,selection:{}});
      routes.get(key).selection[id] = n;
    }
    const list = recentJourneys(state);
    for (const route of routes.values()) {
      route.seq = (list.at(-1)?.seq || 0) + 1;
      list.push(route);
    }
    journeys.set(state,list.slice(-64));
  }

  function applyAction(state, action, rng, opts) {
    opts = opts || {};
    const check = legalAction(state, action);
    if (!check.ok) return { ok: false, reason: check.reason, state: state };
    if (action.type === "autoRound") {
      const e = state.engagement;
      const pending = e.pending;
      e.manual = false;
      if (pending) applyNextCasualty(state);
      else {
        // Automatically settle hits, then hand the next decision back to the table.
        e.rollSource = "ai";
        playRound(state,action,rng || makeRandomRng());
      }
      if (state.engagement) state.engagement.manual = true;
      checkVictory(state);
      syncUnits(state);
      return {ok:true,state:state};
    }
    if (!opts.fromAi && action.type !== "casualties" && action.type !== "continueBattle" && action.type !== "rollBattle" && action.type !== "retreat" && action.type !== "autoResolve") {
      const gate = canActAs(state, action.countryId || state.activeCountryId);
      if (!gate.ok) return { ok: false, reason: gate.reason, state: state };
    }
    if (action.type === "advancePhase") {
      applyAdvance(state, rng || makeRandomRng());
    } else if (action.type === "place") {
      const territory = state.territories[action.territoryId];
      const spec = units.byId[action.unitId || "infantry"];
      const amount = action.amount | 0;
      const pile = {};
      pile[spec.id] = amount;
      state.purchased[action.countryId][spec.id] -= amount;
      territory.units = units.addTo(territory.units, pile);
      units.deriveTerritory(territory);
      pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " places " + amount + " " + spec.name + " in " + territory.name + "." });
    } else if (action.type === "reinforce") {
      const territory = state.territories[action.territoryId];
      const spec = units.byId[action.unitId || "infantry"];
      const amount = action.amount | 0;
      const placed = {};
      placed[spec.id] = amount;
      state.countries[action.countryId].industry -= spec.cost * amount;
      noteLedger(state, action.countryId, { kind: "spend", delta: -(spec.cost * amount), text: "Buy " + amount + " " + spec.name });
      if (state.mode === "turn" && phaseOf(state) === "purchase") {
        state.purchased[action.countryId] = units.addTo(state.purchased[action.countryId] || {}, placed);
        pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " buys " + amount + " " + spec.name + " for placement this turn." + (action.blurb ? " " + action.blurb : "") });
      } else {
        territory.units = units.addTo(territory.units, placed);
        units.deriveTerritory(territory);
        territory.damaged = false;
        pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " places " + amount + " " + spec.name + " in " + territory.name + "." + (action.blurb ? " " + action.blurb : "") });
      }
    } else if (action.type === "research") {
      const track = researchTrack(state, action.track);
      state.research = state.research || {};
      state.research[action.countryId] = state.research[action.countryId] || {};
      state.research[action.countryId][track.id] = true;
      state.countries[action.countryId].industry -= track.cost;
      noteLedger(state, action.countryId, { kind: "spend", delta: -track.cost, text: "Research " + track.name });
      pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " researches " + track.name + " for " + track.cost + " industry. " + track.effect });
    } else if (action.type === "fortify") {
      const territory = state.territories[action.territoryId];
      state.countries[action.countryId].industry -= 3;
      noteLedger(state, action.countryId, { kind: "spend", delta: -3, text: "Fortify " + territory.name });
      territory.defence += 1;
      pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " fortifies " + territory.name + " to defence " + territory.defence + "." + (action.blurb ? " " + action.blurb : "") });
    } else if (action.type === "move") {
      const from = state.territories[action.fromId];
      const to = state.territories[action.toId];
      const selection = cleanSelection(action.selection);
      recordJourney(state,action);
      from.units = units.subtractFrom(from.units, selection);
      to.units = units.addTo(to.units, selection);
      if (state.board && state.board.kind && state.board.kind[to.id] === "sea" && to.ownerId === "open") to.ownerId = action.countryId;
      if (state.board && state.board.kind && state.board.kind[from.id] === "sea" && !units.countOf(from.units)) from.ownerId = "open";
      rememberMoved(state, to.id, selection);
      units.deriveTerritory(from);
      units.deriveTerritory(to);
      const lane = seaLink(state, from.id, to.id) ? " by sea" : "";
      pushLog(state, { kind: opts.fromAi ? "ai" : "player", text: state.countries[action.countryId].name + " moves " + stackText(selection) + " from " + from.name + " to " + to.name + lane + "." + (action.blurb ? " " + action.blurb : "") });
    } else if (action.type === "attack") {
      applyAttack(state, action, rng || makeRandomRng(), opts);
      if (action.blurb) pushLog(state, { kind: "ai", text: action.blurb });
    } else if (action.type === "casualties" || action.type === "continueBattle" || action.type === "rollBattle" || action.type === "retreat" || action.type === "autoResolve") {
      applyBattleOrder(state, action, rng || makeRandomRng(), opts);
    } else if (action.type === "eventChoice") {
      applyEventChoice(state, action);
    } else if (action.type === "openHostilities") {
      applyOpenHostilities(state, action);
      if (action.blurb) pushLog(state, { kind: "ai", text: action.blurb });
    } else if (action.type === "allegiance") {
      applyAllegiance(state, action, rng || makeRandomRng());
      if (action.blurb) pushLog(state, { kind: "ai", text: action.blurb });
    } else if (action.type === "port") {
      applyPort(state, action, opts);
    } else if (action.type === "base") {
      applyBase(state, action, opts);
    } else if (action.type === "explore") {
      applyExplore(state, action, rng || makeRandomRng(), opts);
    } else if (action.type === "escort") {
      const lane = laneById(state, action.laneId);
      const actorName = state.countries[action.countryId].name;
      lane.status = "escorted";
      lane.escortId = action.countryId;
      pushLog(state, {
        kind: opts.fromAi ? "ai" : "player",
        text: actorName + " escorts the " + lane.name + ". Supply can cross it for " + actorName + " and allies, and their withheld trade point returns. Other countries still see the lane as shut. " + lane.reason + (action.blurb ? " " + action.blurb : "")
      });
    } else if (action.type === "reopen") {
      const lane = laneById(state, action.laneId);
      const actorCountry = state.countries[action.countryId];
      actorCountry.influence -= 2;
      lane.status = "open";
      lane.escortId = null;
      pushLog(state, {
        kind: opts.fromAi ? "ai" : "player",
        text: actorCountry.name + " reopens the " + lane.name + " for 2 influence. Shipping, supply, and the withheld trade point return for both ends. " + lane.reason + (action.blurb ? " " + action.blurb : "")
      });
    } else if (action.type === "endTurn") {
      advanceTurn(state);
      syncUnits(state);
      return { ok: true, state: state };
    }
    checkVictory(state);
    syncUnits(state);
    return { ok: true, state: state };
  }

  function eraOf(state) {
    return state && eras.ERAS[state.eraId];
  }

  function eventList(state) {
    const era = eraOf(state);
    return (era && era.events) || [];
  }

  function eventById(state, eventId) {
    const list = eventList(state);
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].id === eventId) return list[i];
    }
    return null;
  }

  function eventReady(state, event) {
    if (!event || !state) return false;
    const flags = (state.history && state.history.flags) || {};
    if (flags[event.id]) return false;
    if (event.earliestYear && state.year < event.earliestYear) return false;
    if (event.latestYear && state.year > event.latestYear) return false;
    if (event.actor && state.activeCountryId !== event.actor) return false;
    if (event.hold) {
      const territory = state.territories[event.hold.territory];
      if (!territory || territory.ownerId !== event.hold.owner) return false;
    }
    if (event.countryAlive) {
      const country = state.countries[event.countryAlive];
      if (!country || country.eliminated) return false;
    }
    if (event.needsFlagAny) {
      const value = flags[event.needsFlagAny.id];
      if (event.needsFlagAny.values.indexOf(value) === -1) return false;
    }
    return true;
  }

  function eventOffers(state) {
    return eventList(state).filter(function (event) { return eventReady(state, event); });
  }

  function choiceById(event, choiceId) {
    const choices = (event && event.choices) || [];
    for (let i = 0; i < choices.length; i += 1) {
      if (choices[i].id === choiceId) return choices[i];
    }
    return null;
  }

  function legalEventChoice(state, action) {
    const event = eventById(state, action.eventId);
    const choice = choiceById(event, action.choiceId);
    if (!event || !choice) return { ok: false, reason: "That decision is not available." };
    if (!eventReady(state, event)) return { ok: false, reason: "That decision is not available." };
    if (action.countryId !== event.actor) return { ok: false, reason: "That decision belongs to another country." };
    const actor = state.countries[action.countryId];
    if (choice.spendIndustry && spendable(state, actor).industry < choice.spendIndustry) {
      return { ok: false, reason: choice.label + " costs " + choice.spendIndustry + " industry." };
    }
    if (choice.openWar) {
      if (units.pactBetween(state,actor.id,choice.openWar)) return {ok:false,reason:"Your pact is still in force."};
      const target = state.countries[choice.openWar];
      if (!target || target.eliminated) return { ok: false, reason: "That country is not available." };
      if (hostile(state, actor.id, target.id)) return { ok: false, reason: "Hostilities are already open." };
      if (spendable(state, actor).influence < 1) return { ok: false, reason: "Opening hostilities costs 1 influence." };
    }
    return { ok: true };
  }

  function applyEventChoice(state, action) {
    const event = eventById(state, action.eventId);
    const choice = choiceById(event, action.choiceId);
    const actor = state.countries[action.countryId];
    state.history = state.history || { flags: {}, departures: [] };
    if (choice.spendIndustry) actor.industry -= choice.spendIndustry;
    if (choice.grantIndustry) {
      const other = state.countries[choice.grantIndustry.country];
      if (other) other.industry = Math.min(12, other.industry + choice.grantIndustry.amount);
    }
    if (choice.openWar) {
      actor.influence -= 1;
      setRelation(state, actor.id, choice.openWar, -2);
    }
    state.history.flags[event.id] = choice.flag;
    const text = choice.log;
    const departure = {
      year: state.year,
      eventId: event.id,
      choiceId: choice.id,
      alternate: !!choice.alternate,
      text: text
    };
    state.history.departures.push(departure);
    state.chronicle = state.chronicle || [];
    state.chronicle.push({
      eraId: state.eraId,
      year: state.year,
      summary: (choice.alternate ? "Alternate history. " : "") + text,
      legacy: false
    });
    pushLog(state, { kind: "diplomacy", text: (choice.alternate ? "Alternate history. " : "") + text });
    state.pendingEvents = eventOffers(state);
  }

  function chooseEventChoice(state, countryId, event) {
    const country = state.countries[countryId];
    const doctrine = (country && country.doctrine) || "defensive";
    const aggressive = doctrine === "offensive" || doctrine === "expansionist";
    const prefer = aggressive ? ["commit", "advisers", "aid", "no-troops", "stay-out"] : ["stay-out", "no-troops", "aid", "advisers", "commit"];
    const choices = event.choices || [];
    for (let i = 0; i < prefer.length; i += 1) {
      for (let j = 0; j < choices.length; j += 1) {
        if (choices[j].id === prefer[i]) return choices[j];
      }
    }
    return choices[0];
  }

  function expireEvents(state) {
    state.history = state.history || { flags: {}, departures: [] };
    eventList(state).forEach(function (event) {
      if (!event.latestYear || state.year <= event.latestYear) return;
      if (state.history.flags[event.id]) return;
      if (event.needsFlagAny) {
        const value = state.history.flags[event.needsFlagAny.id];
        if (event.needsFlagAny.values.indexOf(value) === -1) return;
      }
      state.history.flags[event.id] = "expired";
      const text = event.expired || (event.title + " passed without a choice.");
      state.history.departures.push({ year: state.year, eventId: event.id, choiceId: "expired", alternate: true, text: text });
      state.chronicle = state.chronicle || [];
      state.chronicle.push({ eraId: state.eraId, year: state.year, summary: "Alternate history. " + text, legacy: false });
      pushLog(state, { kind: "system", text: "Alternate history. " + text });
    });
  }

  function settleBattle(state) {
    const era = eraOf(state);
    const watch = (era && era.objectives && era.objectives.watch) || [];
    const key = (era && era.objectives && era.objectives.decide) || watch[0];
    const prize = key && state.territories[key];
    const holder = prize && state.countries[prize.ownerId];
    if (era.terrain) {
      state.battleDay=era.battleDays;
      const winner=holder && holder.id!=="open" ? holder : state.countries.east;
      const reason=holder===winner ? winner.name+" holds "+prize.name+" after day "+era.battleDays+"." :
        state.countries.west.name+" failed to secure "+prize.name+" by the deadline.";
      declareWinner(state,factionById(state,winner.factionId),reason);
      return state;
    }
    let reason;
    if (holder && holder.factionId === "confederacy") {
      reason = "Day " + state.battleDay + " ends. The Army of Northern Virginia holds " + prize.name + ", so the Confederate objective is met. This is the scenario objective, not a claim that the historical battle ended this way.";
      declareWinner(state, state.factions.filter(function (faction) { return faction.id === "confederacy"; })[0], reason);
    } else {
      reason = "Day " + state.battleDay + " ends. The Army of the Potomac still holds " + (prize ? prize.name : "the field") + ". The Confederate objective is not met. This settlement follows the scenario clock. It does not replay the historical result.";
      declareWinner(state, state.factions.filter(function (faction) { return faction.id === "union"; })[0], reason);
    }
    return state;
  }

  function checkVictory(state) {
    reviewFront(state);
    if (state.winner) return state;
    const warFactions = state.factions.filter(function (faction) { return faction.war; });
    const living = warFactions.filter(function (faction) {
      return Object.keys(state.countries).some(function (id) {
        const country = state.countries[id];
        return !country.eliminated && country.factionId === faction.id;
      });
    });
    if (warFactions.length > 1 && living.length === 1) {
      declareWinner(state, living[0], living[0].name + " is the only alliance still in the field.");
      return state;
    }
    if (eraOf(state) && eraOf(state).battleDays) return state;
    const counts = {};
    Object.keys(state.territories).forEach(function (id) {
      const owner = state.countries[state.territories[id].ownerId];
      if (!owner || owner.id === "open") return;
      counts[owner.factionId] = (counts[owner.factionId] || 0) + 1;
    });
    state.factions.forEach(function (faction) {
      if (state.winner) return;
      if ((counts[faction.id] || 0) >= 12) {
        declareWinner(state, faction, faction.name + " controls " + counts[faction.id] + " of " + Object.keys(state.territories).length + " territories.");
      }
    });
    return state;
  }

  function declareWinner(state, faction, reason) {
    state.winner = { factionId: faction.id, name: faction.name, reason: reason, continued: false };
    state.timeline.playing = false;
    pushLog(state, { kind: "system", text: "Victory. " + reason });
  }

  function pactFor(state,id) {
    return state.pacts?.find(p=>p.from===id || p.to===id);
  }

  function pactEligible(state,id,human) {
    const c=state.countries[id];
    return !!(c && state.order.includes(id) && id!=="open" && !c.eliminated && !c.inactive &&
      (human ? c.control==="human" : ["human","ai"].includes(c.control)));
  }

  function validPact(state,p) {
    return p && new Set([p.from,p.to,p.target]).size===3 && pactEligible(state,p.from,true) &&
      pactEligible(state,p.to,true) && pactEligible(state,p.target,false);
  }

  function pactAction(state,actor,verb,to,target) {
    if (actor!==state.activeCountryId || !turnControl(state).ok) return {ok:false,reason:"Wait for your turn."};
    const p=pactFor(state,actor);
    const fail={ok:false,reason:"This offer is no longer available."};
    if (verb==="offer") {
      const offer={from:actor,to,target,active:false,used:[],left:4};
      if (p || pactFor(state,to) || !validPact(state,offer)) return fail;
      (state.pacts ||= []).push(offer);
      pushLog(state,{kind:"diplomacy",text:state.countries[actor].name+" offers "+state.countries[to].name+
        " a pact against "+state.countries[target].name+"."});
    } else {
      if (!p || p.active || !validPact(state,p)) return fail;
      if (verb==="accept" && p.to===actor) {
        if (state.orderQueue.some(a=>a.type==="attack" && state.territories[a.toId]?.ownerId===p.from ||
            a.type==="openHostilities" && a.targetCountryId===p.from)) {
          return {ok:false,reason:"Remove staged hostilities against your partner first."};
        }
        p.active=true;
      } else if ((verb==="decline" && p.to===actor) || (verb==="withdraw" && p.from===actor)) {
        state.pacts=state.pacts.filter(q=>q!==p);
      } else return fail;
      pushLog(state,{kind:"diplomacy",text:state.countries[actor].name+" "+verb+"s the pact between "+
        state.countries[p.from].name+" and "+state.countries[p.to].name+" against "+state.countries[p.target].name+"."});
    }
    return {ok:true};
  }

  // Four partner turn endings give the accepting player and proposer two turns each.
  function expirePacts(state,ending) {
    if (!state.pacts) return;
    state.pacts=state.pacts.filter(p=>{
      const expired=!validPact(state,p) || (!p.active && p.to===ending) ||
        (p.active && (p.from===ending || p.to===ending) && --p.left<=0);
      if (expired) pushLog(state,{kind:"diplomacy",text:"The "+(p.active?"pact":"offer")+" between "+
        state.countries[p.from].name+" and "+state.countries[p.to].name+" has ended."});
      return !expired;
    });
  }

  function concede(state,id) {
    if (id!==state.activeCountryId || !turnControl(state).ok) return {ok:false,reason:"Only the current player can concede."};
    const country=state.countries[id];
    const next=state.order.find(key=>key!==id && pactEligible(state,key,true));
    state.orderQueue=[];
    parkPurchases(state,id);
    country.conceded=true;
    country.control=next && state.settings.aiEnabled ? "ai" : "dormant";
    expirePacts(state,null);
    state.seats.playerCountryId=state.seats.originalPlayerCountryId=next || null;
    const text=country.name+" concedes. "+(!next ? "The last human player has left the table." :
      country.control==="ai" ? "AI takes this seat next turn." : "This country is now dormant.");
    pushLog(state,{kind:"diplomacy",text});
    if (next) {
      takeIncome(state,id);
      advanceTurn(state);
    } else {
      state.seats.role="spectator";
      state.winner={name:"Campaign conceded",reason:text,conceded:true,continued:false};
    }
    return {ok:true};
  }

  function advanceTurn(state, guard) {
    if ((guard || 0) > state.order.length) return state;
    expirePacts(state,state.activeCountryId);
    const order = state.order;
    const start = state.turnIndex;
    let index = start;
    let wrapped = false;
    for (let n = 0; n < order.length; n += 1) {
      index = (index + 1) % order.length;
      if (index === 0) wrapped = true;
      const country = state.countries[order[index]];
      if (country && !country.eliminated && country.control !== "dormant") {
        if (wrapped) {
          const era = eraOf(state);
          if (era && era.battleDays) {
            state.battleDay = (state.battleDay || 1) + 1;
            pushLog(state, { kind: "system", text: "Day " + state.battleDay + " of " + era.battleDays + ". The year stays " + state.year + "." });
            if (state.battleDay > era.battleDays) {
              settleBattle(state);
              syncUnits(state);
              return state;
            }
          } else {
            state.year += 1;
            state.round += 1;
            pushLog(state, { kind: "system", text: "The year turns to " + state.year + ". Round " + state.round + "." });
            expireEvents(state);
          }
        }
        state.turnIndex = index;
        const previousName=state.tableNames?.[state.activeCountryId];
        beginTurn(state);
        if(state.awaitingSeat && previousName && previousName.toLowerCase()===state.tableNames?.[state.activeCountryId]?.toLowerCase()) acceptSeat(state,state.activeCountryId);
        const arrived = state.countries[state.activeCountryId];
        if (arrived && arrived.inactive && arrived.control === "human" && (guard || 0) < order.length) {
          return advanceTurn(state, (guard || 0) + 1);
        }
        checkVictory(state);
        syncUnits(state);
        return state;
      }
    }
    syncUnits(state);
    return state;
  }

  function advanceTimeline(state, rng, decide, interactive) {
    if (state.engagement) return state;
    if (state.winner && !state.winner.continued) return state;
    if (state.season === 0) ensureYearIncome(state);
    const aiIds = state.order.filter(function (id) {
      const country = state.countries[id];
      return country && !country.eliminated && country.control === "ai";
    });
    if (!aiIds.length) {
      state.timeline.playing = false;
      pushLog(state, { kind: "system", text: "No AI country is active, so the timeline holds." });
      return state;
    }
    const countryId = aiIds[state.timeline.cursor % aiIds.length];
    state.activeCountryId = countryId;
    const pending = eventOffers(state)[0];
    if (pending && state.countries[countryId] && state.countries[countryId].control === "ai") {
      const choice = chooseEventChoice(state, countryId, pending);
      if (choice) applyAction(state, { type: "eventChoice", countryId: countryId, eventId: pending.id, choiceId: choice.id }, rng || makeRandomRng(), { fromAi: true });
    }
    if (typeof decide === "function") {
      const action = decide(state, countryId);
      if (action && action.type !== "endTurn") {
        const result = applyAction(state, action, rng || makeRandomRng(), { fromAi: true, interactive: !!interactive });
        if (state.engagement) state.timeline.playing = false;
        if (!result.ok) {
          pushLog(state, { kind: "ai", text: state.countries[countryId].name + " holds. " + result.reason });
        }
      } else if (action && action.blurb) {
        pushLog(state, { kind: "ai", text: action.blurb });
      }
    }
    state.timeline.cursor = (state.timeline.cursor + 1) % aiIds.length;
    if (state.timeline.cursor === 0) {
      if (state.season === 3) {
        state.season = 0;
        state.year += 1;
        pushLog(state, { kind: "system", text: "The year turns to " + state.year + "." });
        expireEvents(state);
      } else {
        state.season += 1;
        pushLog(state, { kind: "system", text: state.seasons[state.season] + " " + state.year + "." });
      }
    }
    checkVictory(state);
    return state;
  }

  function unitBalance(state, fromId, id) {
    const total=state.territories[fromId]?.units?.[id]|0;
    const moved=state.moved?.[fromId]?.[id]|0;
    let staged=0;
    for (const action of state.orderQueue || []) {
      if (action.fromId===fromId && ["move","attack"].includes(action.type)) staged+=action.selection?.[id]|0;
    }
    return {total,moved,staged,free:Math.max(0,total-moved-staged)};
  }

  // Both the ring and the drop target use the same validated order, including lift.
  function fieldOrders(state,fromId,pick,board) {
    const result={};
    const countryId=state.activeCountryId;
    const phase=phaseOf(state);
    const kind=phase==="combatMove" ? "attack" : phase==="noncombat" ? "move" : null;
    if (!kind || state.territories[fromId]?.ownerId!==countryId || !turnControl(state).ok) return result;
    const ids=Object.keys(pick).filter(id=>pick[id]>0);
    if (!ids.length || ids.some(id=>!units.byId[id] || pick[id]>unitBalance(state,fromId,id).free)) return result;
    for (const option of (board || destinations(state,fromId)).legal) {
      if (option.kind!==kind || ids.some(id=>!option.routes[id])) continue;
      const selection=Object.fromEntries(ids.map(id=>[id,pick[id]]));
      const counts=domainCounts(selection);
      if (ids.some(id=>option.routes[id].amphibious)) {
        selection.transport=Math.max(selection.transport||0,Math.ceil(counts.land/2));
        if (selection.transport>unitBalance(state,fromId,"transport").free) continue;
      }
      const toId=option.toId;
      if (legalAction(state,{countryId,type:kind,fromId,toId,selection}).ok) {
        result[toId]={kind,toId,selection,steps:option.routes[ids[0]].steps};
      }
    }
    return result;
  }

  function fieldStatus(state,fromId) {
    const result={};
    if (!turnControl(state).ok || state.territories[fromId]?.ownerId!==state.activeCountryId ||
        !["combatMove","noncombat"].includes(phaseOf(state))) return result;
    const board=destinations(state,fromId);
    for (const [id,n] of Object.entries(state.territories[fromId].units)) {
      if (!n || !units.byId[id]) continue;
      const balance=unitBalance(state,fromId,id);
      const choices=Object.values(fieldOrders(state,fromId,{[id]:1},board));
      const solo=choices.find(o=>Object.keys(o.selection).length===1);
      let status=solo ? solo.kind : choices.length ? "support" :
        !balance.free && balance.staged ? "staged" : !balance.free ? "moved" : "blocked";
      // A ship may only be able to join a landing with troops and transport.
      if (status==="blocked" && units.byId[id].domain==="sea" && phaseOf(state)==="combatMove") {
        for (const other of Object.keys(state.territories[fromId].units)) {
          if (units.byId[other]?.domain!=="land") continue;
          if (Object.keys(fieldOrders(state,fromId,{[id]:1,transport:1,[other]:1},board)).length) {
            status="support";
            break;
          }
        }
      }
      result[id]={...balance,status};
    }
    return result;
  }

  function stageAction(state, action) {
    const gate = canActAs(state, action.countryId);
    if (!gate.ok) return gate;
    if (state.engagement || action.type === "autoRound") return {ok:false,reason:"Use the battle panel directly."};
    if (action.type === "endTurn") return { ok: false, reason: "End the turn directly. It is not a staged order." };
    const check = legalAction(state, action);
    if (!check.ok) return check;
    state.orderQueue = state.orderQueue || [];
    if (["move","attack"].includes(action.type) && Object.entries(action.selection || {}).some(
      ([id,n])=>n>unitBalance(state,action.fromId,id).free)) {
      return {ok:false,reason:"Some units are already staged. Remove the earlier order or select fewer units."};
    }
    state.orderQueue.push(clone(action));
    return { ok: true };
  }

  function commitQueue(state, rng, opts) {
    const queued = (state.orderQueue || []).slice();
    const handsOff = opts && opts.handsOff;
    state.orderQueue = [];
    const notes = [];
    for (let i = 0; i < queued.length; i += 1) {
      const running = Object.assign({}, queued[i]);
      const owner = state.countries[running.countryId];
      const human = owner && owner.control === "human" && !owner.inactive;
      if (running.type === "attack" && (handsOff || !human)) running.autoResolve = true;
      const result = applyAction(state, running, rng || makeRandomRng(), { fromAi: false });
      if (!result.ok) {
        notes.push("Stopped: " + result.reason);
        state.orderQueue = queued.slice(i + 1);
        break;
      }
      if (state.engagement && !handsOff) {
        state.orderQueue = queued.slice(i + 1);
        notes.push("The battle is open. Later staged orders wait until it ends.");
        break;
      }
    }
    return { ok: true, notes: notes };
  }

  function turnControl(state) {
    if (!state || state.mode !== "turn" || state.engagement || state.timeoutCountryId === state.activeCountryId)
      return {ok:false,reason:"Wait for an active human turn outside battle."};
    const gate=canActAs(state,state.activeCountryId);
    if (!gate.ok) return gate;
    if (state.settings.clockEnabled && state.clock &&
        (state.clock.remaining<=0 || state.clock.deadline!=null && state.clock.deadline<=Date.now()))
      return {ok:false,reason:"This turn has timed out."};
    return {ok:true};
  }

  function skipTurn(state, countryId) {
    const gate=turnControl(state);
    if (!gate.ok) return gate;
    if (countryId!==state.activeCountryId) return {ok:false,reason:"The turn has already changed."};
    const count=state.orderQueue?.length || 0;
    state.orderQueue=[];
    pushLog(state,{kind:"system",countryId,text:state.countries[countryId].name+" skips the rest of the turn."+
      (count ? " Cancelled "+count+" staged order"+(count===1?"":"s")+"." : "")});
    parkPurchases(state,countryId);
    takeIncome(state,countryId);
    advanceTurn(state);
    return {ok:true};
  }

  function endHumanTurn(state, rng) {
    const gate = canActAs(state, state.activeCountryId);
    if (!gate.ok) return gate;
    let notes = [];
    if (state.orderQueue && state.orderQueue.length) {
      const committed = commitQueue(state, rng || makeRandomRng());
      notes = committed.notes;
    }
    if (state.engagement) return { ok: true, notes: notes, state: state };
    advanceTurn(state);
    return { ok: true, notes: notes, state: state };
  }

  function applyClockExpiry(state, rng, decide) {
    if (state.awaitingSeat) return state;
    if (state.mode !== "turn") return state;
    const active = state.countries[state.activeCountryId];
    if (!active) return state;
    const vetoes = state.clock && state.clock.vetoes || [];
    if (vetoes.length >= 2) {
      active.inactive = true;
      state.orderQueue = [];
      const names = vetoes.map(function (id) {
        return state.countries[id] ? state.countries[id].name : id;
      }).join(" and ");
      pushLog(state, {
        kind: "system",
        text: names + " vetoed the clock. " + active.name + " stays in the war and is inactive. No orders are issued. Automatic collection still stands. If " + active.name + " is attacked, the defence die is still rolled."
      });
      advanceTurn(state);
      return state;
    }
    const rule = state.settings.clockRule;
    const roller = rng || makeRandomRng();
    if (rule === "queue") {
      commitQueue(state, roller, { handsOff: true });
      pushLog(state, { kind: "system", text: active.name + " ran out of time. Staged orders were executed, then the turn passed." });
      advanceTurn(state);
    } else if (rule === "ai") {
      commitQueue(state, roller, { handsOff: true });
      const doctrine = active.doctrine || "defensive";
      pushLog(state, {
        kind: "system",
        text: "Local clock expired. AI is handling this turn for " + active.name + " under the " + doctrineName(doctrine) + " doctrine. This timer runs in the browser only."
      });
      const previous = active.control;
      active.control = "ai";
      state.timeoutCountryId = active.id;
      if (typeof decide === "function") {
        for (let i = 0; i < 24 && state.activeCountryId === active.id && !state.winner; i += 1) {
          if (state.engagement) {
            applyAction(state, { type: "autoResolve", countryId: active.id }, roller, { fromAi: true });
            pushLog(state, { kind: "ai", text: "Timeout takeover. " + active.name + " auto-resolves the open battle." });
            continue;
          }
          const action = decide(state, active.id);
          if (!action || action.type === "endTurn" || action.type === "advancePhase") {
            applyAction(state, { type: "advancePhase", countryId: active.id }, roller, { fromAi: true });
            pushLog(state, { kind: "ai", text: "Timeout takeover. " + active.name + " advances the phase." });
            if (state.activeCountryId !== active.id) break;
            continue;
          }
          const result = applyAction(state, action, roller, { fromAi: true });
          pushLog(state, { kind: "ai", text: "Timeout takeover. " + (result.ok ? (action.blurb || action.type) : result.reason) });
          if (!result.ok) {
            applyAction(state, { type: "advancePhase", countryId: active.id }, roller, { fromAi: true });
            if (state.activeCountryId !== active.id) break;
          }
        }
      }
      if (state.countries[active.id]) {
        state.countries[active.id].control = previous;
        state.countries[active.id].returning = true;
      }
      state.timeoutCountryId = null;
      state.timeoutReport = { countryId: active.id, doctrine: doctrine, name: active.name };
      if (state.activeCountryId === active.id) advanceTurn(state);
    } else {
      state.orderQueue = [];
      pushLog(state, { kind: "system", text: active.name + " ran out of time. The turn passes with no further orders." });
      advanceTurn(state);
    }
    return state;
  }

  function castVeto(state, countryId) {
    if (!state.settings.clockEnabled || state.mode !== "turn") {
      return { ok: false, reason: "The play clock is not running." };
    }
    const country = state.countries[countryId];
    if (!country || country.eliminated || country.control !== "human") {
      return { ok: false, reason: "Only a human seat can veto the clock." };
    }
    const humans = Object.keys(state.countries).filter(function (id) {
      const seat = state.countries[id];
      return seat && seat.control === "human" && !seat.eliminated;
    });
    if (humans.length < 2) return { ok: false, reason: "A veto needs two human seats at the table." };
    state.clock = state.clock || armClock(state, false);
    state.clock.vetoes = state.clock.vetoes || [];
    if (state.clock.vetoes.indexOf(countryId) !== -1) return { ok: false, reason: country.name + " has already vetoed this turn." };
    state.clock.vetoes.push(countryId);
    pushLog(state, {
      kind: "system",
      text: country.name + " vetoes the clock (" + state.clock.vetoes.length + " of 2). Two vetoes keep a timed-out seat in the war, with no orders except automatic collection and a forced defence roll."
    });
    return { ok: true };
  }

  function restoreCountry(state, countryId) {
    const country = state.countries[countryId];
    if (!country || country.eliminated) return { ok: false, reason: "That country has been conquered." };
    if (!country.inactive) return { ok: false, reason: country.name + " is already taking turns." };
    country.inactive = false;
    pushLog(state, { kind: "system", text: country.name + " is restored. The next turn for that seat can give orders again." });
    return { ok: true };
  }

  function leaveSeat(state) {
    if (state.seats.role !== "player" || !state.seats.playerCountryId) {
      return { ok: false, reason: "You are not holding a player seat." };
    }
    if (!state.settings.allowSpectators) {
      return { ok: false, reason: "Spectators were not allowed at setup, so this seat stays filled." };
    }
    const id = state.seats.playerCountryId;
    state.countries[id].control = state.settings.aiEnabled ? "ai" : "dormant";
    state.seats.role = "spectator";
    pushLog(state, { kind: "system", text: "You left the " + state.countries[id].name + " seat on this machine. The campaign is still here." });
    return { ok: true };
  }

  function rejoinSeat(state) {
    const id = state.seats.originalPlayerCountryId;
    if (!id || !state.countries[id] || state.countries[id].conceded || state.countries[id].eliminated) {
      return { ok: false, reason: "The original seat has been conquered." };
    }
    state.countries[id].control = "human";
    state.seats.role = "player";
    state.seats.playerCountryId = id;
    pushLog(state, { kind: "system", text: "You rejoined " + state.countries[id].name + "." });
    return { ok: true };
  }

  function setRecommendation(state, profile) {
    if (state.seats.role !== "strategist") return { ok: false, reason: "Only a strategist can file a recommendation." };
    if (!state.settings.allowStrategists) return { ok: false, reason: "Strategists were not allowed at setup." };
    if (PROFILES.indexOf(profile) === -1) return { ok: false, reason: "Unknown strategy profile." };
    state.seats.strategistProfile = profile;
    pushLog(state, { kind: "system", text: "Recommendation filed: " + profile + ". On that country's turn the AI rolls one die: 1–3 accept, 4 adapt, 5–6 ignore." });
    return { ok: true };
  }

  function previewAllegiance(state, actorId, targetId, factionId) {
    const action = { type: "allegiance", countryId: actorId, targetCountryId: targetId, proposedFactionId: factionId };
    const check = legalAction(state, action);
    const target = state.countries[targetId];
    const faction = factionById(state, factionId);
    const lines = [];
    if (target && faction) {
      lines.push("Current allegiance: " + factionName(state, target.factionId) + ".");
      lines.push("Proposed allegiance: " + faction.name + ".");
      lines.push("Cost: 2 influence. Both sides roll one die. A tie keeps the current allegiance, and the influence is still spent.");
      lines.push("If it succeeds, " + target.name + " joins " + faction.name + ". Same-faction countries become allies and cannot attack one another. Opposing war factions become hostile.");
    }
    return { ok: check.ok, reason: check.reason, lines: lines };
  }

  function previewHostilities(state, actorId, targetId) {
    const action = { type: "openHostilities", countryId: actorId, targetCountryId: targetId };
    const check = legalAction(state, action);
    const target = state.countries[targetId];
    const lines = ["Cost: 1 influence. There is no die. Attacks become legal in both directions."];
    if (target && !isWarFaction(state, target.factionId) && isWarFaction(state, state.countries[actorId].factionId)) {
      const join = opposingFaction(state, actorId);
      lines.push(target.name + " would leave non-alignment and join " + factionName(state, join) + ".");
    }
    return { ok: check.ok, reason: check.reason, lines: lines };
  }

  function planExpedition(state, fromId, toId, selection) {
    const from = state.territories[fromId];
    const to = state.territories[toId];
    const cost = "Staging spends nothing and does not move units, declare war, or roll dice. A port costs " + sites.PORT_COST + " industry and a base costs " + sites.BASE_COST + ". Those are separate purchase orders.";
    const risk = "Ships and aircraft cannot take the land. Only land units that survive the battle can occupy it.";
    function pack(extra) {
      const supplied = from ? inSupply(state, fromId) : false;
      extra.supply = supplied ? "Supply reaches this force from the capital." : "This force is out of supply. The route back to the capital is cut.";
      extra.cost = cost;
      extra.risk = risk;
      extra.summary = [extra.route || extra.reason || "", extra.supply, extra.cost, extra.risk].filter(Boolean).join(" ");
      return extra;
    }
    if (!from || !to) return pack({ ok: false, reason: "That destination is not on the map." });
    if (fromId === toId) return pack({ ok: false, reason: "Choose a different territory." });
    const ready = readyUnits(state, from);
    const sel = {};
    const source = selection && units.countOf(selection) ? selection : ready;
    Object.keys(source).forEach(function (id) {
      const n = Math.min(source[id] | 0, ready[id] | 0);
      if (n > 0 && units.byId[id]) sel[id] = n;
    });
    if (!units.countOf(sel)) return pack({ ok: false, reason: "Choose units to send." });
    const counts = domainCounts(sel);
    const actorId = from.ownerId;
    const seaZone = !!(state.board && state.board.kind && state.board.kind[toId] === "sea");
    const attacking = to.ownerId !== actorId && !(seaZone && to.ownerId === "open");
    const defender = state.countries[to.ownerId];
    if (attacking && !seaZone && counts.land < 1) {
      return pack({ ok: false, reason: "Ships and aircraft cannot occupy " + to.name + ". Add land units that can legally reach it. A transport carries two land units, and the destination has to be a coast the ships can reach." });
    }
    function gate(extra) {
      if (extra.ok && attacking && defender && !hostile(state, actorId, defender.id)) {
        extra.ok = false;
        extra.order = null;
        extra.route = "";
        extra.reason = "Not hostile to " + defender.name + ". Open hostilities first. That costs 1 influence.";
      } else if (extra.ok && attacking && !inSupply(state, fromId)) {
        extra.ok = false;
        extra.order = null;
        extra.route = "";
        extra.reason = "This force is out of supply, so it cannot attack.";
      }
      return pack(extra);
    }
    const through = passable(state, actorId);
    const graph = state.board || null;
    const names = function (steps) {
      return steps.map(function (id) { return state.territories[id] ? state.territories[id].name : id; }).join(" → ");
    };
    let steps = null;
    let amphib = false;
    const landId = Object.keys(sel).filter(function (id) { return units.byId[id].domain === "land"; })[0];
    if (landId) {
      const walk = units.routePath(fromId, toId, landId, through, undefined, graph);
      if (walk) steps = walk.steps;
    }
    if (!steps && (counts.sea > 0 || counts.air > 0) && counts.land < 1) {
      const sample = Object.keys(sel).filter(function (id) { return units.byId[id].domain !== "land"; })[0];
      const spec = units.byId[sample];
      const path = spec.domain === "air"
        ? airRoute(state, fromId, toId, sample, actorId, through, graph)
        : units.routePath(fromId, toId, sample, through, undefined, graph);
      if (path) steps = path.steps;
    }
    if (!steps && counts.land > 0) {
      if ((sel.transport | 0) < 1) {
        const sailed = units.routePath(fromId, toId, "transport", through, 8, graph);
        if (!coastOf(state, fromId) && !sailed) {
          return pack({ ok: false, reason: from.name + " has no port and no sea lane. Land units cannot cross the water, and no allied route or aircraft range connects them to " + to.name + "." });
        }
        return pack({ ok: false, reason: "No land route reaches " + to.name + ", and " + from.name + " has no transport to carry land units. Each transport carries two land units." });
      }
      if (counts.land > (sel.transport | 0) * 2) return pack({ ok: false, reason: "Each transport carries two land units. This selection needs more transports." });
      if (!seaZone && !coastOf(state, toId)) return pack({ ok: false, reason: to.name + " has no coast a transport can reach." });
      const lift = units.routePath(fromId, toId, "transport", through, undefined, graph);
      if (lift) {
        steps = lift.steps;
        amphib = !seaZone;
      } else {
        const far = units.routePath(fromId, toId, "transport", through, 8, graph);
        if (!far) return pack({ ok: false, reason: "No sea route reaches " + to.name + " through territory you hold, open water, or an ally. A base or a treaty does not skip the sea." });
        const hop = Math.min(units.byId.transport.move, far.distance);
        let stop = far.steps[hop];
        let guard = 0;
        while (stop && state.territories[stop] && state.territories[stop].ownerId !== actorId && !(state.board && state.board.kind && state.board.kind[stop] === "sea" && state.territories[stop].ownerId === "open") && guard < 6) {
          const idx = far.steps.indexOf(stop);
          if (idx <= 1) {
            const blockedAt = state.territories[far.steps[1]];
            return pack({ ok: false, reason: "The sea route toward " + to.name + " passes through " + (blockedAt ? blockedAt.name : "another theatre") + ", which you cannot enter. An ally can be crossed when the whole move stays within range and ends on the target. This move cannot stop there." });
          }
          stop = far.steps[idx - 1];
          guard += 1;
        }
        const mid = state.territories[stop];
        const sail = {};
        Object.keys(sel).forEach(function (id) {
          if (units.byId[id].domain === "sea") sail[id] = sel[id];
        });
        return gate({
          ok: true,
          partial: true,
          steps: far.steps,
          route: "Route: " + names(far.steps) + ". This turn can sail as far as " + (mid ? mid.name : "the next sea") + ". The landing is a later order. Units stay here until that sail is confirmed.",
          order: { type: "move", countryId: actorId, fromId: fromId, toId: stop, selection: sail },
          option: { toId: stop, kind: "move", name: mid ? mid.name : stop, routes: { transport: { steps: far.steps.slice(0, far.steps.indexOf(stop) + 1), distance: far.steps.indexOf(stop) } } }
        });
      }
    }
    if (!steps) {
      if (!coastOf(state, fromId) && counts.sea < 1 && counts.air < 1) {
        return pack({ ok: false, reason: from.name + " has no port, no ship, and no aircraft. Nothing here can cross the sea to " + to.name + "." });
      }
      return pack({ ok: false, reason: "No legal route reaches " + to.name + " with these units. The range, sea lane, transport, or access is short." });
    }
    const type = attacking ? "attack" : "move";
    const routes = {};
    Object.keys(sel).forEach(function (id) { routes[id] = { steps: steps.slice(), distance: steps.length - 1, amphibious: amphib && units.byId[id].domain === "land" }; });
    return gate({
      ok: true,
      partial: false,
      steps: steps,
      route: "Route: " + names(steps) + (amphib ? ". Transports carry the land units. The last step is the landing." : "."),
      order: { type: type, countryId: actorId, fromId: fromId, toId: toId, selection: sel },
      option: { toId: toId, kind: type, name: to.name, routes: routes }
    });
  }

  function destinations(state, fromId) {
    const from = state.territories[fromId];
    const legal = [];
    const blocked = [];
    if (!from) return { legal: legal, blocked: blocked };
    const ready = readyUnits(state, from);
    const types = Object.keys(ready).filter(function (id) {
      return (ready[id] | 0) > 0 && units.byId[id];
    });
    const friendly = passable(state, from.ownerId);
    const maxMove = types.reduce(function (best, id) { return Math.max(best, units.byId[id].move + (units.byId[id].domain === "air" ? 1 : 0)); }, 0);
    const destIds = state.board ? state.board.ids : map.ids;
    destIds.forEach(function (id) {
      if (id === fromId) return;
      const other = state.territories[id];
      if (!other) return;
      const able = {};
      const routes = {};
      const denied = [];
      const seaZone = !!(state.board && state.board.kind && state.board.kind[id] === "sea");
      types.forEach(function (unitId) {
        const spec = units.byId[unitId];
        const path = spec && spec.domain === "air"
          ? airRoute(state, fromId, id, unitId, from.ownerId, friendly, state.board || null)
          : units.routePath(fromId, id, unitId, friendly, undefined, state.board || null);
        if (path) {
          able[unitId] = ready[unitId];
          routes[unitId] = path;
        } else {
          const why = units.explainBlock(fromId, id, unitId, friendly, state.board || null);
          if (why) denied.push(why);
        }
      });
      const lift = !seaZone && (ready.transport | 0) > 0 && coastOf(state, id) ? units.routePath(fromId, id, "transport", friendly, undefined, state.board || null) : null;
      if (lift) {
        types.forEach(function (unitId) {
          if (able[unitId] || !units.byId[unitId] || units.byId[unitId].domain !== "land") return;
          able[unitId] = ready[unitId];
          routes[unitId] = { distance: lift.distance, steps: lift.steps.slice(), amphibious: true };
        });
      }
      const any = Object.keys(able).length > 0;
      let kind = "illegal";
      const openWater = seaZone && other.ownerId === "open";
      if (other.ownerId === from.ownerId || openWater) kind = "move";
      else if (hostile(state, from.ownerId, other.ownerId)) kind = "attack";
      else kind = "closed";
      if (any && (kind === "move" || kind === "attack")) {
        let cost = 0;
        Object.keys(routes).forEach(function (unitId) {
          if (routes[unitId].distance > cost) cost = routes[unitId].distance;
        });
        legal.push({ toId: id, name: other.name, kind: kind, units: able, routes: routes, cost: cost, denied: denied });
        return;
      }
      const neighbour = (neighboursOf(fromId, state) || []).indexOf(id) !== -1;
      let tempting = neighbour;
      if (!tempting) {
        types.forEach(function (unitId) {
          if (units.routePath(fromId, id, unitId, function () { return true; }, maxMove, state.board || null)) tempting = true;
        });
      }
      if (!tempting && !(kind === "closed" && any)) return;
      let reason = denied[0] || (other.name + " is not a legal destination.");
      if (kind === "closed" && any) {
        const holder = state.countries[other.ownerId];
        reason = "Hostilities with " + (holder ? holder.name : "that country") + " are closed. " + other.name + " is in range.";
        if (denied.length) reason += " " + denied[0];
      }
      const entry = { toId: id, name: other.name, kind: any ? "closed" : "illegal", reason: reason };
      if (kind === "closed" && any) {
        let closedCost = 0;
        Object.keys(routes).forEach(function (unitId) {
          if (routes[unitId].distance > closedCost) closedCost = routes[unitId].distance;
        });
        entry.units = able;
        entry.routes = routes;
        entry.cost = closedCost;
      }
      blocked.push(entry);
    });
    return { legal: legal, blocked: blocked };
  }

  function reach(state, territoryId) {
    const territory = state.territories[territoryId];
    const moves = [];
    const attacks = [];
    const closed = [];
    if (!territory) return { moves: moves, attacks: attacks, closed: closed };
    neighboursOf(territoryId, state).forEach(function (id) {
      const other = state.territories[id];
      if (other.ownerId === territory.ownerId) moves.push(id);
      else if (hostile(state, territory.ownerId, other.ownerId)) attacks.push(id);
      else closed.push(id);
    });
    return { moves: moves, attacks: attacks, closed: closed };
  }

  function factionCounts(state) {
    const counts = {};
    Object.keys(state.territories).forEach(function (id) {
      const owner = state.countries[state.territories[id].ownerId];
      if (!owner) return;
      counts[owner.factionId] = (counts[owner.factionId] || 0) + 1;
    });
    return counts;
  }

  function mapSuccessor(currentEra, nextEra, state) {
    const table = currentEra.successors || {};
    const playerFrom = state.seats.originalPlayerCountryId || state.seats.playerCountryId;
    const strategistFrom = state.seats.strategistCountryId;
    let role = state.seats.role;
    let playerCountryId = playerFrom ? table[playerFrom] : null;
    let strategistCountryId = strategistFrom ? table[strategistFrom] : null;
    const nextIds = {};
    nextEra.countries.forEach(function (country) { nextIds[country.id] = true; });
    if (role === "player" && !nextIds[playerCountryId]) {
      role = state.settings.allowSpectators ? "spectator" : "player";
      if (role === "player") playerCountryId = nextEra.countries[0].id;
    }
    if (role === "strategist" && !nextIds[strategistCountryId]) {
      role = "spectator";
      strategistCountryId = null;
    }
    const countryControl = {};
    const seen = {};
    if (playerCountryId) seen[playerCountryId] = true;
    Object.keys(state.countries).forEach(function (id) {
      if (state.countries[id].control !== "human" || id === playerFrom) return;
      const dest = table[id];
      if (dest && nextIds[dest] && !seen[dest]) {
        countryControl[dest] = "human";
        seen[dest] = true;
      }
    });
    return {
      role: role,
      playerCountryId: playerCountryId,
      strategistCountryId: strategistCountryId,
      countryControl: countryControl
    };
  }

  function startNextEra(state) {
    const current = eras.ERAS[state.eraId];
    if (!current || !current.next || !eras.ERAS[current.next]) {
      return { ok: false, reason: "No further era is prepared. The Lattice War is the last scenario in this edition." };
    }
    const next = eras.ERAS[current.next];
    const counts = factionCounts(state);
    let best = null;
    Object.keys(counts).forEach(function (id) {
      if (!best || counts[id] > best.n) best = { id: id, n: counts[id] };
    });
    const playerId = state.seats.originalPlayerCountryId || state.seats.playerCountryId;
    const playerFaction = playerId && state.countries[playerId] ? state.countries[playerId].factionId : null;
    const legacy = !!(playerFaction && best && best.id === playerFaction);
    const chronicle = (state.chronicle || []).slice();
    chronicle.push({
      eraId: state.eraId,
      year: state.year,
      summary: state.eraName + " closed in " + state.year + ". " + (state.winner ? state.winner.reason : "No victory had been decided."),
      legacy: legacy
    });
    const mapped = mapSuccessor(current, next, state);
    const setup = {
      eraId: next.id,
      randomStart:!!current.terrain,
      mode: state.mode,
      presentation: state.presentation,
      aiEnabled: state.settings.aiEnabled,
      risk: state.settings.risk,
      clockEnabled: state.settings.clockEnabled,
      clockSeconds: state.settings.clockSeconds,
      clockRule: state.settings.clockRule,
      allowSpectators: state.settings.allowSpectators,
      allowStrategists: state.settings.allowStrategists,
      role: mapped.role,
      playerCountryId: mapped.playerCountryId,
      strategistCountryId: mapped.strategistCountryId,
      strategistProfile: state.seats.strategistProfile,
      passTable:state.settings.passTable,
      tableNames:Object.fromEntries(Object.entries(state.tableNames||{}).filter(([id])=>current.successors?.[id])
        .map(([id,name])=>[current.successors[id],name])),
      countryControl: mapped.countryControl
    };
    const fresh = startCampaign(setup);
    if (state.practice) fresh.practice = true;
    fresh.id = state.id;
    fresh.chronicle = chronicle;
    fresh.presentation = state.presentation;
    const heir = mapped.playerCountryId && fresh.countries[mapped.playerCountryId];
    if (legacy && heir) {
      heir.influence = Math.min(6, heir.influence + 1);
      fresh.legacyNote = "Legacy carried: your faction finished ahead on territory, so " + heir.name + " begins with 1 extra influence. Forces, ownership, and politics were reset to " + next.name + ".";
    } else {
      fresh.legacyNote = "No territorial legacy. Forces, ownership, relations, and the year were reset to " + next.name + ". The chronicle keeps the previous era.";
    }
    pushLog(fresh, { kind: "system", text: fresh.legacyNote });
    pushLog(fresh, { kind: "system", text: "Kept between eras: chronicle, seat, presentation, mode, and AI settings. Reset: countries, forces, allegiance, industry, and the year." });
    return { ok: true, state: fresh };
  }

  // A fictional, hotseat position. Script only the opening misses.
  function channelPractice() {
    const state=startCampaign({eraId:"1588",playerCountryId:"spain",countryControl:{england:"human"},
      mode:"turn",role:"player",presentation:"admiralty",clockEnabled:false});
    state.practice=true;
    state.phase="combatMove";
    Object.assign(state.territories.biscay,{ownerId:"spain",units:{galleon:5}});
    Object.assign(state.territories.channel,{ownerId:"england",units:{galleon:3},defence:0});
    syncUnits(state);
    state.log=[];
    const result=applyAction(state,{type:"attack",countryId:"spain",fromId:"biscay",toId:"channel",selection:{galleon:3}});
    if (!result.ok) throw new Error(result.reason);
    pushLog(state,{kind:"system",text:"Channel practice · Play both fleets. After round one, call in ships from England or Biscay. Autosave is off."});
    return state;
  }

  function practiceBattle() {
    const state = startCampaign({eraId:"1914", playerCountryId:"germany", countryControl:{france:"human"},
      mode:"turn", role:"player", presentation:"admiralty", clockEnabled:false});
    state.practice = true;
    state.phase = "combatMove";
    Object.assign(state.territories.italy, {ownerId:"france",units:{infantry:4}});
    Object.assign(state.territories.france, {defence:0,units:{infantry:3}});
    state.territories.germany.units = {infantry:6};
    syncUnits(state);
    state.log = [];
    const opening = {d6:()=>6};
    for (const order of [{type:"attack",fromId:"germany",toId:"france",selection:{infantry:2}}, {type:"rollBattle"}]) {
      const result = applyAction(state, {...order,countryId:"germany"}, opening);
      if (!result.ok) throw new Error(result.reason);
    }
    pushLog(state,{kind:"system",text:"Fictional practice · Both sides missed in round one. Choose orders for both sides or try Auto. Browser autosave is off."});
    return state;
  }

  function syncUnits(state) {
    if (units && units.sync) units.sync(state);
    return state;
  }

  function serialize(state) {
    return JSON.stringify(state);
  }

  function validateSave(data) {
    if (!data || typeof data !== "object") return { ok: false, reason: "That save was empty." };
    if (data.version !== 1 && data.version !== VERSION) return { ok: false, reason: "That save is from a different edition." };
    if (!data.territories || !data.countries || !data.order || !data.eraId) {
      return { ok: false, reason: "That save is missing the campaign." };
    }
    if (!eras.ERAS[data.eraId]) return { ok: false, reason: "That save names an unknown era." };
    if (data.mode !== "turn" && data.mode !== "timeline") return { ok: false, reason: "That save has no recognised mode." };
    if (data.front) {
      const e=data.front;
      if (data.mode!=="turn" || !data.territories[e.fromId] || !data.territories[e.toId] ||
        !data.countries[e.countryId] || !data.countries[e.defenderId] || e.status!=="decision" ||
        !e.held || !e.attackers || !Array.isArray(e.history) || (e.aid && !["attacker","defender"].includes(e.aid)))
        return {ok:false,reason:"The saved Faultline is incomplete."};
    }
    const savedIds = data.board && data.board.ids ? data.board.ids : map.ids;
    const savedNames = data.board && data.board.names ? data.board.names : map.names;
    for (let i = 0; i < savedIds.length; i += 1) {
      const id = savedIds[i];
      const territory = data.territories[id];
      if (!territory) return { ok: false, reason: "That save is missing " + (savedNames[id] || id) + "." };
      if (typeof territory.forces !== "number" || territory.forces < 0 || territory.forces !== Math.floor(territory.forces)) {
        return { ok: false, reason: "Forces on " + (territory.name || id) + " are invalid." };
      }
      if (!data.countries[territory.ownerId]) return { ok: false, reason: "A territory owner is missing." };
    }
    return { ok: true };
  }

  function loadFromString(raw) {
    if (typeof raw !== "string" || !raw.trim()) return { ok: false, reason: "That save was empty." };
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      return { ok: false, reason: "That save could not be read." };
    }
    const check = validateSave(data);
    if (!check.ok) return check;
    const incoming = data.version;
    if (!data.log) data.log = [];
    data.tableNames=tableNames(data.tableNames,data.countries);
    const offers=Array.isArray(data.pacts) ? data.pacts : [];
    data.pacts=[];
    for (const p of offers) {
      if (!validPact(data,p) || pactFor(data,p.from) || pactFor(data,p.to) ||
          !Number.isInteger(p.left) || p.left<1 || p.left>4) continue;
      data.pacts.push({from:p.from,to:p.to,target:p.target,active:p.active===true,left:p.left,
        used:[p.from,p.to].filter(id=>Array.isArray(p.used) && p.used.includes(id))});
    }
    data.awaitingSeat=!!(data.awaitingSeat && data.settings?.passTable && data.clock && data.mode==="turn" &&
      !data.engagement && data.countries[data.activeCountryId]?.control==="human");
    if (data.awaitingSeat) data.clock.deadline=null;
    if ("tableChat" in data) {
      data.tableChat = Array.isArray(data.tableChat) ? data.tableChat.slice(-80).filter(function (m) {
        return m && typeof m.name === "string" && typeof m.text === "string" && m.text.trim();
      }).map(function (m) { return { name: m.name.slice(0,80), text: m.text.slice(0,240),
        ...(typeof m.where==="string" && Object.hasOwn(data.territories,m.where) ? {where:m.where} : {}),
        ...(Number.isInteger(m.round) && m.round>0 ? {round:m.round} : {}) }; }) : [];
    }
    if (!data.orderQueue) data.orderQueue = [];
    if (!data.research) data.research = {};
    if (!data.spent) data.spent = {};
    if (!data.moved) data.moved = {};
    if (!data.purchased) data.purchased = {};
    if (!data.paid) {
      data.paid = {};
      Object.keys(data.countries || {}).forEach(function (id) { data.paid[id] = 2; });
    }
    if (data.mode === "turn" && PHASES.indexOf(data.phase) === -1) data.phase = "purchase";
    Object.keys(data.countries || {}).forEach(function (id) {
      if (!data.countries[id].doctrine) data.countries[id].doctrine = "defensive";
    });
    if (!data.timeline) data.timeline = { playing: false, speed: 1, cursor: 0, incomeYear: data.year };
    data.timeline.playing = false;
    if (!data.clock) data.clock = { remaining: data.settings && data.settings.clockSeconds ? data.settings.clockSeconds : CLOCK_DEFAULT, warned: false };
    if (data.clock.restarted !== true) data.clock.restarted = false;
    if (!data.lanes) {
      const savedEra = eras.ERAS[data.eraId];
      if (savedEra && savedEra.disruptions && savedEra.disruptions.length) data.lanes = buildLanes(savedEra);
    }
    if (!data.chronicle) data.chronicle = [];
    if (!data.ledger) data.ledger = [];
    if (!data.consultMemory) data.consultMemory = {};
    const namedIds = data.board && data.board.ids ? data.board.ids : map.ids;
    const named = data.board && data.board.names ? data.board.names : map.names;
    namedIds.forEach(function (id) {
      if (data.territories[id] && named[id]) data.territories[id].name = named[id];
    });
    ensureWorks(data);
    if (incoming === 1) {
      namedIds.forEach(function (id) {
        if (data.territories[id]) units.migrateLegacy(data.territories[id]);
      });
    }
    data.version = VERSION;
    syncUnits(data);
    return { ok: true, state: data };
  }

  const storage = {
    key: SAVE_KEY,
    save: function (state) {
      if (typeof localStorage === "undefined") return { ok: false, reason: "This browser has no local storage." };
      try {
        localStorage.setItem(SAVE_KEY, serialize(state));
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: "The browser refused to store the campaign." };
      }
    },
    load: function () {
      if (typeof localStorage === "undefined") return { ok: false, reason: "This browser has no local storage." };
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { ok: false, reason: "No campaign is saved in this browser." };
      const result = loadFromString(raw);
      if (!result.ok) {
        try { localStorage.setItem(SAVE_KEY + ".invalid", raw); } catch (error) { /* keep the failure reason */ }
      }
      return result;
    }
  };

  const api = {
    VERSION: VERSION,
    SAVE_KEY: SAVE_KEY,
    PROFILES: PROFILES,
    CLOCK_SECONDS: CLOCK_SECONDS,
    CLOCK_CHOICES: CLOCK_CHOICES,
    CLOCK_URGENT: CLOCK_URGENT,
    CLOCK_DEFAULT: CLOCK_DEFAULT,
    startCampaign: startCampaign,
    practiceBattle, channelPractice, battleTerrain,
    startNextEra: startNextEra,
    applyAction: applyAction,
    legalAction: legalAction,
    resolveCombat: resolveCombat,
    changeAllegiance: changeAllegiance,
    itinerary, advanceTurn: advanceTurn,
    advanceTimeline: advanceTimeline,
    applyClockExpiry: applyClockExpiry,
    restartClock: restartClock,
    castVeto: castVeto,
    restoreCountry: restoreCountry,
    pactFor, pactAction, pactEligible, concede, acceptSeat, skipTurn, turnControl, unitBalance, fieldOrders, fieldStatus,
    endHumanTurn: endHumanTurn,
    stageAction: stageAction,
    queuedSpend: queuedSpend,
    spendable: spendable,
    researchTracks: researchTracks,
    researchOwned: researchOwned,
    commitQueue: commitQueue,
    inSupply: inSupply,
    hostile: hostile,
    relation: relation,
    borders: borders,
    productionOf: productionOf,
    incomeLines: incomeLines,
    nationalObjectives: nationalObjectives,
    objectivePayout: objectivePayout,
    totalForces: totalForces,
    recentJourneys,
    canActAs: canActAs,
    leaveSeat: leaveSeat,
    rejoinSeat: rejoinSeat,
    setRecommendation: setRecommendation,
    previewAllegiance: previewAllegiance,
    previewHostilities: previewHostilities,
    reach: reach,
    destinations: destinations,
    planExpedition: planExpedition,
    eventOffers: eventOffers,
    chooseEventChoice: chooseEventChoice,
    battleChoices: battleChoices,
    battlePools, watchAiBattles, canHoldFront, holdFront, aidSide, aidFront,
    retreatOptions: retreatOptions,
    validateEra: validateEra,
    validateSave: validateSave,
    loadFromString: loadFromString,
    serialize: serialize,
    storage: storage,
    pushLog: pushLog,
    factionById: factionById,
    factionName: factionName,
    checkVictory: checkVictory,
    ensureYearIncome: ensureYearIncome,
    makeSeededRng: makeSeededRng,
    makeRandomRng: makeRandomRng,
    neighboursOf: neighboursOf,
    ownedTerritories: ownedTerritories,
    sites: sites,
    seaReach: function (state, fromId, ownerId) {
      const owner = ownerId || (state.territories[fromId] && state.territories[fromId].ownerId);
      if (!owner) return false;
      const friendly = friendlyOwner(state, owner);
      const reachIds = state.board ? state.board.ids : map.ids;
      for (let i = 0; i < reachIds.length; i += 1) {
        const id = reachIds[i];
        if (id === fromId) continue;
        const other = state.territories[id];
        if (!other || other.ownerId === owner || !coastOf(state, id)) continue;
        if (state.board && state.board.kind && state.board.kind[id] === "sea") continue;
        if (units.routePath(fromId, id, "transport", friendly, undefined, state.board || null)) return true;
      }
      return false;
    },
    draftSelection: function (state, fromId, toId, keep) {
      const territory = state.territories[fromId];
      if (!territory) return {};
      if(state.board?.kind?.[toId]==="sea"){
        const legal=destinations(state,fromId).legal.find(t=>t.toId===toId);
        const ships=Object.entries(legal?.units||{}).filter(([id])=>units.byId[id]?.domain==="sea");
        const draft=Object.fromEntries(ships);
        let left=keep|0;
        for(const [id,n] of ships){
          const held=Math.min(left,n);left-=held;
          draft[id]-=held;
          if(!draft[id]) delete draft[id];
        }
        return draft;
      }
      return units.draft(readyUnits(state, territory), fromId, toId, keep | 0, friendlyOwner(state, territory.ownerId));
    },
    PHASES: PHASES,
    phaseOf: phaseOf,
    phaseLabel: phaseLabel,
    DOCTRINES: ["defensive", "balanced", "diplomatic", "expansionist"],
    doctrineName: doctrineName,
    unitStrength: function (bag) { return units.strengthOf(bag); },
    syncUnits: syncUnits,
    viewerOf: function (state) { return units.viewerOf(state); },
    viewerFor: function (state, ui) {
      const ack = ui && ui.privacyAck;
      if (ack && state && ack === state.activeCountryId) {
        const country = state.countries[ack];
        if (country && country.control === "human" && !country.eliminated) return country.id;
      }
      return units.viewerOf(state);
    },
    assessVisibility: function (state, viewerId, subjectId) { return units.assessVisibility(state, viewerId, subjectId); },
    unitCatalogue: units.CATALOGUE,
    availableUnits: availableUnits
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLRules = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
