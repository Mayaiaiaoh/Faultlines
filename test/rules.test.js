"use strict";

const map = require("../js/map");
const scenarios = require("../js/scenarios");
const rules = require("../js/rules");
const ai = require("../js/ai");
const sites = require("../js/sites");
const render = require("../js/render");

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

function playerState(extra) {
  const state = rules.startCampaign(Object.assign({
    eraId: "1914",
    mode: "turn",
    role: "player",
    playerCountryId: "britain",
    aiEnabled: true,
    risk: 40
  }, extra || {}));
  state.phase = "combatMove";
  return state;
}

const geo = require("../js/geography");
assert(map.ids.length === 16, "map should have 16 territories");
assert(geo.places.length > 1500, "the world map should keep country detail");
map.links.forEach(function (link) {
  assert(map.neighbours[link[0]].indexOf(link[1]) !== -1, "link " + link[0] + " to " + link[1]);
  assert(map.neighbours[link[1]].indexOf(link[0]) !== -1, "reverse " + link[1]);
});
map.ids.forEach(function (id) {
  assert(geo.theatres[id] && geo.theatres[id].name, "theatre anchor " + id);
  assert(geo.places.some(function (place) { return place.territory === id && place.d.length > 80; }), "coast " + id);
});
assert(geo.places.every(function (place) { return place.d.indexOf("NaN") === -1; }), "projected coasts are finite");

Object.keys(scenarios.ERAS).forEach(function (eraId) {
  const era = scenarios.ERAS[eraId];
  const owners = {};
  const ids = era.board && era.board.overlay ? Object.keys(era.territories) : (era.board && era.board.ids ? era.board.ids : map.ids);
  ids.forEach(function (id) {
    const territory = era.territories[id];
    assert(territory, eraId + " missing " + id);
    owners[territory.owner] = true;
    assert(territory.forces >= 0 && territory.production >= 0, eraId + " " + id + " numbers");
  });
  assert(era.order.length === era.countries.length, eraId + " order length");
  era.countries.forEach(function (country) {
    assert(era.order.indexOf(country.id) !== -1, eraId + " order missing " + country.id);
    assert(era.territories[country.capital].owner === country.id, eraId + " capital " + country.id);
    assert(owners[country.id], eraId + " " + country.id + " owns nothing");
    assert(era.factions.some(function (f) { return f.id === country.factionId; }), "faction " + country.factionId);
  });
  Object.keys(owners).forEach(function (owner) {
    assert(era.countries.some(function (c) { return c.id === owner; }), eraId + " unknown owner " + owner);
  });
});

const supply = playerState();
assert(rules.inSupply(supply, "india"), "India starts in British supply through Oceania");
assert(rules.inSupply(supply, "british-isles"), "capital is in supply");
supply.territories.oceania.ownerId = "japan";
assert(rules.inSupply(supply, "india"), "an allied Japan in Oceania still connects India");
supply.territories.oceania.ownerId = "germany";
assert(!rules.inSupply(supply, "india"), "a hostile fleet in Oceania cuts India");
assert(rules.inSupply(supply, "british-isles"), "the capital remains supplied");

const ally = playerState();
const illegal = rules.legalAction(ally, {
  type: "attack", countryId: "france", fromId: "france", toId: "british-isles", amount: 1
});
assert(!illegal.ok, "allies cannot attack each other: " + illegal.reason);

const battle = playerState();
battle.territories.france.defence = 0;
const won = rules.applyAction(battle, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1, artillery: 1, armour: 1 },
  useProvidedRolls: true,
  attackRolls: [1, 1, 1],
  defenceRolls: [6, 6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(won.ok, won.reason || "attack should resolve");
assert(battle.combat.outcome === "attacker", "clearing the defenders takes the territory, got " + (battle.combat && battle.combat.outcome));
assert(battle.combat.attackRolls.length === 3 && battle.combat.attackHits === 3, "each attacking unit rolls");
assert(battle.combat.defenceRolls.every(function (roll) { return roll.hit === false; }), "the defence rolls miss");
assert(battle.territories.france.ownerId === "germany", "France falls");
assert(battle.territories.france.units.infantry === 1 && battle.territories.france.units.armour === 1, "the occupying stack is the units that survived");
assert(battle.countries.france.eliminated, "capital capture conquers the country");
assert(battle.territories["north-africa"].ownerId === "germany", "remaining French territory transfers");

const dated = playerState({ startYear: 1916, startSeason: 2 });
assert(dated.year === 1916 && dated.season === 2, "the campaign opens on the chosen date");
assert(dated.log.some(function (entry) { return entry.text.indexOf("Autumn 1916") !== -1; }), "the dispatch names the opening date");
const clamped = playerState({ startYear: 1890, startSeason: 9 });
assert(clamped.year === 1914 && clamped.season === 0, "a date outside the era is brought back to the opening");
const summer = rules.startCampaign({ eraId: "1914", mode: "timeline", role: "spectator", startYear: 1915, startSeason: 1, aiEnabled: true });
assert(summer.year === 1915 && summer.season === 1, "timeline can open in summer");
assert(summer.timeline.incomeYear === 1915, "a summer opening does not pay spring again");
assert(summer.countries.britain.industry === 0, "summer timeline has not collected yet");

const exchange = playerState();
exchange.territories.france.defence = 0;
rules.applyAction(exchange, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { infantry: 1 },
  useProvidedRolls: true, attackRolls: [1], defenceRolls: [6, 6, 6]
}, null, { fromAi: true });
assert(exchange.combat.outcome === "retreat", "the attacker retreats when it is the weaker side, got " + (exchange.combat && exchange.combat.outcome));
assert(exchange.combat.retreatTo === "germany" || exchange.territories.germany.units.infantry === 1, "the retreat uses a legal destination");
assert(exchange.territories.france.ownerId === "france", "defender holds when units remain");
assert(exchange.territories.france.units.fighter === 1 && exchange.territories.france.units.destroyer === 1, "units that were not hit stay");
assert(exchange.territories.france.units.transport == null, "the hit removes the weaker unit");
assert(exchange.territories.germany.units.infantry === 1, "the surviving attacker returns");
assert(exchange.territories.germany.units.armour === 1, "units that did not fight stay at home");

const held = playerState();
rules.applyAction(held, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { infantry: 1 },
  useProvidedRolls: true, attackRolls: [6], defenceRolls: [1, 6, 6]
}, null, { fromAi: true });
assert(held.combat.outcome === "defender", "defender win");
assert(held.territories.france.ownerId === "france", "France holds");
assert(held.territories.germany.units.infantry == null, "the infantry that rolled is lost");
assert(held.territories.germany.units.armour === 1 && held.territories.germany.units.artillery === 1, "units that did not fight stay");
assert(held.territories.france.units.fighter === 1 && held.territories.france.units.transport === 1 && held.territories.france.units.destroyer === 1, "a miss does not remove a defender");

const thrown = rules.resolveCombat({
  attackers: { infantry: 1 }, defenders: { infantry: 1 },
  useProvidedRolls: true, attackRolls: [2], defenceRolls: [2]
}, { d6: function () { throw new Error("rerolled"); } });
assert(thrown.attackRolls[0].roll === 2 && thrown.defenceRolls[0].roll === 2, "resolver keeps the given dice");
assert(thrown.outcome === "defender", "the defender's hit removes the attacker");

const court = playerState();
court.phase = "purchase";
const proposal = rules.applyAction(court, {
  type: "allegiance", countryId: "britain", targetCountryId: "italy", proposedFactionId: "entente",
  useProvidedRolls: true, attackRoll: 6, defenceRoll: 1
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: false });
assert(proposal.ok, proposal.reason || "diplomacy");
assert(court.diplomacy.success, "Italy should accept " + JSON.stringify(court.diplomacy));
assert(court.countries.italy.factionId === "entente", "allegiance changes");
assert(rules.hostile(court, "italy", "germany"), "new allegiance is hostile to the Central Powers");
assert(!rules.hostile(court, "italy", "france"), "new allies are not hostile");
assert(court.countries.britain.influence === 0, "influence was spent, now " + court.countries.britain.influence);

const broke = playerState();
broke.countries.britain.influence = 0;
const refused = rules.applyAction(broke, {
  type: "allegiance", countryId: "britain", targetCountryId: "italy", proposedFactionId: "entente"
}, null, { fromAi: false });
assert(!refused.ok, "diplomacy without influence should fail");

const pact = rules.startCampaign({ eraId: "1939", mode: "turn", role: "player", playerCountryId: "france" });
assert(rules.relation(pact, "germany", "soviet") === 0, "1939 pact");
assert(!rules.hostile(pact, "germany", "soviet"), "a pact is not a legal war");
const blocked = rules.legalAction(pact, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "russia", amount: 1
});
assert(!blocked.ok, "pact blocks the attack");

const clock = playerState({ clockEnabled: true, clockSeconds: 30, clockRule: "pass" });
assert(clock.activeCountryId === "britain", "player acts first");
const beforeYear = clock.year;
rules.applyClockExpiry(clock, rules.makeSeededRng(3), function () { return { type: "endTurn" }; });
assert(clock.activeCountryId !== "britain", "expired clock passes the turn");
assert(clock.year === beforeYear, "one pass does not skip the year");
assert(clock.settings.clockSeconds === 30, "play clock is distinct from timeline speed");

const week = playerState({ clockEnabled: true, clockSeconds: 604800 });
assert(week.settings.clockSeconds === 604800, "a human turn can last a week");
assert(week.clock.deadline > Date.now(), "the week is a deadline, not a reset on each paint");
const odd = playerState({ clockEnabled: true, clockSeconds: 45 });
assert(odd.settings.clockSeconds === 120, "an unlisted duration falls back to two minutes");

const vetoTable = rules.startCampaign({
  eraId: "1914",
  mode: "turn",
  role: "player",
  playerCountryId: "britain",
  aiEnabled: true,
  clockEnabled: true,
  clockSeconds: 30,
  clockRule: "ai",
  countryControl: { france: "human" }
});
assert(vetoTable.countries.france.control === "human", "france is the second human seat");
const one = rules.castVeto(vetoTable, "britain");
assert(one.ok, one.reason || "britain veto");
rules.applyClockExpiry(vetoTable, rules.makeSeededRng(2), function () { return { type: "endTurn" }; });
assert(!vetoTable.countries.britain.inactive, "one veto does not override the clock");

