(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") return require(path);
    return g[key];
  }

  const map = load("./map", "FLMap");

  function blank(owner) {
    return { owner: owner, units: {}, forces: 0, defence: 0, production: 0, strategic: 0 };
  }

  // The shared Mercator map cannot separate Cemetery Hill from Seminary Ridge:
  // those ridges are a few kilometres apart. The playable areas are campaign
  // towns at published coordinates. The Gettysburg marker stands for the
  // battlefield the Union held on the morning of 2 July, including the town
  // and Cemetery Hill, which this projection does not split.
  const gettysburg = {
    id: "1863",
    name: "Gettysburg",
    kind: "battle",
    startYear: 1863,
    endYear: 1863,
    fixedSeason: 1,
    battleDays: 3,
    units: ["line-infantry", "cannon"],
    rails: false,
    next: null,
    political: "A standalone battle on the morning of 2 July 1863. The Army of the Potomac holds the Gettysburg battlefield and its line back toward Westminster and Frederick. The Army of Northern Virginia holds Cashtown and Chambersburg. The fight does not make either army repeat the historical result.",
    techNote: "Line and cannon. A human battle waits for the Roll dice button. The fight uses the same six phases as a campaign turn. Each full round of both seats is one battle day, and the year stays 1863.",
    combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
    objectives: {
      text: "Union objective: hold Gettysburg through day 3. Confederate objective: take Gettysburg from Cashtown. Westminster is the Union seat, so losing Gettysburg does not by itself dissolve the army.",
      decide: "gettysburg",
      watch: ["gettysburg", "cashtown", "chambersburg", "westminster", "frederick"]
    },
    factions: [
      { id: "union", name: "Union", war: true, color: "#2c4c7c" },
      { id: "confederacy", name: "Confederacy", war: true, color: "#8a3530" },
      { id: "open", name: "Outside the field", war: false, color: "#8d7440" }
    ],
    countries: [
      { id: "union", name: "Army of the Potomac", factionId: "union", capital: "westminster", profile: "defensive", loyalty: 4, accent: "#3e6a8a" },
      { id: "confederacy", name: "Army of Northern Virginia", factionId: "confederacy", capital: "chambersburg", profile: "offensive", loyalty: 4, accent: "#a6543c" },
      { id: "open", name: "Outside the field", factionId: "open", capital: "north-america", profile: "defensive", loyalty: 1, accent: "#8d7440", seat: false }
    ],
    board: {
      overlay: true,
      replace: [],
      places: {},
      areas: {
        chambersburg: { name: "Chambersburg", kind: "land", lon: -77.661, lat: 39.938, mark: 1.6 },
        cashtown: { name: "Cashtown", kind: "land", lon: -77.360, lat: 39.887, mark: 1.4 },
        gettysburg: { name: "Gettysburg", kind: "land", lon: -77.231, lat: 39.831, mark: 1.5 },
        westminster: { name: "Westminster", kind: "land", lon: -76.996, lat: 39.575, mark: 1.6 },
        frederick: { name: "Frederick", kind: "land", lon: -77.411, lat: 39.414, mark: 1.6 }
      },
      links: [
        ["chambersburg", "cashtown", false],
        ["cashtown", "gettysburg", false],
        ["gettysburg", "westminster", false],
        ["westminster", "frederick", false]
      ],
      capitals: {
        union: { city: "Westminster", lon: -76.996, lat: 39.575 },
        confederacy: { city: "Chambersburg", lon: -77.661, lat: 39.938 }
      },
      ports: {},
      frame: ["chambersburg", "cashtown", "gettysburg", "westminster", "frederick"]
    },
    opening: { open: "dormant" },
    order: ["union", "confederacy", "open"],
    successors: {},
    sources: [
      "National Park Service, Gettysburg battle detail PA002: 1–3 July 1863, Meade and Lee, Union forces engaged 83,289 and Confederate 75,054. On 1 July the Union was driven through the town to Cemetery Hill. https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=PA002",
      "National Park Service, Gettysburg Overview: on 2 July the main lines faced each other on Cemetery Ridge and Seminary Ridge. Lee attacked both flanks. The 3 July assault on the Union center was repulsed. https://www.nps.gov/gett/learn/historyculture/gettysburg-overview.htm",
      "National Park Service, Confederate Line (July 2 and 3): Seminary Ridge and Warfield Ridge were the Confederate start line. The page says Little Round Top was undefended when Longstreet's assault began. https://www.nps.gov/gett/learn/historyculture/confederate-line.htm"
    ],
    limits: "Cemetery Hill, Cemetery Ridge, and Seminary Ridge are a few kilometres apart, so this projection cannot draw them as separate territories. Gettysburg is one schematic marker at the town coordinate and stands for the battlefield the Union held on the morning of 2 July, after the retreat through the town on 1 July. Chambersburg, Cashtown, Westminster, and Frederick are schematic marks at those towns' coordinates. They are not surveyed borders, and the Natural Earth United States outline is not Pennsylvania. National Park Service forces engaged are 83,289 Union and 75,054 Confederate; the pieces here are game stands, not those headcounts. Antietam, Shiloh, Chancellorsville, Vicksburg, Chickamauga, and the Wilderness are listed and are not playable."
  };

  gettysburg.territories = {
    gettysburg: { owner: "union", units: { "line-infantry": 2, cannon: 1 }, forces: 4, defence: 1, production: 2, strategic: 2 },
    westminster: { owner: "union", units: { "line-infantry": 2 }, forces: 2, defence: 1, production: 1, strategic: 1 },
    frederick: { owner: "union", units: { "line-infantry": 1 }, forces: 1, defence: 0, production: 1, strategic: 1 },
    cashtown: { owner: "confederacy", units: { "line-infantry": 2, cannon: 1 }, forces: 4, defence: 1, production: 1, strategic: 1 },
    chambersburg: { owner: "confederacy", units: { "line-infantry": 2 }, forces: 2, defence: 1, production: 1, strategic: 1 }
  };
  map.ids.forEach(function (id) {
    gettysburg.territories[id] = blank("open");
  });

  const indochinaEvents = [
    {
      id: "indochina-1950",
      title: "Indochina, 1950",
      actor: "usa",
      earliestYear: 1950,
      latestYear: 1954,
      hold: { territory: "vietnam", owner: "france" },
      countryAlive: "vietminh",
      note: "France and the Viet Minh are already fighting. That war is a starting condition of 1947, not this decision. The United States is not at war with the Viet Minh unless it chooses to open hostilities. Choosing does not move units or roll dice.",
      expired: "The Indochina decision passed with no American choice. No aid was sent and no hostilities were opened. Direct intervention did not occur.",
      choices: [
        {
          id: "stay-out",
          label: "Do not intervene",
          detail: "No industry is spent, no unit moves, and hostilities stay closed. Later escalation is not offered.",
          flag: "stay-out",
          alternate: true,
          log: "The United States does not intervene in Indochina. No aid is sent and no hostilities are opened. This departs from the later growth of American aid and from any later commitment of combat forces."
        },
        {
          id: "aid",
          label: "Material support",
          detail: "Spend 2 industry. France gains 2 industry. No unit moves and hostilities stay closed.",
          flag: "aid",
          alternate: true,
          spendIndustry: 2,
          grantIndustry: { country: "france", amount: 2 },
          log: "The United States sends material support: 2 industry, and France receives 2 industry. No unit moves and hostilities stay closed."
        },
        {
          id: "advisers",
          label: "Advisers, not combat troops",
          detail: "Records a limited commitment. No unit moves and hostilities stay closed. French territory stays available under the existing allied-route rules.",
          flag: "advisers",
          alternate: true,
          log: "The United States chooses advisers rather than combat troops. No unit moves and hostilities stay closed. Any later movement still needs a legal route."
        },
        {
          id: "commit",
          label: "Open hostilities",
          detail: "Spend 1 influence and become hostile to the Viet Minh. No unit moves. An attack still needs a legal route and a later order.",
          flag: "commit",
          alternate: true,
          openWar: "vietminh",
          log: "The United States opens hostilities with the Viet Minh. No unit has moved. A later attack still needs a legal route, transport, and supply."
        }
      ]
    },
    {
      id: "indochina-escalation",
      title: "Indochina escalation",
      actor: "usa",
      earliestYear: 1954,
      latestYear: 1960,
      hold: { territory: "vietnam", owner: "france" },
      countryAlive: "vietminh",
      needsFlagAny: { id: "indochina-1950", values: ["aid", "advisers"] },
      note: "This decision exists only after material support or advisers. Staying out in 1950, or losing the French hold on Vietnam, means this decision is not offered. It does not fire by the calendar alone.",
      expired: "The escalation passed with no further American choice. Combat forces were not committed.",
      choices: [
        {
          id: "no-troops",
          label: "No combat troops",
          detail: "Aid or advisers can continue. Hostilities stay closed and no unit moves.",
          flag: "no-troops",
          alternate: true,
          log: "The United States refuses combat troops. The earlier aid or adviser choice stands. No unit moves and hostilities stay closed."
        },
        {
          id: "commit",
          label: "Commit combat forces",
          detail: "Spend 1 influence and open hostilities. No unit moves until a later legal order.",
          flag: "commit",
          alternate: true,
          openWar: "vietminh",
          log: "The United States commits to combat and opens hostilities with the Viet Minh. No unit has moved."
        }
      ]
    }
  ];

  const library = [
    { id: "indochina-1950", eraId: "1947", startYear: 1950, startSeason: 0, name: "Indochina decisions", playable: true, blurb: "Start the Cold War timeline in 1950 as a selectable scenario. The American choice is offered only when its conditions are met. It does not declare war by itself." },
    { id: "antietam", name: "Antietam", playable: false, blurb: "17 September 1862. Outline only. Not playable in this edition." },
    { id: "shiloh", name: "Shiloh", playable: false, blurb: "6–7 April 1862. Outline only. Not playable in this edition." },
    { id: "chancellorsville", name: "Chancellorsville", playable: false, blurb: "1–6 May 1863. Outline only. Not playable in this edition." },
    { id: "vicksburg", name: "Vicksburg", playable: false, blurb: "Siege, May–July 1863. Outline only. Not playable in this edition." },
    { id: "chickamauga", name: "Chickamauga", playable: false, blurb: "19–20 September 1863. Outline only. Not playable in this edition." },
    { id: "wilderness", name: "The Wilderness", playable: false, blurb: "5–7 May 1864. Outline only. Not playable in this edition." },
    { id: "somme", name: "The Somme", playable: false, blurb: "1916. Outline only. The 1914 campaign remains the playable World War I start." },
    { id: "normandy", name: "Normandy", playable: false, blurb: "1944. Outline only. The 1939 campaign remains the playable World War II start." },
    { id: "dien-bien-phu", name: "Dien Bien Phu", playable: false, blurb: "1954. Outline only. The playable Indochina path is the 1950 decision, not this battle." },
    { id: "hue", name: "Hue", playable: false, blurb: "1968. Outline only. Not a separate board in this edition." }
  ];

  const api = {
    gettysburg: gettysburg,
    indochinaEvents: indochinaEvents,
    library: library
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLChronicle = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
