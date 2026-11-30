(function (g) {
  "use strict";

  function load(path, key) {
    if (typeof module !== "undefined" && module.exports && typeof require === "function") return require(path);
    return g[key];
  }

  const sites = load("./sites", "FLSites");

  // WGS84 positions of the named cities. They are geographic facts, checked by
  // point-in-polygon against the Natural Earth coastlines already in this
  // project (public domain). This is not a copied gazetteer file.
  // A grouping has no single capital: the marker names one city inside the
  // theatre and says so. Where the city falls in a different theatre from the
  // scenario's capital theatre, the marker stays on the city and the
  // limitation says why. It is not moved to a theatre centroid.
  const CITY = {
    berlin: [13.405, 52.52, "Berlin"],
    vienna: [16.373, 48.208, "Vienna"],
    istanbul: [28.978, 41.008, "Istanbul"],
    london: [ -0.128, 51.507, "London"],
    paris: [2.352, 48.857, "Paris"],
    petrograd: [30.335, 59.934, "Petrograd"],
    moscow: [37.617, 55.756, "Moscow"],
    tokyo: [139.692, 35.689, "Tokyo"],
    washington: [-77.037, 38.907, "Washington"],
    rome: [12.496, 41.903, "Rome"],
    beijing: [116.407, 39.904, "Beijing"],
    chongqing: [106.551, 29.563, "Chongqing"],
    stockholm: [18.069, 59.329, "Stockholm"],
    buenos: [-58.382, -34.604, "Buenos Aires"],
    mexico: [-99.133, 19.433, "Mexico City"],
    brasilia: [-47.882, -15.794, "Brasília"],
    belgrade: [20.457, 44.787, "Belgrade"],
    bonn: [7.098, 50.737, "Bonn"],
    delhi: [77.209, 28.614, "New Delhi"],
    cairo: [31.236, 30.044, "Cairo"],
    riyadh: [46.675, 24.714, "Riyadh"],
    algiers: [3.059, 36.754, "Algiers"],
    bamako: [-8.003, 12.639, "Bamako"],
    canberra: [149.13, -35.281, "Canberra"],
    lima: [-77.043, -12.046, "Lima"],
    madrid: [-3.704, 40.417, "Madrid"],
    kyoto: [135.768, 35.012, "Kyoto"],
    agra: [78.008, 27.177, "Agra"],
    prague: [14.438, 50.076, "Prague"],
    gao: [-0.045, 16.272, "Gao"],
    philadelphia: [-75.165, 39.953, "Philadelphia"],
    hanoi: [105.854, 21.028, "Hanoi"],
    kumasi: [-1.624, 6.688, "Kumasi"],
    naples: [14.268, 40.852, "Naples"],
    petersburg: [30.335, 59.934, "Saint Petersburg"],
    edo: [139.692, 35.689, "Edo"]
  };

  const GROUP = "This seat is a grouping. The marker is one city inside the theatre, not a shared capital.";
  const FICTION = "This seat is fictional. The marker is the named city, not a historical capital.";

  function seat(cityId, gameTheatre, mapTheatre, limitation) {
    const city = CITY[cityId];
    const at = sites.project(city[0], city[1]);
    return {
      city: city[2],
      lon: city[0],
      lat: city[1],
      x: at.x,
      y: at.y,
      gameTheatre: gameTheatre,
      mapTheatre: mapTheatre,
      limitation: limitation || ""
    };
  }

  const CAPITALS = {
    "1914": {
      germany: seat("berlin", "germany", "germany"),
      austria: seat("vienna", "balkans", "germany", "Vienna lies in Central Europe on this map. Austria-Hungary's capital theatre is the Balkans."),
      ottoman: seat("istanbul", "middle-east", "middle-east"),
      britain: seat("london", "british-isles", "british-isles"),
      france: seat("paris", "france", "france"),
      russia: seat("petrograd", "russia", "russia"),
      japan: seat("tokyo", "japan", "japan"),
      america: seat("washington", "north-america", "north-america"),
      italy: seat("rome", "italy", "italy"),
      china: seat("beijing", "china", "china"),
      scandinavia: seat("stockholm", "scandinavia", "scandinavia", GROUP),
      latins: seat("buenos", "latin-america", "latin-america", GROUP)
    },
    "1939": {
      germany: seat("berlin", "germany", "germany"),
      italy: seat("rome", "italy", "italy"),
      japan: seat("tokyo", "japan", "japan"),
      soviet: seat("moscow", "russia", "russia"),
      britain: seat("london", "british-isles", "british-isles"),
      france: seat("paris", "france", "france"),
      china: seat("chongqing", "china", "china", "Chongqing was the wartime seat. Nanjing is not used for 1939."),
      america: seat("washington", "north-america", "north-america"),
      yugoslavia: seat("belgrade", "balkans", "balkans"),
      scandinavia: seat("stockholm", "scandinavia", "scandinavia", GROUP),
      latins: seat("buenos", "latin-america", "latin-america", GROUP)
    },
    "1947": {
      usa: seat("washington", "north-america", "north-america"),
      britain: seat("london", "british-isles", "british-isles"),
      france: seat("paris", "france", "france"),
      ussr: seat("moscow", "russia", "russia"),
      china: seat("beijing", "china", "china"),
      germany: seat("bonn", "germany", "germany", "The scenario has one Germany. The marker is Bonn, the western seat."),
      italy: seat("rome", "italy", "italy"),
      belgrade: seat("belgrade", "balkans", "balkans", GROUP),
      japan: seat("tokyo", "japan", "japan"),
      india: seat("delhi", "india", "india"),
      egypt: seat("cairo", "middle-east", "north-africa", "Cairo lies in North Africa on this map. Egypt's capital theatre is the Middle East."),
      scandinavia: seat("stockholm", "scandinavia", "scandinavia", GROUP),
      latins: seat("mexico", "latin-america", "latin-america", GROUP),
      vietminh: seat("hanoi", "hanoi", "oceania", "Hanoi is on the Vietnam outline. The coarse map files that outline under Oceania. The scenario capital is the Hanoi marker, not the whole theatre.")
    },
    "2000": {
      usa: seat("washington", "north-america", "north-america"),
      britain: seat("london", "british-isles", "british-isles"),
      france: seat("paris", "france", "france"),
      germany: seat("berlin", "germany", "germany"),
      italy: seat("rome", "italy", "italy"),
      japan: seat("tokyo", "japan", "japan"),
      russia: seat("moscow", "russia", "russia"),
      china: seat("beijing", "china", "china"),
      india: seat("delhi", "india", "india"),
      scandinavia: seat("stockholm", "scandinavia", "scandinavia", GROUP),
      balkans: seat("belgrade", "balkans", "balkans", GROUP),
      latins: seat("brasilia", "latin-america", "latin-america", GROUP),
      gulf: seat("riyadh", "middle-east", "middle-east", GROUP),
      maghreb: seat("algiers", "north-africa", "north-africa", GROUP),
      sahel: seat("bamako", "subsahara", "subsahara", GROUP),
      austral: seat("canberra", "oceania", "oceania", GROUP)
    },
    "2020": {
      usa: seat("washington", "north-america", "north-america"),
      britain: seat("london", "british-isles", "british-isles"),
      france: seat("paris", "france", "france"),
      germany: seat("berlin", "germany", "germany"),
      japan: seat("tokyo", "japan", "japan"),
      russia: seat("moscow", "russia", "russia"),
      china: seat("beijing", "china", "china"),
      india: seat("delhi", "india", "india"),
      italy: seat("rome", "italy", "italy"),
      balkans: seat("belgrade", "balkans", "balkans", GROUP),
      egypt: seat("cairo", "middle-east", "north-africa", "Cairo lies in North Africa on this map. Egypt's capital theatre is the Middle East."),
      sahel: seat("bamako", "subsahara", "subsahara", GROUP),
      scandinavia: seat("stockholm", "scandinavia", "scandinavia", GROUP),
      latins: seat("brasilia", "latin-america", "latin-america", GROUP),
      austral: seat("canberra", "oceania", "oceania", GROUP)
    },
    "2045": {
      eurasia: seat("moscow", "russia", "russia", FICTION),
      eastasia: seat("beijing", "china", "china", FICTION),
      nac: seat("washington", "north-america", "north-america", FICTION),
      europa: seat("paris", "france", "france", FICTION),
      med: seat("rome", "italy", "italy", FICTION),
      nile: seat("cairo", "middle-east", "north-africa", "Cairo lies in North Africa on this map. The compact's capital theatre is the Middle East. " + FICTION),
      india: seat("delhi", "india", "india", FICTION),
      austral: seat("canberra", "oceania", "oceania", FICTION),
      sahel: seat("bamako", "subsahara", "subsahara", FICTION),
      andes: seat("lima", "latin-america", "latin-america", FICTION)
    }
  };

  // Ports sit on a coastline inside the theatre and link to that theatre's
  // sea anchor. Germany and the Balkans have no sea anchor, so no port is drawn.
  const HARBOUR = {
    "north-america": [-74.006, 40.713, "New York"],
    "latin-america": [-43.173, -22.907, "Rio de Janeiro"],
    "british-isles": [1.313, 51.129, "Dover"],
    scandinavia: [18.069, 59.329, "Stockholm"],
    france: [5.37, 43.296, "Marseille"],
    italy: [14.268, 40.852, "Naples"],
    russia: [131.886, 43.133, "Vladivostok"],
    "north-africa": [29.918, 31.2, "Alexandria"],
    subsahara: [3.379, 6.524, "Lagos"],
    india: [72.878, 19.076, "Mumbai"],
    china: [121.473, 31.23, "Shanghai"],
    japan: [139.638, 35.444, "Yokohama"],
    oceania: [151.209, -33.868, "Sydney"],
    "middle-east": [47.978, 29.376, "Kuwait"]
  };

  const NO_SEA = {
    germany: "Central Europe has no sea anchor, so no port is drawn.",
    balkans: "The Balkans have no sea anchor, so no port is drawn."
  };

  const FIELD = {
    "north-america": [-77.456, 38.944, "Dulles"],
    "latin-america": [-99.072, 19.436, "Mexico City airfield"],
    "british-isles": [-0.099, 51.376, "Croydon"],
    scandinavia: [17.918, 59.352, "Bromma"],
    france: [2.441, 48.969, "Le Bourget"],
    germany: [13.404, 52.473, "Tempelhof"],
    italy: [12.251, 41.8, "Ciampino"],
    balkans: [20.309, 44.818, "Belgrade airfield"],
    russia: [37.533, 55.789, "Khodynka"],
    "north-africa": [31.406, 30.112, "Almaza"],
    subsahara: [3.321, 6.578, "Lagos airfield"],
    "middle-east": [28.815, 40.976, "Istanbul airfield"],
    india: [77.1, 28.556, "Delhi airfield"],
    china: [116.584, 40.08, "Beijing airfield"],
    japan: [139.78, 35.552, "Haneda"],
    oceania: [151.177, -33.94, "Sydney airfield"]
  };

  function place(row) {
    const at = sites.project(row[0], row[1]);
    return { lon: row[0], lat: row[1], city: row[2], x: at.x, y: at.y };
  }

  const PORTS = {};
  Object.keys(HARBOUR).forEach(function (id) { PORTS[id] = place(HARBOUR[id]); });
  const AIRFIELDS = {};
  Object.keys(FIELD).forEach(function (id) { AIRFIELDS[id] = place(FIELD[id]); });

  function capital(eraId, countryId) {
    const era = CAPITALS[eraId];
    return era ? era[countryId] || null : null;
  }

  const api = {
    CAPITALS: CAPITALS,
    PORTS: PORTS,
    AIRFIELDS: AIRFIELDS,
    NO_SEA: NO_SEA,
    capital: capital,
    port: function (id) { return PORTS[id] || null; },
    airfield: function (id) { return AIRFIELDS[id] || null; },
    SOURCE: "WGS84 positions of the named cities, checked against the Natural Earth coastlines in js/geography.js. Natural Earth is public domain."
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  g.FLSeats = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