const vetoed = rules.startCampaign({
  eraId: "1914",
  mode: "turn",
  role: "player",
  playerCountryId: "britain",
  aiEnabled: true,
  clockEnabled: true,
  clockSeconds: 30,
  clockRule: "ai",
  countryControl: { france: "human" }
});
rules.castVeto(vetoed, "britain");
rules.castVeto(vetoed, "france");
rules.applyClockExpiry(vetoed, rules.makeSeededRng(2), function () { return { type: "endTurn" }; });
assert(vetoed.countries.britain.inactive, "two vetoes leave the timed-out seat inactive");
assert(vetoed.countries.britain.control === "human", "a veto does not hand the seat to AI");
assert(vetoed.activeCountryId !== "britain", "the game continues past the inactive seat");
vetoed.countries.france.inactive = true;
vetoed.phase = "combatMove";
const forced = rules.applyAction(vetoed, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 },
  useProvidedRolls: true,
  attackRolls: [6],
  defenceRolls: [1, 6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(forced.ok, forced.reason || "inactive defender is still attacked");
assert(forced.state.combat.defenceRolls[0].roll === 1, "the defence die is still rolled");
assert(vetoed.combat.summary.indexOf("Forced defence roll") !== -1, "the forced roll is named");
const back = rules.restoreCountry(vetoed, "britain");
assert(back.ok && !vetoed.countries.britain.inactive, "a restored seat can take a later turn");

const queued = playerState({ clockRule: "queue", clockEnabled: true });
queued.phase = "purchase";
const staged = rules.stageAction(queued, { type: "reinforce", countryId: "britain", territoryId: "british-isles", amount: 1 });
assert(staged.ok, staged.reason || "stage");
rules.applyClockExpiry(queued, rules.makeRandomRng(), function () { return { type: "endTurn" }; });
assert(queued.purchased.britain.infantry === 1, "queued purchase resolves on expiry");
assert(queued.territories["british-isles"].forces === 3, "a purchase stays off the map until placement");
const laying = playerState();
laying.phase = "purchase";
const paid = rules.applyAction(laying, { type: "reinforce", countryId: "britain", territoryId: "british-isles", unitId: "infantry", amount: 1 });
assert(paid.ok && laying.territories["british-isles"].forces === 3, "buying still waits off the map");
const setDown = rules.applyAction(laying, { type: "place", countryId: "britain", territoryId: "british-isles", unitId: "infantry", amount: 1 });
assert(setDown.ok && laying.territories["british-isles"].forces === 4, "a bought unit can be placed from the purchase phase");

const bad = rules.loadFromString("{");
assert(!bad.ok, "broken save");
const wrong = rules.loadFromString(JSON.stringify({ version: 99 }));
assert(!wrong.ok && /edition/.test(wrong.reason), "wrong edition");
const round = rules.loadFromString(rules.serialize(playerState()));
assert(round.ok, round.reason || "round trip");
assert(round.state.territories.france.ownerId === "france", "loaded owner");

const later = playerState();
later.territories.germany.forces = 1;
const shifted = rules.startNextEra(later);
assert(shifted.ok, shifted.reason || "next era");
assert(shifted.state.eraId === "1939", "next era id");
assert(shifted.state.year === 1939, "next era year");
assert(shifted.state.chronicle.length === 1, "chronicle kept");
assert(shifted.state.territories.germany.forces === 7, "forces reset to the 1939 scenario");
assert(shifted.state.seats.playerCountryId === "britain", "player seat maps forward");
assert(shifted.state.mode === "turn", "mode is kept");

const austria = rules.startCampaign({ eraId: "1914", mode: "turn", role: "player", playerCountryId: "austria" });
const passed = rules.startNextEra(austria);
assert(passed.state.seats.playerCountryId === "germany", "Austria-Hungary's seat passes to Germany");

const sim = rules.startCampaign({ eraId: "1914", mode: "timeline", role: "spectator", aiEnabled: true, risk: 50 });
assert(sim.timeline.speed === 1, "timeline speed starts at 1");
assert(sim.settings.clockSeconds === 120, "clock seconds are not the timeline speed");
const incomeYear = sim.timeline.incomeYear;
rules.advanceTimeline(sim, rules.makeSeededRng(9), function (state, id) {
  return ai.chooseAction(state, id, ai.consult(state, id, rules.makeSeededRng(9)));
});
assert(sim.timeline.incomeYear === incomeYear, "spring income is not paid twice");
assert(sim.clock.remaining === 120, "a timeline tick does not spend the play clock");

const advisor = rules.startCampaign({
  eraId: "1914", mode: "turn", role: "strategist", strategistCountryId: "germany", strategistProfile: "diplomatic", aiEnabled: true
});
assert(advisor.activeCountryId === "germany", "scenario order leads when there is no player seat");
ai.runAiTurn(advisor, rules.makeSeededRng(2));
assert(advisor.log.some(function (entry) { return /hears the strategist/.test(entry.text); }), "strategist die is logged");

const marathon = rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: true, risk: 45 });
const rng = rules.makeSeededRng(11);
try {
  for (let turn = 0; turn < 24; turn += 1) ai.runAiTurn(marathon, rng);
} catch (error) {
  failures.push("AI marathon threw: " + error.stack);
}
map.ids.forEach(function (id) {
  const territory = marathon.territories[id];
  assert(territory.forces >= 0 && territory.forces === Math.floor(territory.forces), "forces " + id);
  assert(marathon.countries[territory.ownerId], "owner " + id);
});
assert(marathon.year >= 1915, "the campaign year advanced, got " + marathon.year);
assert(marathon.log.length > 0, "dispatches were written");

const units = require("../js/units");
const models = require("../js/unit-models");
for (let budget = 1; budget <= 12; budget += 1) {
  [false, true].forEach(function (coast) {
    const stack = units.compose(budget, coast);
    assert(units.strengthOf(stack) === budget, "stack " + budget + (coast ? " coastal" : " inland") + " sums to the force total");
  });
}
const stacked = playerState();
map.ids.forEach(function (id) {
  const territory = stacked.territories[id];
  assert(units.strengthOf(territory.units) === territory.forces, "opening units match forces on " + id);
});
const own = rules.assessVisibility(stacked, "britain", "britain");
assert(own.resources === "confirmed" && own.treaty === "own", "own roster is confirmed");
assert(own.territories.every(function (item) { return item.status === "confirmed" && item.units; }), "own stacks list types");
const allyView = rules.assessVisibility(stacked, "britain", "france");
assert(allyView.treaty === "allied" && allyView.resources === "shared", "an ally shares the roster");
assert(allyView.territories.every(function (item) { return item.status === "shared" && item.units; }), "allied types are shared");
const enemyView = rules.assessVisibility(stacked, "britain", "germany");
assert(enemyView.treaty === "enemy" && enemyView.resources === "unknown", "an unseen enemy hides resources");
assert(enemyView.territories.every(function (item) { return item.status === "unknown" && item.forces == null; }), "Germany is not beside a British theatre");
const borderView = rules.assessVisibility(stacked, "britain", "ottoman");
const middle = borderView.territories.filter(function (item) { return item.territoryId === "middle-east"; })[0];
assert(middle && middle.status === "estimated" && middle.units == null && middle.forces != null, "a bordering enemy strength is an estimate");
const cordial = rules.assessVisibility(stacked, "germany", "italy");
assert(cordial.treaty === "cordial" && cordial.resources === "unknown", "a cordial treaty does not share industry");
assert(cordial.territories.every(function (item) { return item.status === "shared" && item.units == null && item.forces != null; }), "a cordial treaty shares strength and withholds types");
const memory = playerState();
memory.territories.india.ownerId = "france";
memory.territories.subsahara.ownerId = "france";
memory.territories.oceania.ownerId = "france";
memory.intel = { britain: { "middle-east": { forces: 3, units: null, round: 1, year: 1914, season: 0, quality: "estimated" } } };
const remembered = rules.assessVisibility(memory, "britain", "ottoman");
const old = remembered.territories.filter(function (item) { return item.territoryId === "middle-east"; })[0];
assert(old && old.status === "last-known" && old.observed.indexOf("1914") !== -1, "a force that left sight stays as last-known intelligence");
const before = stacked.activeCountryId;
rules.assessVisibility(stacked, "britain", "germany");
assert(stacked.activeCountryId === before, "inspection does not change the country on the clock");
assert(rules.viewerOf(playerState({ role: "spectator" })) == null, "a spectator has no private view");
const handed = playerState();
handed.countries.france.control = "human";
handed.activeCountryId = "france";
assert(rules.viewerOf(handed) === "britain", "another human on the clock does not become the seated view");
assert(rules.viewerFor(handed, { privacyAck: "france" }) === "france", "the keyboard handoff reveals only that human");
assert(rules.viewerFor(handed, { privacyAck: "germany" }) === "britain", "acknowledging an AI country does not open its roster");
assert(handed.activeCountryId === "france", "the handoff does not change whose turn it is");
units.CATALOGUE.forEach(function (unit) {
  const mesh = models.constructors[unit.id]();
  assert(mesh.positions.length > 30 && mesh.positions.length % 3 === 0, unit.id + " has a mesh");
  assert(mesh.positions.length === mesh.normals.length, unit.id + " normals match");
  assert(mesh.tints.length === mesh.positions.length / 3, unit.id + " tints match");
});
const block = models.constructors.mass();
assert(block.positions.length > 30, "an unidentified stack has a block, not a letter");

const seaTable = playerState();
seaTable.phase = "noncombat";
const seaMove = rules.legalAction(seaTable, {
  type: "move", countryId: "britain", fromId: "british-isles", toId: "north-america",
  selection: { infantry: 1 }
});
assert(!seaMove.ok, "infantry cannot cross a sea lane: " + seaMove.reason);
const ship = playerState();
ship.phase = "noncombat";
const naval = rules.legalAction(ship, {
  type: "move", countryId: "britain", fromId: "british-isles", toId: "oceania",
  selection: { destroyer: 1 }
});
assert(naval.ok, "a destroyer can use a sea lane: " + naval.reason);
const flyer = playerState();
flyer.phase = "noncombat";
flyer.territories["british-isles"].units.fighter = 1;
const airLane = rules.legalAction(flyer, {
  type: "move", countryId: "britain", fromId: "british-isles", toId: "oceania",
  selection: { fighter: 1 }
});
assert(airLane.ok, "a fighter can cross a sea lane: " + airLane.reason);
const inland = playerState();
inland.territories.germany.units.destroyer = 1;
const landShip = rules.legalAction(inland, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { destroyer: 1 }
});
assert(!landShip.ok && landShip.reason.indexOf("cannot reach") !== -1, "a ship cannot move inland: " + landShip.reason);

const migrated = playerState();
const rawSave = JSON.parse(rules.serialize(migrated));
rawSave.version = 1;
delete rawSave.territories.germany.units;
rawSave.territories.germany.forces = 6;
const restored = rules.loadFromString(JSON.stringify(rawSave));
assert(restored.ok, restored.reason || "version 1 save");
assert(restored.state.version === 2, "the save is brought forward");
assert(restored.state.territories.germany.units.armour === 1, "a missing stack is filled once");
restored.state.territories.germany.forces = 1;
rules.syncUnits(restored.state);
assert(restored.state.territories.germany.units.armour === 1, "sync does not rebuild the stack from the scalar");
assert(restored.state.territories.germany.forces === units.strengthOf(restored.state.territories.germany.units), "forces are derived from the stack");

const hidden = rules.assessVisibility(playerState(), "britain", "germany");
assert(hidden.territories.every(function (item) { return item.units == null && item.status === "unknown"; }), "an inspection does not reveal a hidden stack");

["1914", "1939", "1947", "2000", "2020", "2045"].forEach(function (eraId) {
  const problems = rules.validateEra(scenarios.ERAS[eraId]);
  assert(!problems.length, (problems[0] || eraId));
  const started = rules.startCampaign({ eraId: eraId, mode: "turn", role: "spectator", aiEnabled: false });
  map.ids.forEach(function (id) {
    const territory = started.territories[id];
    assert(territory.units && units.countOf(territory.units) > 0, eraId + " " + id + " starts from an explicit stack");
    assert(territory.forces === units.strengthOf(territory.units), eraId + " " + id + " derives forces");
  });
});

