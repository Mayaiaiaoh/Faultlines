(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") return require(path);
    return g[key];
  }

  const campaigns = load("./campaign-maps", "FLCampaignMaps");
  const chronicle = load("./chronicle", "FLChronicle");

  function country(spec) {
    return spec;
  }

  const ERAS = {
    "1914": {
      id: "1914",
      name: "The Powder Keg",
      startYear: 1914,
      endYear: 1918,
      units: ["infantry", "artillery", "armour", "fighter", "transport", "submarine", "destroyer", "battleship"],
      rails: true,
      next: "1939",
      political: "The Entente and the Central Powers are already hostile. Italy, the United States, China, Scandinavia, and the Latin Republics are non-aligned and can be courted. Japan begins inside the Entente.",
      techNote: "Trenches. Fortifications add their full value to the defence total.",
      combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
      factions: [
        { id: "entente", name: "Entente", war: true, color: "#2c4c7c" },
        { id: "central", name: "Central Powers", war: true, color: "#8a3530" },
        { id: "neutral", name: "Non-Aligned", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "germany", name: "German Empire", factionId: "central", capital: "germany", profile: "expansionist", loyalty: 4, accent: "#a6543c" }),
        country({ id: "austria", name: "Austria-Hungary", factionId: "central", capital: "balkans", profile: "opportunistic", loyalty: 3, accent: "#b5813f" }),
        country({ id: "ottoman", name: "Ottoman Empire", factionId: "central", capital: "middle-east", profile: "defensive", loyalty: 3, accent: "#7d4a38" }),
        country({ id: "britain", name: "United Kingdom", factionId: "entente", capital: "british-isles", profile: "industrial", loyalty: 4, accent: "#3e6a8a" }),
        country({ id: "france", name: "French Republic", factionId: "entente", capital: "france", profile: "defensive", loyalty: 4, accent: "#4f7d78" }),
        country({ id: "russia", name: "Russian Empire", factionId: "entente", capital: "russia", profile: "expansionist", loyalty: 3, accent: "#3f5f86" }),
        country({ id: "japan", name: "Empire of Japan", factionId: "entente", capital: "japan", profile: "opportunistic", loyalty: 3, accent: "#35586a" }),
        country({ id: "america", name: "United States", factionId: "neutral", capital: "north-america", profile: "industrial", loyalty: 4, accent: "#5d6e4a" }),
        country({ id: "italy", name: "Kingdom of Italy", factionId: "neutral", capital: "italy", profile: "diplomatic", loyalty: 2, accent: "#8a7344" }),
        country({ id: "china", name: "Republic of China", factionId: "neutral", capital: "china", profile: "defensive", loyalty: 4, accent: "#8a5a3c" }),
        country({ id: "scandinavia", name: "Scandinavian Compact", factionId: "neutral", capital: "scandinavia", profile: "defensive", loyalty: 4, accent: "#6d7c88" }),
        country({ id: "latins", name: "Latin Republics", factionId: "neutral", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#6e8f62" })
      ],
      territories: {
        "north-america": { owner: "america", units: { destroyer: 1 }, forces: 2, defence: 1, production: 5, strategic: 8 },
        "latin-america": { owner: "latins", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "britain", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 8 },
        "scandinavia": { owner: "scandinavia", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "france", units: { fighter: 1, transport: 1, destroyer: 1 }, forces: 5, defence: 1, production: 4, strategic: 8 },
        "germany": { owner: "germany", units: { infantry: 1, artillery: 1, armour: 1 }, forces: 6, defence: 1, production: 6, strategic: 9 },
        "italy": { owner: "italy", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 0, production: 3, strategic: 6 },
        "balkans": { owner: "austria", units: { infantry: 1, armour: 1 }, forces: 4, defence: 1, production: 3, strategic: 6 },
        "russia": { owner: "russia", units: { fighter: 1, transport: 1, destroyer: 1 }, forces: 5, defence: 1, production: 5, strategic: 9 },
        "north-africa": { owner: "france", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 5 },
        "subsahara": { owner: "britain", units: { transport: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "middle-east": { owner: "ottoman", units: { armour: 1 }, forces: 3, defence: 1, production: 2, strategic: 6 },
        "india": { owner: "britain", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 7 },
        "china": { owner: "china", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 7 },
        "japan": { owner: "japan", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 6 },
        "oceania": { owner: "britain", units: { transport: 1 }, forces: 1, defence: 0, production: 1, strategic: 5 }
      },
      relationOverrides: [
        { a: "italy", b: "germany", value: 1 },
        { a: "italy", b: "austria", value: 1 }
      ],
      order: ["germany", "austria", "ottoman", "britain", "france", "russia", "japan", "america", "italy", "china", "scandinavia", "latins"],
      successors: {
        germany: "germany",
        austria: "germany",
        ottoman: "britain",
        britain: "britain",
        france: "france",
        russia: "soviet",
        japan: "japan",
        america: "america",
        italy: "italy",
        china: "china",
        scandinavia: "scandinavia",
        latins: "latins"
      }
    },
    "1939": {
      id: "1939",
      name: "The Fracture",
      startYear: 1939,
      endYear: 1945,
      units: ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"],
      rails: true,
      next: "1947",
      political: "Three teams open the war: Europe, the United States, and the Axis. They begin hostile to one another. France stands for Europe, with the United Kingdom waiting to be added to that team. Germany and Italy stand for the Axis, with Japan waiting to be added. The Soviet Union and the non-aligned countries wait until a player brings them in. Germany and the Soviet Union keep a pact at relation 0 until hostilities are opened.",
      techNote: "Combined arms. An attack that commits 5 or more forces gains +1.",
      combat: { attackerBonus: 0, massAttackAt: 5, massAttackBonus: 1, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
      factions: [
        { id: "europe", name: "Europe", war: true, color: "#2c4c7c" },
        { id: "america", name: "United States", war: true, color: "#3d6a4a" },
        { id: "axis", name: "Axis", war: true, color: "#8a3530" },
        { id: "comintern", name: "Comintern", war: true, color: "#6e4a28" },
        { id: "neutral", name: "Non-Aligned", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "germany", name: "Germany", factionId: "axis", capital: "germany", profile: "expansionist", loyalty: 5, accent: "#a6543c" }),
        country({ id: "italy", name: "Italy", factionId: "axis", capital: "italy", profile: "opportunistic", loyalty: 3, accent: "#8a7344" }),
        country({ id: "japan", name: "Japan", factionId: "axis", capital: "japan", profile: "expansionist", loyalty: 4, accent: "#8d4d55" }),
        country({ id: "soviet", name: "Soviet Union", factionId: "comintern", capital: "russia", profile: "opportunistic", loyalty: 5, accent: "#7a5340" }),
        country({ id: "britain", name: "United Kingdom", factionId: "europe", capital: "british-isles", profile: "industrial", loyalty: 4, accent: "#3e6a8a" }),
        country({ id: "france", name: "France", factionId: "europe", capital: "france", profile: "defensive", loyalty: 3, accent: "#4f7d78" }),
        country({ id: "china", name: "China", factionId: "neutral", capital: "china", profile: "defensive", loyalty: 4, accent: "#8a5a3c" }),
        country({ id: "america", name: "United States", factionId: "america", capital: "north-america", profile: "industrial", loyalty: 4, accent: "#5d6e4a" }),
        country({ id: "yugoslavia", name: "Yugoslavia", factionId: "neutral", capital: "balkans", profile: "defensive", loyalty: 3, accent: "#6d7c88" }),
        country({ id: "scandinavia", name: "Scandinavia", factionId: "neutral", capital: "scandinavia", profile: "defensive", loyalty: 4, accent: "#7d8b96" }),
        country({ id: "latins", name: "Latin Republics", factionId: "neutral", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#6e8f62" })
      ],
      territories: {
        "north-america": { owner: "america", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 6, strategic: 8 },
        "latin-america": { owner: "latins", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "britain", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 8 },
        "scandinavia": { owner: "scandinavia", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "france", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 4, strategic: 8 },
        "germany": { owner: "germany", units: { artillery: 1, armour: 1, fighter: 1 }, forces: 7, defence: 1, production: 6, strategic: 9 },
        "italy": { owner: "italy", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 0, production: 3, strategic: 6 },
        "balkans": { owner: "yugoslavia", units: { armour: 1 }, forces: 3, defence: 1, production: 2, strategic: 5 },
        "russia": { owner: "soviet", units: { artillery: 1, fighter: 1, destroyer: 1 }, forces: 6, defence: 1, production: 5, strategic: 9 },
        "north-africa": { owner: "france", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 5 },
        "subsahara": { owner: "britain", units: { transport: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "middle-east": { owner: "britain", units: { infantry: 1 }, forces: 1, defence: 0, production: 1, strategic: 6 },
        "india": { owner: "britain", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 7 },
        "china": { owner: "china", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 3, strategic: 7 },
        "japan": { owner: "japan", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 3, strategic: 7 },
        "oceania": { owner: "britain", units: { transport: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 }
      },
      relationOverrides: [
        { a: "germany", b: "soviet", value: 0 }
      ],
      order: ["germany", "italy", "japan", "soviet", "britain", "france", "china", "america", "yugoslavia", "scandinavia", "latins"],
      opening: {
        germany: "ai",
        italy: "ai",
        japan: "dormant",
        soviet: "dormant",
        britain: "dormant",
        france: "ai",
        china: "dormant",
        america: "ai",
        yugoslavia: "dormant",
        scandinavia: "dormant",
        latins: "dormant"
      },
      teams: [
        { name: "Europe", text: "France is at the table. Add the United Kingdom to this team." },
        { name: "United States", text: "The United States is a starting team." },
        { name: "Axis", text: "Germany and Italy are at the table. Add Japan to this team." }
      ],
      successors: {
        germany: "germany",
        italy: "italy",
        japan: "japan",
        soviet: "ussr",
        britain: "britain",
        france: "france",
        china: "china",
        america: "usa",
        yugoslavia: "belgrade",
        scandinavia: "scandinavia",
        latins: "latins"
      }
    },
    "1947": {
      id: "1947",
      name: "The Cold War",
      startYear: 1947,
      endYear: 1962,
      units: ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"],
      rails: true,
      next: "2000",
      political: "Two blocs and a wide non-aligned middle. Nobody starts at war. Allegiance, aid, and the decision to open hostilities are how a crisis becomes a fight. This is a Cold War, not a third world war already underway.",
      techNote: "Nuclear standoff. Attacks take −1. Opening a new war is a choice, not the opening state.",
      combat: { attackerBonus: -1, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
      factions: [
        { id: "atlantic", name: "Atlantic bloc", war: false, color: "#24556e" },
        { id: "eastern", name: "Eastern bloc", war: false, color: "#8a3d45" },
        { id: "neutral", name: "Non-aligned", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "usa", name: "United States", factionId: "atlantic", capital: "north-america", profile: "expansionist", loyalty: 4, accent: "#3d6d78" }),
        country({ id: "britain", name: "United Kingdom", factionId: "atlantic", capital: "british-isles", profile: "diplomatic", loyalty: 4, accent: "#3e6a8a" }),
        country({ id: "france", name: "French Republic", factionId: "atlantic", capital: "france", profile: "defensive", loyalty: 4, accent: "#4f7d78" }),
        country({ id: "ussr", name: "Soviet Union", factionId: "eastern", capital: "russia", profile: "expansionist", loyalty: 4, accent: "#8d4d55" }),
        country({ id: "china", name: "China", factionId: "eastern", capital: "china", profile: "industrial", loyalty: 4, accent: "#a45a48" }),
        country({ id: "germany", name: "Germany", factionId: "neutral", capital: "germany", profile: "defensive", loyalty: 3, accent: "#8a7344" }),
        country({ id: "italy", name: "Italy", factionId: "neutral", capital: "italy", profile: "diplomatic", loyalty: 2, accent: "#8a7344" }),
        country({ id: "belgrade", name: "Balkan Compact", factionId: "neutral", capital: "balkans", profile: "diplomatic", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "japan", name: "Japan", factionId: "neutral", capital: "japan", profile: "industrial", loyalty: 3, accent: "#35586a" }),
        country({ id: "india", name: "India", factionId: "neutral", capital: "india", profile: "defensive", loyalty: 4, accent: "#6e8f62" }),
        country({ id: "egypt", name: "Egypt", factionId: "neutral", capital: "middle-east", profile: "opportunistic", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "scandinavia", name: "Scandinavian Compact", factionId: "neutral", capital: "scandinavia", profile: "defensive", loyalty: 4, accent: "#6d7c88" }),
        country({ id: "latins", name: "Latin Republics", factionId: "neutral", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#6e8f62" })
      ],
      territories: {
        "north-america": { owner: "usa", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 6, strategic: 8 },
        "latin-america": { owner: "latins", units: { infantry: 1 }, forces: 1, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "britain", units: { destroyer: 1 }, forces: 2, defence: 1, production: 3, strategic: 7 },
        "scandinavia": { owner: "scandinavia", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "france", units: { infantry: 1, fighter: 1 }, forces: 3, defence: 1, production: 3, strategic: 7 },
        "germany": { owner: "germany", units: { infantry: 1 }, forces: 1, defence: 1, production: 3, strategic: 7 },
        "italy": { owner: "italy", units: { infantry: 1 }, forces: 1, defence: 0, production: 2, strategic: 5 },
        "balkans": { owner: "belgrade", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 5 },
        "russia": { owner: "ussr", units: { armour: 1, artillery: 1 }, forces: 5, defence: 1, production: 5, strategic: 9 },
        "north-africa": { owner: "france", units: { infantry: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "subsahara": { owner: "britain", units: { transport: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "middle-east": { owner: "egypt", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 6 },
        "india": { owner: "india", units: { infantry: 1, artillery: 1 }, forces: 3, defence: 1, production: 2, strategic: 6 },
        "china": { owner: "china", units: { infantry: 1, artillery: 1 }, forces: 3, defence: 1, production: 3, strategic: 7 },
        "japan": { owner: "japan", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 6 },
        "oceania": { owner: "britain", units: { destroyer: 1 }, forces: 2, defence: 0, production: 1, strategic: 4 }
      },
      relationOverrides: [],
      order: ["usa", "ussr", "britain", "france", "china", "germany", "japan", "india", "italy", "belgrade", "egypt", "scandinavia", "latins"],
      successors: {
        usa: "usa",
        britain: "britain",
        france: "france",
        ussr: "russia",
        china: "china",
        germany: "germany",
        italy: "italy",
        belgrade: "balkans",
        japan: "japan",
        india: "india",
        egypt: "gulf",
        scandinavia: "scandinavia",
        latins: "latins"
      }
    },
    "2000": {
      id: "2000",
      name: "The Open Decade",
      startYear: 2000,
      endYear: 2008,
      units: ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"],
      rails: true,
      next: "2020",
      political: "Fictional alternate history for anything beyond the opening seats. The United States, the United Kingdom, France, Germany, Italy, the Russian Federation, China, Japan, and India are the real countries at the table. Scandinavia, the Balkans, Latin America, the Gulf, the Maghreb, Sub-Saharan Africa, and Oceania are each one map grouping, not a union that existed in 2000. Trade, energy, and regional influence are the contest. Nobody starts at war.",
      techNote: "Trade and energy. Sea lanes are open. Industry follows supplied production. This is not a world war, and it is not the later shutdown.",
      combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
      factions: [
        { id: "partners", name: "Treaty partners", war: false, color: "#24556e" },
        { id: "federation", name: "Russian Federation", war: false, color: "#8a3d45" },
        { id: "republic", name: "China", war: false, color: "#9a4a32" },
        { id: "open", name: "Independent seats", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "usa", name: "United States", factionId: "partners", capital: "north-america", profile: "diplomatic", loyalty: 4, accent: "#3d6d78" }),
        country({ id: "britain", name: "United Kingdom", factionId: "partners", capital: "british-isles", profile: "diplomatic", loyalty: 4, accent: "#3e6a8a" }),
        country({ id: "france", name: "France", factionId: "partners", capital: "france", profile: "diplomatic", loyalty: 4, accent: "#4e6e9a" }),
        country({ id: "germany", name: "Germany", factionId: "partners", capital: "germany", profile: "industrial", loyalty: 4, accent: "#6a7a4a" }),
        country({ id: "italy", name: "Italy", factionId: "partners", capital: "italy", profile: "diplomatic", loyalty: 3, accent: "#7a8a4a" }),
        country({ id: "japan", name: "Japan", factionId: "partners", capital: "japan", profile: "industrial", loyalty: 4, accent: "#4f7d78" }),
        country({ id: "russia", name: "Russian Federation", factionId: "federation", capital: "russia", profile: "industrial", loyalty: 4, accent: "#8a3d45" }),
        country({ id: "china", name: "China", factionId: "republic", capital: "china", profile: "industrial", loyalty: 4, accent: "#9a4a32" }),
        country({ id: "india", name: "India", factionId: "open", capital: "india", profile: "diplomatic", loyalty: 4, accent: "#b5813f" }),
        country({ id: "scandinavia", name: "Scandinavian Compact", factionId: "open", capital: "scandinavia", profile: "defensive", loyalty: 4, accent: "#6d7c88" }),
        country({ id: "balkans", name: "Balkan Compact", factionId: "open", capital: "balkans", profile: "diplomatic", loyalty: 3, accent: "#8d7440" }),
        country({ id: "latins", name: "Latin Republics", factionId: "open", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#6e8f62" }),
        country({ id: "gulf", name: "Gulf Producers", factionId: "open", capital: "middle-east", profile: "industrial", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "maghreb", name: "Maghreb Compact", factionId: "open", capital: "north-africa", profile: "diplomatic", loyalty: 3, accent: "#b08948" }),
        country({ id: "sahel", name: "Sahel Compact", factionId: "open", capital: "subsahara", profile: "diplomatic", loyalty: 3, accent: "#8a6a40" }),
        country({ id: "austral", name: "Austral Compact", factionId: "open", capital: "oceania", profile: "industrial", loyalty: 3, accent: "#4f7d78" })
      ],
      territories: {
        "north-america": { owner: "usa", units: { armour: 1, fighter: 1, carrier: 1 }, forces: 8, defence: 1, production: 5, strategic: 8 },
        "latin-america": { owner: "latins", units: { infantry: 1 }, forces: 1, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "britain", units: { infantry: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 6 },
        "scandinavia": { owner: "scandinavia", units: { infantry: 1, fighter: 1 }, forces: 3, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "france", units: { infantry: 1, artillery: 1 }, forces: 3, defence: 1, production: 3, strategic: 6 },
        "germany": { owner: "germany", units: { armour: 1, infantry: 1 }, forces: 4, defence: 1, production: 4, strategic: 7 },
        "italy": { owner: "italy", units: { infantry: 1, destroyer: 1 }, forces: 3, defence: 0, production: 2, strategic: 5 },
        "balkans": { owner: "balkans", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 4 },
        "russia": { owner: "russia", units: { armour: 1, artillery: 1 }, forces: 5, defence: 1, production: 4, strategic: 8 },
        "north-africa": { owner: "maghreb", units: { infantry: 1 }, forces: 1, defence: 0, production: 2, strategic: 4 },
        "subsahara": { owner: "sahel", units: { infantry: 1 }, forces: 1, defence: 0, production: 1, strategic: 3 },
        "middle-east": { owner: "gulf", units: { infantry: 1, destroyer: 1 }, forces: 3, defence: 1, production: 4, strategic: 7 },
        "india": { owner: "india", units: { infantry: 1, artillery: 1 }, forces: 3, defence: 1, production: 3, strategic: 6 },
        "china": { owner: "china", units: { armour: 1, fighter: 1 }, forces: 5, defence: 1, production: 4, strategic: 7 },
        "japan": { owner: "japan", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 3, strategic: 6 },
        "oceania": { owner: "austral", units: { infantry: 1, transport: 1 }, forces: 2, defence: 0, production: 2, strategic: 4 }
      },
      relationOverrides: [
        { a: "usa", b: "china", value: 1 },
        { a: "usa", b: "russia", value: 0 },
        { a: "russia", b: "china", value: 1 }
      ],
      order: ["usa", "china", "russia", "japan", "germany", "britain", "france", "india", "italy", "gulf", "scandinavia", "latins", "austral", "balkans", "maghreb", "sahel"],
      successors: {
        usa: "usa",
        britain: "britain",
        france: "france",
        germany: "germany",
        italy: "italy",
        japan: "japan",
        russia: "russia",
        china: "china",
        india: "india",
        scandinavia: "scandinavia",
        balkans: "balkans",
        latins: "latins",
        gulf: "egypt",
        maghreb: "egypt",
        austral: "austral",
        sahel: "sahel"
      }
    },
    "2020": {
      id: "2020",
      name: "The Long Shutdown",
      startYear: 2020,
      endYear: 2026,
      units: ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"],
      rails: true,
      next: "2045",
      political: "Fictional alternate history. A made-up global shutdown closes major shipping lanes. Trade, port access, supply, and diplomatic pressure are the crisis. The Northern Compact and the Meridian Compact are invented alignments for this scenario. This is not a record of any real war in 2020, and it is not a record of any real shutdown. Nobody starts at war. It is not the 2045 Lattice War.",
      techNote: "Trade shock. A shut sea lane is not a supply path, and each supplied end loses 1 industry until that lane is escorted or reopened. Land borders stay open. Attacks have no extra bonus.",
      combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
      disruptions: [
        { a: "north-america", b: "british-isles", name: "North Atlantic lane", reason: "Fictional shutdown. Container and tanker traffic across the North Atlantic is held in port." },
        { a: "british-isles", b: "oceania", name: "Cape route", reason: "Fictional shutdown. The long sea route south from the British Isles is closed to ordinary shipping." },
        { a: "italy", b: "north-africa", name: "Mediterranean lane", reason: "Fictional shutdown. Traffic between Italy and North Africa is stopped." },
        { a: "india", b: "oceania", name: "Indian Ocean lane", reason: "Fictional shutdown. The Indian Ocean shipping lane is closed." },
        { a: "china", b: "japan", name: "East Asian lane", reason: "Fictional shutdown. Shipping between East Asia and Japan is stopped." }
      ],
      factions: [
        { id: "northern", name: "Northern Compact", war: false, color: "#24556e" },
        { id: "meridian", name: "Meridian Compact", war: false, color: "#8a3d45" },
        { id: "neutral", name: "Non-aligned", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "usa", name: "United States", factionId: "northern", capital: "north-america", profile: "expansionist", loyalty: 4, accent: "#3d6d78" }),
        country({ id: "britain", name: "United Kingdom", factionId: "northern", capital: "british-isles", profile: "defensive", loyalty: 4, accent: "#3e6a8a" }),
        country({ id: "france", name: "France", factionId: "northern", capital: "france", profile: "defensive", loyalty: 4, accent: "#4f7d78" }),
        country({ id: "germany", name: "Germany", factionId: "northern", capital: "germany", profile: "industrial", loyalty: 4, accent: "#6d7c88" }),
        country({ id: "japan", name: "Japan", factionId: "northern", capital: "japan", profile: "expansionist", loyalty: 3, accent: "#35586a" }),
        country({ id: "russia", name: "Russian Federation", factionId: "meridian", capital: "russia", profile: "expansionist", loyalty: 4, accent: "#8d4d55" }),
        country({ id: "china", name: "China", factionId: "meridian", capital: "china", profile: "opportunistic", loyalty: 4, accent: "#a45a48" }),
        country({ id: "india", name: "India", factionId: "neutral", capital: "india", profile: "defensive", loyalty: 4, accent: "#6e8f62" }),
        country({ id: "italy", name: "Italy", factionId: "neutral", capital: "italy", profile: "diplomatic", loyalty: 2, accent: "#8a7344" }),
        country({ id: "balkans", name: "Balkan Compact", factionId: "neutral", capital: "balkans", profile: "diplomatic", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "egypt", name: "Egypt", factionId: "neutral", capital: "middle-east", profile: "opportunistic", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "sahel", name: "Sahel Compact", factionId: "neutral", capital: "subsahara", profile: "diplomatic", loyalty: 3, accent: "#b08948" }),
        country({ id: "scandinavia", name: "Scandinavian Compact", factionId: "neutral", capital: "scandinavia", profile: "defensive", loyalty: 4, accent: "#6d7c88" }),
        country({ id: "latins", name: "Latin Republics", factionId: "neutral", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#6e8f62" }),
        country({ id: "austral", name: "Austral Compact", factionId: "neutral", capital: "oceania", profile: "industrial", loyalty: 3, accent: "#4f7d78" })
      ],
      territories: {
        "north-america": { owner: "usa", units: { armour: 1, fighter: 1, destroyer: 1 }, forces: 7, defence: 1, production: 6, strategic: 8 },
        "latin-america": { owner: "latins", units: { infantry: 1 }, forces: 1, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "britain", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 3, strategic: 7 },
        "scandinavia": { owner: "scandinavia", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "france", units: { infantry: 1, artillery: 1 }, forces: 3, defence: 1, production: 3, strategic: 7 },
        "germany": { owner: "germany", units: { armour: 1, infantry: 1 }, forces: 4, defence: 1, production: 4, strategic: 8 },
        "italy": { owner: "italy", units: { infantry: 1, destroyer: 1 }, forces: 3, defence: 0, production: 2, strategic: 5 },
        "balkans": { owner: "balkans", units: { infantry: 1 }, forces: 1, defence: 1, production: 2, strategic: 5 },
        "russia": { owner: "russia", units: { armour: 1, artillery: 1, fighter: 1 }, forces: 7, defence: 1, production: 5, strategic: 9 },
        "north-africa": { owner: "egypt", units: { infantry: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "subsahara": { owner: "sahel", units: { infantry: 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
        "middle-east": { owner: "egypt", units: { artillery: 1 }, forces: 2, defence: 1, production: 2, strategic: 6 },
        "india": { owner: "india", units: { infantry: 1, artillery: 1, destroyer: 1 }, forces: 5, defence: 1, production: 3, strategic: 7 },
        "china": { owner: "china", units: { armour: 1, fighter: 1 }, forces: 5, defence: 1, production: 4, strategic: 8 },
        "japan": { owner: "japan", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 3, strategic: 6 },
        "oceania": { owner: "austral", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 5 }
      },
      relationOverrides: [],
      order: ["usa", "russia", "china", "germany", "japan", "britain", "france", "india", "egypt", "italy", "balkans", "sahel", "austral", "scandinavia", "latins"],
      successors: {
        usa: "nac",
        britain: "europa",
        france: "europa",
        germany: "europa",
        japan: "eastasia",
        russia: "eurasia",
        china: "eastasia",
        india: "india",
        italy: "med",
        balkans: "med",
        egypt: "nile",
        sahel: "sahel",
        scandinavia: "europa",
        latins: "andes",
        austral: "austral"
      }
    },
    "2045": {
      id: "2045",
      name: "The Lattice War",
      startYear: 2045,
      endYear: 2052,
      units: ["infantry", "artillery", "armour", "fighter", "bomber", "transport", "submarine", "destroyer", "carrier", "battleship"],
      rails: true,
      next: null,
      political: "The Atlantic Accord and the Meridian Pact are hostile. Six compacts remain non-aligned and can change the war by allegiance. Precision fires favour the attacker and blunt forts.",
      techNote: "Precision fires. Attacks gain +1. Fortifications count at half, rounded down.",
      combat: { attackerBonus: 1, massAttackAt: null, massAttackBonus: 0, fortFactor: 0.5, capitalBonus: 1, oosPenalty: 1 },
      factions: [
        { id: "atlantic", name: "Atlantic Accord", war: true, color: "#24556e" },
        { id: "meridian", name: "Meridian Pact", war: true, color: "#8a3d45" },
        { id: "neutral", name: "Non-Aligned", war: false, color: "#8d7440" }
      ],
      countries: [
        country({ id: "eurasia", name: "Eurasian Directorate", factionId: "meridian", capital: "russia", profile: "expansionist", loyalty: 4, accent: "#8d4d55" }),
        country({ id: "eastasia", name: "East Asian Combine", factionId: "meridian", capital: "china", profile: "industrial", loyalty: 4, accent: "#a45a48" }),
        country({ id: "nac", name: "North American Commonwealth", factionId: "atlantic", capital: "north-america", profile: "industrial", loyalty: 4, accent: "#3d6d78" }),
        country({ id: "europa", name: "European Federation", factionId: "atlantic", capital: "france", profile: "defensive", loyalty: 4, accent: "#3e6280" }),
        country({ id: "med", name: "Mediterranean League", factionId: "neutral", capital: "italy", profile: "diplomatic", loyalty: 2, accent: "#8a7344" }),
        country({ id: "nile", name: "Nile-Levant Compact", factionId: "neutral", capital: "middle-east", profile: "opportunistic", loyalty: 3, accent: "#a06b3e" }),
        country({ id: "india", name: "Subcontinent Union", factionId: "neutral", capital: "india", profile: "defensive", loyalty: 4, accent: "#6e8f62" }),
        country({ id: "austral", name: "Austral Coalition", factionId: "neutral", capital: "oceania", profile: "industrial", loyalty: 3, accent: "#4f7d78" }),
        country({ id: "sahel", name: "Southern Accord", factionId: "neutral", capital: "subsahara", profile: "diplomatic", loyalty: 3, accent: "#b08948" }),
        country({ id: "andes", name: "Andean Compact", factionId: "neutral", capital: "latin-america", profile: "diplomatic", loyalty: 3, accent: "#5d6e4a" })
      ],
      territories: {
        "north-america": { owner: "nac", units: { fighter: 1, transport: 1, destroyer: 1 }, forces: 5, defence: 1, production: 6, strategic: 8 },
        "latin-america": { owner: "andes", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 4 },
        "british-isles": { owner: "europa", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 6 },
        "scandinavia": { owner: "europa", units: { transport: 1 }, forces: 1, defence: 1, production: 2, strategic: 4 },
        "france": { owner: "europa", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 8 },
        "germany": { owner: "europa", units: { armour: 1 }, forces: 3, defence: 1, production: 4, strategic: 7 },
        "italy": { owner: "med", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 5 },
        "balkans": { owner: "med", units: { artillery: 1 }, forces: 2, defence: 1, production: 2, strategic: 5 },
        "russia": { owner: "eurasia", units: { artillery: 1, fighter: 1, destroyer: 1 }, forces: 6, defence: 1, production: 5, strategic: 9 },
        "north-africa": { owner: "nile", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 5 },
        "subsahara": { owner: "sahel", units: { destroyer: 1 }, forces: 2, defence: 0, production: 2, strategic: 4 },
        "middle-east": { owner: "nile", units: { artillery: 1 }, forces: 2, defence: 1, production: 2, strategic: 6 },
        "india": { owner: "india", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 7 },
        "china": { owner: "eastasia", units: { fighter: 1, destroyer: 1 }, forces: 4, defence: 1, production: 4, strategic: 8 },
        "japan": { owner: "eastasia", units: { transport: 1, destroyer: 1 }, forces: 3, defence: 1, production: 3, strategic: 6 },
        "oceania": { owner: "austral", units: { destroyer: 1 }, forces: 2, defence: 1, production: 2, strategic: 5 }
      },
      relationOverrides: [],
      order: ["eurasia", "eastasia", "nac", "europa", "med", "nile", "india", "austral", "sahel", "andes"],
      successors: {}
    },
  };

  ERAS["1588"] = campaigns.armada;
  ERAS["1775"] = campaigns.colonies;
  ERAS["1947"].board = campaigns.vietnamBoard;
  ERAS["1947"].territories.vietnam = campaigns.vietnamTerritory;
  ERAS["1947"].territories.hanoi = { owner: "vietminh", units: { infantry: 2 }, forces: 2, defence: 1, production: 1, strategic: 2 };
  ERAS["1947"].territories.saigon = { owner: "france", units: { infantry: 1 }, forces: 1, defence: 1, production: 1, strategic: 2 };
  ERAS["1947"].factions.push({ id: "local", name: "Local forces", war: false, color: "#6b4a32" });
  ERAS["1947"].countries.push({ id: "vietminh", name: "Viet Minh", factionId: "local", capital: "hanoi", profile: "defensive", loyalty: 4, accent: "#6b4a32" });
  ERAS["1947"].order.splice(ERAS["1947"].order.indexOf("france") + 1, 0, "vietminh");
  ERAS["1947"].relationOverrides = (ERAS["1947"].relationOverrides || []).concat([{ a: "france", b: "vietminh", value: -2 }]);
  ERAS["1947"].events = chronicle.indochinaEvents;
  ERAS["1947"].sources = (ERAS["1947"].sources || []).concat(campaigns.vietnamSources).concat([
    "Office of the Historian, Dien Bien Phu and the Fall of French Indochina, 1954: after the 1946 talks failed, general war broke out in northern Vietnam between French troops and the Viet Minh. American combat troops were not committed in that war. https://history.state.gov/milestones/1953-1960/dien-bien-phu"
  ]);
  ERAS["1947"].limits = (ERAS["1947"].limits ? ERAS["1947"].limits + " " : "") + campaigns.vietnamLimits;
  ERAS["1863"] = chronicle.gettysburg;

  // Schematic sectors and game turns. Each operation adds one row.
  const operations = [
    ["gravelines","Spanish Armada · Gravelines",1588,3,"strait",0.1,50.52,0.54,["Spanish rear","Armada","Gravelines roads","Calais roads","Channel squadron"],{"galleon":6},{"galleon":4},"August 1588 · English fireships have scattered the Armada off Calais. Regroup the Spanish ships or keep them apart.","Spanish Armada","English Fleet","https://www.rmg.co.uk/collections/objects/rmgc-object-11755"],
    ["trafalgar","Trafalgar",1805,3,"ocean",-8.2,35.77,0.53,["Weather column","Lee column","Allied centre","Van","Rear guard"],{"ship-of-the-line":4,"frigate":2},{"ship-of-the-line":3},"21 October 1805 · Nelson attacks in two columns. Break the Franco-Spanish line or reinforce its centre.","Royal Navy","Franco-Spanish Fleet","https://www.rmg.co.uk/stories/maritime-history/battle-trafalgar-background"],
    ["jutland","Jutland",1916,2,"ocean",4.3,56.55,1,["German battle line","Scouting force","Skagerrak approach","Battlecruisers","Grand Fleet"],{"battleship":3,"destroyer":4},{"battleship":3,"destroyer":2},"31 May–1 June 1916 · German and British battle fleets meet in the North Sea. Force a passage before darkness.","High Seas Fleet","Grand Fleet","https://www.history.navy.mil/research/library/online-reading-room/title-list-alphabetically/b/battle-jutland-war-game.html"],
    ["coral","Coral Sea",1942,4,"islands",152.5,-14,2,["Invasion convoy","Covering force","Moresby approach","Allied screen","Task Force 17"],{"carrier":2,"destroyer":4,"transport":2},{"carrier":2,"destroyer":2},"May 1942 · Japan advances towards Port Moresby. Keep the approaches open for the convoy or turn it back.","Japanese Navy","Allied Fleet","https://www.history.navy.mil/browse-by-topic/wars-conflicts-and-operations/world-war-ii/1942/battle-of-coral-sea.html"],
    ["midway","Midway",1942,3,"ocean",-179.8,29,0.85,["Main body","Strike force","Midway approaches","Task Force 17","Task Force 16"],{"carrier":4,"destroyer":3},{"carrier":3,"destroyer":2},"June 1942 · Japan’s carrier force approaches Midway. Concentrate your flight decks or split the escort to cover the flank.","Japanese Navy","US Navy","https://www.history.navy.mil/about-us/leadership/director/directors-corner/h-grams/h-gram-006/h-006-1.html"],
    ["solomons","Eastern Solomons",1942,3,"islands",161,-9.6,1.55,["Troop convoy","Carrier group","Guadalcanal route","Allied screen","US carriers"],{"carrier":2,"destroyer":3,"transport":2},{"carrier":2,"destroyer":3},"August 1942 · A Japanese reinforcement convoy is bound for Guadalcanal. Contest the sea lane east of the islands.","Japanese Navy","US Navy","https://www.history.navy.mil/content/history/nhhc/research/library/online-reading-room/title-list-alphabetically/b/battle-savo-island.html"],
    ["marianas","Philippine Sea",1944,2,"ocean",135,14,2.3,["Mobile Fleet","Vanguard","Saipan approaches","Picket line","Task Force 58"],{"carrier":3,"battleship":1,"destroyer":3},{"carrier":4,"destroyer":3},"19–20 June 1944 · US forces are landing on Saipan. Break through their carrier screen or protect the invasion fleet.","Japanese Navy","US Navy","https://www.history.navy.mil/research/library/online-reading-room/title-list-alphabetically/i/interrogations-japanese-officials-voli.html"],
    ["leyte","Leyte Gulf · Samar",1944,3,"strait",126.1,12.3,0.65,["Centre Force","Surface raiders","Samar waters","Escort screen","Landing fleet"],{"battleship":3,"destroyer":2},{"carrier":2,"destroyer":4},"25 October 1944 · Kurita’s ships confront US escort carriers off Samar. Drive towards the transports or shield the gulf.","Japanese Navy","US Navy","https://www.history.navy.mil/content/history/nhhc/about-us/leadership/director/directors-corner/h-grams/h-gram-038/h-038-1.html"]
  ];
  for(const [id,name,year,days,terrain,lon,lat,step,names,attack,defend,brief,left,right,source] of operations){
    const naval=true;
    const reserve=year===1588?{galleon:2}:year===1805?{frigate:2}:{destroyer:2};
    const keys=["westHQ","approach","prize","flank","eastHQ"];
    const areas={}, territories={},capitals={};
    for(const key of load("./map","FLMap").ids) territories[key]={owner:"open",units:{},forces:0,production:0,defence:0,strategic:0};
    keys.forEach((key,i)=>{
      const x=lon+[0,1,2,2,3][i]*step, y=lat+[0,.28,.45,-.65,0][i]*step;
      areas[key]={name:names[i],kind:naval?"sea":"land",lon:x,lat:y,mark:step*3.6};
      const owner=i<2?"west":"east";
      const units={...([reserve,attack,defend,reserve,reserve][i])};
      if(id==="leyte" && i===4) units.transport=2;
      territories[key]={owner,units,forces:load("./units","FLUnits").strengthOf(units),production:i===0||i===4?3:1,defence:i===2&&!naval?1:0,strategic:i===2?3:1};
      if(i===0||i===4) capitals[owner]={city:names[i],lon:x,lat:y};
    });
    const objective="Hold "+names[2]+" at the end of day "+days+".";
    const sides=["west","east"];
    const factions=sides.map((side,i)=>({id:side,name:i?right:left,war:true,color:i?"#ac4c37":"#376aa1"}));
    const countries=factions.map((f,i)=>({id:f.id,name:f.name,factionId:f.id,capital:f.id+"HQ",profile:i?"defensive":"offensive",loyalty:4,accent:f.color}));
    const template=chronicle.gettysburg;
    const edges=[[0,1],[1,2],[2,4],[3,4],[2,3]];
    if(["coral","midway","trafalgar","leyte"].includes(id)) edges.push([1,3]);
    ERAS[id]={id,name,kind:"battle",startYear:year,endYear:year,fixedSeason:year===1805||id==="leyte"?2:id==="coral"?0:1,battleDays:days,
      terrain,units:[...new Set([...(id==="leyte"?["transport"]:[]),...Object.keys(attack),...Object.keys(defend),...Object.keys(reserve)])],
      rails:false,next:({coral:"midway",midway:"solomons",solomons:"marianas",marianas:"leyte"})[id]||null,
      political:brief+" "+objective,techNote:"Fleet action · One round represents a tactical watch. Carrier counters include their air groups.",
      combat:{...template.combat},objectives:{text:objective,decide:"prize",watch:["prize","approach","flank","westHQ","eastHQ"]},
      factions:[...factions,{...template.factions[2]}],countries:[...countries,{...template.countries[2]}],
      board:{overlay:true,replace:[],places:{},areas,links:edges.map(([a,b])=>[keys[a],keys[b],naval]),capitals,ports:{},frame:keys},
      opening:{open:"dormant"},order:[...sides,"open"],successors:{west:"west",east:"east"},sources:[source],limits:"Historical setting, schematic positions, game strengths and objectives. Each day represents a tactical watch.",territories};
  }

  const api = { ERAS: ERAS, LIBRARY: chronicle.library };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLEras = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
