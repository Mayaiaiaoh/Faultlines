(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      return require(path);
    }
    return g[key];
  }

  const rules = load("./rules", "FLRules");
  const units = load("./units", "FLUnits");

  function adaptProfile(own, recommended) {
    if (own === recommended) return own;
    const table = {
      "defensive|expansionist": "opportunistic",
      "expansionist|defensive": "opportunistic",
      "industrial|expansionist": "opportunistic",
      "expansionist|industrial": "industrial",
      "diplomatic|expansionist": "opportunistic",
      "expansionist|diplomatic": "diplomatic",
      "defensive|diplomatic": "diplomatic",
      "diplomatic|defensive": "defensive",
      "opportunistic|defensive": "defensive",
      "defensive|opportunistic": "opportunistic",
      "industrial|diplomatic": "diplomatic",
      "diplomatic|industrial": "industrial"
    };
    return table[own + "|" + recommended] || "opportunistic";
  }

  function consult(state, countryId, rng) {
    const country = state.countries[countryId];
    const own = country.profile;
    if (state.seats.role !== "strategist" || state.seats.strategistCountryId !== countryId) return own;
    const stamp = state.mode === "timeline" ? state.year + ":" + state.season : "round:" + state.round;
    const key = countryId + ":" + stamp;
    state.consultMemory = state.consultMemory || {};
    if (state.consultMemory[key]) return state.consultMemory[key].used;
    const roll = (rng || rules.makeRandomRng()).d6();
    const recommended = state.seats.strategistProfile || own;
    let mode = "ignore";
    let used = own;
    if (roll <= 3) {
      mode = "accept";
      used = recommended;
    } else if (roll === 4) {
      mode = "adapt";
      used = adaptProfile(own, recommended);
    }
    const record = { countryId: countryId, roll: roll, recommended: recommended, own: own, used: used, mode: mode };
    state.consultMemory[key] = record;
    state.consult = record;
    rules.pushLog(state, {
      kind: "ai",
      text: country.name + " hears the strategist. Die " + roll + ": " + mode + ". Profile used: " + used + "."
    });
    return used;
  }

  function threat(state, territoryId) {
    const territory = state.territories[territoryId];
    let enemy = 0;
    rules.neighboursOf(territoryId, state).forEach(function (id) {
      const other = state.territories[id];
      if (rules.hostile(state, territory.ownerId, other.ownerId)) enemy += other.forces;
    });
    return enemy - territory.forces;
  }

  function threshold(profile) {
    if (profile === "defensive") return 1.45;
    if (profile === "balanced") return 1.28;
    if (profile === "expansionist" || profile === "offensive") return 1.02;
    if (profile === "opportunistic") return 1.15;
    if (profile === "diplomatic") return 1.35;
    return 1.25;
  }

  function commitAmount(territory, country) {
    if (territory.forces < 1) return 0;
    if (territory.id === country.capital) {
      if (territory.forces <= 2) return 0;
      return territory.forces - 2;
    }
    return territory.forces;
  }

  function landIn(bag) {
    let total = 0;
    Object.keys(bag || {}).forEach(function (id) {
      const spec = units.byId[id];
      if (spec && spec.domain === "land") total += bag[id] | 0;
    });
    return total;
  }

  function onlyLand(bag, seats) {
    const send = {};
    let left = seats;
    const order = ["infantry", "artillery", "armour", "tercio", "cannon", "line-infantry"];
    Object.keys(bag || {}).forEach(function (id) {
      const spec = units.byId[id];
      if (spec && spec.domain === "land" && order.indexOf(id) === -1) order.push(id);
    });
    order.forEach(function (id) {
      const n = Math.min((bag && bag[id]) | 0, left);
      if (n > 0) {
        send[id] = n;
        left -= n;
      }
    });
    return send;
  }

  function attackSelection(state, territory, country, toId, profile, need, defence) {
    const keep = territory.id === country.capital ? 2 : 1;
    let selection = rules.draftSelection(state, territory.id, toId, keep);
    const aggressive = profile === "expansionist" || profile === "offensive" || profile === "opportunistic";
    if (aggressive && rules.unitStrength(selection) / Math.max(1, defence) + 0.001 < need) {
      const committed = rules.draftSelection(state, territory.id, toId, 0);
      if (rules.unitStrength(committed) > rules.unitStrength(selection)) selection = committed;
    }
    return selection;
  }

  function defenceOf(state, territory) {
    const factor = state.combatRules.fortFactor == null ? 1 : state.combatRules.fortFactor;
    return territory.forces + Math.floor(territory.defence * factor);
  }

  function embarkPlans(state, countryId) {
    if ((state.phase || "") !== "noncombat") return [];
    const country = state.countries[countryId];
    const faction = rules.factionById(state, country.factionId);
    if (!faction || !faction.war) return [];
    const plans = [];
    rules.ownedTerritories(state, countryId).forEach(function (from) {
      if ((from.units.transport | 0) < 1 || landIn(from.units) > 0) return;
      const board = rules.destinations(state, from.id);
      board.legal.forEach(function (option) {
        if (option.kind !== "move") return;
        const dest = state.territories[option.toId];
        if (!dest || landIn(dest.units) < 1 || !rules.sites.coastal(dest.id)) return;
        if (!rules.seaReach(state, dest.id, countryId)) return;
        const ships = Math.min(from.units.transport | 0, (option.units && option.units.transport) | 0);
        if (ships < 1) return;
        const action = {
          type: "move",
          countryId: countryId,
          fromId: from.id,
          toId: dest.id,
          selection: { transport: ships }
        };
        if (!rules.legalAction(state, action).ok) return;
        plans.push({
          score: 34 + Math.min(8, landIn(dest.units)),
          action: action,
          blurb: country.name + " sails a transport to " + dest.name + " to embark the land units already there."
        });
      });
    });
    rules.ownedTerritories(state, countryId).forEach(function (from) {
      if (landIn(from.units) < 1) return;
      if ((from.units.transport | 0) > 0 && rules.sites.coastal(from.id)) return;
      const board = rules.destinations(state, from.id);
      board.legal.forEach(function (option) {
        if (option.kind !== "move") return;
        const dest = state.territories[option.toId];
        if (!dest || (dest.units.transport | 0) < 1 || !rules.sites.coastal(dest.id)) return;
        if (landIn(dest.units) > 0) return;
        if (!rules.seaReach(state, dest.id, countryId)) return;
        const drafted = rules.draftSelection(state, from.id, dest.id, from.id === country.capital ? 1 : 0);
        const selection = onlyLand(drafted, (dest.units.transport | 0) * 2);
        if (rules.unitStrength(selection) < 1) return;
        const action = {
          type: "move",
          countryId: countryId,
          fromId: from.id,
          toId: dest.id,
          selection: selection
        };
        if (!rules.legalAction(state, action).ok) return;
        plans.push({
          score: 33,
          action: action,
          blurb: country.name + " marches land units to the transport at " + dest.name + "."
        });
      });
    });
    return plans;
  }

  function gatherCandidates(state, countryId, profile) {
    const country = state.countries[countryId];
    const behavior = profile === "offensive" ? "expansionist" : profile;
    const label = profile === "offensive" ? "Offensive" : profile;
    const risk = state.settings.risk || 0;
    const need = threshold(behavior) - (risk / 100) * 0.4;
    const floor = 26 - risk * 0.12;
    const candidates = [];
    const phase = state.phase || "purchase";
    if (phase === "combat" || phase === "collect") {
      return { type: "advancePhase", countryId: countryId, blurb: country.name + " advances the phase." };
    }

    rules.ownedTerritories(state, countryId).forEach(function (territory) {
      if (territory.forces < 1) return;
      if (phase === "purchase" || phase === "mobilize") return;
      const board = rules.destinations(state, territory.id);
      board.legal.forEach(function (option) {
        const dest = state.territories[option.toId];
        if (phase === "combatMove" && option.kind !== "attack") return;
        if (phase === "noncombat" && option.kind !== "move") return;
        const defender = option.kind === "attack" ? state.countries[dest.ownerId] : null;
        const defence = defender ? defenceOf(state, dest) : 0;
        const water=state.board?.kind?.[dest.id]==="sea";
        const objective=water && state.battleDay && dest.id==="prize";
        const selection = water ? Object.fromEntries(Object.entries(option.units).filter(([id])=>
          units.byId[id].domain==="sea" && units.byId[id].attack>0)) : option.kind === "attack"
          ? attackSelection(state, territory, country, option.toId, profile, need, defence)
          : rules.draftSelection(state, territory.id, option.toId, territory.id === country.capital ? 2 : 1);
        if(water) {
          if(territory.id==="prize" && option.kind==="move") return;
          if(territory.id===country.capital || territory.id==="prize" || option.kind==="move"){
            const escort=Object.keys(selection).sort((a,b)=>units.byId[a].strength-units.byId[b].strength)[0];
            if(escort && --selection[escort]===0) delete selection[escort];
          }
        }
        const amount = rules.unitStrength(selection);
        if (amount < 1) return;
        if (!water && option.kind === "attack" && landIn(selection) < 1) return;
        if (option.kind === "move") {
          const gain = threat(state, dest.id) - threat(state, territory.id);
          const distant = option.cost > 1 && gain > 0 && dest.strategic >= 7;
          if (gain < 2 && !distant && !objective) return;
          const action = { type: "move", countryId: countryId, fromId: territory.id, toId: dest.id, selection: selection };
          if (!rules.legalAction(state, action).ok) return;
          candidates.push({
            score: objective ? 48 : gain * 4 + dest.strategic - option.cost,
            action: action,
            blurb: country.name + " moves " + amount + " strength along " + option.cost + " theatres from " + territory.name + " to " + dest.name + "."
          });
          return;
        }
        if (!defender || defender.eliminated) return;
        const ratio = amount / Math.max(1, defence);
        let attackScore = dest.strategic * 4 + (amount - defence) * 7 - option.cost;
        if (defender.capital === dest.id) attackScore += 22;
        if (behavior === "expansionist") attackScore += 8;
        if (profile === "diplomatic") attackScore -= 8;
        if (profile === "defensive") attackScore -= 4;
        if (!rules.hostile(state, countryId, defender.id)) {
          const opening = { type: "openHostilities", countryId: countryId, targetCountryId: defender.id };
          if (profile === "diplomatic" || profile === "defensive" || profile === "balanced") return;
          if (option.cost > 1) return;
          if (ratio < need || attackScore < floor) return;
          if (!rules.legalAction(state, opening).ok) return;
          candidates.push({
            score: attackScore - 6,
            action: opening,
            blurb: country.name + " (" + label + ") opens hostilities with " + defender.name + " before a move on " + dest.name + "."
          });
          return;
        }
        if (!rules.inSupply(state, territory.id)) return;
        if(objective) {
          if(ratio<.45 && state.battleDay<load("./scenarios","FLEras").ERAS[state.eraId].battleDays) return;
          attackScore=Math.max(60,attackScore+45);
        } else if (ratio + 0.001 < need) return;
        const attack = { type: "attack", countryId: countryId, fromId: territory.id, toId: dest.id, selection: selection, autoResolve: true };
        if (!rules.legalAction(state, attack).ok) return;
        candidates.push({
          score: attackScore,
          action: attack,
          blurb: country.name + " (" + label + ") attacks " + dest.name + " from " + territory.name + " with " + amount + " along " + option.cost + " theatres."
        });
      });
      if (phase === "combatMove" && (behavior === "expansionist" || profile === "opportunistic")) {
        const actorFaction = rules.factionById(state, country.factionId);
        if (actorFaction && actorFaction.war) {
          board.blocked.forEach(function (option) {
            if (option.kind !== "closed" || !option.routes || option.cost > 2) return;
            const dest = state.territories[option.toId];
            const holder = dest && state.countries[dest.ownerId];
            if (!dest || !holder || holder.eliminated || holder.id === countryId) return;
            const defence = defenceOf(state, dest);
            const selection = attackSelection(state, territory, country, option.toId, profile, need, defence);
            const amount = rules.unitStrength(selection);
            if (landIn(selection) < 1) return;
            const ratio = amount / Math.max(1, defence);
            let attackScore = dest.strategic * 4 + (amount - defence) * 7 - option.cost;
            if (holder.capital === dest.id) attackScore += 22;
            if (behavior === "expansionist") attackScore += 8;
            if (ratio + 0.001 < need || attackScore < floor) return;
            const opening = { type: "openHostilities", countryId: countryId, targetCountryId: holder.id };
            if (!rules.legalAction(state, opening).ok) return;
            candidates.push({
              score: attackScore - 6,
              action: opening,
              blurb: country.name + " (" + label + ") opens hostilities with " + holder.name + " before landing on " + dest.name + "."
            });
          });
        }
      }
    });

    embarkPlans(state, countryId).forEach(function (plan) {
      candidates.push(plan);
    });

    if ((phase === "purchase" || phase === "simulation" || phase === "orders") && country.industry >= 2) {
      let best = null;
      let bestScore = 0;
      rules.ownedTerritories(state, countryId).forEach(function (territory) {
        if (!rules.inSupply(state, territory.id)) return;
        const pressure = threat(state, territory.id);
        if (pressure <= 0 && profile !== "defensive" && profile !== "industrial") return;
        let score = pressure * 7 + territory.strategic * 2;
        if (territory.id === country.capital) score += 10;
        if (profile === "industrial" || profile === "defensive") score += 8;
        if (score > bestScore) {
          bestScore = score;
          best = territory;
        }
      });
      if (best && bestScore > 12) {
        const action = { type: "reinforce", countryId: countryId, territoryId: best.id, unitId: "infantry", amount: 1 };
        if (rules.legalAction(state, action).ok) {
          candidates.push({
            score: bestScore,
            action: action,
            blurb: country.name + " (" + label + ") reinforces " + best.name + " against nearby enemy strength."
          });
        }
      }
      const owned = rules.ownedTerritories(state, countryId);
      const holding = (state.purchased && state.purchased[countryId]) || {};
      const hasTransport = (holding.transport | 0) > 0 || owned.some(function (territory) { return (territory.units.transport | 0) > 0; });
      const actorFaction = rules.factionById(state, country.factionId);
      if (!hasTransport && country.industry >= 4 && actorFaction && actorFaction.war) {
        const coasts = owned.filter(function (territory) {
          return rules.inSupply(state, territory.id) && rules.sites.coastal(territory.id);
        });
        const laden = coasts.filter(function (territory) { return landIn(territory.units) > 0; })[0];
        const coast = laden || coasts[0];
        const aggressive = behavior === "expansionist" || profile === "opportunistic";
        if (coast && (laden || aggressive)) {
          const action = { type: "reinforce", countryId: countryId, territoryId: coast.id, unitId: "transport", amount: 1 };
          if (rules.legalAction(state, action).ok) {
            candidates.push({
              score: laden ? 38 : 30,
              action: action,
              blurb: country.name + " buys a transport so the land units already in the field can cross to a hostile coast."
            });
          }
        }
      }
    }

    if ((phase === "purchase" || phase === "simulation" || phase === "orders") && country.industry >= 3) {
      rules.ownedTerritories(state, countryId).forEach(function (territory) {
        if (territory.defence >= 2 || !rules.inSupply(state, territory.id)) return;
        const pressure = threat(state, territory.id);
        if (pressure < 1 && territory.id !== country.capital) return;
        let score = pressure * 5 + (territory.id === country.capital ? 8 : 0);
        if (profile === "defensive") score += 8;
        if (profile !== "defensive" && profile !== "industrial") score -= 4;
        const action = { type: "fortify", countryId: countryId, territoryId: territory.id };
        if (!rules.legalAction(state, action).ok) return;
        candidates.push({
          score: score,
          action: action,
          blurb: country.name + " fortifies " + territory.name + " while the border is under pressure."
        });
      });
    }

    if (state.lanes && (phase === "purchase" || phase === "noncombat" || phase === "simulation" || phase === "orders")) {
      state.lanes.forEach(function (lane) {
        const reopen = { type: "reopen", countryId: countryId, laneId: lane.id };
        if (rules.legalAction(state, reopen).ok) {
          candidates.push({
            score: 34,
            action: reopen,
            blurb: country.name + " spends influence to reopen " + lane.name + "."
          });
        }
        const escort = { type: "escort", countryId: countryId, laneId: lane.id };
        if (rules.legalAction(state, escort).ok) {
          candidates.push({
            score: 26,
            action: escort,
            blurb: country.name + " escorts " + lane.name + " so supply and trade can cross."
          });
        }
      });
    }

    if ((phase === "purchase" || phase === "simulation" || phase === "orders") && country.influence >= 2 && (profile === "diplomatic" || profile === "balanced" || profile === "opportunistic" || country.influence >= 5)) {
      Object.keys(state.countries).forEach(function (otherId) {
        const other = state.countries[otherId];
        if (!other || other.eliminated || otherId === countryId || other.factionId === country.factionId) return;
        const faction = rules.factionById(state, other.factionId);
        const neutral = faction && !faction.war;
        if (!neutral && profile !== "diplomatic") return;
        const action = {
          type: "allegiance",
          countryId: countryId,
          targetCountryId: otherId,
          proposedFactionId: country.factionId
        };
        if (!rules.legalAction(state, action).ok) return;
        if (!rules.borders(state, countryId, otherId) && profile !== "diplomatic") return;
        let score = 16 + (neutral ? 12 : 0) - other.loyalty * 2;
        if (profile === "diplomatic") score += 14;
        candidates.push({
          score: score,
          action: action,
          blurb: country.name + " (" + label + ") proposes that " + other.name + " join " + rules.factionName(state, country.factionId) + "."
        });
      });
    }

    if ((phase === "purchase" || phase === "simulation" || phase === "orders") && rules.researchTracks) {
      rules.researchTracks(state).forEach(function (track) {
        const prefer = (profile === "defensive" && track.id === "screen")
          || (behavior === "expansionist" && track.id === "strike")
          || (profile === "balanced" && track.id === "works");
        if (!prefer) return;
        const action = { type: "research", countryId: countryId, track: track.id };
        if (!rules.legalAction(state, action).ok) return;
        candidates.push({
          score: 44,
          action: action,
          blurb: country.name + " researches " + track.name + ". " + track.effect + " It costs " + track.cost + " industry and stays staged until you resolve it."
        });
      });
    }

    candidates.sort(function (a, b) { return b.score - a.score; });
    return { candidates: candidates, floor: floor, country: country, profile: profile };
  }

  function chooseAction(state, countryId, profile) {
    const gathered = gatherCandidates(state, countryId, profile);
    if (!gathered || !gathered.candidates) return gathered;
    const candidates = gathered.candidates;
    if (!candidates.length || candidates[0].score < gathered.floor) {
      return {
        type: "endTurn",
        countryId: countryId,
        blurb: gathered.country.name + " (" + (profile === "offensive" ? "Offensive" : profile) + ") holds. No order cleared the risk line."
      };
    }
    const best = candidates[0];
    best.action.blurb = best.blurb;
    return best.action;
  }

  function proposals(state, countryId, intent) {
    const known = { offensive: 1, balanced: 1, defensive: 1, expansionist: 1, diplomatic: 1, opportunistic: 1, industrial: 1 };
    const profile = known[intent] ? intent : "defensive";
    const gathered = gatherCandidates(state, countryId, profile);
    if (!gathered || !gathered.candidates) return [];
    return gathered.candidates.filter(function (item) {
      return item.score >= gathered.floor && item.action && rules.legalAction(state, item.action).ok;
    }).slice(0, 4).map(function (item) {
      const action = {};
      Object.keys(item.action).forEach(function (key) {
        if (key !== "autoResolve" && key !== "blurb") action[key] = item.action[key];
      });
      action.source = "strategy";
      return { score: item.score, blurb: item.blurb, action: action };
    });
  }

  // One click stages one legal recommendation, never a declaration or a die roll.
  function stageSuggested(state) {
    const id = state.activeCountryId;
    const country = state.countries[id];
    if (state.mode !== "turn" || state.engagement || country?.control !== "human" || state.seats.role !== "player")
      return {ok:false,reason:"Auto is available on a human turn outside battle."};
    const queue = state.orderQueue || [];
    const phase = rules.phaseOf(state);
    const choices = [];
    if (phase === "mobilize") {
      const bag = state.purchased?.[id] || {};
      const places = rules.ownedTerritories(state,id).slice().sort((a,b) => Number(b.id===country.capital)-Number(a.id===country.capital));
      for (const unitId of Object.keys(bag)) {
        if (bag[unitId] < 1 || queue.some(a=>a.type==="place" && a.unitId===unitId)) continue;
        for (const place of places) choices.push({type:"place",countryId:id,territoryId:place.id,unitId,amount:bag[unitId],source:"strategy"});
      }
    } else {
      proposals(state,id,country.doctrine || "defensive").forEach(function (item) {
        const a = item.action;
        if (["openHostilities","allegiance","eventChoice","explore"].includes(a.type)) return;
        if (queue.some(b => a.fromId ? a.fromId === b.fromId :
          (a.type === b.type && a.territoryId === b.territoryId && a.track === b.track && a.unitId === b.unitId && a.laneId === b.laneId))) return;
        choices.push(a);
      });
    }
    for (const action of choices) {
      if (rules.stageAction(state,action).ok) return {ok:true,action};
    }
    return {ok:false,reason:queue.length ? "No further suggestion. Review your staged orders." : "No suitable order. You can advance the phase."};
  }

  function runAiTurn(state, rng) {
    const countryId = state.activeCountryId;
    const country = state.countries[countryId];
    if (!country || country.eliminated || country.control === "dormant") {
      rules.advanceTurn(state);
      return state;
    }
    const profile = consult(state, countryId, rng);
    let steps = 0;
    while (steps < 28 && state.activeCountryId === countryId && !state.winner) {
      steps += 1;
      if (state.engagement) {
        rules.applyAction(state, { type: "autoResolve", countryId: countryId }, rng, { fromAi: true });
        continue;
      }
      const action = chooseAction(state, countryId, profile);
      if (!action || action.type === "endTurn" || action.type === "advancePhase") {
        const advanced = rules.applyAction(state, { type: "advancePhase", countryId: countryId }, rng, { fromAi: true });
        if (!advanced.ok || state.activeCountryId !== countryId) break;
        continue;
      }
      const result = rules.applyAction(state, action, rng, { fromAi: true });
      if (!result.ok) {
        const advanced = rules.applyAction(state, { type: "advancePhase", countryId: countryId }, rng, { fromAi: true });
        if (!advanced.ok || state.activeCountryId !== countryId) break;
      }
    }
    if (state.activeCountryId === countryId && !state.winner) rules.advanceTurn(state);
    return state;
  }

  const api = {
    consult: consult,
    chooseAction: chooseAction,
    proposals: proposals,
    stageSuggested: stageSuggested,
    runAiTurn: runAiTurn,
    adaptProfile: adaptProfile
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLAI = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