const rounds = playerState();
rounds.territories.france.defence = 0;
rounds.countries.france.control = "ai";
const opened = rules.applyAction(rounds, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { infantry: 1 }, autoResolve: false,
  useProvidedRolls: true, attackRolls: [1], defenceRolls: [6, 6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(opened.ok, opened.reason || "the first round opens");
assert(rounds.engagement && rounds.engagement.status === "decision", "a manual battle waits after the round");
assert(rounds.engagement.round === 1, "the battle records the round");
assert(rounds.territories.france.units.transport == null, "AI casualties remove the weakest unit");
assert(rounds.territories.france.units.fighter === 1, "the heavier defender stays for the next round");
const second = rules.applyAction(rounds, {
  type: "continueBattle", countryId: "germany",
  useProvidedRolls: true, attackRolls: [1], defenceRolls: [6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(second.ok && rounds.engagement && rounds.engagement.round === 2, "continue fights another round");
assert(rounds.territories.france.units.fighter == null && rounds.territories.france.units.destroyer === 1, "the second hit removes the next weakest unit");
const third = rules.applyAction(rounds, {
  type: "continueBattle", countryId: "germany",
  useProvidedRolls: true, attackRolls: [1], defenceRolls: [6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(third.ok && rounds.combat.outcome === "attacker", "the attackers occupy only after the defenders are gone");
assert(rounds.territories.france.ownerId === "germany" && rounds.territories.france.units.infantry === 1, "the occupying stack is the surviving infantry");
assert(!rounds.engagement, "the battle closes when the territory is taken");

const choice = playerState();
choice.territories.france.defence = 0;
choice.countries.france.control = "human";
rules.applyAction(choice, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { infantry: 1 }, autoResolve: false,
  useProvidedRolls: true, attackRolls: [1], defenceRolls: [6, 6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(choice.engagement && choice.engagement.pending && choice.engagement.pending.side === "defender", "the human defender chooses casualties");
assert(choice.territories.france.units.fighter === 1 && choice.territories.france.units.transport === 1, "nothing is removed before the choice");
const picked = rules.applyAction(choice, {
  type: "casualties", countryId: "france", selection: { fighter: 1 }
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(picked.ok, picked.reason || "casualty choice");
assert(choice.territories.france.units.fighter == null && choice.territories.france.units.transport === 1, "the chosen unit is lost, not the weakest");
const pulled = rules.applyAction(choice, { type: "retreat", countryId: "germany", toId: "germany" }, null, { fromAi: true });
assert(pulled.ok && choice.combat.outcome === "retreat", "the attacker can retreat after the choice");
assert(choice.territories.germany.units.infantry === 1 && choice.territories.france.ownerId === "france", "the retreat lands on the chosen theatre");
const illegalRetreat = playerState();
illegalRetreat.territories.france.defence = 0;
rules.applyAction(illegalRetreat, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france",
  selection: { infantry: 1 }, autoResolve: false,
  useProvidedRolls: true, attackRolls: [6], defenceRolls: [6, 6, 6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
const blockedRetreat = rules.legalAction(illegalRetreat, { type: "retreat", countryId: "germany", toId: "north-america" });
assert(!blockedRetreat.ok && /legal retreat/.test(blockedRetreat.reason), "an illegal retreat is explained: " + blockedRetreat.reason);

const hop = playerState();
hop.territories.balkans.ownerId = "germany";
hop.territories.balkans.units = { infantry: 1 };
hop.territories["middle-east"].ownerId = "france";
hop.territories["middle-east"].units = { infantry: 1 };
rules.syncUnits(hop);
const far = rules.destinations(hop, "germany");
const east = far.legal.filter(function (option) { return option.toId === "middle-east" && option.kind === "attack" && option.units.armour; })[0];
assert(east && east.cost === 2 && east.routes.armour.steps.indexOf("balkans") !== -1, "armour lists the two-theatre attack");
const foot = rules.legalAction(hop, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "middle-east", selection: { infantry: 1 }
});
assert(!foot.ok && /farther|cannot reach|cannot enter/.test(foot.reason), "infantry is told why the longer route fails: " + foot.reason);
const britainBoard = rules.destinations(playerState(), "british-isles");
const closedSea = britainBoard.blocked.filter(function (option) { return option.toId === "north-america"; })[0];
assert(closedSea && /closed|sea lane/.test(closedSea.reason), "a tempting sea destination explains itself: " + (closedSea && closedSea.reason));

const aiHop = playerState();
aiHop.countries.germany.control = "ai";
aiHop.activeCountryId = "germany";
aiHop.territories.balkans.ownerId = "germany";
aiHop.territories.balkans.units = { infantry: 1 };
aiHop.territories.france.units = { battleship: 2 };
aiHop.territories.russia.units = { battleship: 2 };
aiHop.territories["middle-east"].ownerId = "france";
aiHop.territories["middle-east"].units = { infantry: 1 };
rules.syncUnits(aiHop);
const planned = ai.chooseAction(aiHop, "germany", "expansionist");
assert(planned.type === "attack" && planned.toId === "middle-east", "the AI uses a legal route beyond the neighbouring theatres, got " + planned.type + " " + planned.toId);
assert(map.neighbours.germany.indexOf("middle-east") === -1, "the Middle East is not a neighbour of Central Europe");

const cold = scenarios.ERAS["1947"];
assert(cold && cold.startYear === 1947 && cold.factions.every(function (faction) { return !faction.war; }), "the Cold War starts in 1947 with no bloc already at war");
assert(scenarios.ERAS["1939"].next === "1947" && cold.next === "2000" && scenarios.ERAS["2000"].next === "2020" && scenarios.ERAS["2020"].next === "2045", "the era chain runs 1939, 1947, 2000, 2020, 2045");
const year2000 = scenarios.ERAS["2000"];
assert(year2000 && year2000.factions.every(function (faction) { return !faction.war; }), "2000 starts with no faction at war");
assert(/fictional alternate history/i.test(year2000.political) && /map grouping/i.test(year2000.political), "2000 labels invented events and composite seats");
const modern = scenarios.ERAS["2020"];
assert(/fictional alternate history/i.test(modern.political) && /not a record of any real war in 2020/i.test(modern.political) && /shutdown/i.test(modern.political), "2020 is a fictional shutdown, not a recorded war");
assert(modern.factions.every(function (faction) { return !faction.war; }), "the 2020 shutdown does not start as a war");
assert(modern.disruptions && modern.disruptions.length >= 4, "2020 names disrupted sea lanes");

const twice = playerState();
twice.phase = "noncombat";
twice.territories["british-isles"].units = { infantry: 1, destroyer: 1, transport: 1 };
rules.syncUnits(twice);
const firstMove = rules.applyAction(twice, {
  type: "move", countryId: "britain", fromId: "british-isles", toId: "oceania", selection: { transport: 1 }
});
assert(firstMove.ok, firstMove.reason || "first unit moves");
const secondMove = rules.applyAction(twice, {
  type: "move", countryId: "britain", fromId: "british-isles", toId: "subsahara", selection: { destroyer: 1 }
});
assert(secondMove.ok, secondMove.reason || "a second unit can leave the same theatre");
const original = rules.applyAction(twice, {
  type: "move", countryId: "britain", fromId: "oceania", toId: "india", selection: { transport: 1 }
});
assert(original.ok, original.reason || "a transport that started in Oceania can still move");
const again = rules.legalAction(twice, {
  type: "move", countryId: "britain", fromId: "oceania", toId: "india", selection: { transport: 1 }
});
assert(!again.ok, "the transport that already arrived cannot move again");

const ships = playerState();
const ashore = rules.legalAction(ships, {
  type: "attack", countryId: "britain", fromId: "british-isles", toId: "france", selection: { destroyer: 1 }
});
assert(!ashore.ok && /cannot attack or occupy|cannot reach|different phase|Not hostile/.test(ashore.reason), "a ship cannot take a land theatre alone: " + ashore.reason);
ships.territories["british-isles"].units.infantry = 1;
ships.relations["america|britain"] = -2;
const navalRaid = rules.legalAction(ships, {
  type: "attack", countryId: "britain", fromId: "british-isles", toId: "north-america", selection: { destroyer: 1 }
});
assert(!navalRaid.ok && /cannot attack or occupy/.test(navalRaid.reason), "a ship with a sea route still cannot take land: " + navalRaid.reason);
const riding = rules.legalAction(ships, {
  type: "attack", countryId: "britain", fromId: "british-isles", toId: "north-america",
  selection: { infantry: 1, transport: 1 }
});
assert(riding.ok, "a transport can carry a land unit onto a hostile coast: " + riding.reason);

const phases = playerState();
phases.phase = "purchase";
const earlyAttack = rules.legalAction(phases, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 }
});
assert(!earlyAttack.ok && /phase/.test(earlyAttack.reason), "combat movement is not legal during purchase");
["combatMove", "combat", "noncombat", "mobilize", "collect", "handoff"].forEach(function () {
  const step = rules.applyAction(phases, { type: "advancePhase", countryId: phases.activeCountryId });
  assert(step.ok, step.reason || "advance");
});
assert(phases.phase === "purchase" && phases.activeCountryId !== "britain", "collect hands the turn to the next country");

const clockAi = playerState({ clockRule: "ai", clockEnabled: true });
clockAi.phase = "purchase";
clockAi.countries.britain.doctrine = "defensive";
clockAi.countries.britain.control = "human";
const taken = [];
rules.applyClockExpiry(clockAi, rules.makeSeededRng(4), function (current, id) {
  const action = ai.chooseAction(current, id, current.countries[id].doctrine || "defensive");
  taken.push(action && action.type);
  return action;
});
assert(clockAi.countries.britain.control === "human", "timeout takeover gives the seat back");
assert(clockAi.activeCountryId !== "britain", "the turn moves on after the local timeout");
assert(clockAi.countries.britain.returning, "the seat is marked to return");
assert(clockAi.log.some(function (entry) { return entry.text.indexOf("Timeout takeover") !== -1; }), "timeout actions are logged");
assert(clockAi.log.some(function (entry) { return entry.text.indexOf("browser only") !== -1; }), "the timer is labelled local-only");
const defensive = ai.chooseAction(playerState(), "germany", "defensive");
assert(!defensive || defensive.type !== "openHostilities", "defensive does not open a new war");
const balanced = ai.chooseAction(playerState(), "germany", "balanced");
assert(!balanced || balanced.type !== "openHostilities", "balanced does not open a new war");

const seat = playerState();
seat.order = ["france", "britain"];
seat.turnIndex = 0;
seat.activeCountryId = "france";
seat.countries.britain.returning = true;
rules.advanceTurn(seat);
assert(seat.activeCountryId === "britain", "the next turn can be the returning seat");
assert(seat.log.some(function (entry) { return entry.text.indexOf("has the seat again") !== -1; }), "control returns with a log line");
assert(!seat.countries.britain.returning, "the return flag clears");
assert(seat.timeoutReport && seat.timeoutReport.returned && seat.timeoutReport.countryId === "britain", "the returned seat keeps a visible takeover report");

const openingFight = playerState();
openingFight.phase = "combatMove";
openingFight.activeCountryId = "germany";
const committed = ai.chooseAction(openingFight, "germany", "expansionist");
assert(committed.type === "attack" && (committed.toId === "france" || committed.toId === "russia"), "an expansionist with a real land advantage attacks, got " + committed.type + " " + committed.toId);

const loaded = playerState();
loaded.phase = "combatMove";
loaded.activeCountryId = "britain";
loaded.countries.britain.control = "ai";
loaded.territories["british-isles"].units = { infantry: 2, transport: 1 };
loaded.territories["north-america"].units = { infantry: 1 };
loaded.relations["america|britain"] = -2;
rules.syncUnits(loaded);
const raid = ai.chooseAction(loaded, "britain", "expansionist");
assert(raid.type === "attack" && raid.toId === "north-america", "an owned transport is used for a coastal attack, got " + raid.type + " " + raid.toId);
assert(raid.selection && raid.selection.transport >= 1 && raid.selection.infantry >= 1, "the landing loads land onto the transport already in that theatre");

const stage = playerState();
stage.phase = "noncombat";
stage.activeCountryId = "britain";
stage.countries.britain.control = "ai";
stage.territories["british-isles"].units = { infantry: 3 };
stage.territories.oceania.units = { transport: 1 };
rules.syncUnits(stage);
const sail = ai.chooseAction(stage, "britain", "industrial");
assert(sail.type === "move" && sail.selection && sail.selection.transport >= 1 && sail.toId === "british-isles", "an empty transport sails to the coast that already has land, got " + sail.type + " " + (sail.toId || ""));

const peace = rules.startCampaign({ eraId: "1947", mode: "turn", role: "spectator", aiEnabled: true, risk: 40, clockEnabled: false });
peace.phase = "combatMove";
peace.activeCountryId = "usa";
const quiet = ai.chooseAction(peace, "usa", "expansionist");
assert(!quiet || quiet.type !== "openHostilities", "Cold War expansionists do not open a war just to use a transport");

const freshClock = rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: true });
assert(freshClock.settings.clockRule === "ai", "a new campaign hands a timeout to AI");
const keptPass = rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: true, clockRule: "pass" });
assert(keptPass.settings.clockRule === "pass", "an explicit auto-pass is kept");
const keptQueue = rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: true, clockRule: "queue" });
assert(keptQueue.settings.clockRule === "queue", "execute staged orders stays available");
const savedPass = rules.loadFromString(rules.serialize(keptPass));
assert(savedPass.ok && savedPass.state.settings.clockRule === "pass", "an older auto-pass save keeps auto-pass");

const crisis = rules.startCampaign({
  eraId: "2020",
  mode: "turn",
  role: "player",
  playerCountryId: "britain",
  aiEnabled: false,
  clockEnabled: false
});
assert(crisis.lanes && crisis.lanes.length === 5, "2020 shuts five shipping lanes");
assert(crisis.log.some(function (line) { return /North Atlantic lane is shut/.test(line.text) && /United Kingdom/.test(line.text); }), "the shutdown log names the lane and who it affects");
assert(rules.productionOf(crisis, "britain") === 2, "a shut lane withholds 1 industry from the British Isles, got " + rules.productionOf(crisis, "britain"));
assert(crisis.log.some(function (line) { return /Shut lanes cut trade/.test(line.text) && /British Isles/.test(line.text); }), "income names the withheld trade");
crisis.territories.oceania.ownerId = "britain";
rules.syncUnits(crisis);
assert(!rules.inSupply(crisis, "oceania"), "the Cape route cuts Oceania off from the British Isles");
const escorted = rules.applyAction(crisis, { type: "escort", countryId: "britain", laneId: "british-isles|oceania" }, null, { fromAi: true });
assert(escorted.ok, escorted.reason || "escort");
assert(rules.inSupply(crisis, "oceania"), "an escort restores supply across the shut lane");
assert(crisis.log.some(function (line) { return /escorts the Cape route/.test(line.text); }), "the escort is logged");
const beforeReopen = rules.productionOf(crisis, "britain");
const reopened = rules.applyAction(crisis, { type: "reopen", countryId: "britain", laneId: "british-isles|north-america" }, null, { fromAi: true });
assert(reopened.ok, reopened.reason || "reopen");
assert(rules.productionOf(crisis, "britain") > beforeReopen, "reopening restores the withheld trade point");
assert(crisis.log.some(function (line) { return /reopens the North Atlantic lane/.test(line.text); }), "the reopening is logged");
const openedYear = rules.startCampaign({ eraId: "2000", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: false });
assert(openedYear.eraId === "2000" && !openedYear.lanes.length, "2000 starts with its own seats and open sea lanes");

const gated = playerState();
gated.countries.germany.control = "human";
gated.activeCountryId = "germany";
gated.territories.france.units = { transport: 1 };
rules.syncUnits(gated);
let rolledEarly = false;
const humanHold = rules.applyAction(gated, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 }
}, { d6: function () { rolledEarly = true; return 1; } });
assert(humanHold.ok, humanHold.reason || "human attack");
assert(!rolledEarly, "a human battle does not generate dice before the roll");
assert(gated.engagement && gated.engagement.status === "awaitRoll", "a human battle waits for Roll battle dice");
assert(!gated.engagement.attackRolls.length, "no attack dice are stored before the click");
assert(gated.combat && gated.combat.awaitingRoll && !gated.combat.attackRolls.length, "the pending battle shows no dice");
assert(gated.log.some(function (line) { return /Dice wait for a human roll/.test(line.text); }), "the log waits for a human roll");
gated.engagement.rolling = true;
assert(!rules.legalAction(gated, { type: "rollBattle", countryId: "germany" }).ok, "a duplicate click cannot roll the same dice");
gated.engagement.rolling = false;
const firstRoll = rules.applyAction(gated, {
  type: "rollBattle",
  countryId: "germany",
  useProvidedRolls: true,
  attackRolls: [6],
  defenceRolls: [6]
}, { d6: function () { throw new Error("rerolled"); } });
assert(firstRoll.ok, firstRoll.reason || "first human roll");
assert(gated.engagement && gated.engagement.round === 1, "one click resolves one round");
assert(gated.engagement.status === "decision", "a miss leaves the next round waiting for another click");
assert(gated.log.some(function (line) { return /Human roll/.test(line.text); }), "a human click is labelled Human roll");
const secondRoll = rules.applyAction(gated, {
  type: "rollBattle",
  countryId: "germany",
  useProvidedRolls: true,
  attackRolls: [6],
  defenceRolls: [6]
}, { d6: function () { throw new Error("rerolled"); } });
assert(secondRoll.ok, secondRoll.reason || "second human roll");
assert(gated.engagement && gated.engagement.round === 2, "each human round waits for its own click");
const aiBattle = playerState();
aiBattle.activeCountryId = "germany";
const aiAttack = rules.applyAction(aiBattle, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 },
  autoResolve: true
}, { d6: function () { return 1; } }, { fromAi: true });
assert(aiAttack.ok, aiAttack.reason || "ai attack");
assert(!aiBattle.engagement || aiBattle.engagement.status !== "awaitRoll", "an AI attack rolls without waiting");
assert(aiBattle.log.some(function (line) { return /AI roll/.test(line.text); }), "an automatic roll is labelled AI roll");
const takeover = playerState();
takeover.countries.germany.control = "human";
takeover.activeCountryId = "germany";
const waitingBattle = rules.applyAction(takeover, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 }
}, { d6: function () { throw new Error("rolled early"); } });
assert(waitingBattle.ok && takeover.engagement.status === "awaitRoll", "timeout starts from a waiting human battle");
takeover.countries.germany.control = "ai";
const finished = rules.applyAction(takeover, { type: "autoResolve", countryId: "germany" }, { d6: function () { return 1; } }, { fromAi: true });
assert(finished.ok, finished.reason || "timeout resolve");
assert(takeover.log.some(function (line) { return /AI roll/.test(line.text); }), "a timeout takeover is labelled AI roll");

