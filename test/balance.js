"use strict";

const scenarios = require("../js/scenarios");
const rules = require("../js/rules");
const ai = require("../js/ai");

function owners(state) {
  const out = {};
  Object.keys(state.territories).forEach(function (id) {
    out[id] = state.territories[id].ownerId;
  });
  return out;
}

function factions(state) {
  const out = {};
  Object.keys(state.countries).forEach(function (id) {
    out[id] = state.countries[id].factionId;
  });
  return out;
}

function flips(before, after) {
  const ids = [];
  Object.keys(before).forEach(function (id) {
    if (before[id] !== after[id]) ids.push(id);
  });
  return ids;
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort(function (a, b) { return a - b; });
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function landCount(selection) {
  const bag = selection || {};
  return (bag.infantry | 0) + (bag.artillery | 0) + (bag.armour | 0);
}

function isAmphibious(selection) {
  return landCount(selection) > 0 && ((selection && selection.transport) | 0) > 0;
}

function factionLead(state) {
  const counts = {};
  Object.keys(state.territories).forEach(function (id) {
    const owner = state.countries[state.territories[id].ownerId];
    if (!owner) return;
    counts[owner.factionId] = (counts[owner.factionId] || 0) + 1;
  });
  const ranked = Object.keys(counts).map(function (id) {
    return { id: id, n: counts[id] };
  }).sort(function (a, b) { return b.n - a.n; });
  return ranked;
}

function blankTally() {
  return {
    attacks: 0,
    captures: 0,
    amphibiousAttacks: 0,
    amphibiousLandings: 0,
    conquests: 0,
    allegiances: 0,
    otherOwnerChanges: 0
  };
}

function play(eraId, seed, capRounds, humanId) {
  const state = rules.startCampaign({
    eraId: eraId,
    mode: "turn",
    role: humanId ? "player" : "spectator",
    playerCountryId: humanId || scenarios.ERAS[eraId].countries[0].id,
    aiEnabled: true,
    risk: 40,
    clockEnabled: false
  });
  const rng = rules.makeSeededRng(seed);
  const tally = blankTally();
  const first = { capture: null, allegiance: null };
  const opening = factionLead(state);
  const openingCounts = {};
  opening.forEach(function (row) { openingCounts[row.id] = row.n; });
  let earlySnowball = false;
  let earlySnowballFaction = null;
  let earlySnowballRound = null;
  let quickWin = false;
  let conquestsByRound10 = 0;
  const orig = rules.applyAction;
  rules.applyAction = function (campaign, action, roller, opts) {
    const beforeOwners = owners(campaign);
    const beforeFactions = factions(campaign);
    const result = orig(campaign, action, roller, opts);
    if (action && action.type === "attack") {
      tally.attacks += 1;
      const amphib = isAmphibious(action.selection);
      if (amphib) tally.amphibiousAttacks += 1;
      const changed = flips(beforeOwners, owners(campaign));
      if (changed.length) {
        tally.conquests += changed.length;
        if (changed.indexOf(action.toId) !== -1 && campaign.territories[action.toId].ownerId === action.countryId) {
          tally.captures += 1;
          if (amphib) tally.amphibiousLandings += 1;
        }
        if (first.capture == null) first.capture = campaign.round;
      }
    } else if (action && action.type === "allegiance") {
      const changed = flips(beforeFactions, factions(campaign));
      if (changed.length) {
        tally.allegiances += changed.length;
        if (first.allegiance == null) first.allegiance = campaign.round;
      }
    } else {
      const changed = flips(beforeOwners, owners(campaign));
      if (changed.length) tally.otherOwnerChanges += changed.length;
    }
    return result;
  };
  let countryTurns = 0;
  const guardLimit = capRounds * state.order.length + 4;
  try {
    while (!state.winner && state.round <= capRounds && countryTurns < guardLimit) {
      const stamp = state.round + ":" + state.turnIndex + ":" + state.phase + ":" + state.activeCountryId;
      const active = state.countries[state.activeCountryId];
      if (humanId && active && active.id === humanId && active.control === "human") {
        rules.applyAction(state, { type: "advancePhase", countryId: active.id }, rng, { fromAi: true });
      } else {
        ai.runAiTurn(state, rng);
      }
      if (state.round <= 10) conquestsByRound10 = tally.conquests;
      if (!earlySnowball && state.round <= 6) {
        const ranked = factionLead(state);
        for (let i = 0; i < ranked.length; i += 1) {
          const gained = ranked[i].n - (openingCounts[ranked[i].id] || 0);
          if (gained >= 4) {
            earlySnowball = true;
            earlySnowballFaction = ranked[i].id;
            earlySnowballRound = state.round;
            break;
          }
        }
      }
      if (state.winner && state.round <= 3) quickWin = true;
      countryTurns += 1;
      if (state.log && state.log.length > 4000) state.log.splice(0, state.log.length - 400);
      void stamp;
    }
  } finally {
    rules.applyAction = orig;
  }
  const human = humanId ? state.countries[humanId] : null;
  return {
    seed: seed,
    winner: state.winner ? state.winner.factionId : "stalemate",
    reason: state.winner ? state.winner.reason : "cap",
    rounds: state.round,
    attacks: tally.attacks,
    captures: tally.captures,
    amphibiousAttacks: tally.amphibiousAttacks,
    amphibiousLandings: tally.amphibiousLandings,
    conquests: tally.conquests,
    allegiances: tally.allegiances,
    otherOwnerChanges: tally.otherOwnerChanges,
    firstCapture: first.capture,
    firstAllegiance: first.allegiance,
    opening: openingCounts,
    conquestsByRound10: conquestsByRound10,
    earlySnowball: earlySnowball,
    earlySnowballFaction: earlySnowballFaction,
    earlySnowballRound: earlySnowballRound,
    quickWin: quickWin,
    human: humanId || null,
    humanEliminated: !!(human && human.eliminated),
    humanFaction: human ? human.factionId : null
  };
}

function mean(runs, key) {
  if (!runs.length) return 0;
  const total = runs.reduce(function (sum, run) { return sum + (run[key] || 0); }, 0);
  return Math.round((total / runs.length) * 100) / 100;
}

function summarize(eraId, runs) {
  const wins = {};
  const reasons = {};
  const victoryRounds = [];
  const stalemateRounds = [];
  const firstCapture = [];
  const firstAllegiance = [];
  runs.forEach(function (run) {
    wins[run.winner] = (wins[run.winner] || 0) + 1;
    reasons[run.reason] = (reasons[run.reason] || 0) + 1;
    if (run.winner === "stalemate") stalemateRounds.push(run.rounds);
    else victoryRounds.push(run.rounds);
    if (run.firstCapture != null) firstCapture.push(run.firstCapture);
    if (run.firstAllegiance != null) firstAllegiance.push(run.firstAllegiance);
  });
  const share = {};
  Object.keys(wins).forEach(function (id) {
    share[id] = Math.round((wins[id] / runs.length) * 1000) / 1000;
  });
  return {
    era: eraId,
    campaigns: runs.length,
    wins: wins,
    winShare: share,
    victoryReasons: reasons,
    medianRoundsToVictory: median(victoryRounds),
    medianRoundsToStalemate: median(stalemateRounds),
    medianRoundsToFirstCapture: median(firstCapture),
    campaignsWithACapture: firstCapture.length,
    medianRoundsToFirstAllegiance: median(firstAllegiance),
    campaignsWithAnAllegiance: firstAllegiance.length,
    openingTerritories: runs[0] ? runs[0].opening : {},
    earlySnowballs: runs.filter(function (run) { return run.earlySnowball; }).length,
    earlySnowballFactions: runs.reduce(function (bag, run) {
      if (run.earlySnowballFaction) bag[run.earlySnowballFaction] = (bag[run.earlySnowballFaction] || 0) + 1;
      return bag;
    }, {}),
    quickWinsByRound3: runs.filter(function (run) { return run.quickWin; }).length,
    meanConquestsByRound10: mean(runs, "conquestsByRound10"),
    meanAttacks: mean(runs, "attacks"),
    meanCaptures: mean(runs, "captures"),
    meanAmphibiousAttacks: mean(runs, "amphibiousAttacks"),
    meanAmphibiousLandings: mean(runs, "amphibiousLandings"),
    meanMilitaryConquests: mean(runs, "conquests"),
    meanAllegianceChanges: mean(runs, "allegiances"),
    meanOtherOwnerChanges: mean(runs, "otherOwnerChanges")
  };
}

function summarizePassive(eraId, runs) {
  const body = summarize(eraId, runs);
  body.passiveSeat = runs[0] ? runs[0].human : null;
  body.eliminated = runs.filter(function (run) { return run.humanEliminated; }).length;
  body.survived = runs.length - body.eliminated;
  return body;
}

function runEra(eraId, count, cap, passiveCount) {
  const era = scenarios.ERAS[eraId];
  const human = era.countries[0].id;
  const runs = [];
  for (let i = 0; i < count; i += 1) runs.push(play(eraId, 1000 + i * 17, cap, null));
  const probes = [];
  for (let i = 0; i < passiveCount; i += 1) probes.push(play(eraId, 2000 + i * 17, cap, human));
  return { campaigns: summarize(eraId, runs), passive: summarizePassive(eraId, probes) };
}

const cap = parseInt(process.argv[2] || "30", 10);
const count = parseInt(process.argv[3] || "100", 10);
const passiveCount = parseInt(process.argv[4] || "20", 10);
const only = process.argv[5] || "";
const eras = only ? [only] : ["1914", "1939", "1947", "2020", "2045"];
const started = Date.now();
const report = { capRounds: cap, seeds: count, passiveSeeds: passiveCount, eras: [] };

eras.forEach(function (eraId) {
  const eraStarted = Date.now();
  const result = runEra(eraId, count, cap, passiveCount);
  result.seconds = Math.round((Date.now() - eraStarted) / 100) / 10;
  report.eras.push(result);
  console.error(eraId + " " + result.seconds + "s");
});

report.seconds = Math.round((Date.now() - started) / 100) / 10;
console.log(JSON.stringify(report, null, 2));
