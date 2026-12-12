(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") return require(path);
    return g[key];
  }

  const map = load("./map", "FLMap");
  const rules = load("./rules", "FLRules");
  const eras = load("./scenarios", "FLEras");
  const geo = load("./geography", "FLGeo");
  const seats = load("./seats", "FLSeats");
  const units = load("./units", "FLUnits");
  const ai = load("./ai", "FLAI");

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function hash(text) {
    let n = 0;
    const s = String(text);
    for (let i = 0; i < s.length; i += 1) n = (n * 33 + s.charCodeAt(i)) >>> 0;
    return n;
  }

  function hex(n) {
    const s = n.toString(16);
    return s.length === 1 ? "0" + s : s;
  }

  function mix(a, b, t) {
    const pa = parseInt(String(a).slice(1), 16);
    const pb = parseInt(String(b).slice(1), 16);
    const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
    const gch = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
    const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
    return "#" + hex(r) + hex(gch) + hex(bl);
  }

  function card(title, body) {
    return '<section class="card"><h2>' + esc(title) + "</h2>" + body + "</section>";
  }

  function die(face, caption) {
    const n = Math.max(1, Math.min(6, face | 0));
    let pips = "";
    for (let i = 0; i < 9; i += 1) pips += "<i></i>";
    return '<div><div class="die" data-face="' + n + '" role="img" aria-label="' + esc(caption) + " " + n + '">' + pips + '</div><div class="die-cap">' + esc(caption) + "</div></div>";
  }

  function portrait(country, factionColor) {
    const n = hash(country.id);
    const skin = ["#f3d2b5", "#e7b48a", "#c68642", "#8d5524", "#f6e0cc"][n % 5];
    const hair = ["#1c1a22", "#3a2a24", "#6b3a2a", "#22262e", "#4a3428"][Math.floor(n / 5) % 5];
    const style = n % 4;
    const hairPath = [
      '<path d="M18 46c2-20 14-30 28-30s26 12 28 32c-8-8-16-10-28-8-10 2-18 2-28 6z" fill="' + hair + '"/>',
      '<path d="M16 50c4-24 16-34 30-32 12 2 22 12 26 30-6-14-18-18-30-16-8 1-16 6-26 18z" fill="' + hair + '"/>',
      '<path d="M22 44c0-16 10-26 24-26s24 10 24 26v8H22z" fill="' + hair + '"/>',
      '<path d="M20 48c6-22 18-30 34-28 4 10 4 20 2 28-8-10-16-12-24-10-6 2-10 4-12 10z" fill="' + hair + '"/>'
    ][style];
    return '<svg class="portrait" viewBox="0 0 80 104" role="img" aria-label="Original portrait plate for ' + esc(country.name) + '">' +
      '<rect width="80" height="104" fill="' + factionColor + '"/>' +
      '<circle cx="40" cy="42" r="22" fill="' + skin + '"/>' + hairPath +
      '<rect x="18" y="68" width="44" height="28" rx="6" fill="' + country.accent + '"/>' +
      '<circle cx="40" cy="78" r="4" fill="' + factionColor + '"/>' +
      "</svg>";
  }

  function sigil(country, factionColor) {
    const n = hash(country.id);
    const charge = n % 3;
    const inner = charge === 0
      ? '<rect x="34" y="22" width="12" height="36" fill="' + factionColor + '"/>'
      : charge === 1
        ? '<polygon points="40,20 52,44 28,44" fill="' + factionColor + '"/>'
        : '<circle cx="40" cy="34" r="10" fill="none" stroke="' + factionColor + '" stroke-width="3"/>';
    return '<svg class="sigil" viewBox="0 0 80 80" role="img" aria-label="Board sigil for ' + esc(country.name) + '">' +
      '<circle cx="40" cy="40" r="34" fill="#1a140e" stroke="' + country.accent + '" stroke-width="3"/>' +
      inner + '<path d="M24 58h32" stroke="' + country.accent + '" stroke-width="2"/>' +
      "</svg>";
  }

  function shortName(id) {
    const names = {
      "north-america": "N. America",
      "latin-america": "Latin America",
      "british-isles": "Britain",
      scandinavia: "Scandinavia",
      france: "W. Europe",
      germany: "C. Europe",
      italy: "Italy",
      balkans: "Balkans",
      russia: "N. Eurasia",
      "north-africa": "N. Africa",
      subsahara: "Sub-Saharan",
      "middle-east": "Middle East",
      india: "India",
      china: "E. Asia",
      japan: "Japan",
      oceania: "SE Asia"
    };
    return names[id] || map.names[id];
  }

  function seatCountryId(state) {
    if (!state || !state.seats) return null;
    if (state.seats.role === "strategist") return state.seats.strategistCountryId || null;
    if (state.seats.role === "player") return state.seats.playerCountryId || null;
    return null;
  }

  function holdingsOf(state, countryId) {
    const country = state.countries[countryId];
    return rules.ownedTerritories(state, countryId).slice().sort(function (a, b) {
      if (a.id === country.capital) return -1;
      if (b.id === country.capital) return 1;
      return b.name.localeCompare(a.name);
    });
  }

  function actingId(state, ui) {
    if (!state || state.seats.role !== "player") return null;
    if (state.winner && !state.winner.continued) return null;
    if (state.mode === "turn") {
      const active = state.countries[state.activeCountryId];
      return active && active.control === "human" && !active.eliminated && !active.inactive ? active.id : null;
    }
    if (state.timeline.playing) return null;
    const preferred = ui.commandId || state.seats.playerCountryId;
    const country = preferred && state.countries[preferred];
    if (country && country.control === "human" && !country.eliminated) return preferred;
    const ids = Object.keys(state.countries);
    for (let i = 0; i < ids.length; i += 1) {
      const item = state.countries[ids[i]];
      if (item.control === "human" && !item.eliminated) return ids[i];
    }
    return null;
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

  function clockControl(state, ui) {
    if (!state.settings || !state.settings.clockEnabled || !state.clock) {
      return '<p class="clock-control">No clock</p>';
    }
    const allowance = state.settings.clockSeconds || (rules.CLOCK_DEFAULT || 120);
    const used = !!state.clock.restarted;
    const active = state.countries[state.activeCountryId];
    const human = active && active.control === "human" && !active.inactive;
    const choices = (rules.CLOCK_CHOICES || []).filter(function (choice) { return choice.seconds <= allowance; });
    if (!choices.some(function (choice) { return choice.seconds === allowance; })) {
      choices.push({ seconds: allowance, label: clockLabel(allowance) });
    }
    if (choices.length < 2 && allowance > 10) {
      const half = Math.max(10, Math.floor(allowance / 2));
      if (!choices.some(function (choice) { return choice.seconds === half; })) {
        choices.push({ seconds: half, label: clockLabel(half) });
      }
    }
    choices.sort(function (a, b) { return b.seconds - a.seconds; });
    const picked = ui && ui.clockChoice && ui.clockChoice <= allowance ? ui.clockChoice : allowance;
    const options = choices.map(function (choice) {
      return '<option value="' + choice.seconds + '"' + (choice.seconds === picked ? " selected" : "") + ">" + esc(choice.label) + "</option>";
    }).join("");
    const status = used ? "Restart used" : "One restart left";
    return '<div class="clock-control"><span>Play clock <strong data-clock-time>' + clockLabel(state.clock.remaining) + "</strong> · " + status + "</span>" +
      '<label>Restart at <select data-field="clock-restart"' + (used || !human ? " disabled" : "") + ' aria-label="Restart length">' + options + "</select></label>" +
      '<button type="button" class="btn" data-act="restart-clock"' + (used || !human ? " disabled" : "") + ">Restart clock</button></div>";
  }

  function expiryName(rule) {
    if (rule === "queue") return "execute staged orders";
    if (rule === "ai") return "hand the rest of the turn to AI";
    return "auto-pass";
  }

  function relationWord(n) {
    if (n >= 2) return "allied";
    if (n === 1) return "cordial";
    if (n === 0) return "uncommitted";
    if (n === -1) return "hostile";
    return "at war";
  }

  function fillFor(state, country) {
    const faction = rules.factionById(state, country.factionId);
    return mix(country.accent, faction ? faction.color : "#888888", 0.5);
  }

  function landFill(state, country) {
    if (!country) return "#d9d3c6";
    return mix(fillFor(state, country), "#f6f1e6", 0.58);
  }

  function campaignSvg(state) {
    const view = geo.view;
    const board = state.board;
    const anime = state.presentation === "anime";
    const land = board.ids.map(function (id) {
      const at = board.points[id];
      const sea = board.kind[id] === "sea";
      return '<g class="territory' + (sea ? " sea-zone" : "") + '" data-id="' + id + '"><ellipse cx="' + at[0] + '" cy="' + at[1] + '" rx="' + (sea ? 150 : 108) + '" ry="' + (sea ? 86 : 68) + '"><title>' + esc(board.names[id]) + "</title></ellipse></g>";
    }).join("");
    let lanes = "";
    let lands = "";
    (board.links || []).forEach(function (link) {
      const a = board.points[link[0]];
      const b = board.points[link[1]];
      if (!a || !b) return;
      if (link[2]) {
        lanes += '<line class="sea-lane" data-a="' + link[0] + '" data-b="' + link[1] + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"><title>Sea zone link. Open water until a fleet occupies it.</title></line>';
      } else {
        lands += '<line class="land-link" data-a="' + link[0] + '" data-b="' + link[1] + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"><title>Land border.</title></line>';
      }
    });
    const theatres = board.ids.map(function (id) {
      const at = board.points[id];
      return '<g class="theatre-label" data-id="' + id + '" data-pin data-x="' + at[0] + '" data-y="' + at[1] + '"><text class="t-label" data-short="' + esc(board.names[id]) + '" data-full="' + esc(board.names[id]) + '" y="0" text-anchor="middle">' + esc(board.names[id]) + "</text></g>";
    }).join("");
    return '<svg id="world-map" data-presentation="' + (anime ? "anime" : "board") + '" viewBox="' +
      view.x + " " + view.y + " " + view.w + " " + view.h +
      '" role="img" aria-label="Campaign map">' +
      "<defs>" +
      '<marker id="arrow-attack" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6 Z" fill="#a33b32"/></marker>' +
      '<marker id="arrow-move" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6 Z" fill="#2f6b4f"/></marker>' +
      "</defs>" +
      '<g id="world-camera">' +
      '<rect class="ocean-fill" x="-4000" y="-4000" width="16000" height="16000"/>' +
      '<g id="land">' + land + "</g>" +
      '<g id="lanes">' + lanes + "</g>" +
      '<g id="rails">' + lands + "</g>" +
      '<g id="routes"></g>' +
      '<g id="markers"></g>' +
      '<g id="place-labels"></g>' +
      '<g id="theatre-labels">' + theatres + "</g>" +
      "</g></svg>";
  }

  function placeId(place, board) {
    if (board && board.places && board.places[place.name]) return board.places[place.name];
    return place.territory;
  }

  function mapSvg(state) {
    const board = state && state.board && state.board.overlay ? state.board : null;
    const view = geo.view;
    const anime = state.presentation === "anime";
    const groups = { context: [] };
    const ids = board ? board.ids : map.ids;
    ids.forEach(function (id) { groups[id] = []; });
    const ordered = geo.places.slice().sort(function (a, b) { return a.zoom - b.zoom; });
    ordered.forEach(function (place) {
      const id = placeId(place, board);
      const path = '<path fill-rule="evenodd" d="' + place.d + '"><title>' + esc(place.name) + "</title></path>";
      if (groups[id]) groups[id].push(path);
      else groups.context.push(path);
    });
    let land = ids.filter(function (id) { return groups[id] && groups[id].length; }).map(function (id) {
      const fine = board && board.fine && board.fine[id] ? " fine" : "";
      return '<g class="territory' + fine + '" data-id="' + id + '">' + groups[id].join("") + "</g>";
    }).join("");
    if (groups.context.length) land += '<g class="territory context" fill="#5c6b58">' + groups.context.join("") + "</g>";
    if (board) {
      board.ids.forEach(function (id) {
        if (!board.points[id]) return;
        const at = board.points[id];
        if (board.kind && board.kind[id] === "sea") {
          land += '<g class="territory sea-zone fine" data-id="' + id + '"><ellipse cx="' + at[0] + '" cy="' + at[1] + '" rx="78" ry="46"><title>' + esc(board.names[id]) + ". Schematic sea zone at a real coordinate, not a surveyed boundary.</title></ellipse></g>";
          return;
        }
        if (board.fine && board.fine[id] && board.marks && board.marks[id] && !(groups[id] && groups[id].length)) {
          const rx = board.marks[id];
          land += '<g class="territory zone-mark fine" data-id="' + id + '"><ellipse cx="' + at[0] + '" cy="' + at[1] + '" rx="' + rx + '" ry="' + (Math.round(rx * 0.72 * 100) / 100) + '"><title>' + esc(board.names[id]) + ". Schematic zone at a real coordinate, not a surveyed boundary.</title></ellipse></g>";
        }
      });
    }
    let lanes = "";
    if (board) {
      Object.keys(board.sea || {}).forEach(function (key) {
        const pair = key.split("|");
        const a = board.points[pair[0]];
        const b = board.points[pair[1]];
        if (!a || !b) return;
        lanes += '<line class="sea-lane" data-a="' + pair[0] + '" data-b="' + pair[1] + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"><title>Sea lane on the shared map. Schematic, not a surveyed route.</title></line>';
      });
    } else {
      map.links.forEach(function (link) {
        if (!link[2]) return;
        const a = geo.theatres[link[0]];
        const b = geo.theatres[link[1]];
        lanes += '<line class="sea-lane" data-a="' + link[0] + '" data-b="' + link[1] + '" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"/>';
      });
    }
    const oceans = geo.oceans.map(function (ocean) {
      return '<g class="ocean-label" data-pin data-x="' + ocean.x + '" data-y="' + ocean.y + '"><text text-anchor="middle">' + esc(ocean.name) + "</text></g>";
    }).join("");
    const theatres = ids.map(function (id) {
      const at = board && board.points && board.points[id]
        ? { x: board.points[id][0], y: board.points[id][1] }
        : ((map.point && map.point(id, "label")) || geo.theatres[id]);
      if (!at) return "";
      const full = board && board.names && board.names[id] ? board.names[id] : map.names[id];
      const fine = board && board.fine && board.fine[id] ? " fine" : "";
      return '<g class="theatre-label' + fine + '" data-id="' + id + '" data-pin data-x="' + at.x + '" data-y="' + at.y + '"><text class="t-label" data-short="' + esc(board ? full : shortName(id)) + '" data-full="' + esc(full) + '" y="0" text-anchor="middle">' + esc(board ? full : shortName(id)) + "</text></g>";
    }).join("");
    const places = geo.places.filter(function (place) { return place.label; }).map(function (place) {
      return '<text class="place-label" data-zoom="' + place.zoom + '" x="' + place.x + '" y="' + place.y + '" text-anchor="middle">' + esc(place.name) + "</text>";
    }).join("");
    let rails = "";
    map.links.forEach(function (link) {
      if (link[2]) return;
      if (board && (!board.points[link[0]] || !board.points[link[1]])) return;
      const a = board && board.points[link[0]] ? { x: board.points[link[0]][0], y: board.points[link[0]][1] } : geo.theatres[link[0]];
      const b = board && board.points[link[1]] ? { x: board.points[link[1]][0], y: board.points[link[1]][1] } : geo.theatres[link[1]];
      if (!a || !b) return;
      rails += '<line class="rail-line" data-a="' + link[0] + '" data-b="' + link[1] + '" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"><title>Railway link. A schematic connection between adjacent land theatres in eras that have railways. Not a surveyed line.</title></line>';
    });
    return '<svg id="world-map" data-presentation="' + (anime ? "anime" : "board") + '" viewBox="' +
      view.x + " " + view.y + " " + view.w + " " + view.h +
      '" role="img" aria-label="World map">' +
      "<defs>" +
      '<marker id="arrow-attack" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6 Z" fill="#a33b32"/></marker>' +
      '<marker id="arrow-move" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6 Z" fill="#2f6b4f"/></marker>' +
      "</defs>" +
      '<g id="world-camera">' +
      '<use class="world-copy" href="#world-body" transform="translate(-' + geo.width + ' 0)"/>' +
      '<g id="world-body">' +
      '<rect class="ocean-fill" x="0" y="-400" width="' + geo.width + '" height="3400"/>' +
      '<path class="graticule" d="' + geo.graticule + '"/>' +
      oceans +
      (geo.polar ? '<path class="polar" d="' + geo.polar + '"/>' : "") +
      '<g id="land">' + land + "</g>" +
      '<g id="lanes">' + lanes + "</g>" +
      '<g id="rails">' + rails + "</g>" +
      '<g id="routes"></g>' +
      '<g id="markers"></g>' +
      '<g id="place-labels">' + places + "</g>" +
      '<g id="theatre-labels">' + theatres + "</g>" +
      "</g>" +
      '<use class="world-copy" href="#world-body" transform="translate(' + geo.width + ' 0)"/>' +
      "</g></svg>";
  }

  function markerScale(k) {
    return (geo.view.w / 2100) / (k || 1);
  }

  function plantedScale() {
    return geo.view.w / 2100;
  }

  function displayOf(ui) {
    const raw = ui && ui.display ? ui.display : {};
    return {
      pieces: raw.pieces === "many" ? "many" : "single",
      names: raw.names !== false,
      lanes: raw.lanes !== false,
      grid: raw.grid !== false,
      sites: raw.sites !== false,
      camera: raw.camera !== false,
      rail: raw.rail !== false,
      allLanes: !!raw.allLanes
    };
  }

  function syncMapZoom(svg, k) {
    if (!svg) return;
    const screen = markerScale(k).toFixed(4);
    const planted = plantedScale().toFixed(4);
    const names = svg.getAttribute("data-names") !== "off";
    const box = svg.viewBox.baseVal;
    const ppu = ((svg.getBoundingClientRect().width || box.width) / (box.width || 1)) * (k || 1);
    const target = Math.max(24, Math.min(38, 22 + (k || 1) * 3.2));
    const board = (target / (14 * Math.max(ppu, 0.04))).toFixed(4);
    svg.querySelectorAll("[data-pin]").forEach(function (node) {
      const scale = node.hasAttribute("data-board") ? board : node.hasAttribute("data-map") ? planted : screen;
      node.setAttribute("transform", "translate(" + node.getAttribute("data-x") + " " + node.getAttribute("data-y") + ") scale(" + scale + ")");
    });
    svg.querySelectorAll(".place-label").forEach(function (node) {
      const need = Number(node.getAttribute("data-zoom")) || 1;
      node.style.display = names && k + 0.05 >= Math.max(need, 4.6) ? "" : "none";
    });
    svg.querySelectorAll(".ocean-label").forEach(function (node) {
      node.setAttribute("opacity", names && k <= 2.4 ? "1" : "0");
    });
    svg.querySelectorAll(".theatre-label").forEach(function (node) {
      const text = node.querySelector("text");
      const selected = node.getAttribute("data-id") && node.getAttribute("data-id") === svg.getAttribute("data-selected");
      const fine = node.classList.contains("fine");
      const full = text && (selected || k >= 3.2);
      if (text) {
        text.textContent = full ? text.getAttribute("data-full") : text.getAttribute("data-short");
        text.style.fontSize = selected ? "18px" : "13px";
      }
      const show = selected || (fine ? k >= 1.7 : k < 4.2);
      node.setAttribute("opacity", names && show ? "1" : "0");
    });
    svg.querySelectorAll(".sea-zone").forEach(function (node) {
      node.style.display = k >= 1.05 ? "" : "none";
    });
    svg.querySelectorAll(".zone-mark").forEach(function (node) {
      node.style.display = k >= 1.5 ? "" : "none";
    });
  }

  function applyDisplay(svg, ui) {
    if (!svg) return;
    const display = displayOf(ui);
    svg.setAttribute("data-names", display.names ? "on" : "off");
    svg.setAttribute("data-pieces", display.pieces);
    const lanes = svg.querySelector("#lanes");
    if (lanes) lanes.setAttribute("visibility", display.lanes ? "visible" : "hidden");
    const grid = svg.querySelector(".graticule");
    if (grid) grid.setAttribute("visibility", display.grid ? "visible" : "hidden");
  }

  function pieceShape(anime, color, small) {
    if (anime) {
      const outer = small ? 7 : 15;
      const inner = small ? 3.2 : 7;
      return '<polygon points="0,-' + outer + " " + (outer * 0.86).toFixed(1) + ",0 0," + outer + " -" + (outer * 0.86).toFixed(1) + ',0" fill="#fffaf2" stroke="#1c1a33" stroke-width="1.5"/>' +
        '<polygon points="0,-' + inner + " " + (inner * 0.8).toFixed(1) + ",0 0," + inner + " -" + (inner * 0.8).toFixed(1) + ',0" fill="' + color + '"/>';
    }
    const outer = small ? 6.2 : 15;
    const inner = small ? 3.5 : 10.5;
    return '<circle class="ring" r="' + outer + '" fill="' + color + '"/>' +
      '<circle r="' + inner + '" fill="#16120e"/>';
  }

  function pieceInk(anime) {
    return anime ? "#1c1a33" : "#f4ecdc";
  }

  function forceMarkers(anime, color, count, many) {
    const forces = Math.max(0, count | 0);
    if (!many) {
      return '<g class="unit-token">' + pieceShape(anime, color, false) +
        '<text y="4" text-anchor="middle" fill="' + pieceInk(anime) + '">' + forces + "</text></g>";
    }
    if (!forces) return "";
    const cap = 8;
    const shown = Math.min(forces, cap);
    const cols = shown > 4 ? 2 : 1;
    let body = "";
    for (let i = shown - 1; i >= 0; i -= 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = ((col - (cols - 1) / 2) * 14).toFixed(1);
      const y = (-row * 9).toFixed(1);
      body += '<g class="unit-token piece" transform="translate(' + x + " " + y + ')">' + pieceShape(anime, color, true) + "</g>";
    }
    if (forces > cap) {
      const y = (-Math.ceil(cap / cols) * 9 - 6).toFixed(1);
      body += '<text class="piece-more" y="' + y + '" text-anchor="middle">+' + (forces - cap) + "</text>";
    }
    return body;
  }

  function pin(cls, x, y, body) {
    return '<g class="' + cls + '" data-pin data-board data-x="' + x + '" data-y="' + y + '">' + body + "</g>";
  }

  function boardMarks(state, ui) {
    if (state && state.board) return campaignMarks(state);
    if (!seats) return "";
    let marks = "";
    const viewer = rules.viewerFor(state, ui);
    const selected = ui && ui.selectedId;
    map.ids.forEach(function (id) {
      const territory = state.territories[id];
      const owner = state.countries[territory.ownerId];
      const seen = owner ? rules.assessVisibility(state, viewer, owner.id).territories.filter(function (item) {
        return item.territoryId === id;
      })[0] : null;
      const units = seen && seen.units;
      const landCount = units ? (units.infantry | 0) + (units.artillery | 0) + (units.armour | 0) : 0;
      const seaCount = units ? (units.transport | 0) + (units.submarine | 0) + (units.destroyer | 0) + (units.carrier | 0) + (units.battleship | 0) : 0;
      const airCount = units ? (units.fighter | 0) + (units.bomber | 0) : 0;
      const showSub = units && (seen.status === "confirmed" || seen.status === "shared" || seen.status === "last-known") && (units.submarine | 0) > 0;
      const land = map.point(id, "land");
      const sea = map.point(id, "sea");
      const estimatedBody = seen && !units && seen.status !== "unknown" && (seen.forces | 0) > 0;
      if ((landCount > 0 || estimatedBody) && land) {
        marks += pin("land-base", land.x, land.y, '<ellipse cx="0" cy="1.5" rx="7.2" ry="3.1" fill="#1b140e"/><ellipse cx="0" cy="0.6" rx="6.2" ry="2.5" fill="#d7c091"/><title>Land base. ' + esc(territory.name) + "</title>");
      }
      if ((seaCount > 0 || showSub) && sea && sea.x !== (land && land.x)) {
        marks += pin("sea-pad", sea.x, sea.y, '<ellipse cx="0" cy="0" rx="7" ry="2.6" fill="#163044" stroke="#9ec4d4" stroke-width="0.6"/><title>Sea zone. ' + esc(territory.name) + "</title>");
      }
      if (id === selected && land) {
        const defence = territory.defence | 0;
        let chevrons = "";
        for (let i = 0; i < defence; i += 1) chevrons += '<path d="M' + (i * 3.2 - 3) + ' 0 l1.3 -2.2 l1.3 2.2" fill="none" stroke="#f4ecdc" stroke-width="0.7"/>';
        marks += pin("defence-mark", land.x + 18, land.y - 16, chevrons + "<title>Defence " + defence + " at " + esc(territory.name) + "</title>");
      }
      const field = seats.airfield(id);
      if (field && airCount > 0) {
        const aim = map.point(id, "air") || land;
        marks += '<line class="air-link" x1="' + field.x + '" y1="' + field.y + '" x2="' + aim.x + '" y2="' + aim.y + '"/>';
        marks += pin("airfield", field.x, field.y, '<path d="M-6.2 0 H6.2 M-6.2 1.8 H6.2" fill="none" stroke="#f4ecdc" stroke-width="0.9"/><title>' + esc(field.city) + ". Air route at " + esc(territory.name) + "</title>");
      }
      const harbour = seats.port(id);
      if (harbour && sea) {
        const built = state.ports && state.ports[id];
        marks += '<line class="port-link' + (built ? " built" : "") + '" x1="' + harbour.x + '" y1="' + harbour.y + '" x2="' + sea.x + '" y2="' + sea.y + '"/>';
        marks += pin("harbour" + (built ? " built" : ""), harbour.x, harbour.y, '<path d="M-5.5 2.2 H5.5 M0 2.2 V-4.2 M-2.6 -4.2 H2.6" fill="none" stroke="#e6c98a" stroke-width="1.15"/><title>' + esc(harbour.city) + ". Port for " + esc(territory.name) + (built ? ". Works installed." : "") + "</title>");
      }
    });
    Object.keys(state.countries).forEach(function (countryId) {
      const country = state.countries[countryId];
      if (!country || country.eliminated) return;
      const monument = seats.capital(state.eraId, countryId);
      if (!monument) return;
      const note = monument.city + ". Capital of " + country.name + "." + (monument.limitation ? " " + monument.limitation : "");
      marks += pin("capital-mark", monument.x, monument.y - 14, '<rect x="-1.3" y="-6.2" width="2.6" height="7.2" fill="#f4ecdc"/><rect x="-3.1" y="1" width="6.2" height="1.5" fill="#1b140e"/><path d="M0 -8.4 L-2.1 -5.6 H2.1 Z" fill="#e6c98a"/><title>' + esc(note) + "</title>");
    });
    return marks;
  }

  function campaignMarks(state) {
    const board = state.board;
    let marks = "";
    Object.keys(board.ports || {}).forEach(function (id) {
      const port = board.ports[id];
      const at = port.x != null ? [port.x, port.y] : board.points[port.territory || id];
      const sea = board.points[port.sea];
      const landName = board.names[port.territory || id] || port.city;
      if (!at || !sea) return;
      marks += '<line class="port-link built" x1="' + at[0] + '" y1="' + at[1] + '" x2="' + sea[0] + '" y2="' + sea[1] + '"/>';
      marks += pin("harbour built", at[0], at[1] + 22, '<path d="M-5.5 2.2 H5.5 M0 2.2 V-4.2 M-2.6 -4.2 H2.6" fill="none" stroke="#e6c98a" stroke-width="1.15"/><title>' + esc(port.city) + ". Port for " + esc(landName) + ". " + esc(port.note || "") + "</title>");
    });
    Object.keys(board.capitals || {}).forEach(function (countryId) {
      const monument = board.capitals[countryId];
      const country = state.countries[countryId];
      if (!monument || !country || country.seat === false) return;
      marks += pin("capital-mark", monument.x, monument.y - 14, '<rect x="-1.3" y="-6.2" width="2.6" height="7.2" fill="#f4ecdc"/><rect x="-3.1" y="1" width="6.2" height="1.5" fill="#1b140e"/><path d="M0 -8.4 L-2.1 -5.6 H2.1 Z" fill="#e6c98a"/><title>' + esc(monument.city) + ". Capital of " + esc(country.name) + ".</title>");
    });
    return marks;
  }

  function landPoint(id, state) {
    if (state && state.board && state.board.points && state.board.points[id]) {
      const point = state.board.points[id];
      return { x: point[0], y: point[1] };
    }
    return (map.point && map.point(id, "land")) || geo.theatres[id];
  }

  function routeCount(action) {
    let count = 0;
    if (action && action.selection) {
      Object.keys(action.selection).forEach(function (id) { count += action.selection[id] | 0; });
    }
    if (!count && action) count = action.amount | 0;
    return count || 1;
  }

  function routeSteps(option) {
    let steps = null;
    let cost = 99;
    Object.keys(option.routes || {}).forEach(function (id) {
      const route = option.routes[id];
      if (!route || !route.steps || route.steps.length < 2) return;
      if (route.distance < cost) {
        cost = route.distance;
        steps = route.steps;
      }
    });
    return steps;
  }

  function routeLine(steps, kind, staged, title, state, extra) {
    const pts = steps.map(function (id) {
      const at = landPoint(id, state);
      return at ? at.x + "," + at.y : "";
    }).filter(Boolean);
    if (pts.length < 2) return "";
    const marker = kind === "attack" ? "arrow-attack" : "arrow-move";
    return '<polyline class="order-route ' + kind + (staged ? " staged" : " legal") + (extra ? " " + extra : "") + '" points="' + pts.join(" ") + '" marker-end="url(#' + marker + ')"><title>' + esc(title) + "</title></polyline>";
  }

  function routeTag(steps, text, state) {
    const last = landPoint(steps[steps.length - 1], state);
    const prev = landPoint(steps[steps.length - 2], state);
    if (!last || !prev) return "";
    const x = (last.x + prev.x) / 2;
    const y = (last.y + prev.y) / 2;
    return '<g class="route-tag" data-pin data-x="' + x + '" data-y="' + y + '"><text text-anchor="middle">' + esc(text) + "</text></g>";
  }

  function routeMarkup(state, ui) {
    if (!state) return "";
    const phase = rules.phaseOf(state);
    const selected = ui && ui.selectedId;
    const parts = [];
    const stagedKey = {};
    (state.orderQueue || []).forEach(function (action) {
      if (!action || (action.type !== "move" && action.type !== "attack") || !action.fromId || !action.toId) return;
      const chosen = action.selection ? Object.keys(action.selection).filter(function (id) { return (action.selection[id] | 0) > 0; }) : [];
      let path = null;
      chosen.forEach(function (unitId) {
        if (path) return;
        path = units.routePath(action.fromId, action.toId, unitId, function (territoryId) {
          const territory = state.territories[territoryId];
          if (!territory) return false;
          if (territory.ownerId === action.countryId) return true;
          if (state.board && state.board.kind && state.board.kind[territoryId] === "sea" && territory.ownerId === "open") return true;
          return rules.relation(state, action.countryId, territory.ownerId) >= 1;
        }, undefined, state.board || null);
      });
      if (!path && chosen.indexOf("transport") !== -1) {
        path = units.routePath(action.fromId, action.toId, "transport", function (territoryId) {
          const territory = state.territories[territoryId];
          return !!(territory && (territory.ownerId === action.countryId || rules.relation(state, action.countryId, territory.ownerId) >= 1));
        }, undefined, state.board || null);
      }
      const steps = path && path.steps ? path.steps : [action.fromId, action.toId];
      const count = routeCount(action);
      const word = action.type === "attack" ? "Attack" : "Move";
      const title = word + " " + count + " from " + (map.names[action.fromId] || action.fromId) + " to " + (map.names[action.toId] || action.toId);
      parts.push(routeLine(steps, action.type === "attack" ? "attack" : "move", true, title, state));
      parts.push(routeTag(steps, word + " " + count, state));
      stagedKey[action.fromId + ">" + action.toId] = true;
    });
    if (selected && rules.destinations && !state.engagement) {
      const board = rules.destinations(state, selected);
      (board.legal || []).forEach(function (option) {
        if (stagedKey[selected + ">" + option.toId]) return;
        const attackPhase = phase === "combatMove" || phase === "combat";
        if (attackPhase && option.kind !== "attack") return;
        if (phase === "noncombat" && option.kind !== "move") return;
        if (!attackPhase && phase !== "noncombat") return;
        const steps = routeSteps(option);
        if (!steps) return;
        const word = option.kind === "attack" ? "Attack" : "Move";
        parts.push(routeLine(steps, option.kind, false, word + " toward " + option.name, state));
      });
    }
    if (state.engagement && state.engagement.fromId && state.engagement.toId) {
      const fight = state.engagement;
      const steps = [fight.fromId, fight.toId];
      parts.push(routeLine(steps, "attack", true, "Attack in progress", state, "battle"));
      parts.push(routeTag(steps, "Attack", state));
    }
    if (ui && ui.aiPreview && ui.aiPreview.action && (ui.aiPreview.action.type === "move" || ui.aiPreview.action.type === "attack")) {
      const action = ui.aiPreview.action;
      const steps = [action.fromId, action.toId];
      const kind = action.type === "attack" ? "attack" : "move";
      parts.push(routeLine(steps, kind, true, ui.aiPreview.text || "Choosing", state, "intent"));
      parts.push(routeTag(steps, action.type === "attack" ? "Choosing attack" : "Choosing move", state));
    }
    (ui && ui.traffic || []).forEach(function (action) {
      if (!action || !action.fromId || !action.toId) return;
      if (stagedKey[action.fromId + ">" + action.toId]) return;
      const steps = [action.fromId, action.toId];
      const kind = action.type === "attack" ? "attack" : "move";
      const who = state.countries[action.countryId];
      parts.push(routeLine(steps, kind, true, (who ? who.name + " " : "") + (kind === "attack" ? "attacked" : "moved"), state, "recent"));
    });
    if (ui && ui.destId && ui.selectedId && rules.planExpedition && !stagedKey[ui.selectedId + ">" + ui.destId]) {
      const plan = rules.planExpedition(state, ui.selectedId, ui.destId, ui.pick);
      if (plan && plan.steps && plan.steps.length > 1) {
        const kind = plan.order && plan.order.type === "move" ? "move" : "attack";
        parts.push(routeLine(plan.steps, kind, false, plan.route || "Expedition", state));
      }
    }
    return parts.join("");
  }

  function focusRoutes(svg, state, ui) {
    if (!svg || !state) return;
    let layer = svg.querySelector("#routes");
    if (!layer) return;
    layer.innerHTML = routeMarkup(state, ui);
    const display = displayOf(ui);
    const era = eras.ERAS[state.eraId];
    const touch = {};
    const touchIds = state.board ? state.board.ids : map.ids;
    touchIds.forEach(function (id) {
      const territory = state.territories[id];
      if ((territory && territory.ownerId === state.activeCountryId) || id === ui.selectedId) touch[id] = true;
    });
    svg.querySelectorAll(".sea-lane").forEach(function (line) {
      const near = !!(touch[line.getAttribute("data-a")] || touch[line.getAttribute("data-b")]);
      line.classList.toggle("far", !near && !display.allLanes);
    });
    const railsOn = !!(era && era.rails) && display.rail;
    svg.querySelectorAll(".rail-line").forEach(function (line) {
      const near = !!(touch[line.getAttribute("data-a")] || touch[line.getAttribute("data-b")]);
      line.classList.toggle("on", railsOn && near);
    });
  }

  function paintMap(svg, state, ui) {
    if (!svg || !state) return;
    const anime = svg.getAttribute("data-presentation") === "anime";
    const selected = ui.selectedId && state.territories[ui.selectedId] ? ui.selectedId : null;
    const board = selected && rules.destinations ? rules.destinations(state, selected) : { legal: [] };
    const moves = {};
    const attacks = {};
    board.legal.forEach(function (option) {
      if (option.kind === "move") moves[option.toId] = true;
      if (option.kind === "attack") attacks[option.toId] = true;
    });
    const bright = {};
    const activeCountry = state.countries[state.activeCountryId];
    if (activeCountry) {
      const brightIds = state.board ? state.board.ids : map.ids;
      brightIds.forEach(function (id) {
        if (state.territories[id] && state.territories[id].ownerId === activeCountry.id) bright[id] = true;
      });
    }
    if (selected) bright[selected] = true;
    Object.keys(moves).forEach(function (id) { bright[id] = true; });
    Object.keys(attacks).forEach(function (id) { bright[id] = true; });
    if (state.engagement) {
      bright[state.engagement.fromId] = true;
      bright[state.engagement.toId] = true;
    }
    const typeHere = {};
    const typeMove = {};
    const typeAttack = {};
    const typePlace = {};
    const highlighted = ui && ui.highlightType;
    if (highlighted && activeCountry && rules.viewerFor(state, ui) === activeCountry.id) {
      const lookIds = state.board ? state.board.ids : map.ids;
      const phaseNow = rules.phaseOf(state);
      lookIds.forEach(function (id) {
        const territory = state.territories[id];
        if (!territory || territory.ownerId !== activeCountry.id) return;
        if ((territory.units[highlighted] | 0) > 0) {
          typeHere[id] = true;
          if (rules.destinations && (phaseNow === "combatMove" || phaseNow === "noncombat" || phaseNow === "combat")) {
            const options = rules.destinations(state, id).legal || [];
            options.forEach(function (option) {
              if (!option.routes || !option.routes[highlighted]) return;
              if (option.kind === "attack") typeAttack[option.toId] = true;
              else typeMove[option.toId] = true;
            });
          }
        }
      });
      const bag = state.purchased && state.purchased[activeCountry.id];
      if (bag && (bag[highlighted] | 0) > 0 && (phaseNow === "purchase" || phaseNow === "mobilize")) {
        lookIds.forEach(function (id) {
          const check = rules.legalAction(state, {
            type: "place",
            countryId: activeCountry.id,
            territoryId: id,
            unitId: highlighted,
            amount: 1
          });
          if (check.ok) typePlace[id] = true;
        });
      }
    }
    svg.querySelectorAll(".territory").forEach(function (node) {
      const id = node.getAttribute("data-id");
      const territory = state.territories[id];
      if (!territory) return;
      const owner = state.countries[territory.ownerId];
      const seaZone = state.board && state.board.kind && state.board.kind[id] === "sea";
      node.setAttribute("fill", seaZone ? "#1d4e6f" : landFill(state, owner));
      node.classList.toggle("selected", id === selected);
      node.classList.toggle("interest", !!bright[id] && id !== selected);
      node.classList.toggle("quiet", !bright[id]);
      node.classList.toggle("legal-move", !!moves[id]);
      node.classList.toggle("legal-attack", !!attacks[id]);
      node.classList.toggle("type-source", !!typeHere[id]);
      node.classList.toggle("type-dest", !!typeMove[id]);
      node.classList.toggle("type-attack", !!typeAttack[id]);
      node.classList.toggle("type-place", !!typePlace[id]);
      let title = node.firstChild && node.firstChild.localName === "title" ? node.firstChild : null;
      if (!title) {
        title = document.createElementNS("http://www.w3.org/2000/svg", "title");
        node.insertBefore(title, node.firstChild);
      }
      const viewerReport = owner ? rules.assessVisibility(state, rules.viewerFor(state, ui), owner.id) : null;
      const known = viewerReport ? viewerReport.territories.filter(function (item) { return item.territoryId === id; })[0] : null;
      const forceText = !known || known.status === "unknown" ? "Strength unknown" : known.status === "estimated" ? "Estimated strength " + known.forces : known.status === "last-known" ? "Last known strength " + known.forces : "Strength " + known.forces;
      title.textContent = territory.name + ". " + (owner ? owner.name : "Unheld") + ". " + forceText + ". Defence " + (territory.defence | 0) + ".";
    });
    paintLanes(svg, state);
    let markers = "";
    const pinIds = state.board ? state.board.ids : map.ids;
    pinIds.forEach(function (id) {
      const territory = state.territories[id];
      if (state.board && state.board.marks && state.board.marks[id] && state.board.marks[id] < 8) return;
      const land = landPoint(id, state);
      const supplied = rules.inSupply(state, id);
      markers += '<g class="supply-pin" data-pin data-map data-x="' + land.x + '" data-y="' + land.y + '">' +
        '<circle class="supply-dot" cx="0" cy="-8" r="2.4" fill="' + (supplied ? "#9cba78" : "#c46a45") + '"><title>' + (supplied ? "In supply" : "Out of supply") + "</title></circle></g>";
    });
    markers += boardMarks(state, ui);
    const showSites = !ui || !ui.display || ui.display.sites !== false;
    const catalog = showSites && rules.sites && rules.sites.list ? rules.sites.list : [];
    catalog.forEach(function (site) {
      const held = state.sites && state.sites[site.id];
      const owner = held && held.ownerId ? state.countries[held.ownerId] : null;
      const fill = owner ? fillFor(state, owner) : "#c6ad7a";
      const install = held && held.install === "base" ? "base" : held && held.install === "port" ? "port" : "unclaimed";
      const who = owner ? owner.name : "Unclaimed";
      const glyph = site.resource === "oil"
        ? '<path d="M0,-5.2 C1.6,-2.2 3.4,0.2 0,5.4 C-3.4,0.2 -1.6,-2.2 0,-5.2 Z" fill="#1b140e"/>'
        : site.resource === "minerals"
          ? '<path d="M0,-5.5 L4.6,0 L0,5.5 L-4.6,0 Z" fill="#1b140e"/>'
          : '<path d="M0,-6 L1.5,-1.4 L6,-1.2 L2.4,1.6 L3.6,6 L0,3.4 L-3.6,6 L-2.4,1.6 L-6,-1.2 L-1.5,-1.4 Z" fill="#1b140e"/>';
      const kind = site.resource === "oil" ? "oil ground" : site.resource === "minerals" ? "mineral ground" : "strategic station";
      const effect = site.resource === "oil" ? "Oil +" + site.yield + " industry" : site.resource === "minerals" ? "Minerals +" + site.yield + " industry" : "Strategic +" + site.strategic;
      markers += '<g class="site-mark ' + install + '" data-pin data-map data-act="inspect-site" data-site="' + site.id + '" data-lon="' + site.lon + '" data-lat="' + site.lat + '" data-x="' + site.x + '" data-y="' + site.y + '">' +
        '<circle r="11" fill="transparent"/>' +
        '<circle r="4.5" fill="' + fill + '" stroke="#1b140e" stroke-width="1"/>' +
        '<g transform="scale(0.55)">' + glyph + "</g>" +
        '<text y="12" text-anchor="middle">' + esc(site.name) + "</text>" +
        "<title>" + esc(site.name) + ". " + kind + ". " + esc(who) + ". " + install + ". " + esc(effect) + ". Gateway " + esc(state.territories[site.gateway] ? state.territories[site.gateway].name : site.gateway) + ".</title></g>";
    });
    const layer = svg.querySelector("#markers");
    if (layer) layer.innerHTML = markers;
    focusRoutes(svg, state, ui);
    applyDisplay(svg, ui);
    svg.setAttribute("data-selected", ui.selectedId || "");
    syncMapZoom(svg, ui.map && ui.map.k ? ui.map.k : 1);
  }

  function paintLanes(svg, state) {
    const layer = svg.querySelector("#lanes");
    if (!layer) return;
    layer.querySelectorAll(".lane-note").forEach(function (node) { node.remove(); });
    svg.querySelectorAll(".sea-lane").forEach(function (line) {
      const a = line.getAttribute("data-a");
      const b = line.getAttribute("data-b");
      const id = a < b ? a + "|" + b : b + "|" + a;
      const lane = (state.lanes || []).filter(function (item) { return item.id === id; })[0];
      line.classList.toggle("disrupted", !!(lane && lane.status === "shut"));
      line.classList.toggle("escorted", !!(lane && lane.status === "escorted"));
      line.classList.toggle("reopened", !!(lane && lane.status === "open"));
      let title = line.querySelector("title");
      if (lane) {
        if (!title) {
          title = document.createElementNS("http://www.w3.org/2000/svg", "title");
          line.appendChild(title);
        }
        const status = lane.status === "open" ? "Reopened" : lane.status === "escorted" ? "Escorted" : "Shut";
        title.textContent = lane.name + ". " + status + ". " + lane.reason;
      } else if (title) title.textContent = "Open sea lane.";
      if (!lane || lane.status === "open") return;
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("class", "lane-note");
      text.setAttribute("x", String((Number(line.getAttribute("x1")) + Number(line.getAttribute("x2"))) / 2));
      text.setAttribute("y", String((Number(line.getAttribute("y1")) + Number(line.getAttribute("y2"))) / 2));
      text.setAttribute("text-anchor", "middle");
      text.textContent = lane.status === "escorted" ? lane.name + " escorted" : lane.name + " shut";
      layer.appendChild(text);
    });
  }

  function tradeCard(state, ui) {
    if (!state.lanes || !state.lanes.length) return "";
    const actorId = actingId(state, ui);
    const rows = state.lanes.map(function (lane) {
      const a = state.territories[lane.a];
      const b = state.territories[lane.b];
      const status = lane.status === "open" ? "Reopened" : lane.status === "escorted" ? "Escorted by " + (state.countries[lane.escortId] ? state.countries[lane.escortId].name : "a navy") : "Shut";
      const ends = (a ? a.name + " (" + (state.countries[a.ownerId] ? state.countries[a.ownerId].name : "unheld") + ")" : lane.a) + " — " +
        (b ? b.name + " (" + (state.countries[b.ownerId] ? state.countries[b.ownerId].name : "unheld") + ")" : lane.b);
      let buttons = "";
      if (actorId) {
        const escort = rules.legalAction(state, { type: "escort", countryId: actorId, laneId: lane.id });
        const reopen = rules.legalAction(state, { type: "reopen", countryId: actorId, laneId: lane.id });
        if (escort.ok) buttons += '<button type="button" class="btn" data-act="escort" data-lane="' + lane.id + '">Escort</button>';
        if (reopen.ok) buttons += '<button type="button" class="btn" data-act="reopen" data-lane="' + lane.id + '">Reopen</button>';
      }
      return "<li><strong>" + esc(lane.name) + "</strong> · " + esc(status) + "<br>" + esc(ends) +
        '<br><span class="faint">' + esc(lane.reason) + " Supply cannot cross while it is shut. Escort restores it for you and your allies. Reopen costs 2 influence and restores it for everyone. A land border is another route.</span>" +
        (buttons ? '<div class="row-actions">' + buttons + "</div>" : "") + "</li>";
    }).join("");
    return card("Trade lanes", '<ul class="lane-list">' + rows + "</ul>");
  }

  function displayBar(ui) {
    const display = displayOf(ui);
    function pieceButton(value, label) {
      const on = display.pieces === value;
      return '<button type="button" class="btn' + (on ? " on" : "") + '" data-act="pieces" data-value="' + value + '" aria-pressed="' + (on ? "true" : "false") + '">' + label + "</button>";
    }
    function toggleButton(key, label) {
      const on = !!display[key];
      return '<button type="button" class="btn' + (on ? " on" : "") + '" data-act="display-toggle" data-key="' + key + '" aria-pressed="' + (on ? "true" : "false") + '">' + label + "</button>";
    }
    const tilt = ui && ui.display && typeof ui.display.tilt === "number" ? ui.display.tilt : 0.22;
    const top = tilt >= 0.9;
    return '<div class="display-bar" role="toolbar" aria-label="Display">' +
      '<span class="display-label">Pieces</span>' +
      pieceButton("single", "One") +
      pieceButton("many", "Many") +
      '<span class="display-label">Show</span>' +
      toggleButton("names", "Names") +
      toggleButton("lanes", "Sea lanes") +
      toggleButton("allLanes", "All sea lanes") +
      toggleButton("rail", "Railways") +
      toggleButton("grid", "Grid") +
      toggleButton("sites", "Sites") +
      toggleButton("camera", "Camera") +
      '<div class="model-view" role="group" aria-label="Model view">' +
      '<span class="display-label">Model view</span>' +
      '<span class="segment">' +
      '<button type="button" class="btn' + (top ? "" : " on") + '" data-act="tilt" data-tilt="side" aria-pressed="' + (top ? "false" : "true") + '">Side</button>' +
      '<button type="button" class="btn' + (top ? " on" : "") + '" data-act="tilt" data-tilt="top" aria-pressed="' + (top ? "true" : "false") + '">Top</button>' +
      "</span></div></div>";
  }

  function unitsCount(bag) {
    let total = 0;
    Object.keys(bag || {}).forEach(function (id) { total += bag[id] | 0; });
    return total;
  }

  function battleBody(state, ui) {
    const engagement = state.engagement;
    const item = state.combat;
    if (!engagement) return "";
    const waiting = engagement.status === "awaitRoll" || (item && item.awaitingRoll && engagement.status === "awaitRoll");
    const attacker = state.countries[engagement.countryId];
    const defender = state.countries[engagement.defenderId];
    const to = state.territories[engagement.toId];
    const from = state.territories[engagement.fromId];
    const rolls = (engagement.attackRolls || []).concat(engagement.defenceRolls || []);
    const notes = (engagement.modifierNotes || (item && item.modifierNotes) || []).join(". ");
    const later = (state.orderQueue || []).length;
    const kicker = waiting ? "Human roll" : (engagement.rollSource === "human" ? "Human roll" : "AI roll");
    let html = '<p class="command-kicker">' + kicker + "</p>";
    if (waiting) html += "<p>No dice yet.</p>";
    html += "<p><strong>" + esc(attacker ? attacker.name : "Attacker") + "</strong> attacks <strong>" + esc(defender ? defender.name : "Defender") + "</strong> in " + esc(to ? to.name : "the theatre") + ".</p>";
    html += "<p>From " + esc(from ? from.name : "the approach") + " · round " + ((engagement.round | 0) || (waiting ? 0 : 1)) + ". Attackers: " + esc(stackLabel(engagement.attackers)) + ". Defenders: " + esc(stackLabel(engagement.defenders)) + ".</p>";
    if (notes) html += "<p>" + esc(notes) + ".</p>";
    else html += "<p>No modifiers.</p>";
    const faces = rolls.length
      ? '<div class="dice battle rolling" aria-label="Battle dice">' +
        diceFaces(engagement.attackRolls, "Attack") +
        diceFaces(engagement.defenceRolls, "Defence") + "</div>"
      : "";
    if (rolls.length) {
      html += "<ul class=\"holding-list\">" + rolls.map(function (roll) {
        return "<li>" + esc(roll.name) + " rolls " + roll.roll + (roll.hit ? ", hit" : ", miss") + ". Needs " + roll.need + " or less.</li>";
      }).join("") + "</ul>";
      html += "<p>Hits: attack " + (engagement.attackHits || 0) + ", defence " + (engagement.defenceHits || 0) + ".</p>";
    }
    if (engagement.status === "casualties" && engagement.pending) {
      const bag = engagement.pending.side === "defender" ? engagement.defenders : engagement.attackers;
      const ownerId = engagement.pending.side === "defender" ? engagement.defenderId : engagement.countryId;
      const pick = ui.casualtyPick || {};
      let picked = 0;
      Object.keys(pick).forEach(function (id) { picked += pick[id] | 0; });
      html += "<p>Choose exactly " + engagement.pending.must + ". Selected " + picked + ".</p><div class=\"stack\">" + faces;
      Object.keys(bag).forEach(function (id) {
        const spec = (rules.unitCatalogue || []).filter(function (unit) { return unit.id === id; })[0];
        html += '<button type="button" class="btn" data-act="casualty-add" data-unit="' + id + '">Mark ' + esc(spec ? spec.name : id) + " (" + bag[id] + " here, " + (pick[id] | 0) + " marked)</button>";
      });
      html += '<button type="button" class="btn-quiet" data-act="casualty-clear">Clear marks</button>';
      html += '<button type="button" class="btn primary" data-act="casualties" data-country="' + ownerId + '"' + (picked === engagement.pending.must ? "" : " disabled") + ">Confirm casualties</button>";
      html += '<button type="button" class="btn" data-act="auto-resolve">Auto-resolve remaining rounds</button></div>';
    } else if (engagement.status === "decision") {
      const options = rules.retreatOptions ? rules.retreatOptions(state, engagement) : [];
      html += '<div class="stack">' + faces + '<button type="button" class="btn primary roll-wait" data-act="roll-battle" aria-label="Roll dice">Roll dice</button>';
      html += '<button type="button" class="btn" data-act="auto-resolve">Auto-resolve remaining rounds</button>';
      options.forEach(function (option) {
        html += '<button type="button" class="btn" data-act="retreat" data-to="' + option.id + '">Retreat to ' + esc(option.name) + "</button>";
      });
      html += "</div>";
    } else if (waiting || engagement.status === "awaitRoll") {
      html += '<div class="stack"><button type="button" class="btn primary roll-wait" data-act="roll-battle" aria-label="Roll dice">Roll dice</button></div>';
    }
    if (later) html += "<p class=\"faint\">" + later + " staged order" + (later === 1 ? " waits" : "s wait") + " until this battle ends.</p>";
    return html;
  }

  function battleOverlay(state, ui) {
    if (!state || !state.engagement) return "";
    return '<div id="battle-overlay" class="battle-overlay" role="region" aria-label="Battle on the map">' + battleBody(state, ui) + "</div>";
  }

  function resolution(state, ui) {
    const battle = state.combat;
    const diplomacy = state.diplomacy;
    const bSeq = battle && battle.seq ? battle.seq : 0;
    const dSeq = diplomacy && diplomacy.seq ? diplomacy.seq : 0;
    const item = bSeq === 0 && dSeq === 0 ? null : (bSeq >= dSeq ? battle : diplomacy);
    if (state.engagement) {
      return '<div class="battle-slot" role="region" aria-label="Current battle">' + battleBody(state, ui) + "</div>";
    }
    if (!item || (ui.hideSeq && item.seq <= ui.hideSeq)) return '<p class="hud-idle" role="status">No battle waiting.</p>';
    if (item.kind === "battle" && item.attackRolls) {
      const engagement = state.engagement;
      const source = item.rollSource === "human" ? "Human roll" : "AI roll";
      let headline = source + " · Round " + (item.round || 1);
      if (item.outcome === "attacker") headline = "Attackers occupy the territory";
      else if (item.outcome === "retreat") headline = "Attackers retreat";
      else if (item.outcome === "defender") headline = "Defenders hold";
      else if (engagement && engagement.status === "casualties") headline = source + " · Choose casualties";
      else if (engagement && engagement.status === "decision") headline = source + " · Roll or retreat";
      const notes = (item.modifierNotes && item.modifierNotes.length) ? item.modifierNotes.map(esc).join(". ") + "." : "No modifiers.";
      const lines = item.attackRolls.concat(item.defenceRolls || []).map(function (roll) {
        return "<li>" + esc(roll.name) + " rolls " + roll.roll + (roll.hit ? ", hit" : ", miss") + " (needs " + roll.need + " or less)</li>";
      }).join("");
      let remain = "";
      if (item.attackersLeft || item.defendersLeft) {
        remain = "<p>Attackers left: " + esc(stackLabel(item.attackersLeft)) + ". Defenders left: " + esc(stackLabel(item.defendersLeft)) + ".</p>";
        if (unitsCount(item.attackerLoss) || unitsCount(item.defenderLoss)) {
          remain += "<p>This round lost " + esc(stackLabel(item.attackerLoss)) + " from the attack and " + esc(stackLabel(item.defenderLoss)) + " from the defence.</p>";
        }
      }
      let controls = "";
      if (engagement && engagement.status === "casualties" && engagement.pending) {
        const bag = engagement.pending.side === "defender" ? engagement.defenders : engagement.attackers;
        const ownerId = engagement.pending.side === "defender" ? engagement.defenderId : engagement.countryId;
        const pick = ui.casualtyPick || {};
        let picked = 0;
        Object.keys(pick).forEach(function (id) { picked += pick[id] | 0; });
        controls += "<p>Choose exactly " + engagement.pending.must + ". Selected " + picked + ".</p><div class=\"stack\">";
        Object.keys(bag).forEach(function (id) {
          const spec = (rules.unitCatalogue || []).filter(function (unit) { return unit.id === id; })[0];
          controls += '<button class="btn" data-act="casualty-add" data-unit="' + id + '">Mark ' + esc(spec ? spec.name : id) + " (" + bag[id] + " here, " + (pick[id] | 0) + " marked)</button>";
        });
        controls += '<button class="btn-quiet" data-act="casualty-clear">Clear marks</button>';
        controls += '<button class="btn primary" data-act="casualties" data-country="' + ownerId + '"' + (picked === engagement.pending.must ? "" : " disabled") + ">Confirm casualties</button>";
        controls += '<button class="btn" data-act="auto-resolve">Auto-resolve</button></div>';
      } else if (engagement && engagement.status === "decision") {
        const options = rules.retreatOptions ? rules.retreatOptions(state, engagement) : [];
        controls += '<div class="stack"><button type="button" class="btn primary roll-wait" data-act="roll-battle" aria-label="Roll battle dice">Roll battle dice</button>';
        controls += '<button class="btn" data-act="auto-resolve">Auto-resolve remaining rounds</button>';
        options.forEach(function (option) {
          const sample = option.routes[Object.keys(option.routes)[0]];
          controls += '<button class="btn" data-act="retreat" data-to="' + option.id + '">Retreat to ' + esc(option.name) + " · " + option.cost + " movement · " + esc(pathNames(state, sample && sample.steps)) + "</button>";
        });
        if (!options.length) controls += '<p class="faint">No legal retreat. These units cannot leave the battle.</p>';
        controls += "</div>";
      }
      if (!engagement) return '<p class="hud-idle" role="status">No battle waiting.</p>';
      return '<div class="battle-slot" role="region" aria-label="Current battle"><p class="command-kicker">' + esc(source) + "</p><p>" + esc(headline) + ". " + esc(item.attackerName) + " against " + esc(item.defenderName) + " in " + esc(item.toName) + ".</p>" + controls + "</div>";
    }
    if (item.kind === "battle") return state.engagement ? "" : '<p class="hud-idle" role="status">No battle waiting.</p>';
    if (item.kind === "allegiance") {
      return '<div class="resolution"><div class="dice">' + die(item.attackRoll, "Persuasion die") + die(item.defenceRoll, "Resistance die") + '</div><div class="resolution-copy"><h2>' + (item.success ? "Allegiance changes" : "Allegiance holds") + "</h2>" +
        '<p class="formula">Persuasion ' + item.persuasion + " = 2 + relation + die " + item.attackRoll + " + profile</p>" +
        '<p class="formula">Resistance ' + item.resistance + " = loyalty + die " + item.defenceRoll + " + strength</p>" +
        "<p>" + esc(item.actorName) + " asked " + esc(item.targetName) + " to join " + esc(item.proposedName) + ".</p>" +
        "<p>" + esc(item.summary) + '</p><p class="faint">' + (item.persuasion === item.resistance ? "A tie keeps the current allegiance. The influence is spent either way." : "The influence is spent either way.") + '</p><button class="btn-quiet" data-act="dismiss">Dismiss</button></div></div>';
    }
    return "";
  }

  function battleHistory(state, ui) {
    const last = state.combat;
    const open = !state.engagement && last && last.summary;
    let lead = "No resolved battle is stored.";
    if (state.engagement) lead = "A battle is still open. Its rolls stay with the dice control until it ends.";
    else if (open) lead = last.summary;
    const rolls = open && last.attackRolls ? last.attackRolls.concat(last.defenceRolls || []).map(function (roll) {
      return "<li>" + esc(roll.name) + " rolls " + roll.roll + (roll.hit ? ", hit" : ", miss") + "</li>";
    }).join("") : "";
    const recent = (state.log || []).filter(function (entry) { return entry.kind === "battle"; }).slice(-6).map(function (entry) {
      return "<li>" + esc(entry.text) + "</li>";
    }).join("");
    return '<details class="hud-fold" data-fold="history"' + (ui && ui.foldHistory ? " open" : "") + '><summary>Battle history</summary><p>' + esc(lead) + "</p>" +
      (rolls ? "<ul class=\"holding-list\">" + rolls + "</ul>" : "") +
      (recent ? "<ul class=\"holding-list\">" + recent + "</ul>" : "") + "</details>";
  }

  function advise(state, text) {
    const q = String(text || "").trim();
    if (!q) return "Ask about this phase, the budget, research, movement, or a battle. A question does not issue an order.";
    const lower = q.toLowerCase();
    const active = state && state.countries[state.activeCountryId];
    const phase = state ? rules.phaseLabel(rules.phaseOf(state)) : "";
    if (!state || !active) return "No campaign is open, so there is nothing to advise.";
    if (lower.indexOf("research") !== -1) {
      const tracks = rules.researchTracks ? rules.researchTracks(state) : [];
      return tracks.map(function (track) {
        const owned = rules.researchOwned(state, active.id, track.id);
        return track.name + (owned ? " is already yours" : " costs " + track.cost + ". " + track.effect);
      }).join(" ");
    }
    if (lower.indexOf("budget") !== -1 || lower.indexOf("industry") !== -1 || lower.indexOf("cost") !== -1) {
      const purse = rules.spendable(state, active);
      return active.name + " has " + active.industry + " industry. Staged orders reserve " + purse.reserved.industry + ". Unspent " + Math.max(0, purse.industry) + ". Influence is " + active.influence + ".";
    }
    if (lower.indexOf("dice") !== -1 || lower.indexOf("battle") !== -1 || lower.indexOf("roll") !== -1) {
      if (state.engagement && state.engagement.status === "awaitRoll") return "A human battle is waiting. Only the Roll dice button rolls it.";
      if (state.engagement) return "A battle is open. Use the dice control in the command HUD. Asking here does not roll.";
      return "No battle is waiting. Resolved fights are in Battle history.";
    }
    if (lower.indexOf("move") !== -1 || lower.indexOf("attack") !== -1) {
      return "Choose units and a destination, then Move, Attack, or Stage order. Attacks belong to Combat movement. Ordinary moves belong to Non-combat movement. Stage order does not resolve the attack.";
    }
    if (lower.indexOf("phase") !== -1 || lower.indexOf("turn") !== -1) {
      return "It is " + active.name + " in " + phase + ", " + (state.seasons[state.season] || "Spring") + " " + state.year + ", round " + state.round + ".";
    }
    return "This is " + phase + " for " + active.name + ". Ask about the budget, research, movement, or a battle. The reply never spends resources or moves a unit.";
  }

  function treatyWord(treaty) {
    if (treaty === "own") return "Your country";
    if (treaty === "allied") return "Allied";
    if (treaty === "cordial") return "Cordial";
    if (treaty === "enemy") return "Enemy";
    if (treaty === "neutral") return "Neutral";
    return "No contact";
  }

  function statusWord(status) {
    if (status === "confirmed") return "Confirmed";
    if (status === "shared") return "Shared";
    if (status === "estimated") return "Estimated";
    if (status === "last-known") return "Last known";
    return "Unknown";
  }

  function visibilityReport(state, countryId, ui) {
    if (!countryId || !rules.assessVisibility) return null;
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : rules.viewerOf(state);
    return rules.assessVisibility(state, viewer, countryId);
  }

  function overviewBlock(state, countryId, heading, blurb, ui) {
    const country = state.countries[countryId];
    if (!country) return "";
    const faction = rules.factionById(state, country.factionId);
    const report = visibilityReport(state, countryId, ui);
    const owned = holdingsOf(state, countryId);
    const control = country.eliminated ? "Conquered" : country.control === "human" ? "Human" : country.control === "dormant" ? "Dormant" : "AI · " + country.profile;
    let theatres = "";
    if (!owned.length || country.eliminated) {
      theatres = "<p class=\"faint\">No theatres remain.</p>";
    } else {
      theatres = '<ul class="holding-list">' + owned.map(function (territory) {
        const known = report && report.territories.filter(function (item) { return item.territoryId === territory.id; })[0];
        const strength = !known || known.status === "unknown" ? "strength unknown" : statusWord(known.status) + " strength " + known.forces;
        const supplied = known && known.status === "confirmed" && rules.inSupply(state, territory.id) ? " · in supply" : "";
        return '<li><button type="button" data-act="locate" data-id="' + territory.id + '"><strong>' + esc(territory.name) + "</strong> " + esc(strength + supplied) + "</button></li>";
      }).join("") + "</ul>";
    }
    const money = country.eliminated
      ? "<p>Conquered. Industry and influence are gone with the capital.</p>"
      : (!report || report.resources === "unknown")
        ? "<p>Industry and influence are not shared with you.</p>"
        : '<p class="ledger-money"><span>Industry <strong>' + country.industry + "</strong> <em>" + statusWord(report.resources) + ", cap 12</em></span><span>Influence <strong>" + country.influence + "</strong> <em>cap 6</em></span></p>";
    return '<section class="card ledger"><h2>' + esc(heading) + "</h2>" +
      "<p>" + esc(country.name) + " · " + esc(faction.name) + " · " + esc(control) + "</p>" +
      (blurb ? '<p class="faint">' + esc(blurb) + "</p>" : "") +
      money + theatres + "</section>";
  }

  function turnOverviews(state, ui) {
    const seatId = seatCountryId(state);
    const activeId = state.activeCountryId;
    const seat = seatId && state.countries[seatId] ? state.countries[seatId] : null;
    const active = activeId && state.countries[activeId] ? state.countries[activeId] : null;
    const yoursOnClock = seat && active && seat.id === active.id;
    let html = "";
    if (seat) {
      const heading = yoursOnClock ? "Your turn" : (state.seats.role === "strategist" ? "Your brief" : "Your position");
      const blurb = yoursOnClock
        ? "Forces, industry, and influence for the country you are moving."
        : state.seats.role === "strategist"
          ? "You advise this country. You do not spend its industry or move its forces."
          : "Your country keeps these figures while someone else is on the clock.";
      html += overviewBlock(state, seat.id, heading, blurb, ui);
    }
    if (active && !yoursOnClock) {
      const heading = state.mode === "timeline" ? "On the clock" : "This turn";
      const blurb = active.control === "human"
        ? "Hotseat. You see only what your treaties and the map allow. Taking this seat does not reveal a private roster."
        : "What you can see of the country on the clock. Hidden stacks stay hidden.";
      html += overviewBlock(state, active.id, heading, blurb, ui);
    }
    if (!seat && !active) html += card("Position", "<p>No country is on the clock.</p>");
    return html;
  }

  function resourcePills(state, ui) {
    const country = state.countries[state.activeCountryId];
    if (!country || country.eliminated) return "";
    const report = visibilityReport(state, country.id, ui);
    if (!report || report.resources === "unknown") return "<span class=\"pill\">Resources <strong>hidden</strong></span>";
    let strength = 0;
    holdingsOf(state, country.id).forEach(function (territory) { strength += territory.forces | 0; });
    return "<span class=\"pill\">Industry <strong>" + country.industry + "</strong></span><span class=\"pill\">Influence <strong>" + country.influence + "</strong></span><span class=\"pill\">Strength <strong>" + strength + "</strong></span>";
  }

  function theatreChips(state, ui, actor) {
    if (!actor) return "";
    const report = visibilityReport(state, actor.id, ui);
    const owned = holdingsOf(state, actor.id);
    if (!owned.length) return "";
    return '<div class="holding-chips">' + owned.map(function (territory) {
      const known = report && report.territories.filter(function (item) { return item.territoryId === territory.id; })[0];
      const mark = !known || known.status === "unknown" ? "—" : known.forces;
      const on = ui.selectedId === territory.id ? " on" : "";
      return '<button type="button" class="holding-chip' + on + '" data-act="locate" data-id="' + territory.id + '">' + esc(shortName(territory.id)) + " <strong>" + mark + "</strong></button>";
    }).join("") + "</div>";
  }

  function dispatchPanel(state) {
    const active = state.countries[state.activeCountryId];
    const current = state.log.filter(function (entry) {
      return entry.round === state.round && entry.countryId === state.activeCountryId;
    });
    const shown = (current.length ? current : state.log.slice(-2)).slice(-5);
    const earlier = state.log.filter(function (entry) { return shown.indexOf(entry) === -1; }).slice(-6);
    const line = function (entry) {
      return '<p class="log-line ' + esc(entry.kind || "system") + '">' + esc(entry.text) + "</p>";
    };
    const older = earlier.length
      ? "<details class=\"earlier-log\"><summary>Earlier</summary>" + earlier.slice().reverse().map(line).join("") + "</details>"
      : "";
    return '<section class="dispatch" aria-live="polite"><h2>This turn · ' + esc(active ? active.name : "Waiting") + '</h2><div id="log-list">' +
      shown.slice().reverse().map(line).join("") + older + "</div></section>";
  }

  function boardLedger(state, ui) {
    const seatId = seatCountryId(state);
    const activeId = state.activeCountryId;
    const ids = [];
    if (seatId && state.countries[seatId]) ids.push(seatId);
    if (activeId && state.countries[activeId] && ids.indexOf(activeId) === -1) ids.push(activeId);
    if (!ids.length) return "";
    const blocks = ids.map(function (id) {
      const country = state.countries[id];
      const yours = id === seatId;
      const onClock = id === activeId;
      const label = yours && onClock ? "Your turn" : yours ? (state.seats.role === "strategist" ? "Your brief" : "You") : (state.mode === "timeline" ? "On the clock" : "This turn");
      const owned = holdingsOf(state, id);
      const report = visibilityReport(state, id, ui);
      const chips = owned.map(function (territory) {
        const known = report && report.territories.filter(function (item) { return item.territoryId === territory.id; })[0];
        const mark = !known || known.status === "unknown" ? "—" : known.forces;
        return '<button type="button" class="holding-chip" data-act="locate" data-id="' + territory.id + '">' + esc(shortName(territory.id)) + " <strong>" + mark + "</strong></button>";
      }).join("");
      const money = !report || report.resources === "unknown"
        ? "<span>Resources <strong>unknown</strong></span>"
        : "<span>Industry <strong>" + country.industry + "</strong></span><span>Influence <strong>" + country.influence + "</strong></span>";
      return '<div class="ledger-block' + (onClock ? " on-clock" : "") + '">' +
        '<p class="ledger-head"><span class="swatch" style="background:' + fillFor(state, country) + '"></span><strong>' + esc(label) + " · " + esc(country.name) + "</strong></p>" +
        '<p class="ledger-money">' + money + "</p>" +
        '<div class="holding-chips">' + (chips || '<span class="faint">No theatres</span>') + "</div></div>";
    }).join("");
    return '<div class="board-ledger" aria-label="Forces and currency on the board">' + blocks + "</div>";
  }

  function countryRows(state, ui) {
    const active = state.activeCountryId;
    const inspect = ui && ui.inspectId;
    return state.order.map(function (id) {
      const country = state.countries[id];
      const faction = rules.factionById(state, country.factionId);
      const report = visibilityReport(state, id, ui);
      const control = country.eliminated ? "Conquered" : country.control === "human" ? "Human" : country.control === "dormant" ? "Dormant" : "AI";
      const mark = id === active ? "On the clock" : inspect === id ? "Inspecting" : treatyWord(report ? report.treaty : "none");
      return '<button class="country-row' + (id === active ? " on-clock" : "") + (id === inspect ? " inspecting" : "") + '" data-act="inspect" data-country="' + id + '"><span class="swatch" style="background:' + fillFor(state, country) + '"></span><span><strong>' + esc(country.name) + "</strong><br><span class=\"faint\">" + esc(faction.name) + " · " + esc(control) + " · " + esc(mark) + "</span></span></button>";
    }).join("");
  }

  function rosterBlock(state, report) {
    if (!report) return "<p>Nothing is on record.</p>";
    const catalogue = rules.unitCatalogue || [];
    const totals = {};
    let lines = "";
    report.territories.forEach(function (item) {
      if (item.status === "unknown") {
        lines += "<li><strong>" + esc(item.name || "Theatre") + "</strong> Unknown</li>";
        return;
      }
      if (item.units) {
        const bits = catalogue.filter(function (unit) { return item.units[unit.id]; }).map(function (unit) {
          totals[unit.id] = (totals[unit.id] || 0) + item.units[unit.id];
          return unit.name + " " + item.units[unit.id];
        });
        const when = item.status === "last-known" && item.observed ? " · " + item.observed : "";
        lines += '<li><button type="button" data-act="locate" data-id="' + item.territoryId + '"><strong>' + esc(item.name) + "</strong> " + esc(statusWord(item.status) + " · " + bits.join(", ") + when) + "</button></li>";
        return;
      }
      const when = item.observed ? " · " + item.observed : "";
      lines += '<li><button type="button" data-act="locate" data-id="' + item.territoryId + '"><strong>' + esc(item.name) + "</strong> " + esc(statusWord(item.status) + " strength " + item.forces + ". Types withheld" + when) + "</button></li>";
    });
    const summary = catalogue.filter(function (unit) { return totals[unit.id]; }).map(function (unit) {
      return '<button type="button" class="btn" data-act="highlight-type" data-type="' + unit.id + '">' + esc(unit.name) + " " + totals[unit.id] + "</button>";
    }).join("");
    return (summary ? '<div class="row-actions">' + summary + "</div>" : "") + '<ul class="holding-list">' + lines + "</ul>";
  }

  function playerCard(state, countryId, prominent, ui) {
    const country = state.countries[countryId];
    if (!country) return "";
    const faction = rules.factionById(state, country.factionId);
    const report = visibilityReport(state, countryId, ui);
    const phase = state.phase || "orders";
    const resources = !report || report.resources === "unknown"
      ? "Resources unknown"
      : statusWord(report.resources) + " industry " + country.industry + ", influence " + country.influence;
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : null;
    const handoff = prominent && country.control === "human" && viewer !== countryId && ui && ui.privacyAck !== countryId;
    const reveal = handoff
      ? '<p><button class="btn" data-act="reveal-turn">This player is at the keyboard</button></p><p class="faint">Until then, this card stays within the seated player’s treaties.</p>'
      : "";
    return '<section class="card player-card' + (prominent ? " prominent" : "") + '"><h2>' + (prominent ? "On the clock" : "Inspection") + "</h2>" +
      "<p><strong>" + esc(country.name) + "</strong> · " + esc(faction.name) + "</p>" +
      "<p>Phase <strong>" + esc(phase) + "</strong> · " + esc(resources) + "</p>" +
      '<p class="faint">Inspection does not move the turn or give you this country. Labels are confirmed, shared, estimated, or unknown.</p>' +
      reveal +
      rosterBlock(state, report) + "</section>";
  }

  function playerCards(state, ui) {
    const active = state.activeCountryId;
    const inspect = ui.inspectId && state.countries[ui.inspectId] ? ui.inspectId : active;
    let html = playerCard(state, active, true, ui);
    html += '<div class="country-list" aria-label="Inspect a country">' + countryRows(state, ui) + "</div>";
    html += '<p class="faint">The highlighted name is the country on the clock. Another row only changes this inspection.</p>';
    if (inspect && inspect !== active) html += playerCard(state, inspect, false, ui);
    return html;
  }

  function inspectHud(state, ui) {
    if (!ui || !ui.inspectOpen) return "";
    const close = '<button type="button" class="btn-quiet inspect-close" data-act="close-inspect" aria-label="Close inspection">Close</button>';
    if (ui.inspectSiteId && rules.sites && rules.sites.byId[ui.inspectSiteId]) {
      const site = rules.sites.byId[ui.inspectSiteId];
      const held = state.sites && state.sites[site.id];
      const owner = held && held.ownerId ? state.countries[held.ownerId] : null;
      const gate = state.territories[site.gateway];
      const effect = site.resource === "oil" ? "Oil pays " + site.yield + " industry while the gateway port is supplied." : site.resource === "minerals" ? "Minerals pay " + site.yield + " industry while the gateway port is supplied." : "Strategic value " + site.strategic + " while the gateway port is supplied.";
      const install = held && held.install ? held.install : "unclaimed";
      return '<aside class="inspect-hud" role="dialog" aria-label="Site inspection"><div class="inspect-head"><p class="command-kicker">Inspection</p>' + close + "</div>" +
        "<h2>" + esc(site.name) + "</h2>" +
        "<p>" + esc(owner ? owner.name : "Unclaimed") + " · " + esc(install) + "</p>" +
        "<p>" + esc(effect) + "</p>" +
        "<p class=\"faint\">Reached from " + esc(gate ? gate.name : site.gateway) + ". This marker is the site, not that theatre. Inspection does not move the turn or give an order.</p></aside>";
    }
    const territory = state.territories[ui.inspectTheatreId];
    if (!territory) return "";
    const owner = state.countries[territory.ownerId];
    if (!owner) return "";
    const faction = rules.factionById(state, owner.factionId);
    const report = visibilityReport(state, owner.id, ui);
    const known = report && report.territories.filter(function (item) { return item.territoryId === territory.id; })[0];
    const status = known ? statusWord(known.status) : "Unknown";
    let forces = "Forces hidden.";
    if (known && known.status !== "unknown") {
      const types = known.units ? Object.keys(known.units).map(function (id) {
        const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === id; })[0];
        return (spec ? spec.name : id) + " " + known.units[id];
      }).join(", ") : "";
      forces = "Strength " + known.forces + (types ? " · " + types : "");
    }
    const money = !report || report.resources === "unknown"
      ? "Industry and influence are hidden"
      : "Industry " + owner.industry + " · Influence " + owner.influence + " · production " + territory.production;
    const supplied = known && (known.status === "confirmed" || known.status === "shared")
      ? (rules.inSupply(state, territory.id) ? "In supply" : "Out of supply")
      : "Supply hidden";
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : null;
    const viewerCountry = viewer && state.countries[viewer];
    const treaty = report ? treatyWord(report.treaty) : "No contact";
    const relation = viewer && viewer !== owner.id && rules.relation ? "Relation " + rules.relation(state, viewer, owner.id) + " · " : "";
    const active = state.countries[state.activeCountryId];
    return '<aside class="inspect-hud" role="dialog" aria-label="Country inspection"><div class="inspect-head"><p class="command-kicker">Inspection</p>' + close + "</div>" +
      "<h2>" + esc(territory.name) + "</h2>" +
      "<p><strong>" + esc(owner.name) + "</strong> · " + esc(faction ? faction.name : "Independent") + "</p>" +
      "<p>Intelligence: " + esc(status) + ". " + esc(forces) + ".</p>" +
      "<p>" + esc(money) + ". Strategic value " + territory.strategic + ".</p>" +
      "<p>" + esc(supplied) + (owner.capital === territory.id ? " · capital" : "") + ".</p>" +
      "<p>" + esc((viewerCountry ? viewerCountry.name + " sees this as " : "") + relation + treaty) + ".</p>" +
      '<p class="faint">The turn stays with ' + esc(active ? active.name : "the country on the clock") + ". Inspection does not transfer control or authorize orders.</p></aside>";
  }

  function specById(id) {
    return (rules.unitCatalogue || []).filter(function (item) { return item.id === id; })[0];
  }

  function orderDraft(state, ui, actor) {
    const selected = ui.selectedId && state.territories[ui.selectedId];
    if (!actor || !selected || selected.ownerId !== actor.id) return { ok: false, reason: "Select a theatre you hold." };
    const selection = {};
    Object.keys(ui.pick || {}).forEach(function (id) {
      const n = ui.pick[id] | 0;
      if (n > 0) selection[id] = n;
    });
    if (!Object.keys(selection).length) return { ok: false, reason: "Choose units to send." };
    if (!ui.destId) return { ok: false, reason: "Choose a destination." };
    const board = rules.destinations ? rules.destinations(state, selected.id) : { legal: [] };
    let option = (board.legal || []).filter(function (item) { return item.toId === ui.destId; })[0];
    if (!option && rules.planExpedition) {
      const plan = rules.planExpedition(state, selected.id, ui.destId, selection);
      if (plan && plan.order && plan.option) {
        return { ok: true, option: plan.option, action: plan.order };
      }
      return { ok: false, reason: plan && plan.reason ? plan.reason : "That destination is not legal from here." };
    }
    if (!option) return { ok: false, reason: "That destination is not legal from here." };
    let land = 0;
    let amphib = false;
    Object.keys(selection).forEach(function (id) {
      const route = option.routes && option.routes[id];
      const spec = specById(id);
      if (spec && spec.domain === "land") land += selection[id];
      if (route && route.amphibious && id !== "transport") amphib = true;
    });
    if (amphib) selection.transport = Math.max(selection.transport | 0, Math.ceil(land / 2));
    const type = option.kind === "attack" ? "attack" : "move";
    return {
      ok: true,
      option: option,
      action: { type: type, countryId: actor.id, fromId: selected.id, toId: option.toId, selection: selection }
    };
  }

  function qtyButtons(act, unitId, value, max, label) {
    return '<div class="qty" role="group" aria-label="' + esc(label) + ' quantity">' +
      '<button type="button" class="btn" data-act="' + act + '" data-unit="' + unitId + '" data-dir="down" data-max="' + max + '" aria-label="Decrease ' + esc(label) + '">−</button>' +
      '<span class="qty-value" aria-live="polite">' + value + "</span>" +
      '<button type="button" class="btn" data-act="' + act + '" data-unit="' + unitId + '" data-dir="up" data-max="' + max + '" aria-label="Increase ' + esc(label) + '">+</button>' +
      '<span class="faint">of ' + max + "</span></div>";
  }

  function moveSheet(state, ui, actor, selected) {
    const phase = rules.phaseOf(state);
    const ready = {};
    const movedBag = (state.moved && state.moved[selected.id]) || {};
    Object.keys(selected.units || {}).forEach(function (id) {
      const left = (selected.units[id] | 0) - (movedBag[id] | 0);
      if (left > 0) ready[id] = left;
    });
    const board = rules.destinations ? rules.destinations(state, selected.id) : { legal: [], blocked: [] };
    const readyIds = Object.keys(ready);
    let body = '<section class="order-sheet"><h3>From ' + esc(selected.name) + "</h3>";
    if (!readyIds.length) {
      body += "<p>No unit here can still move this turn.</p></section>";
      return body;
    }
    const onlySea = readyIds.every(function (id) {
      const spec = specById(id);
      return spec && spec.domain === "sea";
    });
    body += "<p>Eligible units</p>";
    readyIds.forEach(function (id) {
      const spec = specById(id);
      const max = ready[id];
      const value = Math.max(0, Math.min(max, (ui.pick && ui.pick[id]) | 0));
      body += '<div class="qty-row"><span>' + esc(spec ? spec.name : id) + "</span>" + qtyButtons("move-qty", id, value, max, spec ? spec.name : id) + "</div>";
    });
    if (onlySea) body += "<p>This force is only ships. Ships follow sea lanes. They cannot move inland, and they cannot take a land theatre on their own.</p>";
    const options = board.legal || [];
    let select = '<option value="">Choose a destination</option>';
    options.forEach(function (option) {
      const kind = option.kind === "attack" ? "Attack" : "Move";
      select += '<option value="' + option.toId + '"' + (ui.destId === option.toId ? " selected" : "") + ">" + kind + " · " + esc(option.name) + " · " + option.cost + " movement</option>";
    });
    body += '<label class="field">Destination<select data-field="dest">' + select + "</select></label>";
    const draft = orderDraft(state, ui, actor);
    if (draft.ok && draft.option) {
      const sample = draft.option.routes[Object.keys(draft.action.selection)[0]];
      body += "<p>Order: " + esc(draft.action.type === "attack" ? "Attack" : "Move") + " · " + esc(stackLabel(draft.action.selection)) + " · " + esc(pathNames(state, sample && sample.steps)) + ".</p>";
    }
    const attackAction = draft.ok ? Object.assign({}, draft.action, { type: "attack" }) : null;
    const moveAction = draft.ok ? Object.assign({}, draft.action, { type: "move" }) : null;
    const attackLegal = attackAction && draft.option.kind === "attack" ? rules.legalAction(state, attackAction) : { ok: false, reason: draft.ok ? "That destination is not an attack." : draft.reason };
    const moveLegal = moveAction && draft.option.kind === "move" ? rules.legalAction(state, moveAction) : { ok: false, reason: draft.ok ? "That destination is not a friendly move." : draft.reason };
    if (draft.ok && phase !== "combatMove" && phase !== "simulation") {
      attackLegal.ok = false;
      attackLegal.reason = "Attacks are issued in Combat movement. This phase is " + rules.phaseLabel(phase) + ".";
    }
    if (draft.ok && phase !== "noncombat" && phase !== "simulation") {
      moveLegal.ok = false;
      moveLegal.reason = "Ordinary movement is issued in Non-combat movement. This phase is " + rules.phaseLabel(phase) + ".";
    }
    const stageKind = draft.ok && draft.option.kind === "attack" ? attackLegal : moveLegal;
    body += '<div class="row-actions">';
    body += '<button type="button" class="btn" data-act="order-move"' + (moveLegal.ok ? "" : " disabled") + ">Move</button>";
    body += '<button type="button" class="btn" data-act="order-attack"' + (attackLegal.ok ? "" : " disabled") + ">Attack</button>";
    body += '<button type="button" class="btn" data-act="order-stage"' + (draft.ok && stageKind.ok ? "" : " disabled") + ">Stage order</button>";
    body += "</div>";
    if (!moveLegal.ok) body += '<p class="faint">Move: ' + esc(moveLegal.reason) + "</p>";
    if (!attackLegal.ok) body += '<p class="faint">Attack: ' + esc(attackLegal.reason) + "</p>";
    if (!(draft.ok && stageKind.ok)) body += '<p class="faint">Stage order keeps the same units and destination and does not resolve it.</p>';
    if ((board.blocked || []).length) {
      body += "<details class=\"closed-routes\"><summary>" + board.blocked.length + " destinations are closed</summary>";
      board.blocked.slice(0, 8).forEach(function (option) {
        body += "<p>" + esc(option.name) + ": " + esc(option.reason) + "</p>";
      });
      body += "</details>";
    }
    body += "</section>";
    return body;
  }

  function purchaseMax(state, actor, territory, spec) {
    if (!territory || territory.ownerId !== actor.id || !spec) return 0;
    if (!rules.inSupply(state, territory.id)) return 0;
    const probe = rules.legalAction(state, { type: "reinforce", countryId: actor.id, territoryId: territory.id, unitId: spec.id, amount: 1 });
    if (!probe.ok && probe.reason && probe.reason.indexOf("remains") === -1 && probe.reason.indexOf("costs") === -1) return 0;
    const purse = rules.spendable(state, actor);
    if (purse.industry < spec.cost) return 0;
    return Math.floor(purse.industry / spec.cost);
  }

  function ownedCounts(state, countryId) {
    const counts = {};
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (!territory || territory.ownerId !== countryId) return;
      Object.keys(territory.units || {}).forEach(function (unitId) {
        counts[unitId] = (counts[unitId] || 0) + (territory.units[unitId] | 0);
      });
    });
    return counts;
  }

  function commandRoster(state, actor, selected) {
    const counts = ownedCounts(state, actor.id);
    function line(domain, label) {
      const parts = (rules.unitCatalogue || []).filter(function (spec) {
        return spec.domain === domain && counts[spec.id];
      }).map(function (spec) { return spec.name + " " + counts[spec.id]; });
      return "<p><span>" + label + "</span> " + esc(parts.length ? parts.join(", ") : "0") + "</p>";
    }
    let garrison = "No theatre selected.";
    if (selected && selected.ownerId === actor.id) garrison = selected.name + ": " + stackLabel(selected.units);
    else if (selected) garrison = selected.name + " is held by " + (state.countries[selected.ownerId] ? state.countries[selected.ownerId].name : "another country") + ".";
    return '<section class="roster" aria-label="Unit roster"><h3>Roster</h3>' + line("land", "Land") + line("air", "Air") + line("sea", "Naval") + '<p class="garrison">Garrison · ' + esc(garrison) + "</p></section>";
  }

  function draftCost(ui, exceptId) {
    let cost = 0;
    (rules.unitCatalogue || []).forEach(function (spec) {
      if (spec.id === exceptId) return;
      const qty = (ui.buyQty && ui.buyQty[spec.id]) | 0;
      if (qty > 0) cost += qty * spec.cost;
    });
    return cost;
  }

  function shortUnit(spec) {
    if (!spec) return "";
    const known = {
      infantry: "Inf", artillery: "Art", armour: "Arm", fighter: "Ftr", bomber: "Bmr",
      transport: "Trn", submarine: "Sub", destroyer: "Des", carrier: "Cvr", battleship: "Btl",
      galleon: "Gal", frigate: "Frg", "ship-of-the-line": "Line", tercio: "Ter", cannon: "Can",
      "line-infantry": "Line"
    };
    return known[spec.id] || spec.name.slice(0, 4);
  }

  function receives(state, unitId, territoryId) {
    if (state.board && state.board.coastal) return units.canPlace(unitId, territoryId, !!state.board.coastal[territoryId]);
    return units.canPlace(unitId, territoryId);
  }

  function coastHere(state, id) {
    if (state.board && state.board.coastal) return !!state.board.coastal[id];
    return units.canPlace("transport", id);
  }

  function buyAnchor(state, actor, spec, selected) {
    const ids = Object.keys(state.territories).filter(function (id) {
      const territory = state.territories[id];
      return territory && territory.ownerId === actor.id && rules.inSupply(state, id) && receives(state, spec.id, id);
    });
    if (!ids.length) return "";
    if (selected && ids.indexOf(selected.id) !== -1) return selected.id;
    const port = ids.filter(function (id) { return (state.ports && state.ports[id]) || coastHere(state, id); })[0];
    if (port) return port;
    const base = ids.filter(function (id) { return state.bases && state.bases[id]; })[0];
    if (base) return base;
    if (actor.capital && ids.indexOf(actor.capital) !== -1) return actor.capital;
    return ids[0];
  }

  function tokenStack(opts) {
    const face = opts.word
      ? '<span class="token-count">' + opts.value + '</span><button type="button" class="token-buy" data-act="' + opts.wordAct + '" data-unit="' + opts.unitId + '" data-count="' + opts.wordCount + '"' + (opts.place ? ' data-place="' + opts.place + '"' : "") + (opts.ok ? "" : " disabled") + ' title="' + esc(opts.reason || opts.title) + '">' + opts.word + "</button>"
      : '<span class="token-count">' + opts.value + "</span>";
    return '<div class="buy-token" title="' + esc(opts.title) + '">' +
      '<button type="button" class="qty-sign" data-act="' + opts.act + '" data-unit="' + opts.unitId + '" data-dir="up" data-max="' + opts.max + '" aria-label="Increase ' + esc(opts.label) + '">+</button>' +
      '<span class="token-piece ' + (opts.domain || "land") + '">' + face + "</span>" +
      '<button type="button" class="qty-sign" data-act="' + opts.act + '" data-unit="' + opts.unitId + '" data-dir="down" data-max="' + opts.max + '" aria-label="Decrease ' + esc(opts.label) + '">−</button>' +
      '<span class="token-name">' + esc(opts.name) + "</span></div>";
  }

  function purchaseSheet(state, ui, actor, selected) {
    const phase = rules.phaseOf(state);
    const purse = rules.spendable(state, actor);
    const open = phase === "purchase" || phase === "simulation";
    const cells = [];
    let shownCost = 0;
    (rules.availableUnits ? rules.availableUnits(state) : (rules.unitCatalogue || [])).forEach(function (spec) {
      const room = purse.industry - draftCost(ui, spec.id);
      const anchorId = open ? buyAnchor(state, actor, spec, selected && selected.ownerId === actor.id ? selected : null) : "";
      const anchor = anchorId ? state.territories[anchorId] : null;
      const cap = anchor ? purchaseMax(state, actor, anchor, spec) : 0;
      const max = Math.min(cap, spec.cost ? Math.floor(Math.max(0, room) / spec.cost) : 0);
      const raw = (ui.buyQty && ui.buyQty[spec.id]) | 0;
      const value = max < 1 ? 0 : Math.max(0, Math.min(max, raw));
      const cost = spec.cost * value;
      const action = anchor ? { type: "reinforce", countryId: actor.id, territoryId: anchor.id, unitId: spec.id, amount: Math.max(1, value) } : null;
      const probe = action ? rules.legalAction(state, action) : { ok: false, reason: "No base or port can take " + spec.name + "." };
      let verdict = !open
        ? { ok: false, reason: "Purchases are made in Purchase and repair." }
        : (value > 0 ? probe : { ok: false, reason: probe.ok ? "Choose a quantity above 0." : probe.reason });
      if (verdict.ok && cost > room) verdict = { ok: false, reason: "That selection costs " + cost + ". " + Math.max(0, room) + " remains." };
      shownCost += spec.cost * value;
      cells.push(tokenStack({
        act: "buy-qty",
        unitId: spec.id,
        value: value,
        max: max,
        label: spec.name,
        domain: spec.domain,
        name: shortUnit(spec) + " " + spec.cost,
        title: spec.name + ", " + spec.cost + " industry. " + (verdict.reason || ""),
        word: "Buy",
        wordAct: "buy",
        wordCount: value,
        place: anchor ? anchor.id : "",
        ok: verdict.ok,
        reason: verdict.reason
      }));
    });
    const left = purse.industry - shownCost;
    return '<div class="buy-row" id="reinforcements"><span class="turn-label">Reinforcements</span><div class="buy-grid">' + cells.join("") + '</div><p class="buy-live">Selected ' + shownCost + " industry. " + Math.max(0, left) + " remains.</p></div>";
  }

  function placeKind(state, actor, id) {
    const base = !!(state.bases && state.bases[id]);
    const built = !!(state.ports && state.ports[id]);
    const coast = coastHere(state, id);
    if (base) return "Base";
    if (built || coast) return "Port";
    if (actor.capital === id) return "Capital";
    return "";
  }

  function placeBoard(state, ui, actor, selected) {
    const chips = [];
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (!territory || territory.ownerId !== actor.id || !rules.inSupply(state, id)) return;
      const kind = placeKind(state, actor, id);
      const chosen = selected && selected.id === id;
      if (!kind && !chosen) return;
      chips.push({ id: id, name: territory.name, kind: kind || "Here", on: chosen, rank: kind === "Base" ? 0 : (kind === "Port" ? 1 : 2) });
    });
    chips.sort(function (a, b) { return a.rank - b.rank || a.name.localeCompare(b.name); });
    const sites = chips.map(function (chip) {
      return '<button type="button" class="place-chip' + (chip.on ? " on" : "") + '" data-act="select" data-id="' + chip.id + '">' + esc(chip.name) + "<i>" + esc(chip.kind) + "</i></button>";
    }).join("");
    const bag = (state.purchased && state.purchased[actor.id]) || {};
    const held = Object.keys(bag).filter(function (id) { return (bag[id] | 0) > 0; });
    const phase = rules.phaseOf(state);
    const open = phase === "mobilize";
    let holding = "";
    if (held.length) {
      const draft = ui && ui.placeDraft;
      const draftName = draft && state.territories[draft.territoryId] ? state.territories[draft.territoryId].name : "";
      const draftSpec = draft ? specById(draft.unitId) : null;
      holding = '<div class="buy-row reserve-row" id="holding"><span class="turn-label">Reserve</span>';
      holding += '<p class="reserve-wait">' + (phase === "mobilize"
        ? (draft && draftName ? "Confirm " + draft.amount + " " + (draftSpec ? draftSpec.name : draft.unitId) + " in " + esc(draftName) + ". The unit is still in reserve until Place." : "Drag a reserve onto a friendly territory, port, or base, then confirm with Place.")
        : "Waiting in reserve. These cannot be placed until Place units.") + "</p><div class=\"buy-grid\">";
      held.forEach(function (unitId) {
        const spec = specById(unitId);
        const place = selected && open ? rules.legalAction(state, { type: "place", countryId: actor.id, territoryId: selected.id, unitId: unitId, amount: 1 }) : { ok: false, reason: open ? "Choose a territory you own that can hold this unit." : "Purchased units are waiting in reserve. They cannot be placed until Place units." };
        holding += '<div class="buy-token" data-unit="' + unitId + '" title="' + esc((spec ? spec.name : unitId) + " is in reserve and is not on the map.") + '">' +
          '<span class="token-piece ' + (spec ? spec.domain : "land") + '"><span class="token-count">' + (bag[unitId] | 0) + '</span>' +
          '<button type="button" class="token-buy" data-act="place" data-unit="' + unitId + '" data-count="1"' + (place.ok ? "" : " disabled") + ' title="' + esc(place.reason || "Place here") + '">Place</button></span>' +
          '<button type="button" class="btn force-drag" data-drag="reserve" data-act="drag-hint" data-unit="' + unitId + '" data-count="1" aria-label="Drag ' + esc(spec ? spec.name : unitId) + ' from reserve onto the map">Drag</button>' +
          '<span class="token-name">' + esc(spec ? shortUnit(spec) : unitId) + ' <span class="unit-tag unit-reserve">Reserve</span></span></div>';
      });
      holding += "</div></div>";
    }
    return '<div class="buy-row" id="place-sites"><span class="turn-label">Bases</span><div class="buy-grid">' + sites + "</div></div>" + holding;
  }

  function researchSheet(state, ui, actor) {
    const phase = rules.phaseOf(state);
    const open = phase === "purchase" || phase === "simulation";
    const tracks = rules.researchTracks ? rules.researchTracks(state) : [];
    const gate = rules.canActAs(state, actor.id);
    let body = '<div class="buy-row" id="research"><span class="turn-label">Research</span><div class="buy-grid">';
    tracks.forEach(function (track) {
      const owned = rules.researchOwned(state, actor.id, track.id);
      const queued = (state.orderQueue || []).some(function (action) { return action.type === "research" && action.track === track.id; });
      const probe = rules.legalAction(state, { type: "research", countryId: actor.id, track: track.id });
      const purse = rules.spendable(state, actor);
      const ok = open && gate.ok && probe.ok && !owned && !queued;
      const reason = owned ? track.name + " is already researched." : queued ? "Queued." : (!open ? "Research is bought in Purchase and repair." : (purse.industry < track.cost ? "Needs " + track.cost + " industry." : (gate.ok ? probe.reason : gate.reason)));
      const label = owned ? "Owned" : queued ? "Queued" : "Queue";
      body += '<div class="buy-cell"><span class="buy-name">' + esc(track.name) + "</span><span class=\"buy-cost\">" + track.cost + "</span>" +
        '<button type="button" class="btn" data-act="stage-research" data-track="' + track.id + '"' + (ok ? "" : " disabled") + ' title="' + esc(track.effect + " " + reason) + '">' + label + "</button></div>";
    });
    body += "</div></div>";
    return body;
  }

  function spendSheet(state, actor, selected) {
    const gate = rules.canActAs(state, actor.id);
    const home = selected && selected.ownerId === actor.id;
    let body = '<div class="turn-actions" id="other-spend" aria-label="Other spending">';
    const fortify = home ? rules.legalAction(state, { type: "fortify", countryId: actor.id, territoryId: selected.id }) : { ok: false, reason: "Select one of your theatres." };
    body += spendButton("fortify", "Fortify 3", gate.ok && fortify.ok, gate.ok ? fortify.reason : gate.reason, "");
    if (home && rules.sites) {
      const port = rules.legalAction(state, { type: "port", countryId: actor.id, territoryId: selected.id });
      const baseOrder = rules.legalAction(state, { type: "base", countryId: actor.id, territoryId: selected.id });
      body += spendButton("port", "Port 4", gate.ok && port.ok, gate.ok ? port.reason : gate.reason, "");
      body += spendButton("base", "Base 3", gate.ok && baseOrder.ok, gate.ok ? baseOrder.reason : gate.reason, "");
      rules.sites.forGateway(selected.id).forEach(function (site) {
        const explore = rules.legalAction(state, { type: "explore", countryId: actor.id, territoryId: selected.id, siteId: site.id });
        const held = state.sites && state.sites[site.id];
        const verb = held && held.ownerId ? "Seize " : "Explore ";
        body += spendButton("explore", verb + site.name + " 3", gate.ok && explore.ok, gate.ok ? explore.reason : gate.reason, ' data-site="' + site.id + '"');
      });
    }
    body += "</div>";
    return body;
  }

  function spendButton(act, label, ok, reason, extra) {
    return '<button type="button" class="btn" data-act="' + act + '"' + (extra || "") + (ok ? "" : " disabled") + ' title="' + esc(reason || "Not available.") + '">' + esc(label) + "</button>";
  }

  function fieldFold(state, ui, actor) {
    const selected = ui.selectedId && state.territories[ui.selectedId];
    const owner = selected && state.countries[selected.ownerId];
    const line = selected && owner
      ? selected.name + " · " + owner.name + " · production " + selected.production
      : "No field selected.";
    const messages = (ui.advisor || []).slice(-4).map(function (item) {
      return "<p><strong>You.</strong> " + esc(item.q) + "</p><p>" + esc(item.a) + "</p>";
    }).join("");
    return '<p class="field-line">' + esc(line) + "</p>" +
      '<details class="hud-fold" data-fold="field"' + (ui.foldField ? " open" : "") + '><summary>Field overview</summary>' +
      "<p>Inspection and questions stay here. They do not move the turn, spend industry, or roll dice.</p>" +
      messages +
      '<label class="field">Ask the advisor<input data-field="advisor" value="' + esc(ui.advisorDraft || "") + '" autocomplete="off"></label>' +
      '<button type="button" class="btn" data-act="ask-advisor">Ask</button></details>';
  }

  function queueSheet(state) {
    const queue = state.orderQueue || [];
    if (!queue.length || state.mode !== "turn") return "";
    let body = '<section class="order-sheet"><h3>Staged orders</h3>';
    body += queue.map(function (action, index) {
      const who = action.countryId && state.countries[action.countryId] ? state.countries[action.countryId].name + " · " : "";
      const tag = action.source === "strategy" ? "Strategy · " : "";
      return '<div class="queue-row"><span>' + esc(tag + who + orderLabel(state, action)) + '</span><button type="button" class="btn" data-act="amend-order" data-index="' + index + '">Amend</button><button type="button" class="btn-quiet" data-act="unstage" data-index="' + index + '">Remove</button></div>';
    }).join("");
    body += '<div class="row-actions"><button type="button" class="btn" data-act="commit">Resolve staged orders</button><button type="button" class="btn-quiet" data-act="clear-queue">Clear</button></div></section>';
    return body;
  }

  function proposalKey(action) {
    return [action.type, action.fromId || "", action.toId || "", action.territoryId || "", action.unitId || "", action.track || "", action.targetCountryId || ""].join(":");
  }

  function turnIntent(state, ui, actor) {
    return actor && actor.doctrine ? actor.doctrine : "defensive";
  }

  function strategySheet(state, ui, actor) {
    if (!ai || !ai.proposals || state.mode !== "turn") return "";
    const intent = turnIntent(state, ui, actor);
    const dropped = (ui && ui.strategyDrop) || {};
    let body = '<section class="order-sheet strategy dock-panel' + (ui && ui.dock === "strategy" ? " on" : "") + '" id="turn-strategy"><h3>Recommended orders</h3>';
    const fallback = rules.doctrineName(actor.doctrine || "defensive");
    body += "<p class=\"faint\">Timeout strategy: " + esc(fallback) + ". Defensive, Balanced, and Offensive are the strategy the local clock uses to finish this turn. A saved Diplomatic or Expansionist doctrine stays in force until one of those three is chosen.</p>";
    const listed = ai.proposals(state, actor.id, intent).filter(function (item) {
      return !dropped[proposalKey(item.action)];
    });
    if (!listed.length) body += "<p>No proposal clears this strategy. Manual orders stay available.</p>";
    listed.forEach(function (item) {
      const key = proposalKey(item.action);
      const cost = item.action.type === "research" ? " Reserves the research cost." : item.action.type === "reinforce" || item.action.type === "fortify" ? " Reserves industry until you resolve it." : "";
      body += '<div class="proposal"><p><em>Strategy.</em> ' + esc(item.blurb) + esc(cost) + '</p>' +
        '<div class="row-actions"><button type="button" class="btn" data-act="stage-proposal" data-key="' + esc(key) + '">Stage</button>' +
        '<button type="button" class="btn-quiet" data-act="drop-proposal" data-key="' + esc(key) + '">Remove</button></div></div>';
    });
    body += "<p class=\"faint\">Staging does not move units, open combat, roll dice, spend, or advance the phase. A strategy order is marked in the staged list, where it can be amended or removed.</p></section>";
    return body;
  }

  function movementContext(state, ui, actor, selected) {
    const phase = rules.phaseOf(state);
    const fail = function (reason) {
      return {
        ready: {},
        onlySea: false,
        board: { legal: [], blocked: [] },
        draft: { ok: false, reason: reason },
        moveLegal: { ok: false, reason: reason },
        attackLegal: { ok: false, reason: reason }
      };
    };
    if (!actor) return fail("Waiting for the country on the clock.");
    if (!selected || selected.ownerId !== actor.id) return fail("Select one of your theatres on the map.");
    const ready = {};
    const movedBag = (state.moved && state.moved[selected.id]) || {};
    Object.keys(selected.units || {}).forEach(function (id) {
      const left = (selected.units[id] | 0) - (movedBag[id] | 0);
      if (left > 0) ready[id] = left;
    });
    const board = rules.destinations ? rules.destinations(state, selected.id) : { legal: [], blocked: [] };
    const readyIds = Object.keys(ready);
    const onlySea = readyIds.length > 0 && readyIds.every(function (id) {
      const spec = specById(id);
      return spec && spec.domain === "sea";
    });
    const draft = orderDraft(state, ui, actor);
    const attackAction = draft.ok ? Object.assign({}, draft.action, { type: "attack" }) : null;
    const moveAction = draft.ok ? Object.assign({}, draft.action, { type: "move" }) : null;
    const attackLegal = attackAction && draft.option.kind === "attack" ? rules.legalAction(state, attackAction) : { ok: false, reason: draft.ok ? "That destination is not an attack." : draft.reason };
    const moveLegal = moveAction && draft.option.kind === "move" ? rules.legalAction(state, moveAction) : { ok: false, reason: draft.ok ? "That destination is not a friendly move." : draft.reason };
    if (draft.ok && phase !== "combatMove" && phase !== "simulation") {
      attackLegal.ok = false;
      attackLegal.reason = "Attacks are issued in Combat movement. This phase is " + rules.phaseLabel(phase) + ".";
    }
    if (draft.ok && phase !== "noncombat" && phase !== "simulation") {
      moveLegal.ok = false;
      moveLegal.reason = "Ordinary movement is issued in Non-combat movement. This phase is " + rules.phaseLabel(phase) + ".";
    }
    return { ready: ready, onlySea: onlySea, board: board, draft: draft, moveLegal: moveLegal, attackLegal: attackLegal };
  }

  function placeSheet(state, ui, actor, selected) {
    const gate = rules.canActAs(state, actor.id);
    let body = '<section class="order-sheet" id="place-units"><h3>Place units</h3>';
    if (rules.phaseOf(state) !== "mobilize") {
      body += "<p class=\"faint\">Bought units are placed in Place units.</p></section>";
      return body;
    }
    const bag = (state.purchased && state.purchased[actor.id]) || {};
    const ids = Object.keys(bag).filter(function (id) { return (bag[id] | 0) > 0; });
    if (!selected || selected.ownerId !== actor.id) body += "<p>Select one of your theatres on the map.</p>";
    else if (!ids.length) body += "<p>Nothing is waiting to be placed.</p>";
    else ids.forEach(function (unitId) {
      const spec = specById(unitId);
      const place = rules.legalAction(state, { type: "place", countryId: actor.id, territoryId: selected.id, unitId: unitId, amount: 1 });
      body += buttonOrWhy("place", "Place " + (spec ? spec.name : unitId) + " here", gate.ok && place.ok, gate.ok ? place.reason : gate.reason, null, null, ' data-unit="' + unitId + '" data-count="1"');
    });
    body += "</section>";
    return body;
  }

  function turnDock() {
    return "";
  }

  function stepLabel(state) {
    const phase = rules.phaseOf(state);
    if (phase === "purchase") return "Begin attacks";
    if (phase === "combatMove") return "Resolve attacks";
    if (phase === "combat") return "Move remaining units";
    if (phase === "noncombat") return "Place reinforcements";
    return "Collect income and hand off";
  }

  function stepHint(state) {
    const phase = rules.phaseOf(state);
    const engagement = state.engagement;
    if (engagement && (engagement.status === "awaitRoll" || engagement.status === "decision")) return "Roll the dice. The faces stay until you choose casualties or the battle ends.";
    if (engagement && engagement.status === "casualties") return "Mark the casualties, then confirm them.";
    if (phase === "purchase") return "Buy units or research. Bought units wait to be placed.";
    if (phase === "combatMove") return "Stage attacks. A red arrow is the order. Units stay put until you resolve them.";
    if (phase === "combat") return "Finish any open battle, then move units that did not attack.";
    if (phase === "noncombat") return "Move remaining units. A green dashed arrow is a friendly move.";
    if (phase === "mobilize") return "Place the units you bought.";
    return "Collect income and pass the seat.";
  }

  function formationStrip(state, ui, country) {
    if (!country || country.eliminated) return "";
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : null;
    const full = viewer === country.id;
    const report = full ? null : visibilityReport(state, country.id, ui);
    const cards = holdingsOf(state, country.id).filter(function (territory) {
      return unitsCount(territory.units) > 0;
    }).map(function (territory) {
      let detail;
      if (full) detail = stackLabel(territory.units);
      else {
        const known = report && report.territories.filter(function (item) { return item.territoryId === territory.id; })[0];
        if (!known || known.status === "unknown") detail = "Strength hidden";
        else if (known.units) detail = stackLabel(known.units);
        else detail = statusWord(known.status) + " " + known.forces;
      }
      const tag = placeKind(state, country, territory.id) || "Theatre";
      const selectedHere = ui && ui.selectedId === territory.id;
      return '<button type="button" class="formation"' + (selectedHere ? ' data-selected="true"' : "") + ' data-act="locate" data-id="' + territory.id + '"><b>' + esc(territory.name) + "</b><i>" + esc(tag) + "</i><span>" + esc(detail) + "</span></button>";
    }).join("");
    if (!cards) return "";
    return '<div class="formations" aria-label="Formations">' + cards + "</div>";
  }

  function pieceTokens(bag) {
    return Object.keys(bag || {}).filter(function (id) { return (bag[id] | 0) > 0; }).map(function (id) {
      const spec = specById(id);
      return '<span class="attack-token"><span class="token-piece ' + (spec ? spec.domain : "land") + '"><span class="token-count">' + (bag[id] | 0) + '</span></span><span class="token-name">' + esc(spec ? shortUnit(spec) : id) + "</span></span>";
    }).join("");
  }

  function attackPanel(state) {
    const engagement = state.engagement;
    if (!engagement) return '<section class="attack-panel" aria-label="Attack"><h2>Attack</h2><p class="hud-idle">No battle waiting.</p></section>';
    const attacker = state.countries[engagement.countryId];
    const defender = state.countries[engagement.defenderId];
    const from = state.territories[engagement.fromId];
    const to = state.territories[engagement.toId];
    return '<section class="attack-panel" aria-label="Attack"><h2>Attack</h2>' +
      "<p><strong>" + esc(attacker ? attacker.name : "Attacker") + "</strong> from " + esc(from ? from.name : "the approach") + "</p>" +
      '<div class="attack-pieces">' + pieceTokens(engagement.attackers) + "</div>" +
      "<p><strong>" + esc(defender ? defender.name : "Defender") + "</strong> in " + esc(to ? to.name : "the theatre") + "</p>" +
      '<div class="attack-pieces">' + pieceTokens(engagement.defenders) + "</div></section>";
  }

  function seatStrip(state) {
    const cards = (state.order || []).filter(function (id) {
      const country = state.countries[id];
      return country && !country.eliminated;
    }).map(function (id) {
      const country = state.countries[id];
      const on = id === state.activeCountryId ? " on" : "";
      return '<button type="button" class="seat-card' + on + '" data-act="inspect" data-country="' + id + '"><b>' + esc(country.name) + "</b><i>" + esc(controlWord(country)) + "</i></button>";
    }).join("");
    return '<div class="seat-row" aria-label="Players">' + cards + "</div>";
  }

  function fieldChat(state, ui) {
    const lines = (state.log || []).slice(-8).map(function (entry) {
      return '<p class="log-line ' + esc(entry.kind || "system") + '">' + esc(entry.text) + "</p>";
    }).join("");
    const notes = ((ui && ui.localNotes) || []).slice(-4).map(function (text) {
      return '<p class="log-line note">' + esc(text) + "</p>";
    }).join("");
    return '<section class="field-chat" id="field-manual" aria-label="Field manual"><h2>Field manual</h2><div class="field-log">' +
      (lines || "<p>No orders yet.</p>") + notes + "</div>" +
      '<div class="field-compose"><input id="local-note" type="text" maxlength="240" aria-label="Local note" placeholder="Note">' +
      '<button type="button" class="btn" data-act="local-note">Send</button></div></section>';
  }

  function rosterCards(state, actor, ui) {
    if (!actor) return "";
    const counts = {};
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (!territory || territory.ownerId !== actor.id) return;
      Object.keys(territory.units || {}).forEach(function (unitId) {
        counts[unitId] = (counts[unitId] || 0) + (territory.units[unitId] | 0);
      });
    });
    const ids = Object.keys(counts);
    if (!ids.length) return "";
    return '<div class="roster-cards" aria-label="Unit roster">' + ids.map(function (id) {
      const spec = specById(id);
      const on = ui && ui.highlightType === id;
      return '<button type="button" class="roster-card' + (on ? " on" : "") + '" data-act="roster" data-unit="' + id + '" aria-pressed="' + (on ? "true" : "false") + '"><b>' + counts[id] + "</b> " + esc(spec ? spec.name : id) + "</button>";
    }).join("") + "</div>";
  }

  function decisionCard(state, actor) {
    const era = eras.ERAS[state.eraId];
    let html = "";
    if (era && era.objectives && state.battleDay) {
      html += '<p class="turn-objective">Battle objective. ' + esc(era.objectives.text) + "</p>";
    }
    const offers = rules.eventOffers ? rules.eventOffers(state) : [];
    if (!offers.length || !actor || actor.id !== state.activeCountryId || actor.control !== "human") return html;
    offers.forEach(function (event) {
      html += '<div class="turn-choice" role="group" aria-label="' + esc(event.title) + '">';
      (event.choices || []).forEach(function (choice) {
        html += '<button type="button" class="btn" data-act="event-choice" data-event="' + esc(event.id) + '" data-choice="' + esc(choice.id) + '" title="' + esc(choice.detail) + '">' + esc(choice.label) + "</button>";
      });
      html += "</div>";
    });
    return html;
  }

  function economySheet(state, actor) {
    if (!actor || !rules.incomeLines || !rules.spendable) return "";
    const purse = rules.spendable(state, actor);
    const lines = rules.incomeLines(state, actor.id);
    const income = lines.reduce(function (sum, line) { return sum + line.contribution; }, 0);
    const objectives = rules.nationalObjectives ? rules.nationalObjectives(state, actor.id) : [];
    const bonus = objectives.reduce(function (sum, item) { return sum + (item.met ? item.payout : 0); }, 0);
    const cut = lines.filter(function (line) { return line.kind === "territory" && line.contribution === 0; }).length;
    const held = lines.filter(function (line) { return line.kind === "territory"; }).length;
    let body = '<section class="economy" aria-label="Economy">';
    body += '<p class="economy-figures" title="Territory income ' + income + ". Met objectives add " + bonus + " once at collection. Research works adds 1 more if owned. Treasury stops at 12. Reserved funds spend only when the order resolves." + '"><span>Treasury <b>' + actor.industry + "</b></span><span>Available <b>" + purse.industry + "</b></span><span>Reserved <b>" + purse.reserved.industry + "</b></span><span>Income <b>" + income + "</b></span><span>Objectives <b>" + bonus + "</b></span></p>";
    const worksDue = rules.researchOwned && rules.researchOwned(state, actor.id, "works") ? 1 : 0;
    const incoming = income + worksDue + bonus;
    const room = Math.max(0, 12 - (actor.industry | 0));
    const received = Math.min(incoming, room);
    const lost = incoming - received;
    if (lost > 0) body += '<p class="cap-note">Next collection: incoming ' + incoming + ", received " + received + ", lost " + lost + " to the treasury cap of 12.</p>";
    body += '<details class="turn-fold"><summary>Income and objectives</summary>';
    body += '<p class="economy-lines">';
    body += lines.map(function (line) {
      return '<span title="' + esc(line.note) + '">' + esc(line.name) + " " + line.contribution + (line.guaranteed ? "" : " conditional") + "</span>";
    }).join("");
    body += "</p>";
    if (objectives.length) {
      body += '<p class="objectives" aria-label="National objectives">';
      objectives.forEach(function (item) {
        body += '<span class="' + (item.met ? "met" : "unmet") + '" title="' + esc(item.detail) + '">' + esc(item.name) + " +" + item.payout + " " + (item.met ? "met" : "not met") + "</span>";
      });
      body += "</p>";
    }
    body += '<p class="economy-note">' + (cut ? cut + " of " + held + " theatres are out of supply, so they add no income and cannot attack. No separate upkeep." : "All held theatres are in supply.") + "</p>";
    const entries = (state.ledger || []).filter(function (entry) { return entry.countryId === actor.id; }).slice(-3);
    body += '<p class="ledger-log" aria-label="Transactions">';
    if (!entries.length) body += "<span>No transactions yet.</span>";
    entries.forEach(function (entry) {
      const sign = entry.delta > 0 ? "+" + entry.delta : String(entry.delta);
      body += "<span>" + (entry.delta ? sign + " " : "") + esc(entry.text) + "</span>";
    });
    body += "</p></details></section>";
    return body;
  }

  function stagedCount(state, fromId, unitId) {
    let n = 0;
    (state.orderQueue || []).forEach(function (action) {
      if (!action || action.fromId !== fromId || !action.selection) return;
      if (action.type !== "move" && action.type !== "attack") return;
      n += action.selection[unitId] | 0;
    });
    return n;
  }

  function forceSheet(state, ui, country) {
    if (!country || country.eliminated) return "";
    const viewer = rules.viewerFor ? rules.viewerFor(state, ui) : null;
    if (viewer !== country.id) return "";
    const phase = rules.phaseOf(state);
    const ordering = phase === "combatMove" || phase === "noncombat" || (phase === "combat" && !state.engagement);
    const verb = phase === "noncombat" ? "move" : "attack";
    const rows = [];
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (!territory || territory.ownerId !== country.id) return;
      const movedBag = (state.moved && state.moved[id]) || {};
      Object.keys(territory.units || {}).forEach(function (unitId) {
        const count = territory.units[unitId] | 0;
        if (count < 1) return;
        const spec = specById(unitId);
        const staged = stagedCount(state, id, unitId);
        const moved = movedBag[unitId] | 0;
        const free = Math.max(0, count - moved - staged);
        const key = id + ":" + unitId;
        const stored = ui && ui.forceQty && ui.forceQty[key] != null ? (ui.forceQty[key] | 0) : Math.min(1, free);
        const qty = Math.max(0, Math.min(free, stored));
        const selected = !!(ui && ui.selectedId === id && (!ui.highlightType || ui.highlightType === unitId));
        rows.push({ id: id, territory: territory, unitId: unitId, spec: spec, count: count, staged: staged, free: free, qty: qty, selected: selected, key: key });
      });
    });
    rows.sort(function (a, b) {
      const byPlace = a.territory.name.localeCompare(b.territory.name);
      if (byPlace) return byPlace;
      return (a.spec ? a.spec.name : a.unitId).localeCompare(b.spec ? b.spec.name : b.unitId);
    });
    let body = '<div class="force-sheet" aria-label="Deployed units">';
    if (!rows.length) body += "<p>No deployed units.</p>";
    rows.forEach(function (row) {
      const name = row.spec ? row.spec.name : row.unitId;
      const label = name + " ×" + row.count + " — " + row.territory.name;
      let options = "";
      let stageReason = "Choose a destination.";
      let stageOk = false;
      if (!ordering) stageReason = "Attacks are staged in Combat movement. Friendly moves are staged in Non-combat movement.";
      else if (row.free < 1) stageReason = "Those units are already staged or have moved. They stay in " + row.territory.name + " until the order is removed or resolved.";
      else if (rules.destinations) {
        const board = rules.destinations(state, row.id);
        const legal = (board.legal || []).filter(function (option) {
          if (!option.routes || !option.routes[row.unitId]) return false;
          return verb === "move" ? option.kind === "move" : option.kind === "attack";
        });
        const picked = ui && ui.forceDest ? ui.forceDest[row.key] : "";
        legal.forEach(function (option) {
          const word = option.kind === "attack" ? "Attack" : "Move";
          options += '<option value="' + option.toId + '"' + (picked === option.toId ? " selected" : "") + ">" + word + " · " + esc(option.name) + "</option>";
        });
        if (!legal.length) stageReason = verb === "attack" ? "No legal attack from " + row.territory.name + "." : "No friendly destination from " + row.territory.name + ".";
        else stageOk = !!(picked && row.qty > 0 && legal.some(function (option) { return option.toId === picked; }));
        if (stageOk) {
          const chosen = legal.filter(function (option) { return option.toId === picked; })[0];
          stageReason = (verb === "attack" ? "Stage attack" : "Stage move") + ": " + row.qty + " " + name + ", " + row.territory.name + " → " + (chosen ? chosen.name : picked) + ". The unit stays in " + row.territory.name + " and the treasury does not change.";
        } else if (legal.length && row.free > 0) stageReason = "Choose a destination, then Stage. Dragging the row onto the map does the same. The unit stays in " + row.territory.name + ".";
      }
      body += '<div class="force-row' + (row.staged ? " staged" : "") + '"' + (row.selected ? ' data-selected="true"' : "") + ' data-from="' + row.id + '" data-unit="' + row.unitId + '">';
      body += '<button type="button" class="force-name" data-act="force-focus" data-id="' + row.id + '" data-unit="' + row.unitId + '">' + esc(label) + "</button>";
      body += '<span class="unit-tag">Deployed ' + row.count + "</span>";
      if (row.staged) body += '<span class="unit-tag unit-staged">Staged ' + row.staged + "</span>";
      body += '<button type="button" class="btn force-qty" data-act="force-qty" data-dir="down" data-from="' + row.id + '" data-unit="' + row.unitId + '" data-max="' + row.free + '" aria-label="Fewer ' + esc(name) + '">−</button>';
      body += '<span class="force-count">' + row.qty + "</span>";
      body += '<button type="button" class="btn force-qty" data-act="force-qty" data-dir="up" data-from="' + row.id + '" data-unit="' + row.unitId + '" data-max="' + row.free + '" aria-label="More ' + esc(name) + '">+</button>';
      body += '<button type="button" class="btn force-drag" data-drag="force" data-act="drag-hint" data-from="' + row.id + '" data-unit="' + row.unitId + '" data-count="' + row.qty + '" aria-label="Drag ' + esc(label) + ' onto the map"' + (row.qty > 0 ? "" : " disabled") + ">Drag</button>";
      body += '<label class="force-dest">Destination<select data-field="force-dest" data-from="' + row.id + '" data-unit="' + row.unitId + '" aria-label="Destination for ' + esc(label) + '"><option value="">Choose</option>' + options + "</select></label>";
      body += '<button type="button" class="btn force-stage" data-act="force-stage" data-from="' + row.id + '" data-unit="' + row.unitId + '" data-count="' + row.qty + '"' + (stageOk ? "" : " disabled") + ' title="' + esc(stageReason) + '">Stage</button>';
      body += "</div>";
    });
    const losses = (state.ledger || []).filter(function (entry) { return entry.countryId === country.id && entry.kind === "loss"; }).slice(-2);
    if (losses.length) body += '<p class="unit-lost">' + losses.map(function (entry) { return "Lost: " + esc(entry.text); }).join(" ") + "</p>";
    body += "</div>";
    return body;
  }

  function orderMeta(state, action) {
    let cost = "";
    if (action.type === "reinforce") {
      const spec = specById(action.unitId || "infantry");
      cost = spec ? spec.cost * (action.amount | 0) + " industry, staged" : "staged";
    } else if (action.type === "research") cost = "research cost reserved";
    else if (action.type === "fortify") cost = "3 industry, staged";
    else if (action.type === "port") cost = "4 industry, staged";
    else if (action.type === "base") cost = "3 industry, staged";
    else if (action.type === "allegiance") cost = "2 influence, staged";
    else if (action.type === "openHostilities") cost = "1 influence, staged";
    else cost = "staged";
    let route = "";
    if (action.fromId && action.toId && rules.destinations) {
      const board = rules.destinations(state, action.fromId);
      const option = (board.legal || []).filter(function (item) { return item.toId === action.toId; })[0];
      const unitId = action.selection && Object.keys(action.selection)[0];
      const path = option && unitId && option.routes && option.routes[unitId];
      if (path && path.steps) route = pathNames(state, path.steps);
    }
    return [route, cost].filter(Boolean).join(" · ");
  }

  function turnBar(state, ui, actor) {
    const active = state.countries[state.activeCountryId];
    if (!active || state.mode !== "turn") return "";
    const phaseNow = rules.phaseOf(state);
    const phaseIndex = (rules.PHASES || []).indexOf(phaseNow);
    const own = actor && rules.viewerFor && rules.viewerFor(state, ui) === actor.id;
    const purse = actor ? rules.spendable(state, actor) : null;
    const selected = ui.selectedId && state.territories[ui.selectedId];
    const motion = own ? movementContext(state, ui, actor, selected) : null;
    const allegiance = rules.factionById(state, active.factionId);
    let income = 0;
    Object.keys(state.territories).forEach(function (id) {
      const territory = state.territories[id];
      if (territory && territory.ownerId === active.id) income += territory.production | 0;
    });
    let status = '<div class="turn-status">';
    status += '<p class="turn-who"><strong>' + esc(active.name) + "</strong> · " + esc(controlWord(active)) + "</p>";
    status += '<p class="turn-phase">' + esc(rules.phaseLabel(phaseNow)) + " · " + (phaseIndex + 1) + " of " + (rules.PHASES || []).length + "</p>";
    const battleEra = eras.ERAS[state.eraId];
    status += state.battleDay
      ? '<p class="turn-when">Day ' + state.battleDay + " of " + (battleEra && battleEra.battleDays || state.battleDay) + " · " + state.year + "</p>"
      : '<p class="turn-when">' + esc(state.seasons[state.season] || "Spring") + " " + state.year + "</p>";
    status += '<p class="turn-allegiance">' + esc(allegiance ? allegiance.name : "Unaligned") + "</p>";
    if (own && purse) {
      let purseLine = "Industry " + actor.industry;
      if (purse.reserved.industry) purseLine += " · reserved " + purse.reserved.industry;
      purseLine += " · income " + income + " · influence " + actor.influence;
      status += '<p class="turn-purse">' + purseLine + "</p>";
    }
    const clockUrgent = state.settings && state.settings.clockEnabled && state.clock && active.control === "human" && state.clock.remaining <= (rules.CLOCK_URGENT || 30);
    status += '<div class="turn-clock' + (clockUrgent ? " urgent" : "") + '">' + clockControl(state, ui) + "</div></div>";
    const economy = own && actor ? economySheet(state, actor) : "";
    const thinking = ui && ui.aiPreview && ui.aiPreview.countryId === active.id
      ? '<p class="turn-note ai-think">' + esc(ui.aiPreview.text) + "</p>"
      : (!own && active.control === "ai" ? '<p class="turn-note ai-think">' + esc(active.name) + " is reading the board.</p>" : "");
    const roster = rosterCards(state, active, ui);
    const formations = formationStrip(state, ui, active);
    const forces = own && actor ? forceSheet(state, ui, actor) : "";
    const ordering = phaseNow === "combatMove" || phaseNow === "noncombat" || (phaseNow === "combat" && !state.engagement);
    let units = "";
    let reason = "";
    if (motion && selected && selected.ownerId === actor.id) {
      const readyIds = Object.keys(motion.ready);
      const options = (motion.board.legal || []).filter(function (option) {
        if (phaseNow === "noncombat") return option.kind === "move";
        if (phaseNow === "combatMove" || phaseNow === "combat") return option.kind === "attack";
        return false;
      });
      if (ordering && readyIds.length) {
        units += '<div class="turn-units" aria-label="Units for this order">';
        readyIds.forEach(function (id) {
          const spec = specById(id);
          const max = motion.ready[id];
          const value = Math.max(0, Math.min(max, (ui.pick && ui.pick[id]) | 0));
          units += tokenStack({
            act: "move-qty",
            unitId: id,
            value: value,
            max: max,
            label: spec ? spec.name : id,
            domain: spec ? spec.domain : "land",
            name: spec ? shortUnit(spec) : id,
            title: (spec ? spec.name : id) + ", " + value + " of " + max
          });
        });
        let select = '<option value="">Choose a destination</option>';
        options.forEach(function (option) {
          const kind = option.kind === "attack" ? "Attack" : "Move";
          select += '<option value="' + option.toId + '"' + (ui.destId === option.toId ? " selected" : "") + ">" + kind + " · " + esc(option.name) + "</option>";
        });
        units += '<label class="turn-dest">Destination<select data-field="dest">' + select + "</select></label></div>";
        if (ui.destId && rules.planExpedition) {
          const plan = rules.planExpedition(state, selected.id, ui.destId, ui.pick);
          if (plan && plan.summary) units += '<p class="turn-note">' + esc(plan.summary) + "</p>";
        }
      }
      if (ordering && motion.onlySea) units += '<p class="turn-note">This force is only ships. Ships follow sea lanes. They cannot move inland, and they cannot take a land theatre on their own.</p>';
      if (!options.length && phaseNow === "noncombat") reason = "No friendly destination from this theatre.";
      else if (phaseNow === "noncombat" && !options.some(function (option) { return option.toId === ui.destId; })) reason = "Choose a destination.";
      else if (phaseNow === "noncombat") reason = motion.moveLegal.ok ? "" : motion.moveLegal.reason;
      else if (phaseNow === "combatMove" || phaseNow === "combat") reason = motion.attackLegal.ok ? "" : motion.attackLegal.reason;
      else if (!motion.draft.ok) reason = "Movement waits for Combat movement or Non-combat movement.";
    } else if (own) reason = "Select one of your theatres on the map.";
    const moveOk = !!(motion && motion.moveLegal.ok);
    const attackOk = !!(motion && motion.attackLegal.ok);
    const engagement = state.engagement;
    const waitingRoll = engagement && (engagement.status === "awaitRoll" || engagement.status === "decision");
    const picking = engagement && engagement.status === "casualties" && engagement.pending;
    let actions = '<div class="turn-actions" role="toolbar" aria-label="Turn actions">';
    actions += '<button type="button" class="btn" data-act="order-stage" data-kind="move"' + (moveOk ? "" : " disabled") + ' title="' + esc(motion ? motion.moveLegal.reason : "Select a theatre.") + '">Move</button>';
    actions += '<button type="button" class="btn" data-act="order-stage" data-kind="attack"' + (attackOk ? "" : " disabled") + ' title="' + esc(motion ? motion.attackLegal.reason : "Select a theatre.") + '">Attack</button>';
    if (state.mode === "turn" && own && !engagement) {
      actions += '<button type="button" class="btn primary" data-act="advance-phase">' + stepLabel(state) + "</button>";
    }
    if (waitingRoll && own) actions += '<button type="button" class="btn primary roll-wait" data-act="roll-battle" aria-label="Roll dice">Roll dice</button>';
    if (picking && own) {
      const bag = engagement.pending.side === "defender" ? engagement.defenders : engagement.attackers;
      const ownerId = engagement.pending.side === "defender" ? engagement.defenderId : engagement.countryId;
      const pick = ui.casualtyPick || {};
      let picked = 0;
      Object.keys(pick).forEach(function (id) { picked += pick[id] | 0; });
      Object.keys(bag || {}).forEach(function (id) {
        const spec = specById(id);
        actions += '<button type="button" class="btn" data-act="casualty-add" data-unit="' + id + '">Mark ' + esc(spec ? spec.name : id) + "</button>";
      });
      actions += '<button type="button" class="btn primary" data-act="casualties" data-country="' + ownerId + '"' + (picked === engagement.pending.must ? "" : " disabled") + ">Confirm casualties</button>";
    }
    const queued = state.orderQueue || [];
    if (queued.length && !engagement && own) actions += '<button type="button" class="btn" data-act="commit">Resolve staged orders</button>';
    actions += "</div>";
    let strategy = "";
    if (own && actor) {
      const intent = turnIntent(state, ui, actor);
      const stored = rules.doctrineName(actor.doctrine || "defensive");
      strategy = '<div class="turn-strategy" role="group" aria-label="Turn strategy" title="Timeout strategy: ' + esc(stored) + '"><span class="turn-label">Strategy</span>';
      [["defensive", "Defensive"], ["balanced", "Balanced"], ["offensive", "Offensive"]].forEach(function (choice) {
        strategy += '<button type="button" class="btn' + (intent === choice[0] ? " on" : "") + '" data-act="strategy" data-strategy="' + choice[0] + '" aria-pressed="' + (intent === choice[0] ? "true" : "false") + '">' + choice[1] + "</button>";
      });
      strategy += "</div>";
    }
    let queue = "";
    if (queued.length) {
      queue = '<div class="turn-queue">' + queued.map(function (action, index) {
        const tag = action.source === "strategy" ? "Strategy · " : "";
        const meta = orderMeta(state, action);
        return '<div class="queue-row"><span>' + esc(tag + orderLabel(state, action)) + (meta ? " · " + esc(meta) : "") + '</span><button type="button" class="btn" data-act="amend-order" data-index="' + index + '">Amend</button><button type="button" class="btn-quiet" data-act="unstage" data-index="' + index + '">Remove</button></div>';
      }).join("") + "</div>";
    }
    let tools = "";
    if (own && actor && phaseNow === "purchase") tools = purchaseSheet(state, ui, actor, selected) + placeBoard(state, ui, actor, selected) + researchSheet(state, ui, actor) + spendSheet(state, actor, selected);
    else if (own && actor) tools = '<div hidden>' + purchaseSheet(state, ui, actor, selected) + researchSheet(state, ui, actor) + "</div>";
    if (own && actor && phaseNow === "mobilize") tools += placeBoard(state, ui, actor, selected);
    else if (own && actor && phaseNow !== "purchase" && state.purchased && state.purchased[actor.id] && Object.keys(state.purchased[actor.id]).some(function (id) { return state.purchased[actor.id][id] > 0; })) tools += placeBoard(state, ui, actor, selected);
    const dice = own && state.engagement ? '<div class="board-dice">' + battleBody(state, ui) + "</div>" : "";
    const forceOpen = ordering || phaseNow === "mobilize";
    const forceBlock = '<details class="turn-fold"' + (forceOpen ? " open" : "") + '><summary>Deployed forces</summary>' + roster + formations + forces + "</details>";
    return '<section class="turn-bar" aria-label="Player board">' + status + economy + thinking + tools +
      '<div class="turn-main">' + units + actions + strategy + "</div>" +
      dice + decisionCard(state, actor) + queue + forceBlock + "</section>";
  }

  function ordersCard(state, ui, actor) {
    if (state.seats.role === "strategist") {
      const buttons = rules.PROFILES.map(function (profile) {
        const on = state.seats.strategistProfile === profile ? " primary" : "";
        return '<button class="btn' + on + '" data-act="recommend" data-profile="' + profile + '">' + esc(profile) + "</button>";
      }).join("");
      const last = state.consult && state.consult.countryId === state.seats.strategistCountryId
        ? "<p>Last consultation: die " + state.consult.roll + ", " + esc(state.consult.mode) + ", using " + esc(state.consult.used) + ".</p>"
        : "<p class=\"faint\">The AI rolls when that country acts. 1–3 accept, 4 adapt, 5–6 ignore.</p>";
      const advance = state.mode === "turn" ? '<button class="btn" data-act="advance-ai">Advance AI turn</button>' : "";
      return card("Strategist", "<p>You advise " + esc(state.countries[state.seats.strategistCountryId].name) + ". You do not move its forces. The recommendation is optional for the AI, and the die is shown.</p><div class=\"row-actions\">" + buttons + "</div>" + last + advance);
    }
    if (state.seats.role === "spectator") {
      return card("Orders", '<p>You are a spectator. You cannot move forces, attack, or change allegiance. Hidden stacks stay hidden.</p>' + (state.mode === "turn" ? '<button class="btn" data-act="advance-ai">Advance AI turn</button>' : ""));
    }
    if (!actor) {
      const active = state.countries[state.activeCountryId];
      const why = state.mode === "timeline" && state.timeline.playing
        ? "The timeline is running. Pause it before issuing orders."
        : "Waiting for " + (active ? active.name : "the next country") + ".";
      const noHuman = !Object.keys(state.countries).some(function (id) {
        return state.countries[id].control === "human" && !state.countries[id].eliminated;
      });
      return card("Orders", "<p>" + esc(why) + "</p>" + (noHuman && state.mode === "turn" ? '<button class="btn" data-act="advance-ai">Advance AI turn</button>' : ""));
    }
    const selected = ui.selectedId && state.territories[ui.selectedId];
    const ownOrders = rules.viewerFor && rules.viewerFor(state, ui) === actor.id;
    const active = state.countries[state.activeCountryId] || actor;
    let body = '<header class="hud-head"><p>Details for <strong>' + esc(active.name) + "</strong>. Orders, research, and the phase change stay on the turn bar.</p></header>";
    body += commandRoster(state, actor, selected);
    if (state.engagement) {
      const to = state.territories[state.engagement.toId];
      body += '<p class="hud-idle">Battle in ' + esc(to ? to.name : "the theatre") + ". Dice and casualties are on the turn bar and the map.</p>";
    } else body += resolution(state, ui);
    if (state.mode === "timeline") {
      const humans = Object.keys(state.countries).filter(function (id) {
        return state.countries[id].control === "human" && !state.countries[id].eliminated;
      });
      if (humans.length > 1) {
        body += '<label class="field">Hotseat country<select data-field="command">';
        humans.forEach(function (id) {
          body += '<option value="' + id + '"' + (id === actor.id ? " selected" : "") + ">" + esc(state.countries[id].name) + "</option>";
        });
        body += "</select></label>";
      }
    }
    if (!selected) {
      body += "<p>Select a territory on the board.</p>";
    } else {
      const owner = state.countries[selected.ownerId];
      const look = rules.assessVisibility(state, rules.viewerFor(state, ui), owner.id).territories.filter(function (item) { return item.territoryId === selected.id; })[0];
      const strengthLine = !look || look.status === "unknown" ? "Strength unknown" : statusWord(look.status) + " strength " + look.forces;
      const supplied = selected.ownerId === actor.id && rules.inSupply(state, selected.id);
      body += "<p><strong>" + esc(selected.name) + "</strong> · " + esc(owner.name) + "</p>";
      const unitLine = look && look.units ? " · " + Object.keys(look.units).map(function (id) {
        const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === id; })[0];
        return (spec ? spec.name : id) + " " + look.units[id];
      }).join(", ") : "";
      const seatHere = owner && seats ? seats.capital(state.eraId, owner.id) : null;
      const seatNote = seatHere && owner.capital === selected.id ? " · capital " + seatHere.city + (seatHere.limitation ? ". " + seatHere.limitation : "") : "";
      body += '<p class="faint">' + esc(strengthLine + unitLine) + " · production " + selected.production + " · strategic value " + selected.strategic + (selected.ownerId === actor.id ? " · " + (supplied ? "in supply" : "out of supply") : "") + esc(seatNote) + " · defence " + (selected.defence | 0) + ".</p>";
      const movedBag = state.moved && state.moved[selected.id];
      const movedCount = movedBag ? Object.keys(movedBag).reduce(function (sum, id) { return sum + (movedBag[id] | 0); }, 0) : 0;
      if (movedCount && ownOrders && selected.ownerId === actor.id) body += "<p class=\"notice\">" + movedCount + " unit" + (movedCount === 1 ? "" : "s") + " here already moved and cannot move again. The others still can.</p>";
      if (!ownOrders && actor.control === "human") {
        body += "<p>This human's forces and resources stay hidden until they take the keyboard. Inspection does not change whose turn it is.</p>";
      }
    }
    body += fieldFold(state, ui, actor);
    body += battleHistory(state, ui);
    if (ui.notice) body += '<p class="notice">' + esc(ui.notice) + "</p>";
    return card("Details", body);
  }

  function buttonOrWhy(act, label, ok, reason, to, site, extra) {
    const attr = (to ? ' data-to="' + to + '"' : "") + (site ? ' data-site="' + site + '"' : "") + (extra || "");
    if (ok) return '<button class="btn" data-act="' + act + '"' + attr + ">" + esc(label) + "</button>";
    return '<button class="btn" data-act="' + act + '"' + attr + ' disabled>' + esc(label) + '</button><p class="faint">' + esc(reason || "Not available.") + "</p>";
  }

  function stackLabel(selection) {
    if (!selection) return "units";
    return Object.keys(selection).map(function (id) {
      const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === id; })[0];
      return (spec ? spec.name : id) + " " + selection[id];
    }).join(", ");
  }

  function diceFaces(rolls, caption) {
    return (rolls || []).map(function (roll) {
      const mark = roll.hit ? "hit" : "miss";
      return die(roll.roll, caption + " " + roll.name + " " + mark);
    }).join("");
  }

  function nextActionText(state) {
    const engagement = state.engagement;
    if (engagement && engagement.status === "awaitRoll") return "Next: roll the battle dice.";
    if (engagement && engagement.status === "casualties" && engagement.pending) {
      const who = state.countries[engagement.pending.side === "defender" ? engagement.defenderId : engagement.countryId];
      return "Next: " + (who ? who.name : "A player") + " chooses " + engagement.pending.must + (engagement.pending.must === 1 ? " casualty. The turn stays with the attacker." : " casualties. The turn stays with the attacker.");
    }
    if (engagement && engagement.status === "decision") {
      return "Next: roll the next round, retreat to a legal theatre, or auto-resolve the remaining rounds.";
    }
    const queue = state.orderQueue || [];
    if (queue.length) return "Next: resolve " + queue.length + " staged order" + (queue.length === 1 ? "" : "s") + ", or advance the phase.";
    const phase = rules.phaseOf(state);
    if (phase === "purchase") return "Phase: purchase and repair. Buy units, fortify, or open diplomacy, then advance.";
    if (phase === "combatMove") return "Phase: combat movement. Attacks only. Each unit can move once.";
    if (phase === "combat") return "Phase: resolve combat, then advance.";
    if (phase === "noncombat") return "Phase: non-combat movement into friendly theatres.";
    if (phase === "mobilize") return "Phase: place the units bought this turn.";
    if (phase === "collect") return "Phase: collect income and hand off the turn.";
    return "Select a theatre, then a legal order for this phase.";
  }

  function pathNames(state, steps) {
    return (steps || []).map(function (id) {
      return state.territories[id] ? state.territories[id].name : id;
    }).join(" → ");
  }

  function orderLabel(state, action) {
    if (action.type === "reinforce") {
      const spec = (rules.unitCatalogue || []).filter(function (item) { return item.id === (action.unitId || "infantry"); })[0];
      return "Place " + (spec ? spec.name : "infantry") + " in " + state.territories[action.territoryId].name;
    }
    if (action.type === "fortify") return "Fortify " + state.territories[action.territoryId].name;
    if (action.type === "move") return "Move " + stackLabel(action.selection) + " to " + state.territories[action.toId].name;
    if (action.type === "attack") return "Attack " + state.territories[action.toId].name + " with " + stackLabel(action.selection);
    if (action.type === "openHostilities") return "Open hostilities with " + state.countries[action.targetCountryId].name;
    if (action.type === "allegiance") return "Propose " + state.countries[action.targetCountryId].name + " join " + rules.factionName(state, action.proposedFactionId);
    if (action.type === "port") return "Port on " + state.territories[action.territoryId].name;
    if (action.type === "base") return "Base on " + state.territories[action.territoryId].name;
    if (action.type === "research") {
      const track = rules.researchTracks ? rules.researchTracks(state).filter(function (item) { return item.id === action.track; })[0] : null;
      return "Research " + (track ? track.name : action.track);
    }
    if (action.type === "explore") {
      const site = rules.sites && rules.sites.byId[action.siteId];
      return (site ? site.name : "Ground") + " from " + state.territories[action.territoryId].name;
    }
    return action.type;
  }

  function diplomacyCard(state, ui, actor) {
    if (!actor) {
      return card("Diplomacy", "<p class=\"faint\">Allegiance changes and declarations appear here when you can act. " + (state.seats.role === "spectator" ? "Spectators cannot propose them." : "Wait until you can give orders.") + "</p>");
    }
    const targetId = ui.diploTarget && state.countries[ui.diploTarget] ? ui.diploTarget : Object.keys(state.countries).filter(function (id) { return id !== actor.id && !state.countries[id].eliminated; })[0];
    const factionId = ui.diploFaction && rules.factionById(state, ui.diploFaction) ? ui.diploFaction : actor.factionId;
    let options = "";
    Object.keys(state.countries).forEach(function (id) {
      if (id === actor.id || state.countries[id].eliminated) return;
      options += '<option value="' + id + '"' + (id === targetId ? " selected" : "") + ">" + esc(state.countries[id].name) + "</option>";
    });
    let factions = "";
    state.factions.forEach(function (faction) {
      factions += '<option value="' + faction.id + '"' + (faction.id === factionId ? " selected" : "") + ">" + esc(faction.name) + "</option>";
    });
    const preview = targetId ? rules.previewAllegiance(state, actor.id, targetId, factionId) : { ok: false, reason: "Choose a country.", lines: [] };
    const war = targetId ? rules.previewHostilities(state, actor.id, targetId) : { ok: false, reason: "Choose a country.", lines: [] };
    const rel = targetId ? rules.relation(state, actor.id, targetId) : 0;
    const lines = (preview.lines || []).map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("");
    const warLines = (war.lines || []).map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("");
    return card("Diplomacy",
      '<label class="field">Country<select data-field="diplo-target">' + options + "</select></label>" +
      '<label class="field">Proposed allegiance<select data-field="diplo-faction">' + factions + "</select></label>" +
      (targetId ? "<p>Relation now: " + rel + " (" + relationWord(rel) + ").</p>" : "") +
      lines +
      '<button class="btn" data-act="propose"' + (preview.ok ? "" : " disabled") + ">Propose allegiance (2 influence)</button>" +
      (preview.ok ? "" : '<p class="faint">' + esc(preview.reason) + "</p>") +
      warLines +
      '<button class="btn" data-act="open-war"' + (war.ok ? "" : " disabled") + ">Open hostilities (1 influence)</button>" +
      (war.ok ? "" : '<p class="faint">' + esc(war.reason) + "</p>"));
  }

  function modeCard(state) {
    if (state.mode === "timeline") {
      const speeds = [1, 2, 4, 8].map(function (speed) {
        return '<button class="btn' + (state.timeline.speed === speed ? " primary" : "") + '" data-act="speed" data-speed="' + speed + '">' + speed + "×</button>";
      }).join("");
      const toggle = state.timeline.playing
        ? '<button class="btn primary" data-act="pause">Pause</button>'
        : '<button class="btn primary" data-act="play">Play</button>';
      return card("Timeline",
        "<p>Each tick, one AI country takes one legal action. After every AI country has acted, the season changes. After winter, the year advances and spring production is paid.</p>" +
        "<p><strong>" + esc(state.seasons[state.season]) + " " + state.year + "</strong> · " + (state.timeline.playing ? "Running" : "Paused") + "</p>" +
        '<div class="row-actions">' + toggle + speeds + "</div>" +
        '<p class="faint">1× waits 1.6 seconds. 2×, 4×, and 8× divide that wait. Timeline speed is not the turn-mode play clock. Pause stays available at every speed.</p>');
    }
    const rule = expiryName(state.settings.clockRule);
    const clock = state.settings.clockEnabled
      ? "Local-only timer, on this computer, not an online server clock: " + clockLabel(state.settings.clockSeconds) + " on each human turn. One warning fires as the time runs down. If it expires, the rule is: " + rule + ". Two human seats can veto that. The timed-out country then stays in the war, gives no orders, and still rolls a defence die if attacked."
      : "Local-only timer is off. It is not an online server clock. Advance each phase yourself.";
    const vetoes = state.clock && state.clock.vetoes || [];
    let veto = "";
    if (state.settings.clockEnabled) {
      const humans = state.order.filter(function (id) {
        const country = state.countries[id];
        return country && country.control === "human" && !country.eliminated;
      });
      veto = '<p class="faint">Vetoes this turn: ' + vetoes.length + " of 2.</p>";
      if (humans.length < 2) {
        veto += '<p class="faint">A veto needs two human seats. This table has fewer than two.</p>';
      } else {
        veto += humans.map(function (id) {
          const done = vetoes.indexOf(id) !== -1;
          return '<button class="btn" data-act="veto" data-country="' + id + '"' + (done ? " disabled" : "") + ">Veto as " + esc(state.countries[id].name) + "</button>";
        }).join("");
      }
      state.order.forEach(function (id) {
        const country = state.countries[id];
        if (country && country.inactive) veto += '<button class="btn" data-act="restore" data-country="' + id + '">Restore ' + esc(country.name) + "</button>";
      });
    }
    return card("Turn order",
      "<p>Countries act in the scenario order, rotated so your seat goes first. AI countries use the same orders you do.</p>" +
      "<p>" + esc(clock) + "</p>" +
      veto +
      '<p class="faint">This timer is local-only. It runs in this browser, not on an online server. It is a per-turn deadline, from 30 seconds to a week. Closing the table does not reset a week; the deadline is a time of day.</p>');
  }

  function seatCard(state) {
    const role = state.seats.role === "strategist"
      ? "Strategist for " + state.countries[state.seats.strategistCountryId].name
      : state.seats.role === "spectator"
        ? "Spectator"
        : "Player for " + (state.countries[state.seats.playerCountryId] ? state.countries[state.seats.playerCountryId].name : "an open seat");
    let extra = "<p>Local seat: <strong>" + esc(role) + "</strong>. Spectators " + (state.settings.allowSpectators ? "are" : "are not") + " allowed. Strategists " + (state.settings.allowStrategists ? "are" : "are not") + " allowed.</p>";
    if (state.seats.role === "player" && state.settings.allowSpectators) {
      extra += '<button class="btn-quiet" data-act="leave">Leave seat</button><p class="faint">Your country passes to AI if AI is enabled, otherwise it goes dormant. The campaign stays on this machine.</p>';
    }
    if (state.seats.role !== "player" && state.seats.originalPlayerCountryId && state.countries[state.seats.originalPlayerCountryId] && !state.countries[state.seats.originalPlayerCountryId].eliminated) {
      extra += '<button class="btn" data-act="rejoin">Rejoin ' + esc(state.countries[state.seats.originalPlayerCountryId].name) + "</button>";
    }
    extra += '<p class="faint">Online player, strategist, and spectator seats need a server. This build does not open a room.</p>';
    extra += '<button class="btn-quiet" data-act="online">Online rooms — not connected</button>';
    return card("Seat", extra);
  }

  function commandOverview(state, ui) {
    const active = state.countries[state.activeCountryId];
    if (!active) return "";
    const faction = rules.factionById(state, active.factionId);
    const color = faction && faction.color ? faction.color : "#c6ad7a";
    const timeout = state.timeoutCountryId === active.id;
    const kicker = timeout || active.control === "ai" ? "AI turn" : (active.control === "dormant" ? "No orders" : "Your turn");
    const phase = rules.phaseOf(state);
    const phases = (rules.PHASES || []).map(function (id) {
      return '<li class="' + (id === phase ? "on" : "") + '">' + esc(rules.phaseLabel(id)) + "</li>";
    }).join("");
    const report = visibilityReport(state, active.id, ui);
    let resources = "Industry, influence, and strength are hidden.";
    if (report && report.resources !== "unknown") {
      let strength = 0;
      holdingsOf(state, active.id).forEach(function (territory) { strength += territory.forces | 0; });
      resources = "Industry " + active.industry + " · Influence " + active.influence + " · Strength " + strength;
    }
    const queue = state.orderQueue || [];
    const pending = queue.length
      ? queue.length + " staged: " + orderLabel(state, queue[0]) + (queue.length > 1 ? "…" : "")
      : "No staged orders";
    const doctrine = rules.doctrineName(active.doctrine || "defensive");
    let clock = "";
    if (timeout) {
      clock = '<p class="command-clock">Timeout takeover. ' + esc(doctrine) + " is finishing this turn.</p>";
    } else if (state.settings.clockEnabled && state.clock && active.control === "human") {
      clock = '<p class="command-clock" data-clock>Local timer <strong data-clock-time>' + clockLabel(state.clock.remaining) + "</strong>. If it expires, " + esc(doctrine) + " finishes the turn.</p>";
    } else if (active.control === "ai") {
      clock = '<p class="command-clock">No local timer. Fallback doctrine: ' + esc(doctrine) + ".</p>";
    }
    let inspect = "";
    if (ui.inspectId && ui.inspectId !== active.id && state.countries[ui.inspectId]) {
      inspect = '<p class="faint">Inspecting ' + esc(state.countries[ui.inspectId].name) + ". The turn stays with " + esc(active.name) + ".</p>";
    }
    return '<section class="command" style="--faction:' + color + '" aria-label="Active command">' +
      '<div><p class="command-kicker">' + kicker + "</p><h2>" + esc(active.name) + "</h2><p>" + esc(faction ? faction.name : "Independent") + "</p></div>" +
      '<div><p>' + esc(state.eraName) + " · " + esc(state.seasons[state.season] || "Spring") + " " + state.year + " · Round " + state.round + "</p><p><strong>" + esc(rules.phaseLabel(phase)) + '</strong></p><ol class="phases">' + phases + "</ol></div>" +
      "<div><p>" + esc(resources) + "</p><p>" + esc(pending) + "</p></div>" +
      '<div><p class="command-next">' + esc(nextActionText(state)) + "</p>" + clock + inspect + "</div></section>";
  }

  function controlWord(country) {
    if (!country || country.control === "ai") return "AI";
    if (country.control === "human") return "Human";
    return "Dormant";
  }

  function mapChrome(state, ui) {
    const active = state.countries[state.activeCountryId];
    const who = controlWord(active);
    const era = eras.ERAS[state.eraId];
    const rail = era && era.rails ? "Rail" : "No rail";
    return '<div class="map-status"><strong>' + esc((state.seasons[state.season] || "Spring") + " " + state.year) + "</strong><span>" + esc(active ? active.name : "") + "</span><span>" + who + "</span></div>" +
      '<div class="map-legend" aria-label="Map legend"><span><i class="swatch attack"></i>Attack</span><span><i class="swatch move"></i>Move</span><span><i class="swatch sea"></i>Sea</span><span><i class="swatch rail"></i>' + rail + "</span></div>" +
      (ui && ui.mapMenu ? '<div class="map-menu">' + displayBar(ui) + "</div>" : "");
  }

  function tableFeed(state, ui) {
    const last = (state.log || []).slice(-1)[0];
    const note = ((ui && ui.localNotes) || []).slice(-1)[0];
    const move = last && last.text ? last.text : "No orders yet.";
    const line = note ? move + " · " + note : move;
    return '<div class="table-feed move-strip" aria-label="Latest moves"><p class="move-line">' + esc(line) + "</p></div>";
  }

  function clockPanel(state) {
    if (!state.settings || !state.settings.clockEnabled || !state.clock || state.mode !== "turn") return "";
    const active = state.countries[state.activeCountryId];
    const running = active && active.control === "human" && !active.inactive && state.timeoutCountryId !== active.id;
    if (!running) {
      return '<div class="clock-panel idle" aria-label="No play clock"><span class="clock-kicker">Time</span><strong class="clock-digits">—</strong></div>';
    }
    const label = clockLabel(state.clock.remaining);
    const urgent = state.clock.remaining <= (rules.CLOCK_URGENT || 30) ? " urgent" : "";
    return '<div class="clock-panel' + urgent + '" id="clock-panel" aria-label="Time left ' + esc(label) + '">' +
      '<span class="clock-kicker">Time</span><strong class="clock-digits" data-clock-time>' + label + "</strong></div>";
  }

  function game(state, ui) {
    const actorId = actingId(state, ui);
    const actor = actorId ? state.countries[actorId] : null;
    const active = state.countries[state.activeCountryId];
    const anime = state.presentation === "anime";
    const status = [];
    status.push("<span class=\"pill\"><strong>" + esc(state.eraName) + "</strong> " + esc(state.seasons[state.season] || "Spring") + " " + state.year + "</span>");
    if (state.mode === "timeline") {
      status.push("<span class=\"pill\">Timeline · " + esc(state.seasons[state.season]) + " · " + state.timeline.speed + "× · " + (state.timeline.playing ? "running" : "paused") + "</span>");
    } else if (active) {
      const who = active.control === "human" ? "your order" : active.control === "ai" ? "AI · " + active.profile : "dormant";
      const phaseName = state.engagement ? "Resolve combat" : rules.phaseLabel(rules.phaseOf(state));
      status.push("<span class=\"pill\">" + esc(phaseName) + " · <strong>" + esc(active.name) + "</strong> · " + esc(who) + " · round " + state.round + "</span>");
      if (state.timeoutCountryId === active.id) status.push("<span class=\"pill warn\">AI is handling this turn</span>");
      if (state.timeoutReport && state.timeoutReport.countryId !== active.id) {
        status.push("<span class=\"pill warn\">AI handled " + esc(state.timeoutReport.name) + " (" + esc(rules.doctrineName(state.timeoutReport.doctrine)) + "). The seat returns on that country's next turn.</span>");
      }
      if (state.settings.clockEnabled && active.control === "human") {
        const warnAt = state.clock && state.clock.warnAt || 10;
        const warn = state.clock.remaining <= warnAt ? " warn" : "";
        const used = !!(state.clock && state.clock.restarted);
        const clockName = "Play clock " + clockLabel(state.clock.remaining) + (used ? ". Restart used." : ". Restart the clock.");
        status.push('<button type="button" class="pill clock-btn' + warn + '" id="clock-readout" data-act="restart-clock"' + (used ? " disabled" : "") + ' aria-label="' + esc(clockName) + '">Play clock <strong data-clock-time>' + clockLabel(state.clock.remaining) + "</strong></button>");
      }
    }
    status.push("<span class=\"pill\">" + esc(state.seats.role) + "</span>");
    status.push(resourcePills(state, ui));
    const plateCountry = actor || active || state.countries[state.order[0]];
    const faction = rules.factionById(state, plateCountry.factionId);
    const plate = anime ? portrait(plateCountry, faction.color) : sigil(plateCountry, faction.color);
    let winner = "";
    if (state.winner && !state.winner.continued) {
      winner = card("Victory", "<p>" + esc(state.winner.reason) + '</p><div class="row-actions"><button class="btn primary" data-act="continue">Continue this era</button>' + (state.nextEraId ? '<button class="btn" data-act="ask-next">Start next era</button>' : "") + "</div>");
    }
    const hotseat = actor && state.seats.playerCountryId && actor.id !== state.seats.playerCountryId
      ? '<p class="notice">Hotseat. Pass this machine to ' + esc(actor.name) + ".</p>" : "";
    const takeover = "";
    const html = '<div class="shell">' +
      '<header class="topbar"><div class="brand">' + mark() + '<div class="brand-copy"><h1>FAULTLINES</h1><p>' + (anime ? "2D anime board" : "Strategy board") + "</p></div></div>" +
      clockPanel(state) +
      '<div class="top-actions utility" role="group" aria-label="Game controls">' +
      '<button class="btn-quiet" data-act="presentation">' + (anime ? "Strategy board" : "2D anime") + "</button>" +
      '<button class="btn-quiet" data-act="new-game">New</button>' +
      '<button class="btn-quiet" data-act="save">Save</button>' +
      '<button class="btn-quiet" data-act="load-open">Load</button>' +
      '<button class="btn-quiet" data-act="rules">Rules</button>' +
      "</div></header>" +
      takeover +
      turnBar(state, ui, actor) +
      turnDock(state, ui, actor) +
      '<div class="stage"><div class="map-column"><div class="map-frame">' + mapChrome(state, ui) + inspectHud(state, ui) + '<div id="map-slot"></div>' + battleOverlay(state, ui) +
      '<div class="zoom-bar"><button type="button" class="btn" data-act="zoom-in" aria-label="Zoom in">+</button>' +
      '<button type="button" class="btn" data-act="zoom-out" aria-label="Zoom out">−</button>' +
      '<button type="button" class="btn" data-act="zoom-fit" aria-label="Fit the world">Fit</button>' +
      '<button type="button" class="btn" data-act="focus" aria-label="Show this turn">Turn</button>' +
      '<button type="button" class="btn" data-act="map-menu" aria-pressed="' + (ui.mapMenu ? "true" : "false") + '" aria-label="Map display">Map</button>' +
      '<span id="zoom-readout">100%</span></div></div>' +
      "</div><aside class=\"side\" id=\"side\">" +
      winner + hotseat +
      attackPanel(state) +
      fieldChat(state, ui) +
      seatStrip(state) +
      '<section class="side-forces" aria-label="Your forces"><h2>Your forces</h2>' + (formationStrip(state, ui, state.countries[seatCountryId(state)]) || "<p>No forces on the board.</p>") + "</section>" +
      (state.mode === "timeline" ? modeCard(state) : "") +
      ordersCard(state, ui, actor) +
      tradeCard(state, ui) +
      "<details class=\"more-table\"><summary>Position, countries, and diplomacy</summary>" +
      turnOverviews(state, ui) +
      diplomacyCard(state, ui, actor) +
      card("Countries", playerCards(state, ui)) + seatCard(state) +
      card("Era", "<p><strong>" + esc(state.eraName) + "</strong> · horizon " + state.endYear + "</p><p>" + esc(state.techNote) + "</p><p class=\"faint\">" + esc(state.political) + "</p>" +
        (state.year >= state.endYear ? '<p class="notice">The marked horizon is ' + state.endYear + ". The scenario does not change by itself.</p>" : "") +
        (state.legacyNote ? "<p>" + esc(state.legacyNote) + "</p>" : "") +
        (state.chronicle.length ? "<p class=\"faint\">Chronicle entries: " + state.chronicle.length + ".</p>" : "") +
        (state.nextEraId ? '<button class="btn" data-act="ask-next">Start next era</button>' : (state.eraId === "2045" ? '<p class="faint">The Lattice War is the last scenario in this edition.</p>' : '<p class="faint">This start does not chain into a later scenario.</p>')) +
        '<p class="faint">Next era resets forces, ownership, allegiance, industry, and the year. It keeps the chronicle, seat, mode, presentation, and AI settings.</p>') +
      "</details></aside></div>" +
      tableFeed(state, ui) +
      modal(ui) + "</div>";
    return html;
  }

  function mark() {
    return '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="8" fill="#1b140e"/><path d="M8 18h48M10 40l14-16 8 10 10-18 12 24" fill="none" stroke="#c6ad7a" stroke-width="3"/></svg>';
  }

  function setup(ui) {
    const setupState = ui.setup;
    const era = eras.ERAS[setupState.eraId];
    function eraButton(id) {
      const item = eras.ERAS[id];
      const featured = id === "1914" || id === "1939" ? " featured" : "";
      const kind = item.kind === "battle" ? "Battle · " : "Timeline · ";
      return '<button class="era-card' + featured + (id === era.id ? " on" : "") + '" data-act="era" data-era="' + id + '"><h2>' + esc(item.name) + '</h2><p class="faint">' + kind + item.startYear + (item.endYear ? "–" + item.endYear : "") + '</p><p>' + esc(item.political) + "</p></button>";
    }
    const timelineIds = Object.keys(eras.ERAS).filter(function (id) { return eras.ERAS[id].kind !== "battle"; }).sort(function (a, b) {
      if (a === "1914") return -1;
      if (b === "1914") return 1;
      if (a === "1939") return -1;
      if (b === "1939") return 1;
      return eras.ERAS[a].startYear - eras.ERAS[b].startYear;
    });
    const battleIds = Object.keys(eras.ERAS).filter(function (id) { return eras.ERAS[id].kind === "battle"; });
    const eraCards = '<h3>Timeline campaigns</h3><div class="era-grid">' + timelineIds.map(eraButton).join("") + "</div>" +
      '<h3>Standalone battles</h3><div class="era-grid">' + battleIds.map(eraButton).join("") + "</div>" +
      ((eras.LIBRARY || []).length ? '<h3>Scenario library</h3><div class="era-grid">' + eras.LIBRARY.map(function (item) {
        if (!item.playable) return '<p class="library-note"><strong>' + esc(item.name) + ".</strong> " + esc(item.blurb) + "</p>";
        return '<button class="era-card" data-act="library" data-era="' + item.eraId + '" data-year="' + item.startYear + '" data-season="' + item.startSeason + '"><h2>' + esc(item.name) + '</h2><p>' + esc(item.blurb) + "</p></button>";
      }).join("") + "</div>" : "");
    const countries = era.countries.filter(function (country) { return country.seat !== false; }).map(function (country) {
      const faction = era.factions.filter(function (f) { return f.id === country.factionId; })[0];
      const yours = setupState.role === "player" && setupState.playerCountryId === country.id;
      const control = setupState.countryControl[country.id] || "ai";
      const doctrine = (setupState.doctrines && setupState.doctrines[country.id]) || "defensive";
      const doctrineSelect = '<select data-field="doctrine" data-country="' + country.id + '" title="Strategy used when the local timer hands this turn to AI">' +
        ["defensive", "balanced", "offensive", "diplomatic", "expansionist"].map(function (value) {
          const label = value.charAt(0).toUpperCase() + value.slice(1);
          return '<option value="' + value + '"' + (doctrine === value ? " selected" : "") + ">" + label + "</option>";
        }).join("") + "</select>";
      const select = yours ? "<span>You</span>" : '<select data-field="control" data-country="' + country.id + '">' +
        ["ai", "human", "dormant"].map(function (value) {
          const label = value === "ai" ? "AI" : value === "human" ? "Human hotseat" : "Dormant";
          return '<option value="' + value + '"' + (control === value ? " selected" : "") + ">" + label + "</option>";
        }).join("") + "</select>";
      return '<label class="country-pick"><input type="radio" name="player" data-field="player" value="' + country.id + '"' + (setupState.playerCountryId === country.id ? " checked" : "") + (setupState.role === "player" ? "" : " disabled") + '><span><strong>' + esc(country.name) + '</strong><br><span class="faint">' + esc(faction.name) + " · " + esc(country.profile) + " · timeout strategy</span></span>" + select + doctrineSelect + "</label>";
    }).join("");
    const strategistOptions = era.countries.filter(function (country) { return country.seat !== false; }).map(function (country) {
      return '<option value="' + country.id + '"' + (setupState.strategistCountryId === country.id ? " selected" : "") + ">" + esc(country.name) + "</option>";
    }).join("");
    const profiles = rules.PROFILES.map(function (profile) {
      return '<option value="' + profile + '"' + (setupState.strategistProfile === profile ? " selected" : "") + ">" + esc(profile) + "</option>";
    }).join("");
    const endYear = era.endYear || era.startYear;
    const years = [];
    for (let year = era.startYear; year <= endYear; year += 1) years.push(year);
    const startYear = years.indexOf(Number(setupState.startYear)) === -1 ? era.startYear : Number(setupState.startYear);
    const seasons = ["Spring", "Summer", "Autumn", "Winter"];
    const startSeason = seasons[setupState.startSeason] ? setupState.startSeason : 0;
    const yearOptions = years.map(function (year) {
      return '<option value="' + year + '"' + (year === startYear ? " selected" : "") + ">" + year + "</option>";
    }).join("");
    const seasonOptions = seasons.map(function (name, index) {
      return '<option value="' + index + '"' + (index === startSeason ? " selected" : "") + ">" + name + "</option>";
    }).join("");
    return '<div class="setup"><header class="setup-bar"><div class="brand">' + mark() + "<div><h1>FAULTLINES</h1><p>A world at war, on the table.</p></div></div>" +
      '<div class="row-actions setup-start"><button class="btn primary" data-act="start">Begin campaign</button><button class="btn-quiet" data-act="rules">Rules</button></div></header>' +
      "<p class=\"lede\">Choose an era, a mode, and a seat. The scenarios share the rules. Each has its own countries, forces, and opening politics.</p>" +
      (ui.notice ? '<p class="notice">' + esc(ui.notice) + "</p>" : "") +
      (ui.resumeOk ? '<p><button class="btn primary" data-act="resume">Resume saved campaign</button></p>' : "") +
      (ui.resumeError ? '<p class="notice">' + esc(ui.resumeError) + "</p>" : "") +
      card("Era", eraCards) +
      card("Start date", '<div class="date-row"><label class="field">Season<select data-field="start-season">' + seasonOptions + "</select></label>" +
        '<label class="field">Year<select data-field="start-year">' + yearOptions + "</select></label></div>" +
        '<p class="faint">The campaign opens on ' + seasons[startSeason] + " " + startYear + ", before the first order. The countries and politics stay those of " + esc(era.name) + ". The horizon is still " + endYear + ".</p>") +
      card("Mode", '<div class="choice-grid two">' +
        choice("mode", "turn", "Turn-based", "Countries act in order through six phases. A local-only timer can pass, execute staged orders, or hand the rest to AI.", setupState.mode === "turn") +
        choice("mode", "timeline", "Timeline", "AI acts on ticks while you watch. Pause to give orders. Speed is 1×, 2×, 4×, or 8×, separate from the play clock.", setupState.mode === "timeline") +
        "</div>") +
      card("Seat", '<div class="choice-grid">' +
        choice("role", "player", "Player", "Command a country. Other countries can be AI, a hotseat human, or dormant.", setupState.role === "player") +
        choice("role", "strategist", "Strategist", "Recommend a profile. The AI rolls a die and may accept, adapt, or ignore it.", setupState.role === "strategist", !setupState.allowStrategists) +
        choice("role", "spectator", "Spectator", "Watch the open board. You cannot change the campaign.", setupState.role === "spectator", !setupState.allowSpectators) +
        "</div>" +
        '<div class="checks"><label><input type="checkbox" data-field="allow-spectators"' + (setupState.allowSpectators ? " checked" : "") + "> Allow spectators</label>" +
        '<label><input type="checkbox" data-field="allow-strategists"' + (setupState.allowStrategists ? " checked" : "") + "> Allow strategists</label></div>" +
        (setupState.role === "strategist" ? '<label class="field">Advise<select data-field="strategist">' + strategistOptions + "</select></label><label class=\"field\">Recommendation<select data-field=\"strategist-profile\">" + profiles + "</select></label>" : "") +
        '<div class="country-picks">' + countries + "</div>") +
      card("AI and clock",
        '<label class="checks"><input type="checkbox" data-field="ai"' + (setupState.aiEnabled ? " checked" : "") + "> AI countries act</label>" +
        '<label class="field">AI risk ' + setupState.risk + '<input type="range" min="0" max="100" data-field="risk" value="' + setupState.risk + '"></label>' +
        '<p class="faint">Risk changes how thin a chance the AI will accept. Dice stay the only hidden numbers, and they are shown.</p>' +
        (setupState.mode === "turn"
          ? '<label class="checks"><input type="checkbox" data-field="clock"' + (setupState.clockEnabled ? " checked" : "") + "> Local-only timer</label>" +
            '<label class="field">Time for a human turn<select data-field="clock-seconds">' + (rules.CLOCK_CHOICES || rules.CLOCK_SECONDS.map(function (n) { return { seconds: n, label: String(n) }; })).map(function (choice) {
              return '<option value="' + choice.seconds + '"' + (Number(setupState.clockSeconds) === choice.seconds ? " selected" : "") + ">" + esc(choice.label) + "</option>";
            }).join("") + "</select></label>" +
            '<label class="field">If time expires<select data-field="clock-rule"><option value="ai"' + (setupState.clockRule === "ai" ? " selected" : "") + '>Hand the rest to AI</option><option value="pass"' + (setupState.clockRule === "pass" ? " selected" : "") + '>Auto-pass</option><option value="queue"' + (setupState.clockRule === "queue" ? " selected" : "") + ">Execute staged orders</option></select></label>" +
            '<p class="faint">The default is Hand the rest to AI. If the local clock expires, that country\'s fallback doctrine finishes the remaining phases and orders. Defensive is the fallback unless you change it. The takeover and each order are logged under that country, and you have the seat again on its next turn. Auto-pass drops the turn with no further orders. Execute staged orders plays the queue, then passes. From 30 seconds to a week. Two human seats can veto an expiry. This timer runs in this browser only.</p>'
          : '<p class="faint">Timeline speed is chosen on the board after the campaign starts. It is not this clock.</p>') +
        '<div class="choice-grid two">' +
        choice("presentation", "board", "Strategy board", "Felt, brass, and counters. The default table.", setupState.presentation !== "anime") +
        choice("presentation", "anime", "2D anime", "Same rules and state. Original portrait plates and diamond tokens.", setupState.presentation === "anime") +
        "</div>") +
      '<div class="row-actions"><button class="btn primary" data-act="start">Begin campaign</button><button class="btn-quiet" data-act="rules">Rules</button><button class="btn-quiet" data-act="online">Online rooms — not connected</button></div>' +
      modal(ui) + "</div>";
  }

  function choice(field, value, title, text, on, disabled) {
    return '<button class="choice' + (on ? " on" : "") + '" data-act="' + field + '" data-value="' + value + '"' + (disabled ? " disabled" : "") + "><strong>" + esc(title) + "</strong><p class=\"faint\">" + esc(text) + (disabled ? " The host turned this seat off." : "") + "</p></button>";
  }

  function rulesHtml() {
    return '<div class="modal" role="dialog" aria-labelledby="rules-title"><h2 id="rules-title">Rules</h2>' +
      "<p>FAULTLINES keeps treaty visibility. You see your own stacks exactly. An ally shares them. A cordial neighbour shares strength and withholds types. A neighbour you do not share with is an estimate. Anything farther is unknown, until a battle puts the units that actually rolled on the table.</p>" +
      "<h3>Map</h3><p>The drawing is Natural Earth 1:10m coastlines and modern country borders, which are in the public domain. Sixteen theatre colours sit on that map. They are the spaces the rules use. Zoom and pan do not change adjacency, supply, or combat.</p>" +
      "<h3>Display</h3><p>The bar under the map stays off the board. One draws one model of each unit type present. Many draws up to three of that type. Names switch from a short label to the theatre name as you zoom in, then give way to city labels. Sea lanes, the grid, and the exploration sites can be hidden. Model view switches between Side and Top. Display does not change the stacks.</p>" +
      "<h3>Position</h3><p>The top of the table shows industry, influence, and strength for the country on the clock. Click a theatre to inspect it without taking its turn. The side lists Move, Attack, and Stage order for the selected theatre, and the notes from this turn. Position, the other countries, and diplomacy stay one step further down. Industry pays for new units and fortify. A quantity change does not spend it; Buy and Stage purchase do. Influence pays for allegiance and opening hostilities. A theatre out of supply is listed and adds nothing to income.</p>" +
      "<h3>Turn</h3><p>A turn has six phases: purchase and repair, combat movement, resolve combat, non-combat movement, place units, then collect income and hand off. Only the orders for the current phase are legal. You advance with Next phase. The queued list names the country that issued each order.</p>" +
      "<h3>Resources</h3><ul><li>Each country opens with one income. Later income is collected in the collect phase, or each spring in timeline mode. The stockpile caps at 12.</li><li>Buying a unit spends industry in the purchase phase. It arrives in the place phase, on a supplied theatre you own. Ships need a coast.</li><li>Research is bought once per track in the same phase. One track adds 1 to attack, one adds 1 to defence, and one adds 1 industry when income is collected. A staged research order reserves its cost.</li><li>Fortify costs 3 industry and adds 1 defence, to a maximum of 3.</li><li>Influence rises by 1 when income is collected, to a maximum of 6. Allegiance costs 2. Opening hostilities costs 1.</li></ul>" +
      "<h3>Supply</h3><p>A territory is in supply when you can trace a path of your own territories, including sea lanes, back to your capital. Out of supply, it produces nothing, cannot be reinforced, and cannot attack. Its defence rolls take −1. If the capital falls, the country is conquered and its other territories transfer.</p>" +
      "<h3>Movement and war</h3><p>Each unit can move once. Moving one unit does not lock the others in that theatre. Land units use land borders. Ships use sea lanes and cannot attack or occupy a land theatre alone. A transport can carry two land units onto a coastal theatre. Aircraft can use land or sea and can fight over land, but they cannot take a land theatre alone. The order list shows each legal destination, the path, and the movement cost. Attacks require open hostilities. Same-faction countries are allies and cannot attack one another.</p>" +
      "<h3>Combat</h3><p>A battle continues in rounds until one side is eliminated or the attacker retreats. Each round shows the rolls, hits, casualties, and the units still fighting. Each unit rolls one D6 and hits on that roll or less, using its own attack or defence. The owner of the damaged units chooses which units are lost. An AI country, an inactive seat, and auto-resolve remove the weakest unit first: lowest strength, then lowest cost. If both sides remain, the attacker may continue, auto-resolve, or retreat to a legal destination. Occupation happens only when the defenders are gone, and only surviving land units take the theatre. Ships and aircraft do not take it alone.</p>" +
      "<h3>Diplomacy</h3><p>Persuasion = 2 + relation + one D6 + 1 if your profile is diplomatic. Resistance = loyalty + one D6 + a strength advantage up to 3. Leaving a war alliance adds 2 resistance. Higher persuasion changes allegiance and rebuilds that country's relations. A tie refuses. The influence is spent either way.</p>" +
      "<h3>Modes</h3><p>Turn mode walks the country order. Timeline mode lets each AI country take one action per tick, then advances the season. Four seasons make a year. The speeds 1×, 2×, 4×, and 8× change only the wait between ticks. The play clock is a separate countdown. You can always pause a timeline.</p>" +
      "<p>Before the campaign starts, choose the season and year. The choice has to sit inside the era. A summer opening in timeline mode does not pay that year's spring income again. The play clock, from 30 seconds to a week, is separate. Two human seats can veto an expiry: that country then gives no orders, and a defence die is still rolled if it is attacked.</p>" +
      "<h3>Eras</h3><p>1914, 1939, the Cold War from 1947, the Open Decade from 2000, the fictional 2020 Long Shutdown, and 2045 are separate scenarios. The year 2000 uses real countries where the seat is a real state, and labels the other seats as map groupings. The 2020 shutdown, its closed lanes, and its alignments are alternate history, not a record of a real 2020 war or shutdown. It is not the 2045 war. Starting the next era does not pretend the armies carried over. It keeps the chronicle, seat, mode, presentation, and AI settings.</p>" +
      "<h3>Victory</h3><p>Taking a capital conquers that country. Its other theatres transfer. Two checks then run. If more than one faction is marked at war and only one of them still has a country in the field, that alliance wins. A faction that controls 12 of the 16 theatres also wins, whether the theatres were captured or changed allegiance.</p><p>1914: Entente and the Central Powers start at war. 1939: Europe, the United States, the Axis, and the Comintern start at war. 2020, a fictional alternate history: the Northern Compact and the Meridian Compact start at war. 2045: the Atlantic Accord and the Meridian Pact start at war. 1947: nobody starts at war, so the alliance-elimination check does not apply. A Cold War campaign is decided by holding 12 theatres, usually through allegiance. Opening hostilities is a choice in that era, not the opening state.</p>" +
      "<h3>AI</h3><p>Each country has a profile: defensive, expansionist, industrial, diplomatic, or opportunistic. A human seat also has a fallback doctrine: Defensive, Balanced, Diplomatic, or Expansionist. Defensive is the default. It protects the capital and supplied territory, avoids new wars, and spends unspent industry on defence. If the local timer hands the turn to AI, that doctrine plays the rest of the turn and each order is logged as timeout takeover. The turn log names the country and the doctrine. You have the seat again on the next turn. In a war era, an owned transport sails to a friendly coast that already has land, and that land can embark on the next combat move.</p>" +
      '<button class="btn" data-act="close-modal">Close</button></div>';
  }

  function onlineHtml() {
    return '<div class="modal" role="dialog" aria-labelledby="online-title"><h2 id="online-title">Online rooms are not connected</h2>' +
      "<p>This edition has no authoritative server, so it does not invent a room code or a shared match. Local seats are real: player, strategist, and spectator behave on this machine, and the host chooses whether spectators and strategists are allowed.</p>" +
      "<p>The campaign state is a plain object. Orders go through applyAction, battles through resolveCombat, and the clock rule is stored with the campaign. A server can own that object later. See docs/ONLINE.md for the room, timer, reconnect, and dice work that is still required.</p>" +
      '<button class="btn" data-act="close-modal">Close</button></div>';
  }

  function modal(ui) {
    if (!ui.modal) return "";
    let inner = "";
    if (ui.modal === "rules") inner = rulesHtml();
    else if (ui.modal === "online") inner = onlineHtml();
    else if (ui.modal === "load") {
      inner = '<div class="modal" role="dialog"><h2>Load</h2><p>Resume the campaign in this browser, or open a JSON file from a previous save.</p>' +
        (ui.resumeOk ? '<button class="btn primary" data-act="resume">Resume browser save</button>' : '<p class="faint">No valid browser save is waiting.</p>') +
        '<p><input id="file-load" type="file" accept="application/json,.json"></p>' +
        (ui.notice ? '<p class="notice">' + esc(ui.notice) + "</p>" : "") +
        '<button class="btn-quiet" data-act="close-modal">Close</button></div>';
    } else if (ui.modal === "next") {
      inner = '<div class="modal" role="dialog"><h2>Start the next era</h2><p>Forces, ownership, allegiance, relations, industry, and the year reset to the next scenario. The chronicle, seat, presentation, mode, and AI settings stay. A winning faction on territory leaves 1 influence to its heir.</p><div class="row-actions"><button class="btn primary" data-act="confirm-next">Start next era</button><button class="btn-quiet" data-act="close-modal">Stay</button></div></div>';
    } else if (ui.modal === "abandon") {
      inner = '<div class="modal" role="dialog"><h2>New campaign</h2><p>Leave the table and return to setup. The browser save remains until a new campaign starts and writes over it.</p><div class="row-actions"><button class="btn primary" data-act="confirm-new">Return to setup</button><button class="btn-quiet" data-act="close-modal">Keep playing</button></div></div>';
    }
    return '<div class="modal-back">' + inner + "</div>";
  }

  function placeBattle(svg, state) {
    const overlay = document.getElementById("battle-overlay");
    const frame = overlay && overlay.parentNode;
    if (!overlay || !frame || !svg || !state || !state.engagement) return;
    const spot = landPoint(state.engagement.toId, state);
    if (!spot) return;
    const point = svg.createSVGPoint();
    point.x = spot.x;
    point.y = spot.y;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const mapped = point.matrixTransform(matrix);
    const frameBox = frame.getBoundingClientRect();
    const width = overlay.offsetWidth || 280;
    const height = overlay.offsetHeight || 180;
    let left = mapped.x - frameBox.left + 16;
    let top = mapped.y - frameBox.top + 16;
    const limitX = Math.max(8, frame.clientWidth - width - 8);
    const limitY = Math.max(8, frame.clientHeight - height - 8);
    if (top < 46 && left > frame.clientWidth * 0.45) left = 8;
    left = Math.max(8, Math.min(limitX, left));
    top = Math.max(8, Math.min(limitY, top));
    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
  }

  const api = { setup: setup, game: game, actingId: actingId, mapSvg: mapSvg, paintMap: paintMap, syncMapZoom: syncMapZoom, orderDraft: orderDraft, orderLabel: orderLabel, advise: advise, placeBattle: placeBattle, routeMarkup: routeMarkup };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLRender = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