assert(sites.list.length === 14, "fourteen strategic sites");
sites.list.forEach(function (site) {
  const at = sites.project(site.lon, site.lat);
  const land = map.point(site.gateway, "land");
  const dist = Math.hypot(site.x - land.x, site.y - land.y);
  assert(site.x === at.x && site.y === at.y, site.id + " keeps its own projected coordinate");
  assert(dist > 40, site.id + " is not placed on the gateway theatre");
});
assert(sites.byId.azores.x < map.point("british-isles", "land").x, "Azores sits west of the British Isles");
assert(sites.byId.falklands.y > map.point("latin-america", "land").y, "Falkland Shelf sits south of Latin America");
assert(sites.byId.chagos.x < map.point("oceania", "land").x, "Chagos sits west of Oceania");

const budget = playerState({ playerCountryId: "germany" });
budget.phase = "purchase";
budget.countries.germany.control = "human";
budget.activeCountryId = "germany";
const purse = budget.countries.germany.industry;
const infantryMax = Math.floor(rules.spendable(budget, budget.countries.germany).industry / 2);
assert(infantryMax === Math.floor(purse / 2) && infantryMax >= 1, "infantry maximum follows remaining industry");
assert(rules.legalAction(budget, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: infantryMax }).ok, "the affordable maximum is legal");
assert(!rules.legalAction(budget, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: infantryMax + 1 }).ok, "one past the maximum is refused");
assert(!rules.legalAction(budget, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 8 }).ok, "a quantity of 8 is refused when industry cannot pay it");
const stagedInfantry = rules.stageAction(budget, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 2 });
assert(stagedInfantry.ok, stagedInfantry.reason || "stage two infantry");
assert(budget.countries.germany.industry === purse, "staging a purchase does not spend industry");
const leftAfterFoot = rules.spendable(budget, budget.countries.germany).industry;
const overBudget = rules.stageAction(budget, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "artillery", amount: Math.floor(leftAfterFoot / 4) + 1 });
assert(!overBudget.ok, "a second staged purchase that exceeds the budget is rejected");
assert(budget.orderQueue.length === 1, "the rejected purchase stays out of the queue");

const heldAttack = playerState();
heldAttack.countries.germany.control = "human";
heldAttack.activeCountryId = "germany";
const stagedHit = rules.stageAction(heldAttack, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 }
});
assert(stagedHit.ok, stagedHit.reason || "stage an attack");
assert(!heldAttack.engagement, "staging an attack does not resolve it");
assert(heldAttack.territories.france.ownerId === "france", "the destination is unchanged");
heldAttack.orderQueue.splice(0, 1);
assert(!heldAttack.engagement && heldAttack.orderQueue.length === 0, "removing the staged attack leaves the battle unopened");

const shipBoard = rules.destinations(playerState(), "british-isles");
assert(shipBoard.legal.every(function (option) { return option.toId !== "germany"; }), "a ship force has no move onto Germany");
const sheetUi = {
  screen: "game",
  selectedId: "british-isles",
  inspectOpen: true,
  inspectTheatreId: "france",
  inspectSiteId: "",
  inspectId: "france",
  destId: "",
  pick: { destroyer: 1 },
  buyQty: { infantry: 0 },
  amount: 1,
  display: { pieces: "many", sites: true, camera: true },
  map: { x: 0, y: 0, k: 1 },
  modal: null
};
const shipState = playerState();
shipState.phase = "noncombat";
shipState.countries.britain.control = "human";
shipState.activeCountryId = "britain";
const shipPage = render.game(shipState, sheetUi);
assert(shipPage.indexOf("This force is only ships") !== -1, "the order sheet explains a ship-only force");
assert(shipPage.indexOf("Close inspection") !== -1, "inspection has a close button");
assert(shipPage.indexOf("does not transfer control") !== -1, "inspection stays off the turn");
assert(shipPage.indexOf(">United Kingdom<") !== -1 || shipPage.indexOf("United Kingdom") !== -1, "the clock stays with the active country");
const buyState = playerState({ playerCountryId: "germany" });
buyState.phase = "purchase";
buyState.countries.germany.control = "human";
buyState.activeCountryId = "germany";
const buyPage = render.game(buyState, Object.assign({}, sheetUi, {
  selectedId: "germany",
  inspectOpen: false,
  inspectTheatreId: "",
  inspectId: "",
  pick: {},
  buyQty: { infantry: 0 }
}));
assert(buyPage.indexOf('class="turn-bar"') !== -1 && buyPage.indexOf('data-act="advance-phase"') !== -1, "next phase stays on the turn bar");
assert(buyPage.indexOf('data-act="buy-qty"') !== -1, "purchases use quantity buttons");
assert(buyPage.indexOf('type="range"') === -1, "the purchase slider is gone");
assert(buyPage.indexOf(">Buy</button>") !== -1, "Buy is an explicit action");
assert(buyPage.indexOf("token-piece") !== -1 && buyPage.indexOf('id="place-sites"') !== -1, "reinforcements are tokens and bases are listed");
const zeroBuy = buyPage.split('data-act="buy"')[1] || "";
assert(zeroBuy.indexOf("disabled") !== -1, "quantity 0 cannot buy");
assert(buyPage.indexOf("Land") !== -1 && buyPage.indexOf("Air") !== -1 && buyPage.indexOf("Naval") !== -1, "the roster groups land, air, and naval units");
assert(buyPage.indexOf("Artillery tables") !== -1, "1914 research is on the command HUD");
assert(buyPage.indexOf('id="other-spend"') !== -1, "fortify, port, and base stay in the command HUD");
assert(buyPage.indexOf("No battle waiting") !== -1, "an idle battle slot replaces the old report");
assert(buyPage.indexOf("Field manual") !== -1 && buyPage.indexOf('class="formation"') !== -1, "the side chat and stationed formations are on the board");
assert(buyPage.indexOf('aria-label="Players"') !== -1, "each country has a player card");
const chosen = render.routeMarkup(buyState, {
  aiPreview: { text: "Germany is choosing an attack.", action: { type: "attack", fromId: "germany", toId: "france", countryId: "germany", selection: { infantry: 1 } } },
  traffic: [{ type: "move", fromId: "british-isles", toId: "france", countryId: "britain", selection: { infantry: 1 } }]
});
assert(chosen.indexOf("intent") !== -1 && chosen.indexOf("recent") !== -1, "a chosen attack and a finished move are drawn on the map");
assert(buyPage.indexOf("Battle history") !== -1 && buyPage.indexOf("Ask the advisor") !== -1, "history and the advisor can be opened");
["purchase", "combatMove", "combat", "noncombat", "mobilize", "collect"].forEach(function (phase) {
  const sample = playerState({ playerCountryId: "germany" });
  sample.phase = phase;
  sample.countries.germany.control = "human";
  sample.activeCountryId = "germany";
  const html = render.game(sample, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false, inspectTheatreId: "", inspectId: "" }));
  assert(html.indexOf(rules.phaseLabel(phase)) !== -1, "phase " + phase + " is on the HUD");
  assert(html.indexOf('id="reinforcements"') !== -1 && html.indexOf('id="research"') !== -1, "phase " + phase + " still shows spending");
});

const lab = playerState({ playerCountryId: "germany" });
lab.phase = "purchase";
lab.countries.germany.control = "human";
lab.activeCountryId = "germany";
lab.countries.germany.industry = 6;
const stagedLab = rules.stageAction(lab, { type: "research", countryId: "germany", track: "strike" });
assert(stagedLab.ok, stagedLab.reason || "stage research");
assert(lab.countries.germany.industry === 6, "staging research does not spend");
assert(rules.spendable(lab, lab.countries.germany).industry === 2, "staged research reserves its cost");
const overLab = rules.stageAction(lab, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 2 });
assert(!overLab.ok && lab.orderQueue.length === 1, "a purchase past the reserved budget is refused");
const againLab = rules.stageAction(lab, { type: "research", countryId: "germany", track: "screen" });
assert(!againLab.ok && lab.orderQueue.length === 1, "a second research past the budget is refused");
rules.commitQueue(lab, rules.makeRandomRng());
assert(lab.research.germany.strike === true && lab.countries.germany.industry === 2, "research spends when the queue resolves");
const ownedLab = rules.applyAction(lab, { type: "research", countryId: "germany", track: "strike" }, rules.makeRandomRng());
assert(!ownedLab.ok, "a track already owned is refused");

const econ = playerState({ playerCountryId: "germany" });
econ.countries.germany.control = "human";
econ.activeCountryId = "germany";
econ.research = { germany: { works: true } };
econ.paid = econ.paid || {};
econ.paid.germany = 2;
econ.countries.germany.industry = 0;
econ.phase = "collect";
rules.applyAction(econ, { type: "advancePhase", countryId: "germany" }, rules.makeRandomRng());
assert(econ.log.some(function (entry) { return /War industry adds 1/.test(entry.text); }), "works adds industry at collection");

