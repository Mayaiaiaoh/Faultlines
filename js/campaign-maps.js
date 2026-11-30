(function (g) {
  "use strict";

  // Political layers for campaigns that share the Natural Earth coastline.
  // Country outlines are public-domain Natural Earth admin-0 polygons already
  // in js/geography.js. They are modern coasts, not reconstructed frontiers.
  // Sea zones are schematic areas anchored at real coordinates in the same
  // Web Mercator projection. City positions are WGS84, the same method as
  // js/seats.js, and are checked against those coastlines.

  function blank(owner) {
    return { owner: owner, units: {}, forces: 0, defence: 0, production: 0, strategic: 1 };
  }

  const armada = {
    id: "1588",
    name: "The Armada",
    startYear: 1588,
    endYear: 1588,
    next: "1775",
    units: ["tercio", "cannon", "galleon", "transport"],
    rails: false,
    sources: [
      "Calendar of State Papers, Simancas, vol. 4, 1–5 April 1588: Philip II's instructions to the Duke of Medina Sidonia to sail the Armada from Lisbon into the Channel as far as Cape Margate and join the Duke of Parma. https://www.british-history.ac.uk/cal-state-papers/simancas/vol4/pp243-262",
      "Calendar of State Papers, Simancas, vol. 4, May 1588: a summary of the vessels collected at Lisbon under Medina Sidonia. The pieces on this board are not that list. https://www.british-history.ac.uk/cal-state-papers/simancas/vol4/pp275-286",
      "The Royal Household, James VI and I: king of Scotland from 1567 and of England and Ireland from 1603. https://www.royal.uk/james-vi-and-i-r-1567-1625",
      "Natural Earth 1:10m admin-0 countries, public domain. Spain, Portugal, France, Belgium, the Netherlands, Ireland, and the United Kingdom are separate outlines in that dataset. https://www.naturalearthdata.com/"
    ],
    limits: "The coastline is the shared Natural Earth map, public domain, in the same projection as the other scenarios. The political layer groups those modern outlines. It is not a surveyed 1588 frontier. The United Kingdom is one outline, so England and Scotland are not cut apart; Scotland was a separate kingdom under James VI, and this board does not invent that border. Gibraltar's modern outline is grouped with Spain; an Anglo-Dutch force took Gibraltar in 1704. Andorra, Monaco, and Luxembourg are grouped with France, and Switzerland with Central Europe, so those small outlines are not left as a second France. That grouping is not a claim they were French or Habsburg. Italy is the modern Italian outline and is not assigned, because Spanish Naples is not separated in this data. Belgium and the Netherlands stand in for the Spanish Netherlands; the modern border is not the 1588 border. Portugal remains a separate territory under the Spanish monarchy. Latin America, North America, and the other coarse theatres stay on the map and are unassigned, because this start does not give them to a European seat. Sea zones are schematic areas at real coordinates, not maritime boundaries. Fleet counts are game pieces, not the Lisbon list.",
    political: "England and the Spanish monarchy are at war. In April 1588 Philip II instructed Medina Sidonia to take the fleet from Lisbon into the Channel and join Parma. France is not a belligerent. The rest of the world stays on the same map and is not part of this war.",
    techNote: "Galleons and transports use the sea zones on the shared map. A hostile fleet in a sea zone blockades each adjacent port: that port loses 1 production and cannot refit ships until the zone is cleared. Open water can be entered without a battle. A transport can land troops on a coast. Fleet battles use the same dice. There are no aircraft, carriers, submarines, or railways.",
    combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
    factions: [
      { id: "spain", name: "Spanish Monarchy", war: true, color: "#8a3530" },
      { id: "england", name: "England", war: true, color: "#2c4c7c" },
      { id: "other", name: "Other powers", war: false, color: "#8d7440" }
    ],
    opening: { open: "dormant" },
    countries: [
      { id: "england", name: "England", factionId: "england", capital: "england", profile: "industrial", loyalty: 4, accent: "#3e6a8a" },
      { id: "spain", name: "Spanish Monarchy", factionId: "spain", capital: "spain", profile: "expansionist", loyalty: 4, accent: "#a6543c" },
      { id: "france", name: "France", factionId: "other", capital: "france", profile: "diplomatic", loyalty: 3, accent: "#4f7d78" },
      { id: "open", name: "Unassigned", factionId: "other", capital: "channel", profile: "defensive", loyalty: 1, accent: "#6a8ea3", seat: false }
    ],
    board: {
      overlay: true,
      replace: ["france", "british-isles"],
      frame: ["england", "ireland", "spain", "portugal", "france", "flanders", "channel", "biscay", "north-sea", "atlantic"],
      places: {
        Spain: "spain",
        Portugal: "portugal",
        France: "france",
        Belgium: "flanders",
        Netherlands: "flanders",
        Gibraltar: "spain",
        Andorra: "france",
        Luxembourg: "france",
        Monaco: "france",
        Switzerland: "germany",
        "United Kingdom": "england",
        Ireland: "ireland",
        Guernsey: "england",
        Jersey: "england",
        "Isle of Man": "england"
      },
      areas: {
        england: { name: "England", kind: "land", lon: -0.128, lat: 51.507 },
        ireland: { name: "Ireland", kind: "land", lon: -6.26, lat: 53.35 },
        spain: { name: "Spain", kind: "land", lon: -3.704, lat: 40.417 },
        portugal: { name: "Portugal", kind: "land", lon: -9.139, lat: 38.722 },
        france: { name: "France", kind: "land", lon: 2.352, lat: 48.857 },
        flanders: { name: "Spanish Netherlands", kind: "land", lon: 4.402, lat: 51.219 },
        channel: { name: "English Channel", kind: "sea", lon: -1.5, lat: 50.2 },
        "north-sea": { name: "North Sea", kind: "sea", lon: 3.2, lat: 56.0 },
        biscay: { name: "Bay of Biscay", kind: "sea", lon: -4.5, lat: 45.2 },
        atlantic: { name: "Atlantic approaches", kind: "sea", lon: -12.0, lat: 40.0 },
        "irish-sea": { name: "Irish Sea", kind: "sea", lon: -5.2, lat: 53.5 },
        mediterranean: { name: "Western Mediterranean", kind: "sea", lon: 4.0, lat: 40.2 }
      },
      links: [
        ["england", "channel", true], ["england", "north-sea", true], ["england", "irish-sea", true],
        ["england", "scandinavia", true], ["england", "north-africa", true], ["england", "oceania", true], ["england", "north-america", true],
        ["ireland", "irish-sea", true], ["ireland", "atlantic", true],
        ["flanders", "channel", true], ["flanders", "north-sea", true], ["flanders", "france", false], ["flanders", "germany", false],
        ["france", "channel", true], ["france", "biscay", true], ["france", "spain", false], ["france", "germany", false], ["france", "italy", false],
        ["spain", "portugal", false], ["spain", "biscay", true], ["spain", "atlantic", true], ["spain", "mediterranean", true], ["spain", "north-africa", true],
        ["portugal", "atlantic", true], ["portugal", "biscay", true],
        ["italy", "mediterranean", true], ["mediterranean", "north-africa", true], ["atlantic", "latin-america", true], ["atlantic", "subsahara", true],
        ["atlantic", "biscay", true], ["atlantic", "irish-sea", true], ["irish-sea", "channel", true],
        ["channel", "north-sea", true], ["channel", "biscay", true], ["biscay", "mediterranean", true]
      ],
      ports: {
        london: { city: "London", territory: "england", sea: "channel", lon: -0.128, lat: 51.507, note: "London is the capital. Plymouth and the Downs also held ships. This marker is the English coast." },
        portugal: { city: "Lisbon", territory: "portugal", sea: "atlantic", lon: -9.139, lat: 38.722, note: "The April 1588 instructions send the fleet out from Lisbon." },
        cadiz: { city: "Cadiz", territory: "spain", sea: "atlantic", lon: -6.288, lat: 36.527, note: "Cadiz marks the Spanish Atlantic coast. Madrid is inland." },
        flanders: { city: "Antwerp", territory: "flanders", sea: "north-sea", lon: 4.402, lat: 51.219, note: "Antwerp marks the Spanish Netherlands, where Parma's army was to be joined. The embarkation coast was wider than the city." },
        calais: { city: "Calais", territory: "france", sea: "channel", lon: 1.858, lat: 50.951, note: "Calais was French. France is not a belligerent at this start." },
        dublin: { city: "Dublin", territory: "ireland", sea: "irish-sea", lon: -6.26, lat: 53.35, note: "Dublin marks English administration in Ireland. That control was contested." }
      },
      capitals: {
        england: { city: "London", lon: -0.128, lat: 51.507 },
        spain: { city: "Madrid", lon: -3.704, lat: 40.417 },
        france: { city: "Paris", lon: 2.352, lat: 48.857 }
      }
    },
    relationOverrides: [],
    order: ["england", "spain", "france", "open"],
    successors: { england: "britain", france: "france", spain: "spain" }
  };

  armada.territories = {
    england: { owner: "england", units: { tercio: 2, cannon: 1, galleon: 2 }, forces: 12, defence: 1, production: 4, strategic: 7 },
    ireland: { owner: "england", units: { tercio: 1 }, forces: 2, defence: 0, production: 1, strategic: 3 },
    france: { owner: "france", units: { tercio: 2, cannon: 1, galleon: 1 }, forces: 9, defence: 1, production: 4, strategic: 7 },
    flanders: { owner: "spain", units: { tercio: 3, cannon: 1 }, forces: 8, defence: 1, production: 3, strategic: 7 },
    spain: { owner: "spain", units: { tercio: 2, cannon: 1 }, forces: 6, defence: 1, production: 4, strategic: 8 },
    portugal: { owner: "spain", units: { tercio: 1, galleon: 4, transport: 2 }, forces: 16, defence: 1, production: 3, strategic: 8 },
    channel: { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 3 },
    "north-sea": { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    biscay: { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    atlantic: { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    "irish-sea": { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    mediterranean: { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 }
  };
  ["north-america", "latin-america", "scandinavia", "germany", "italy", "balkans", "russia", "north-africa", "subsahara", "middle-east", "india", "china", "japan", "oceania"].forEach(function (id) {
    armada.territories[id] = blank("open");
  });

  const colonies = {
    id: "1775",
    name: "The Thirteen Colonies",
    startYear: 1775,
    endYear: 1783,
    next: null,
    units: ["line-infantry", "cannon", "frigate", "ship-of-the-line", "transport"],
    rails: false,
    sources: [
      "Office of the Historian, The Continental Congress. The Second Congress was the wartime body; the French alliance came later. https://history.state.gov/milestones/1776-1783/continental-congress",
      "National Archives, Treaty of Alliance with France, 6 February 1778. https://www.archives.gov/milestone-documents/treaty-of-alliance-with-france",
      "Office of the Historian, The French Alliance: Spain entered the war on 21 June 1779. https://history.state.gov/milestones/1776-1783/french-alliance",
      "National Archives, Treaty of Paris, 3 September 1783. https://www.archives.gov/milestone-documents/treaty-of-paris",
      "Avalon Project, Quebec Act, 1774. Quebec was a British province and was not one of the thirteen colonies. https://avalon.law.yale.edu/18th_century/quebec_act_1774.asp",
      "Natural Earth 1:10m admin-0 countries, public domain. The United States, Canada, Cuba, and the named Caribbean islands are separate outlines. The dataset has no colonial provinces. https://www.naturalearthdata.com/"
    ],
    limits: "The coastline is the shared Natural Earth map, not a 1775 survey. The United States outline is one polygon, so New England, the middle colonies, and the Chesapeake are not cut into separate borders. Their forces sit on that one outline, named for the middle colonies, and Philadelphia is marked at its real position. The outline is larger than the thirteen colonies. Canada uses the modern Canadian outline, which is larger than Quebec and Nova Scotia; Greenland is grouped with it because the dataset has no 1774 Quebec boundary. Cuba and Puerto Rico are Spain's. Jamaica, the Bahamas, Barbados, and Trinidad and Tobago mark a British West Indian presence and are not one colony. Haiti's modern outline stands in for Saint-Domingue. The mainland of Latin America stays unassigned, because Brazil was Portuguese and the dataset does not split it from New Spain. Portugal and the Low Countries are drawn and unassigned. Gibraltar's outline is British. Sea zones are schematic areas at real coordinates. France and Spain are not belligerents at this 1775 start. Fleet counts are game pieces, not a 1775 navy list.",
    political: "Great Britain and the Continental Congress are at war. France is not a belligerent at this start: the Treaty of Alliance is 6 February 1778. Spain's entry on 21 June 1779 and the Treaty of Paris on 3 September 1783 are later, and are not already in force. The rest of the world stays on the same map.",
    techNote: "Frigates, ships of the line, and transports use the sea zones on the shared map. A hostile fleet in a sea zone blockades each adjacent port: that port loses 1 production and cannot refit ships until the zone is cleared. Open water can be entered without a battle. A transport can land troops on a coast. Fleet battles use the same dice. There are no aircraft, carriers, submarines, or railways.",
    combat: { attackerBonus: 0, massAttackAt: null, massAttackBonus: 0, fortFactor: 1, capitalBonus: 1, oosPenalty: 1 },
    factions: [
      { id: "congress", name: "Continental Congress", war: true, color: "#3d6a4a" },
      { id: "britain", name: "Great Britain", war: true, color: "#2c4c7c" },
      { id: "other", name: "Other powers", war: false, color: "#8d7440" }
    ],
    opening: { open: "dormant" },
    countries: [
      { id: "america", name: "Continental Congress", factionId: "congress", capital: "mid-atlantic", profile: "defensive", loyalty: 3, accent: "#5d6e4a" },
      { id: "britain", name: "Great Britain", factionId: "britain", capital: "britain", profile: "industrial", loyalty: 4, accent: "#3e6a8a" },
      { id: "france", name: "France", factionId: "other", capital: "france", profile: "diplomatic", loyalty: 4, accent: "#4f7d78" },
      { id: "spain", name: "Spain", factionId: "other", capital: "spain", profile: "defensive", loyalty: 3, accent: "#a6543c" },
      { id: "open", name: "Unassigned", factionId: "other", capital: "european-waters", profile: "defensive", loyalty: 1, accent: "#6a8ea3", seat: false }
    ],
    board: {
      overlay: true,
      replace: ["france", "british-isles", "north-america"],
      frame: ["mid-atlantic", "canada", "cuba", "west-indies", "britain", "france", "spain", "american-coast", "north-atlantic", "caribbean", "european-waters"],
      places: {
        "United States of America": "mid-atlantic",
        Canada: "canada",
        Greenland: "canada",
        Bermuda: "britain",
        "St. Pierre and Miquelon": "france",
        Cuba: "cuba",
        "Puerto Rico": "cuba",
        Jamaica: "west-indies",
        Bahamas: "west-indies",
        Barbados: "west-indies",
        "Trinidad and Tobago": "west-indies",
        Haiti: "france",
        "United Kingdom": "britain",
        Ireland: "ireland",
        Guernsey: "britain",
        Jersey: "britain",
        "Isle of Man": "britain",
        Spain: "spain",
        Portugal: "portugal",
        France: "france",
        Belgium: "flanders",
        Netherlands: "flanders",
        Gibraltar: "britain",
        Andorra: "france",
        Luxembourg: "france",
        Monaco: "france",
        Switzerland: "germany"
      },
      areas: {
        "mid-atlantic": { name: "Middle colonies", kind: "land", lon: -75.165, lat: 39.953 },
        canada: { name: "Canada", kind: "land", lon: -63.575, lat: 44.648 },
        "west-indies": { name: "West Indies", kind: "land", lon: -76.793, lat: 17.971 },
        cuba: { name: "Cuba", kind: "land", lon: -82.367, lat: 23.113 },
        britain: { name: "Great Britain", kind: "land", lon: -0.128, lat: 51.507 },
        ireland: { name: "Ireland", kind: "land", lon: -6.26, lat: 53.35 },
        france: { name: "France", kind: "land", lon: 2.352, lat: 48.857 },
        spain: { name: "Spain", kind: "land", lon: -3.704, lat: 40.417 },
        portugal: { name: "Portugal", kind: "land", lon: -9.139, lat: 38.722 },
        flanders: { name: "Low Countries", kind: "land", lon: 4.402, lat: 51.219 },
        "american-coast": { name: "American seaboard", kind: "sea", lon: -74.0, lat: 38.0 },
        "north-atlantic": { name: "North Atlantic", kind: "sea", lon: -40.0, lat: 45.0 },
        caribbean: { name: "Caribbean", kind: "sea", lon: -75.0, lat: 18.0 },
        "european-waters": { name: "European waters", kind: "sea", lon: -8.0, lat: 48.5 }
      },
      links: [
        ["mid-atlantic", "canada", false], ["mid-atlantic", "latin-america", false],
        ["mid-atlantic", "american-coast", true], ["canada", "american-coast", true], ["canada", "north-atlantic", true],
        ["american-coast", "north-atlantic", true], ["american-coast", "caribbean", true],
        ["cuba", "caribbean", true], ["west-indies", "caribbean", true], ["caribbean", "north-atlantic", true],
        ["north-atlantic", "european-waters", true], ["britain", "north-atlantic", true], ["britain", "european-waters", true],
        ["france", "european-waters", true], ["spain", "european-waters", true], ["france", "spain", false],
        ["spain", "portugal", false], ["france", "flanders", false], ["flanders", "germany", false], ["france", "germany", false], ["france", "italy", false],
        ["britain", "scandinavia", true], ["britain", "north-africa", true], ["britain", "oceania", true],
        ["mid-atlantic", "japan", true], ["mid-atlantic", "oceania", true], ["canada", "oceania", true]
      ],
      ports: {
        portsmouth: { city: "Portsmouth", territory: "britain", sea: "european-waters", lon: -1.093, lat: 50.819, note: "Portsmouth marks the British coast. London is the capital and is not the naval yard." },
        brest: { city: "Brest", territory: "france", sea: "european-waters", lon: -4.486, lat: 48.390, note: "Brest marks the French Atlantic coast. France is not at war in 1775." },
        cadiz: { city: "Cadiz", territory: "spain", sea: "european-waters", lon: -6.288, lat: 36.527, note: "Cadiz marks the Spanish Atlantic coast. Spain entered the war in 1779, not at this start." },
        boston: { city: "Boston", territory: "mid-atlantic", sea: "american-coast", lon: -71.059, lat: 42.360, note: "Boston marks the New England coast. The dataset does not split it from the rest of the United States outline." },
        philadelphia: { city: "Philadelphia", territory: "mid-atlantic", sea: "american-coast", lon: -75.165, lat: 39.953, note: "Philadelphia hosted the Congress. The port marker is the Delaware approach; the city is upriver. It was not a permanent capital." },
        halifax: { city: "Halifax", territory: "canada", sea: "north-atlantic", lon: -63.575, lat: 44.648, note: "Halifax marks a British Atlantic port. The land outline is modern Canada, larger than Quebec and Nova Scotia." },
        kingston: { city: "Kingston", territory: "west-indies", sea: "caribbean", lon: -76.793, lat: 17.971, note: "Kingston marks a British West Indian port. The area is not one colony." },
        yorktown: { city: "Yorktown", territory: "mid-atlantic", sea: "american-coast", lon: -76.509, lat: 37.239, note: "Yorktown marks the Chesapeake on the same United States outline. It is not a claim about the later siege." }
      },
      capitals: {
        america: { city: "Philadelphia", lon: -75.165, lat: 39.953 },
        britain: { city: "London", lon: -0.128, lat: 51.507 },
        france: { city: "Paris", lon: 2.352, lat: 48.857 },
        spain: { city: "Madrid", lon: -3.704, lat: 40.417 }
      }
    },
    relationOverrides: [],
    order: ["america", "britain", "france", "spain", "open"],
    successors: {}
  };

  colonies.territories = {
    "mid-atlantic": { owner: "america", units: { "line-infantry": 7, cannon: 2, frigate: 1 }, forces: 13, defence: 0, production: 7, strategic: 6 },
    canada: { owner: "britain", units: { "line-infantry": 2, frigate: 1 }, forces: 4, defence: 1, production: 2, strategic: 5 },
    "west-indies": { owner: "britain", units: { "line-infantry": 1, frigate: 1 }, forces: 3, defence: 0, production: 2, strategic: 4 },
    cuba: { owner: "spain", units: { "line-infantry": 1 }, forces: 1, defence: 0, production: 1, strategic: 4 },
    britain: { owner: "britain", units: { "line-infantry": 2, "ship-of-the-line": 2, frigate: 1, transport: 2 }, forces: 14, defence: 1, production: 5, strategic: 8 },
    ireland: { owner: "britain", units: { "line-infantry": 1 }, forces: 1, defence: 0, production: 1, strategic: 3 },
    france: { owner: "france", units: { "line-infantry": 2, cannon: 1, "ship-of-the-line": 1 }, forces: 8, defence: 1, production: 4, strategic: 7 },
    spain: { owner: "spain", units: { "line-infantry": 2, cannon: 1, "ship-of-the-line": 1, frigate: 1 }, forces: 10, defence: 1, production: 4, strategic: 7 },
    portugal: blank("open"),
    flanders: blank("open"),
    "american-coast": { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 3 },
    "north-atlantic": { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    caribbean: { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 },
    "european-waters": { owner: "open", units: {}, forces: 0, defence: 0, production: 0, strategic: 2 }
  };
  ["latin-america", "scandinavia", "germany", "italy", "balkans", "russia", "north-africa", "subsahara", "middle-east", "india", "china", "japan", "oceania"].forEach(function (id) {
    colonies.territories[id] = blank("open");
  });

  const vietnamBoard = {
    overlay: true,
    replace: [],
    places: { Vietnam: "vietnam" },
    areas: {
      vietnam: { name: "Vietnam", kind: "land", lon: 108.0, lat: 14.3, mark: 22 },
      hanoi: { name: "Hanoi", kind: "land", lon: 105.854, lat: 21.028, mark: 16 },
      saigon: { name: "Saigon", kind: "land", lon: 106.702, lat: 10.776, mark: 16 }
    },
    links: [
      ["vietnam", "china", false],
      ["vietnam", "oceania", true],
      ["vietnam", "japan", true],
      ["hanoi", "vietnam", false],
      ["hanoi", "china", false],
      ["saigon", "vietnam", false]
    ],
    ports: {},
    capitals: {}
  };

  const vietnamTerritory = { owner: "france", units: { infantry: 1 }, forces: 1, defence: 1, production: 1, strategic: 5 };
  const vietnamSources = [
    "Office of the Historian, Dien Bien Phu and the Fall of French Indochina, 1954: general war between French troops and the Viet Minh broke out in northern Vietnam after the 1946 talks failed. https://history.state.gov/milestones/1953-1960/dien-bien-phu",
    "Foreign Relations of the United States, 1948, Volume VI, Department of State Policy Statement on Indochina, 27 September 1948: since early 1947 the French had employed about 115,000 troops in Indochina. https://history.state.gov/historicaldocuments/frus1948v06/d33",
    "Natural Earth 1:10m admin-0, public domain, supplies the modern Vietnam coastline. It is not the 1947 provincial border. https://www.naturalearthdata.com/"
  ];
  const vietnamLimits = "Vietnam is split out of the Oceania and Southeast Asia theatre by its Natural Earth outline. The land link is the border with East Asia. The sea links to Japan and to the rest of Southeast Asia are schematic lanes across the South China Sea and the East China Sea, not surveyed routes. Cambodia and Laos stay in the broader theatre. Hanoi and Saigon are schematic marks at modern city coordinates, not 1947 municipal borders. The Viet Minh is a separate seat with its own forces.";

  const api = {
    armada: armada,
    colonies: colonies,
    vietnamBoard: vietnamBoard,
    vietnamTerritory: vietnamTerritory,
    vietnamSources: vietnamSources,
    vietnamLimits: vietnamLimits
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLCampaignMaps = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