const war = playerState({ playerCountryId: "germany" });
war.phase = "combatMove";
war.countries.germany.control = "human";
war.activeCountryId = "germany";
war.research = { germany: { strike: true }, france: { screen: true } };
const armed = rules.applyAction(war, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: "france",
  selection: { infantry: 1 }
}, rules.makeRandomRng());
assert(armed.ok, armed.reason || "human attack waits");
assert(war.engagement && war.engagement.status === "awaitRoll", "the human roll waits for a click");
assert(!(war.combat.attackRolls || []).length, "waiting does not roll dice");
assert(war.combat.modifierNotes.join(" ").indexOf("Artillery tables") !== -1, "strike adds the attack modifier");
assert(war.combat.modifierNotes.join(" ").indexOf("Trenches") !== -1, "screen adds the defence modifier");
const rollPage = render.game(war, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false, inspectTheatreId: "", inspectId: "" }));
assert(rollPage.indexOf(">Roll dice<") !== -1 && rollPage.indexOf("Human roll") !== -1, "the HUD shows the human roll");
assert(rollPage.indexOf('class="dice battle') === -1, "waiting shows no dice faces");
const shownRoll = rules.applyAction(war, { type: "rollBattle", countryId: "germany" }, { d6: function () { return 6; } });
assert(shownRoll.ok && war.engagement && war.engagement.attackRolls[0].roll === 6, "the onscreen roll uses the clicked roll");
const dicePage = render.game(war, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false, inspectTheatreId: "", inspectId: "" }));
assert(dicePage.indexOf('class="dice battle rolling"') !== -1 && dicePage.indexOf('data-face="6"') !== -1, "the battle shows the rolled faces");
assert(dicePage.indexOf("Confirm casualties") !== -1 && dicePage.indexOf(">Roll dice<") === -1, "a hit shows the dice and waits for casualties before another roll");

const archive = playerState({ playerCountryId: "germany" });
archive.phase = "purchase";
archive.countries.germany.control = "human";
archive.activeCountryId = "germany";
archive.engagement = null;
archive.combat = {
  kind: "battle",
  seq: 4,
  summary: "The old fight ended.",
  attackRolls: [{ name: "Infantry", roll: 2, hit: false, need: 1 }],
  defenceRolls: [],
  attackerName: "Germany",
  defenderName: "France",
  toName: "France",
  outcome: "defender",
  round: 1,
  rollSource: "human"
};
const archived = render.game(archive, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false, inspectTheatreId: "", inspectId: "", hideSeq: 0 }));
assert(archived.indexOf("Battle history") !== -1 && archived.indexOf("The old fight ended.") > archived.indexOf("Battle history"), "a resolved battle stays in history");
assert(archived.indexOf("No battle waiting") !== -1 && archived.indexOf(">Roll dice<") === -1, "a resolved battle leaves the dice slot idle");

const saved = JSON.parse(JSON.stringify(playerState()));
delete saved.research;
const loadedSave = rules.loadFromString(JSON.stringify(saved));
assert(loadedSave.ok && loadedSave.state.research && !loadedSave.state.research.germany, "an older save loads without research");
const advice = playerState({ playerCountryId: "germany" });
advice.countries.germany.control = "human";
advice.activeCountryId = "germany";
const cash = advice.countries.germany.industry;
const reply = render.advise(advice, "what is the budget");
assert(reply.indexOf(String(cash)) !== -1, "the advisor answers from the campaign");
assert(advice.countries.germany.industry === cash && !(advice.orderQueue || []).length, "the advisor does not issue an order");

const unitModels = require("../js/unit-models");
const classes = ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"];
const signatures = classes.map(function (id) {
  const packed = unitModels.constructors[id]();
  assert(packed.positions.length > 24, id + " has a model");
  return id + ":" + packed.positions.length + ":" + packed.positions[0] + ":" + packed.positions[4];
});
assert(signatures.filter(function (sig, index) { return signatures.indexOf(sig) === index; }).length === classes.length, "each unit class has a distinct model");

const clockSeat = playerState({ clockEnabled: true, clockSeconds: 60, playerCountryId: "germany" });
clockSeat.countries.germany.control = "human";
clockSeat.activeCountryId = "germany";
clockSeat.clock = { remaining: 12, warned: false, warnAt: 10, deadline: Date.now() + 12000, vetoes: [], restarted: false, allowance: 60 };
const tooLong = rules.restartClock(clockSeat, 90);
assert(!tooLong.ok && clockSeat.clock.remaining === 12 && !clockSeat.clock.restarted, "a restart cannot exceed the allowance");
const shorter = rules.restartClock(clockSeat, 30);
assert(shorter.ok && clockSeat.clock.remaining === 30 && clockSeat.clock.restarted, "a shorter restart is allowed once");
const secondRestart = rules.restartClock(clockSeat, 60);
assert(!secondRestart.ok && clockSeat.clock.remaining === 30, "the clock restarts only once per turn");
const clockPage = render.game(clockSeat, Object.assign({}, sheetUi, { selectedId: "germany" }));
assert(clockPage.indexOf("Restart clock") !== -1 && clockPage.indexOf("Restart used") !== -1, "the clock is a labelled control");
assert(clockPage.indexOf('id="clock-panel"') !== -1 && clockPage.indexOf("clock-panel urgent") !== -1, "the last 30 seconds turn the clock panel red");
clockSeat.clock.remaining = 90;
const calmClock = render.game(clockSeat, Object.assign({}, sheetUi, { selectedId: "germany" }));
assert(calmClock.indexOf('id="clock-panel"') !== -1 && calmClock.indexOf("clock-panel urgent") === -1, "time above 30 seconds stays in the normal panel");
clockSeat.clock.remaining = 30;
assert(clockPage.indexOf("You have the seat again") === -1, "the takeover paragraph is not on the board");
assert(clockPage.indexOf("Coastlines and country borders") === -1, "the map credit is not painted over the board");
clockSeat.clock.remaining = 0;
rules.applyClockExpiry(clockSeat, { d6: function () { return 1; } }, function () { return { type: "advancePhase" }; });
assert(clockSeat.log.some(function (entry) {
  return entry.text.indexOf("Local clock expired") !== -1 || entry.text.indexOf("ran out of time") !== -1 || entry.text.indexOf("Timeout takeover") !== -1;
}), "expiry still hands the turn over after a restart");

const dragSail = playerState({ playerCountryId: "britain" });
dragSail.phase = "noncombat";
dragSail.countries.britain.control = "human";
dragSail.activeCountryId = "britain";
const sailBoard = rules.destinations(dragSail, "british-isles");
const sailOption = (sailBoard.legal || []).filter(function (item) {
  return item.kind !== "attack" && item.routes && item.routes.destroyer;
})[0];
assert(sailOption, "a destroyer has a legal non-combat destination");
const beforeSail = JSON.stringify(dragSail.territories["british-isles"].units);
const stagedSail = sailOption && rules.stageAction(dragSail, {
  type: "move",
  countryId: "britain",
  fromId: "british-isles",
  toId: sailOption.toId,
  selection: { destroyer: 1 }
});
assert(stagedSail && stagedSail.ok, "a drag-shaped move stages");
assert(JSON.stringify(dragSail.territories["british-isles"].units) === beforeSail, "staging leaves the piece in place");
assert(!dragSail.engagement, "staging a move does not open combat");
const badPhase = rules.stageAction(dragSail, {
  type: "attack",
  countryId: "britain",
  fromId: "british-isles",
  toId: "france",
  selection: { destroyer: 1 }
});
assert(!badPhase.ok, "a drag cannot attack during non-combat movement");

const dragAttack = playerState({ playerCountryId: "germany" });
dragAttack.countries.germany.control = "human";
dragAttack.activeCountryId = "germany";
dragAttack.phase = "combatMove";
const strikeBoard = rules.destinations(dragAttack, "germany");
const strike = (strikeBoard.legal || []).filter(function (item) {
  return item.kind === "attack" && item.routes && item.routes.infantry;
})[0];
assert(strike, "infantry has a legal attack");
const stagedStrike = strike && rules.stageAction(dragAttack, {
  type: "attack",
  countryId: "germany",
  fromId: "germany",
  toId: strike.toId,
  selection: { infantry: 1 }
});
assert(stagedStrike && stagedStrike.ok && !dragAttack.engagement, "a drag-shaped attack stages without rolling dice");

const dragPlace = playerState({ playerCountryId: "germany" });
dragPlace.phase = "mobilize";
dragPlace.countries.germany.control = "human";
dragPlace.activeCountryId = "germany";
dragPlace.purchased = { germany: { infantry: 1 } };
const homeCount = dragPlace.territories.germany.units.infantry | 0;
const stagedPlace = rules.stageAction(dragPlace, {
  type: "place",
  countryId: "germany",
  territoryId: "germany",
  unitId: "infantry",
  amount: 1
});
assert(stagedPlace.ok && (dragPlace.territories.germany.units.infantry | 0) === homeCount, "a drag-shaped placement stays staged");
const enemyPlace = rules.stageAction(dragPlace, {
  type: "place",
  countryId: "germany",
  territoryId: "france",
  unitId: "infantry",
  amount: 1
});
assert(!enemyPlace.ok, "a drag cannot place on an enemy theatre");

const seats = require("../js/seats");
function ringsOf(d) {
  return d.split("M").slice(1).map(function (part) {
    const nums = part.match(/-?\d+\.?\d*/g) || [];
    const ring = [];
    for (let i = 0; i + 1 < nums.length; i += 2) ring.push([+nums[i], +nums[i + 1]]);
    return ring;
  }).filter(function (ring) { return ring.length > 2; });
}
function ringHolds(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
  }
  return inside;
}
const preparedPlaces = geo.places.map(function (place) {
  return { territory: place.territory, rings: ringsOf(place.d) };
});
function theatreAt(x, y) {
  let found = "";
  preparedPlaces.some(function (place) {
    if (place.rings.some(function (ring) { return ringHolds(ring, x, y); })) {
      found = place.territory;
      return true;
    }
    return false;
  });
  return found;
}
scenarios.ERAS && Object.keys(seats.CAPITALS).forEach(function (eraId) {
  const era = scenarios.ERAS[eraId];
  assert(era, "seat table has era " + eraId);
  era.countries.forEach(function (country) {
    const monument = seats.capital(eraId, country.id);
    assert(monument, eraId + " " + country.id + " has a capital coordinate");
    if (!monument) return;
    assert(monument.gameTheatre === country.capital, eraId + " " + country.id + " keeps its scenario capital theatre");
    assert(theatreAt(monument.x, monument.y) === monument.mapTheatre, monument.city + " falls in " + monument.mapTheatre);
    if (monument.mapTheatre !== monument.gameTheatre) {
      assert(monument.limitation, monument.city + " records that it sits outside the capital theatre");
    }
  });
});
Object.keys(seats.PORTS).forEach(function (id) {
  const harbour = seats.port(id);
  assert(map.stations[id] && map.stations[id].sea, id + " has a sea anchor for its port");
  assert(theatreAt(harbour.x, harbour.y) === id, harbour.city + " is on the " + id + " coast");
});
Object.keys(seats.NO_SEA).forEach(function (id) {
  assert(!(map.stations[id] && map.stations[id].sea), id + " has no sea anchor");
  assert(!seats.port(id), id + " does not invent a port");
  assert(seats.NO_SEA[id], id + " explains the missing port");
});
Object.keys(seats.AIRFIELDS).forEach(function (id) {
  const field = seats.airfield(id);
  assert(theatreAt(field.x, field.y) === id, field.city + " is inside " + id);
});

const defaultClock = rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: true });
assert(defaultClock.settings.clockSeconds === 120 && defaultClock.clock.remaining === 120, "a new human turn allows 2 minutes");
const keptClock = JSON.parse(JSON.stringify(playerState({ clockEnabled: true, clockSeconds: 300 })));
keptClock.clock = { remaining: 120, warned: false, restarted: true, allowance: 300 };
const loadedClock = rules.loadFromString(JSON.stringify(keptClock));
assert(loadedClock.ok && loadedClock.state.settings.clockSeconds === 300 && loadedClock.state.clock.remaining === 120 && loadedClock.state.clock.restarted === true, "loading a save keeps its running clock");

const seenFrance = rules.assessVisibility(playerState(), "britain", "france");
const frenchStack = seenFrance.territories.filter(function (item) { return item.territoryId === "france"; })[0];
assert(frenchStack && frenchStack.units && frenchStack.units.fighter, "an ally's aircraft stay visible");
const hiddenGermany = rules.assessVisibility(playerState(), "britain", "germany");
const germanStack = hiddenGermany.territories.filter(function (item) { return item.territoryId === "germany"; })[0];
assert(germanStack && germanStack.status === "unknown" && !germanStack.units, "a non-adjacent enemy stack stays hidden");
const borderWatch = rules.assessVisibility(playerState({ playerCountryId: "france" }), "france", "germany");
const borderGermany = borderWatch.territories.filter(function (item) { return item.territoryId === "germany"; })[0];
assert(borderGermany && borderGermany.status === "estimated" && !borderGermany.units, "a bordering enemy shows strength without unit types");

const previewBoard = playerState({ playerCountryId: "germany" });
previewBoard.phase = "purchase";
previewBoard.countries.germany.control = "human";
previewBoard.countries.germany.industry = 8;
previewBoard.activeCountryId = "germany";
const beforePreview = JSON.stringify({
  units: previewBoard.territories.germany.units,
  industry: previewBoard.countries.germany.industry,
  queue: previewBoard.orderQueue,
  engagement: previewBoard.engagement || null
});
const defensivePreview = ai.proposals(previewBoard, "germany", "defensive");
const offensivePreview = ai.proposals(previewBoard, "germany", "offensive");
assert(JSON.stringify({
  units: previewBoard.territories.germany.units,
  industry: previewBoard.countries.germany.industry,
  queue: previewBoard.orderQueue,
  engagement: previewBoard.engagement || null
}) === beforePreview, "a strategy preview does not spend, move, or open a battle");
assert(defensivePreview.every(function (item) { return item.action.source === "strategy" && item.action.autoResolve !== true; }), "defensive proposals stay uncommitted");
assert(offensivePreview.every(function (item) { return item.action.autoResolve !== true; }), "offensive proposals do not auto-resolve");
const defensiveResearch = defensivePreview.filter(function (item) { return item.action.type === "research" && item.action.track === "screen"; })[0];
const offensiveResearch = offensivePreview.filter(function (item) { return item.action.type === "research" && item.action.track === "strike"; })[0];
assert(defensiveResearch && offensiveResearch, "each strategy proposes its matching research track");
const droppedPreview = rules.stageAction(previewBoard, defensiveResearch.action);
assert(droppedPreview.ok && previewBoard.countries.germany.industry === 8 && !previewBoard.engagement, "staging a strategy order reserves nothing and rolls nothing");
previewBoard.orderQueue = [];
previewBoard.countries.germany.industry = 1;
assert(!rules.legalAction(previewBoard, { type: "research", countryId: "germany", track: "screen" }).ok, "research is refused when industry cannot pay");

const battleQueue = playerState({ playerCountryId: "germany" });
battleQueue.phase = "combatMove";
battleQueue.countries.germany.control = "human";
battleQueue.activeCountryId = "germany";
const firstStrike = rules.stageAction(battleQueue, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 }, source: "strategy"
});
const secondOrder = rules.stageAction(battleQueue, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { artillery: 1 }, source: "strategy"
});
assert(firstStrike.ok && secondOrder.ok, "two attacks can be staged");
const openedBattle = rules.commitQueue(battleQueue, { d6: function () { return 6; } });
assert(openedBattle.ok && battleQueue.engagement && battleQueue.engagement.status === "awaitRoll", "the first human attack waits for a roll");
assert(!(battleQueue.engagement.attackRolls || []).length, "no die is rolled before the player asks");
assert(battleQueue.orderQueue.length === 1, "the later staged attack stays queued");
const humanRoll = rules.applyAction(battleQueue, { type: "rollBattle", countryId: "germany" }, { d6: function () { return 6; } });
assert(humanRoll.ok && battleQueue.engagement.rollSource === "human", "the roll happens when the player asks");
const machineBattle = playerState();
machineBattle.phase = "combatMove";
machineBattle.countries.germany.control = "ai";
machineBattle.activeCountryId = "germany";
const machineStrike = rules.applyAction(machineBattle, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 }
}, { d6: function () { return 1; } }, { fromAi: true });
assert(machineStrike.ok && (!machineBattle.engagement || machineBattle.engagement.rollSource === "ai" || machineBattle.combat), "an AI attack still resolves under the AI rules");
assert(!machineBattle.engagement || machineBattle.engagement.status !== "awaitRoll", "an AI attack does not wait for a human roll");

["1588", "1775"].forEach(function (eraId) {
  const problems = rules.validateEra(scenarios.ERAS[eraId]);
  assert(!problems.length, eraId + " validates: " + problems[0]);
  assert(scenarios.ERAS[eraId].sources && scenarios.ERAS[eraId].sources.length, eraId + " records sources");
  assert(scenarios.ERAS[eraId].limits, eraId + " records the board limit");
  assert(scenarios.ERAS[eraId].units.indexOf("fighter") === -1 && scenarios.ERAS[eraId].units.indexOf("carrier") === -1 && scenarios.ERAS[eraId].units.indexOf("submarine") === -1, eraId + " has no aircraft, carriers, or submarines");
  assert(scenarios.ERAS[eraId].rails === false, eraId + " has no railways");
});
assert(scenarios.ERAS["1588"].units.indexOf("galleon") !== -1, "1588 uses galleons");
assert(scenarios.ERAS["1775"].units.indexOf("ship-of-the-line") !== -1 && scenarios.ERAS["1775"].units.indexOf("frigate") !== -1, "1775 uses frigates and ships of the line");
assert(scenarios.ERAS["1914"].units.indexOf("carrier") === -1 && scenarios.ERAS["1939"].units.indexOf("carrier") !== -1, "carriers begin with the 1939 list");
const armada = rules.startCampaign({ eraId: "1588", mode: "turn", role: "player", playerCountryId: "england", aiEnabled: false, clockEnabled: false });
const armadaPage = render.game(armada, { screen: "game", setup: {}, display: {}, map: { x: 0, y: 0, k: 1 } });
assert(armadaPage.indexOf("Begin attacks") !== -1 && armadaPage.indexOf("Galleon") !== -1, "the Armada board offers galleons and names the next step");
assert(armadaPage.indexOf("Carrier") === -1 && armadaPage.indexOf("Latest moves") !== -1, "the Armada page has the move strip and no carriers");
assert(armada.countries.england.control === "human" && armada.activeCountryId === "england", "England opens the Armada when chosen");
const carrierBuy = rules.legalAction(armada, { type: "reinforce", countryId: "england", territoryId: "england", unitId: "carrier", amount: 1 });
assert(!carrierBuy.ok, "a carrier cannot be bought in 1588");
assert(armada.territories.spain && armada.territories.portugal && armada.territories.france && armada.territories.flanders, "Madrid, Lisbon, Paris, and Antwerp are separate areas");
assert(armada.territories.spain.ownerId === "spain" && armada.territories.portugal.ownerId === "spain" && armada.territories.france.ownerId === "france" && armada.territories.flanders.ownerId === "spain", "Spain owns Iberia and the Netherlands; France owns France");
assert(armada.board.capitals.spain.city === "Madrid" && armada.board.capitals.france.city === "Paris" && armada.board.ports.portugal.city === "Lisbon" && armada.board.ports.flanders.city === "Antwerp", "the Armada capitals and ports keep their cities");
assert(armada.countries.open.control === "dormant", "open water does not take a turn");
const sailed = rules.applyAction(armada, { type: "move", countryId: "england", fromId: "england", toId: "channel", selection: { galleon: 1 } });
assert(!sailed.ok, "ships do not move during purchase");
armada.phase = "noncombat";
const intoChannel = rules.applyAction(armada, { type: "move", countryId: "england", fromId: "england", toId: "channel", selection: { galleon: 1 } });
assert(intoChannel.ok, intoChannel.reason || "a galleon can enter open water");
assert(armada.territories.channel.ownerId === "england" && armada.territories.channel.units.galleon === 1, "entering open water occupies the sea zone");
assert(armada.territories.england.units.galleon === 1, "the ship that stayed in port is still there");
const colonies = rules.startCampaign({ eraId: "1775", mode: "turn", role: "player", playerCountryId: "america", aiEnabled: false, clockEnabled: false });
assert(colonies.territories.spain.ownerId === "spain" && colonies.territories.france.ownerId === "france" && colonies.board.capitals.spain.city === "Madrid" && colonies.board.capitals.france.city === "Paris", "1775 keeps Spain and France apart");
assert(colonies.territories["mid-atlantic"].name.indexOf("Middle") !== -1 && colonies.board.capitals.america.city === "Philadelphia", "Philadelphia marks the middle colonies");
assert(scenarios.ERAS["1775"].units.indexOf("fighter") === -1 && scenarios.ERAS["1588"].units.indexOf("submarine") === -1, "early campaigns have no aircraft or submarines");
const blockade = rules.startCampaign({ eraId: "1588", mode: "turn", role: "player", playerCountryId: "england", aiEnabled: false, clockEnabled: false });
blockade.phase = "combatMove";
blockade.territories.channel.ownerId = "spain";
blockade.territories.channel.units = { galleon: 2 };
rules.syncUnits(blockade);
const openIncome = rules.productionOf(rules.startCampaign({ eraId: "1588", mode: "turn", role: "player", playerCountryId: "england", aiEnabled: false, clockEnabled: false }), "england");
const closedIncome = rules.productionOf(blockade, "england");
assert(closedIncome === openIncome - 1, "a hostile fleet in an adjacent sea zone cuts 1 port income, " + closedIncome + " vs " + openIncome);
const fleetFight = rules.legalAction(blockade, { type: "attack", countryId: "england", fromId: "england", toId: "channel", selection: { galleon: 1 } });
assert(fleetFight.ok, fleetFight.reason || "a galleon can fight the fleet blockading its port");
blockade.phase = "purchase";
blockade.countries.england.industry = 10;
const refit = rules.legalAction(blockade, { type: "reinforce", countryId: "england", territoryId: "england", unitId: "galleon", amount: 1 });
assert(!refit.ok && /blockad/.test(refit.reason), "a blockaded port cannot refit ships: " + refit.reason);
const offensive = ai.chooseAction(playerState(), "germany", "offensive");
assert(offensive && offensive.type === "attack" && offensive.blurb.indexOf("(Offensive)") !== -1 && offensive.blurb.indexOf("expansionist") === -1, "offensive attacks under its own name");
["defensive", "balanced", "offensive"].forEach(function (doctrine) {
  const clock = playerState({ clockRule: "ai", clockEnabled: true });
  clock.countries.britain.doctrine = doctrine;
  clock.countries.britain.control = "human";
  if (doctrine === "defensive") {
    clock.phase = "purchase";
    clock.countries.britain.industry = 8;
    const stagedBuy = rules.stageAction(clock, { type: "reinforce", countryId: "britain", territoryId: "british-isles", unitId: "infantry", amount: 1 });
    assert(stagedBuy.ok, stagedBuy.reason || "defensive timeout starts from a staged purchase");
  } else if (doctrine === "offensive") {
    clock.phase = "combatMove";
    clock.orderQueue = [];
    clock.activeCountryId = "germany";
    clock.countries.germany.control = "human";
    clock.countries.germany.doctrine = "offensive";
    const stagedFight = rules.stageAction(clock, { type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 } });
    assert(stagedFight.ok, stagedFight.reason || "offensive timeout starts from a staged attack");
  } else {
    clock.phase = "noncombat";
  }
  const before = doctrine === "offensive" ? clock.countries.germany.doctrine : clock.countries.britain.doctrine;
  rules.applyClockExpiry(clock, rules.makeSeededRng(4), function (current, id) {
    return ai.chooseAction(current, id, current.countries[id].doctrine || "defensive");
  });
  const seat = doctrine === "offensive" ? "germany" : "britain";
  assert(clock.countries[seat].control === "human", doctrine + " timeout returns the seat");
  assert(clock.countries[seat].doctrine === before, doctrine + " timeout keeps the selected strategy");
  assert(clock.activeCountryId !== seat, doctrine + " timeout hands the turn on");
  const named = doctrine === "offensive" ? "Offensive" : doctrine === "balanced" ? "Balanced" : "Defensive";
  assert(clock.log.some(function (entry) { return entry.text.indexOf("under the " + named + " doctrine") !== -1; }), doctrine + " timeout log names " + named);
  assert(clock.log.some(function (entry) { return entry.text.indexOf("Timeout takeover") !== -1 || entry.text.indexOf("Local clock expired") !== -1; }), doctrine + " timeout is logged");
  ["Defensive", "Balanced", "Offensive"].forEach(function (other) {
    if (other === named) return;
    assert(!clock.log.some(function (entry) { return entry.text.indexOf("under the " + other + " doctrine") !== -1; }), doctrine + " timeout does not log " + other);
  });
});
const shown = playerState();
shown.countries.britain.doctrine = "offensive";
const strategyPage = render.game(shown, { screen: "game", setup: {}, display: {}, map: { x: 0, y: 0, k: 1 }, strategy: "defensive", strategyFor: "britain:" + shown.round });
assert(strategyPage.indexOf('data-strategy="offensive"') !== -1 && strategyPage.indexOf("Timeout strategy: Offensive") !== -1, "the board shows the stored offensive strategy");
assert(strategyPage.indexOf("does not change the timeout") === -1, "the board no longer describes a separate fallback");
const routeState = playerState();
routeState.phase = "combatMove";
routeState.countries.germany.control = "human";
routeState.activeCountryId = "germany";
const infantryBefore = routeState.territories.germany.units.infantry;
const stagedAttack = rules.stageAction(routeState, {
  type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 }
});
assert(stagedAttack.ok && routeState.territories.germany.units.infantry === infantryBefore && !routeState.engagement, "staging an attack does not move units or roll dice");
const markup = render.routeMarkup(routeState, { selectedId: "germany" });
assert(markup.indexOf("order-route") !== -1 && markup.indexOf("attack") !== -1 && markup.indexOf("Attack 1") !== -1, "a staged attack keeps a labeled route");

function namedPlace(x, y, name) {
  let found = "";
  geo.places.some(function (place) {
    if (place.name !== name) return false;
    if (ringsOf(place.d).some(function (ring) { return ringHolds(ring, x, y); })) {
      found = place.name;
      return true;
    }
    return false;
  });
  return found;
}
[["Madrid", -3.704, 40.417, "Spain"], ["Lisbon", -9.139, 38.722, "Portugal"], ["Paris", 2.352, 48.857, "France"], ["Antwerp", 4.402, 51.219, "Belgium"], ["London", -0.128, 51.507, "United Kingdom"], ["Philadelphia", -75.165, 39.953, "United States of America"]].forEach(function (city) {
  const at = sites.project(city[1], city[2]);
  assert(namedPlace(at.x, at.y, city[3]) === city[3], city[0] + " sits on the " + city[3] + " outline");
});
const worldSvg = render.mapSvg(playerState());
const armadaSvg = render.mapSvg(armada);
const colonySvg = render.mapSvg(colonies);
assert(worldSvg.indexOf('aria-label="World map"') !== -1 && armadaSvg.indexOf('aria-label="World map"') !== -1 && colonySvg.indexOf('aria-label="World map"') !== -1, "1914, 1588, and 1775 share the world map");
assert(armadaSvg.indexOf(String(geo.view.w)) !== -1 && colonySvg.indexOf(String(geo.view.w)) !== -1 && armadaSvg.indexOf("fill-rule") !== -1, "the historical campaigns draw the same projected coast");
assert(armada.board.overlay && colonies.board.overlay && armada.board.capitals.spain.city === "Madrid" && colonies.board.capitals.america.city === "Philadelphia", "capitals keep their cities on the shared projection");

const japanSail = rules.startCampaign({ eraId: "1914", mode: "turn", role: "player", playerCountryId: "japan", aiEnabled: false, clockEnabled: false });
japanSail.phase = "purchase";
japanSail.activeCountryId = "japan";
const shipsOnly = rules.planExpedition(japanSail, "japan", "china", { transport: 1, destroyer: 1 });
assert(!shipsOnly.ok && /cannot occupy/.test(shipsOnly.reason), "ships alone cannot take China: " + shipsOnly.reason);
japanSail.territories.japan.units.infantry = 1;
rules.syncUnits(japanSail);
const closedLanding = rules.planExpedition(japanSail, "japan", "china", { infantry: 1, transport: 1 });
assert(!closedLanding.ok && /hostilities/i.test(closedLanding.reason), "Japan must open hostilities before the landing: " + closedLanding.reason);
const openedSea = rules.applyAction(japanSail, { type: "openHostilities", countryId: "japan", targetCountryId: "china" });
assert(openedSea.ok, openedSea.reason || "Japan can open hostilities with China");
japanSail.phase = "combatMove";
const chinaPlan = rules.planExpedition(japanSail, "japan", "china", { infantry: 1, transport: 1 });
assert(chinaPlan.ok && chinaPlan.steps[0] === "japan" && chinaPlan.steps[chinaPlan.steps.length - 1] === "china", chinaPlan.reason || "Japan has a sea route to China");
const infantryLeft = japanSail.territories.japan.units.infantry;
const stagedLanding = rules.stageAction(japanSail, chinaPlan.order);
assert(stagedLanding.ok && japanSail.territories.japan.units.infantry === infantryLeft && !japanSail.engagement, "staging the landing does not move the infantry or roll dice");
japanSail.territories.china.units = {};
rules.syncUnits(japanSail);
const landed = rules.applyAction(japanSail, chinaPlan.order, null, { fromAi: true });
assert(landed.ok && japanSail.territories.china.ownerId === "japan" && japanSail.territories.china.units.infantry === 1, landed.reason || "the infantry occupies China");

const indochina = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "japan", aiEnabled: false, clockEnabled: false });
indochina.phase = "purchase";
indochina.activeCountryId = "japan";
indochina.territories.japan.units.infantry = 1;
rules.syncUnits(indochina);
const noTransport = rules.planExpedition(indochina, "japan", "vietnam", { infantry: 1 });
assert(!noTransport.ok && /transport/.test(noTransport.reason), "Vietnam without a transport is blocked: " + noTransport.reason);
indochina.territories.japan.units.transport = 1;
rules.syncUnits(indochina);
const declared = rules.applyAction(indochina, { type: "openHostilities", countryId: "japan", targetCountryId: "france" });
assert(declared.ok, declared.reason || "Japan borders Vietnam and can open hostilities with France");
const vietnamPlan = rules.planExpedition(indochina, "japan", "vietnam", { infantry: 1, transport: 1 });
assert(vietnamPlan.ok && vietnamPlan.steps[vietnamPlan.steps.length - 1] === "vietnam", vietnamPlan.reason || "Japan has a route to Vietnam");
assert(vietnamPlan.summary.indexOf("Supply") !== -1 && vietnamPlan.summary.indexOf("Staging spends nothing") !== -1, "the expedition states supply and cost before confirmation");

const germanSea = playerState();
germanSea.phase = "combatMove";
germanSea.relations["america|germany"] = -2;
const noPort = rules.planExpedition(germanSea, "germany", "north-america", { infantry: 1 });
assert(!noPort.ok && /port|sea lane|transport/.test(noPort.reason), "Germany cannot attack across the ocean: " + noPort.reason);

const airReach = playerState();
airReach.phase = "combatMove";
airReach.relations["china|france"] = -2;
const unaided = rules.legalAction(airReach, { type: "attack", countryId: "france", fromId: "france", toId: "china", selection: { fighter: 1 } });
assert(!unaided.ok, "a fighter cannot reach China in two moves");
airReach.bases = { germany: true };
const hostileBase = rules.legalAction(airReach, { type: "attack", countryId: "france", fromId: "france", toId: "china", selection: { fighter: 1 } });
assert(!hostileBase.ok, "a hostile base does not extend air range");
airReach.bases = { "british-isles": true };
const aidedReach = rules.legalAction(airReach, { type: "attack", countryId: "france", fromId: "france", toId: "china", selection: { fighter: 1 } });
assert(aidedReach.ok, aidedReach.reason || "an adjacent allied base on the route adds one air step");
airReach.relations["britain|france"] = 0;
const quietBase = rules.legalAction(airReach, { type: "attack", countryId: "france", fromId: "france", toId: "china", selection: { fighter: 1 } });
assert(!quietBase.ok, "the same base does not help once the alliance is gone");

assert(sites.wrapX(0, 3600) === 0 && sites.wrapX(3600, 3600) === 0 && sites.wrapX(3601, 3600) === 1, "east wraps onto the west edge");
assert(Math.round(sites.wrapX(-1, 3600)) === 3599, "west wraps onto the east edge");
const wrappedSvg = render.mapSvg(rules.startCampaign({ eraId: "1914", mode: "turn", role: "spectator", aiEnabled: false, clockEnabled: false }));
assert(wrappedSvg.indexOf('id="world-body"') !== -1 && wrappedSvg.indexOf("world-copy") !== -1, "the world map repeats across the date line");

const greatWar = rules.startCampaign({ eraId: "1914", mode: "turn", role: "player", playerCountryId: "britain", aiEnabled: false, clockEnabled: false });
const secondWar = rules.startCampaign({ eraId: "1939", mode: "turn", role: "player", playerCountryId: "france", aiEnabled: false, clockEnabled: false });
assert(greatWar.eraId === "1914" && greatWar.year === 1914 && greatWar.activeCountryId === "britain", "1914 still starts");
assert(secondWar.eraId === "1939" && secondWar.year === 1939 && secondWar.activeCountryId === "france", "1939 still starts");

const earlyIndochina = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "usa", startYear: 1948, aiEnabled: false, clockEnabled: false });
assert(!rules.eventOffers(earlyIndochina).length, "1948 does not offer the Indochina decision");
assert(earlyIndochina.territories.hanoi.ownerId === "vietminh" && earlyIndochina.territories.hanoi.units.infantry === 2, "the Viet Minh holds Hanoi with its own force");
assert(rules.relation(earlyIndochina, "france", "vietminh") < 0 && rules.relation(earlyIndochina, "usa", "vietminh") >= 0, "France is already fighting the Viet Minh; the United States is not");
const indochinaChoice = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "usa", startYear: 1950, aiEnabled: false, clockEnabled: false });
const offered = rules.eventOffers(indochinaChoice);
assert(offered.length === 1 && offered[0].id === "indochina-1950", "1950 offers the Indochina decision to the United States");
const beforeStacks = JSON.stringify(indochinaChoice.territories);
const stayed = rules.applyAction(indochinaChoice, { type: "eventChoice", countryId: "usa", eventId: "indochina-1950", choiceId: "stay-out" });
assert(stayed.ok, stayed.reason || "staying out is legal");
assert(indochinaChoice.history.flags["indochina-1950"] === "stay-out", "the stay-out choice is recorded");
assert(JSON.stringify(indochinaChoice.territories) === beforeStacks, "staying out does not move units");
assert(rules.relation(indochinaChoice, "usa", "vietminh") >= 0, "staying out does not open hostilities");
indochinaChoice.year = 1954;
assert(!rules.eventOffers(indochinaChoice).length, "staying out prevents the escalation decision");
const lostVietnam = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "usa", startYear: 1950, aiEnabled: false, clockEnabled: false });
lostVietnam.territories.vietnam.ownerId = "vietminh";
assert(!rules.eventOffers(lostVietnam).length, "the decision is not offered once France no longer holds Vietnam");
const aidCase = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "usa", startYear: 1950, aiEnabled: false, clockEnabled: false });
const industryBefore = aidCase.countries.usa.industry;
const frenchBefore = aidCase.countries.france.industry;
const aided = rules.applyAction(aidCase, { type: "eventChoice", countryId: "usa", eventId: "indochina-1950", choiceId: "aid" });
assert(aided.ok && aidCase.countries.usa.industry === industryBefore - 2 && aidCase.countries.france.industry === Math.min(12, frenchBefore + 2), "material support spends industry and does not move units");
aidCase.year = 1954;
const escalation = rules.eventOffers(aidCase);
assert(escalation.length === 1 && escalation[0].id === "indochina-escalation", "aid leaves a later choice");
const noTroops = rules.applyAction(aidCase, { type: "eventChoice", countryId: "usa", eventId: "indochina-escalation", choiceId: "no-troops" });
assert(noTroops.ok && rules.relation(aidCase, "usa", "vietminh") >= 0, "refusing combat troops keeps hostilities closed");
const commitCase = rules.startCampaign({ eraId: "1947", mode: "turn", role: "player", playerCountryId: "usa", startYear: 1950, aiEnabled: false, clockEnabled: false });
const commitStacks = JSON.stringify(commitCase.territories);
const warChoice = rules.applyAction(commitCase, { type: "eventChoice", countryId: "usa", eventId: "indochina-1950", choiceId: "commit" });
assert(warChoice.ok && rules.relation(commitCase, "usa", "vietminh") < 0, warChoice.reason || "direct commitment opens hostilities");
assert(JSON.stringify(commitCase.territories) === commitStacks, "opening hostilities does not move units");
const defensiveChoice = rules.chooseEventChoice(indochinaChoice, "usa", scenarios.ERAS["1947"].events[0]);
assert(defensiveChoice.id === "stay-out", "a defensive doctrine stays out");
commitCase.countries.usa.doctrine = "offensive";
const aggressiveChoice = rules.chooseEventChoice(commitCase, "usa", scenarios.ERAS["1947"].events[0]);
assert(aggressiveChoice.id === "commit", "an offensive doctrine commits");

const gettysburgGame = rules.startCampaign({ eraId: "1863", mode: "turn", role: "player", playerCountryId: "confederacy", aiEnabled: false, clockEnabled: false });
assert(gettysburgGame.year === 1863 && gettysburgGame.season === 1 && gettysburgGame.battleDay === 1, "Gettysburg opens on day 1 of summer 1863");
assert(gettysburgGame.territories.gettysburg.ownerId === "union" && gettysburgGame.territories.cashtown.ownerId === "confederacy", "the armies start on their own towns");
assert(gettysburgGame.board.overlay && gettysburgGame.board.frame.indexOf("gettysburg") !== -1, "Gettysburg uses the shared map frame");
const fieldPage = render.game(gettysburgGame, { screen: "game", setup: {}, display: {}, map: { x: 0, y: 0, k: 1 } });
assert(fieldPage.indexOf("Battle objective") !== -1 && fieldPage.indexOf("Gettysburg") !== -1 && fieldPage.indexOf('class="turn-bar"') !== -1, "the battle uses the Player Board");
gettysburgGame.phase = "combatMove";
const approach = rules.legalAction(gettysburgGame, { type: "attack", countryId: "confederacy", fromId: "cashtown", toId: "gettysburg", selection: { "line-infantry": 1 } });
assert(approach.ok, approach.reason || "Cashtown can attack Gettysburg");
const cashtownFoot = gettysburgGame.territories.cashtown.units["line-infantry"];
const stagedField = rules.stageAction(gettysburgGame, { type: "attack", countryId: "confederacy", fromId: "cashtown", toId: "gettysburg", selection: { "line-infantry": 1 } });
assert(stagedField.ok && gettysburgGame.territories.cashtown.units["line-infantry"] === cashtownFoot && !gettysburgGame.engagement, "staging the attack does not move the infantry");
const waitingField = rules.commitQueue(gettysburgGame);
assert(waitingField.ok && gettysburgGame.engagement && gettysburgGame.engagement.status === "awaitRoll", "the human battle waits for dice");
const resolved = rules.startCampaign({ eraId: "1863", mode: "turn", role: "player", playerCountryId: "confederacy", aiEnabled: false, clockEnabled: false });
resolved.phase = "combatMove";
resolved.territories.gettysburg.units = { "line-infantry": 1 };
rules.syncUnits(resolved);
const occupiedField = rules.applyAction(resolved, {
  type: "attack", countryId: "confederacy", fromId: "cashtown", toId: "gettysburg", selection: { "line-infantry": 1, cannon: 1 },
  useProvidedRolls: true, attackRolls: [1, 1], defenceRolls: [6]
}, { d6: function () { throw new Error("rerolled"); } }, { fromAi: true });
assert(occupiedField.ok && resolved.territories.gettysburg.ownerId === "confederacy", occupiedField.reason || "surviving land troops can occupy Gettysburg");
assert(resolved.territories.westminster.ownerId === "union", "the Union army continues after losing Gettysburg");
const days = rules.startCampaign({ eraId: "1863", mode: "turn", role: "player", playerCountryId: "union", aiEnabled: false, clockEnabled: false, countryControl: { confederacy: "human" } });
for (let step = 0; step < 6 && !days.winner; step += 1) rules.advanceTurn(days);
assert(days.year === 1863 && days.winner && days.winner.factionId === "union", "the battle clock settles on day 4 without changing the year");
assert(scenarios.LIBRARY.filter(function (item) { return item.playable; }).length === 1, "only the Indochina decision is an extra playable library entry");
assert(scenarios.LIBRARY.some(function (item) { return item.id === "antietam" && !item.playable; }), "Antietam remains an outline");

const germanLines = rules.incomeLines(playerState(), "germany");
const germanIncome = germanLines.reduce(function (sum, line) { return sum + line.contribution; }, 0);
assert(germanIncome === rules.productionOf(playerState(), "germany") && germanIncome === 6, "Germany's ledger matches territory production");
const japaneseIncome = rules.productionOf(playerState(), "japan");
assert(japaneseIncome === 3 && japaneseIncome !== germanIncome, "Japan and Germany do not share a production total");
const germanAims = rules.nationalObjectives(playerState(), "germany");
const aim = function (list, id) { return list.filter(function (item) { return item.id === id; })[0]; };
assert(aim(germanAims, "arsenal").met && aim(germanAims, "lines").met && aim(germanAims, "front").met, "Germany opens with arsenal, lines, and a front met");
const japaneseAims = rules.nationalObjectives(playerState(), "japan");
assert(aim(japaneseAims, "arsenal").met && !aim(japaneseAims, "overseas").met && aim(japaneseAims, "lanes").met, "Japan's overseas station is not met");
const shop = playerState({ playerCountryId: "germany" });
shop.phase = "purchase";
shop.countries.germany.control = "human";
shop.activeCountryId = "germany";
const treasury = shop.countries.germany.industry;
const footBefore = shop.territories.germany.units.infantry | 0;
const gunBefore = shop.territories.germany.units.artillery | 0;
const buyFoot = rules.applyAction(shop, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 1 });
const buyGun = rules.applyAction(shop, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "artillery", amount: 1 });
assert(buyFoot.ok && buyGun.ok, buyFoot.reason || buyGun.reason || "two purchases");
assert(shop.countries.germany.industry === treasury - 6, "infantry and artillery cost 6 together");
assert(shop.purchased.germany.infantry === 1 && shop.purchased.germany.artillery === 1, "both purchases wait for placement");
assert((shop.territories.germany.units.infantry | 0) === footBefore && (shop.territories.germany.units.artillery | 0) === gunBefore, "the map does not gain the purchase early");
const hold = playerState({ playerCountryId: "germany" });
hold.phase = "purchase";
hold.countries.germany.control = "human";
hold.activeCountryId = "germany";
const holdCash = hold.countries.germany.industry;
const stagedBuy = rules.stageAction(hold, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "armour", amount: 1 });
assert(stagedBuy.ok && hold.countries.germany.industry === holdCash && rules.spendable(hold, hold.countries.germany).reserved.industry === 6, "a staged armour purchase reserves 6");
hold.orderQueue.pop();
assert(rules.spendable(hold, hold.countries.germany).reserved.industry === 0 && rules.spendable(hold, hold.countries.germany).industry === holdCash, "removing the staged purchase restores the funds");
const lostLines = playerState({ playerCountryId: "germany" });
lostLines.countries.germany.control = "human";
lostLines.activeCountryId = "germany";
lostLines.territories.japan.ownerId = "germany";
lostLines.paid.germany = 2;
lostLines.countries.germany.industry = 0;
lostLines.phase = "collect";
assert(!aim(rules.nationalObjectives(lostLines, "germany"), "lines").met, "a cut theatre loses Intact lines before income");
const due = rules.productionOf(lostLines, "germany") + rules.objectivePayout(lostLines, "germany");
rules.applyAction(lostLines, { type: "advancePhase", countryId: "germany" }, rules.makeRandomRng());
assert(lostLines.countries.germany.industry === due, "territory income and only the met objectives are added once, got " + lostLines.countries.germany.industry + " expected " + due);
assert(lostLines.ledger.filter(function (entry) { return entry.countryId === "germany" && entry.kind === "income" && entry.year === lostLines.year; }).length >= 1, "the collection is in the ledger");
assert(!/Intact lines/.test(lostLines.log.filter(function (entry) { return /Objectives add/.test(entry.text); }).slice(-1)[0].text), "the lost objective is not paid");
const japanCollect = playerState();
japanCollect.countries.japan.control = "human";
japanCollect.activeCountryId = "japan";
japanCollect.paid.japan = 2;
japanCollect.countries.japan.industry = 0;
japanCollect.phase = "collect";
const japanDue = rules.productionOf(japanCollect, "japan") + rules.objectivePayout(japanCollect, "japan");
rules.applyAction(japanCollect, { type: "advancePhase", countryId: "japan" }, rules.makeRandomRng());
assert(japanCollect.countries.japan.industry === japanDue && japanDue !== due, "Japan collects its own production and objectives");
const sheet = rules.loadFromString(rules.serialize(shop));
assert(sheet.ok && sheet.state.countries.germany.industry === shop.countries.germany.industry && sheet.state.ledger.some(function (entry) { return entry.kind === "spend" && entry.countryId === "germany"; }), "save and load keep the treasury and the transaction");
const economyPage = render.game(shop, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false }));
assert(economyPage.indexOf("Treasury") !== -1 && economyPage.indexOf("Home arsenal") !== -1 && economyPage.indexOf("Available") !== -1, "the player board shows the live ledger");
assert(economyPage.indexOf('class="formation" data-selected="true"') !== -1, "the selected station is marked on the card");
assert(economyPage.indexOf("Waiting in reserve") !== -1, "purchased units stay in reserve before Place units");
assert(economyPage.indexOf("Infantry ×1 — Central Europe") !== -1 && economyPage.indexOf('data-drag="force"') !== -1 && economyPage.indexOf('data-act="force-stage"') !== -1, "each deployed unit is listed with its theatre and can be staged from the card");

const march = playerState({ playerCountryId: "germany" });
march.countries.germany.control = "human";
march.activeCountryId = "germany";
march.phase = "combatMove";
const marchCash = march.countries.germany.industry;
const marchFoot = march.territories.germany.units.infantry;
const stagedMarch = rules.stageAction(march, { type: "attack", countryId: "germany", fromId: "germany", toId: "france", selection: { infantry: 1 } });
assert(stagedMarch.ok, stagedMarch.reason || "Central Europe can stage an attack on Western Europe");
assert(march.territories.germany.units.infantry === marchFoot && !march.engagement, "staging the attack leaves the infantry in place and does not roll");
assert(march.countries.germany.industry === marchCash, "staging an attack does not spend industry");
const marchMap = render.routeMarkup(march, { selectedId: "germany", display: {}, map: { x: 0, y: 0, k: 1 } });
assert(marchMap.indexOf("order-route attack staged") !== -1, "the staged attack route stays on the map");
const marchPage = render.game(march, Object.assign({}, sheetUi, { selectedId: "germany", highlightType: "infantry", inspectOpen: false, inspectTheatreId: "", inspectId: "" }));
assert(marchPage.indexOf("Staged 1") !== -1 && marchPage.indexOf('data-selected="true"') !== -1, "the staged count and the selected row stay on the card");
march.orderQueue.pop();
assert(!march.orderQueue.length && march.territories.germany.units.infantry === marchFoot, "removing the staged attack leaves the infantry in Central Europe");
const kept = rules.loadFromString(rules.serialize(march));
assert(kept.ok && kept.state.territories.germany.units.infantry === marchFoot && kept.state.countries.germany.industry === marchCash, "save and load keep the unit and the treasury");

const placing = playerState({ playerCountryId: "germany" });
placing.countries.germany.control = "human";
placing.activeCountryId = "germany";
placing.phase = "purchase";
const bought = rules.applyAction(placing, { type: "reinforce", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 1 });
const placedBefore = placing.territories.germany.units.infantry | 0;
assert(bought.ok && placing.purchased.germany.infantry === 1 && (placing.territories.germany.units.infantry | 0) === placedBefore, "the purchase stays off the map");
const earlyPlace = rules.legalAction(placing, { type: "place", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 1 });
assert(earlyPlace.ok, "the rules still allow placement once the phase does");
placing.phase = "mobilize";
const refusedPlace = rules.legalAction(placing, { type: "place", countryId: "germany", territoryId: "france", unitId: "infantry", amount: 1 });
assert(!refusedPlace.ok && /own/.test(refusedPlace.reason), refusedPlace.reason || "an enemy theatre refuses placement");
assert(placing.purchased.germany.infantry === 1 && (placing.territories.germany.units.infantry | 0) === placedBefore, "a refused placement changes neither the reserve nor the map");
const acceptedPlace = rules.applyAction(placing, { type: "place", countryId: "germany", territoryId: "germany", unitId: "infantry", amount: 1 });
assert(acceptedPlace.ok && placing.purchased.germany.infantry === 0 && placing.territories.germany.units.infantry === placedBefore + 1, acceptedPlace.reason || "confirming Place puts the reserve on the map");

function collectAt(industry) {
  const sample = playerState({ playerCountryId: "germany" });
  sample.countries.germany.control = "human";
  sample.activeCountryId = "germany";
  sample.phase = "collect";
  sample.paid.germany = 2;
  sample.countries.germany.industry = industry;
  const incoming = rules.productionOf(sample, "germany") + rules.objectivePayout(sample, "germany");
  rules.applyAction(sample, { type: "advancePhase", countryId: "germany" }, rules.makeRandomRng());
  const line = sample.ledger.filter(function (entry) { return entry.countryId === "germany" && entry.kind === "income"; }).slice(-1)[0];
  return { incoming: incoming, industry: sample.countries.germany.industry, text: line ? line.text : "" };
}
const underCap = collectAt(0);
assert(underCap.incoming === 9 && underCap.industry === 9 && underCap.text.indexOf("lost") === -1, "income below the cap is received in full");
const atCap = collectAt(12);
assert(atCap.industry === 12 && atCap.text.indexOf("Incoming 9, received 0, lost 9 to the treasury cap of 12") !== -1, "a full treasury records the income it cannot take");
const overCap = collectAt(10);
assert(overCap.industry === 12 && overCap.text.indexOf("Incoming 9, received 2, lost 7 to the treasury cap of 12") !== -1, "income above the cap records incoming, received, and lost");
const capView = playerState({ playerCountryId: "germany" });
capView.countries.germany.control = "human";
capView.activeCountryId = "germany";
capView.countries.germany.industry = 10;
capView.phase = "collect";
const capPage = render.game(capView, Object.assign({}, sheetUi, { selectedId: "germany", inspectOpen: false, inspectTheatreId: "", inspectId: "" }));
assert(capPage.indexOf("incoming 9, received 2, lost 7") !== -1, "the card shows the treasury cap before collection");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("rules tests passed");
