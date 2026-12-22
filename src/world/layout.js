// The map of Meridian. x runs east, z runs south, y is up; one unit is one metre.

export const SEA = -2.5;
export const XS = [-390, -260, -130, 0, 130, 260, 390]; // avenues (run north-south)
export const ZS = [-260, -130, 0, 130, 260]; // streets (run east-west)
export const ROAD = 12; // asphalt width
export const WALK = 4; // sidewalk width
export const CURB = 0.15;
export const CITY = { x0: -408, x1: 408, z0: -272, z1: 272 };

// what stands on each block, north row first
export const BLOCKS = [
  ['res', 'res', 'civic', 'down', 'down', 'hospital'],
  ['res', 'park', 'park', 'tower', 'down', 'mall'],
  ['home', 'park', 'park', 'cafe', 'down', 'apts'],
  ['res', 'apts', 'market', 'shops', 'apts', 'gym'],
];

// Marisol, the resort city across the channel to the west. Third Street (z = 130) carries on over
// the water as the Halcyon Causeway and becomes Marisol's own third street.
export const XS2 = [-1340, -1210, -1080, -950, -820]; // avenues; the first is Coral Parade, on the ocean
export const ZS2 = [-130, 0, 130, 260]; // streets
export const CITY2 = { x0: -1358, x1: -802, z0: -148, z1: 278 };
export const LAND2 = { x0: -1436, x1: -740, z0: -212, z1: 296 };
export const CAUSEWAY = { z: 130, x0: -740, x1: -480, w: 16.8 }; // the deck over open water
export const MARINA = { x0: -1190, x1: -950, z0: 296, z1: 452 }; // a basin dredged south of the quay
// built ground that stands over water, as [x0, x1, z0, z1]: the causeway deck and the marina quay.
// The height of the land counts these as ground, so a car on them is not taken to be in the sea.
export const DECKS = [
  [CAUSEWAY.x0 - 1, CAUSEWAY.x1 + 1, CAUSEWAY.z - CAUSEWAY.w / 2, CAUSEWAY.z + CAUSEWAY.w / 2],
  [MARINA.x0 - 34, MARINA.x1 + 34, LAND2.z1 - 1, MARINA.z0 + 10],
];
export const BLOCKS2 = [
  ['strip', 'apts', 'res', 'res'],
  ['strip', 'plaza', 'down', 'apts'],
  ['strip', 'village', 'shops', 'res'],
];
export function block2Rect(i, j) {
  return { x0: XS2[i] + ROAD / 2, x1: XS2[i + 1] - ROAD / 2, z0: ZS2[j] + ROAD / 2, z1: ZS2[j + 1] - ROAD / 2 };
}

/** The paved slab of block (i, j): everything between the surrounding road surfaces. */
export function blockRect(i, j) {
  return { x0: XS[i] + ROAD / 2, x1: XS[i + 1] - ROAD / 2, z0: ZS[j] + ROAD / 2, z1: ZS[j + 1] - ROAD / 2 };
}

export const PARK = { x0: XS[1] + ROAD / 2, x1: XS[3] - ROAD / 2, z0: ZS[1] + ROAD / 2, z1: ZS[3] - ROAD / 2 };

// The elevated Skyline loop: a rounded rectangle travelled south side eastward.
export const RAIL = { x0: -450, x1: 450, z0: -320, z1: 320, r: 110, y: 6.2 };
export const PLATFORM_Y = RAIL.y + 0.55;
const ARC = (RAIL.r * Math.PI) / 2;
const LS = RAIL.x1 - RAIL.x0 - 2 * RAIL.r, LE = RAIL.z1 - RAIL.z0 - 2 * RAIL.r;
export const RAIL_LEN = 2 * LS + 2 * LE + 4 * ARC;

/** Position and unit heading of the track at distance s along the loop. */
export function railAt(s, out = {}) {
  const { x0, x1, z0, z1, r } = RAIL;
  s = ((s % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
  const set = (x, z, tx, tz) => {
    out.x = x; out.z = z; out.tx = tx; out.tz = tz;
    return out;
  };
  if (s < LS) return set(x0 + r + s, z1, 1, 0);
  s -= LS;
  if (s < ARC) { const p = s / r; return set(x1 - r + r * Math.sin(p), z1 - r + r * Math.cos(p), Math.cos(p), -Math.sin(p)); }
  s -= ARC;
  if (s < LE) return set(x1, z1 - r - s, 0, -1);
  s -= LE;
  if (s < ARC) { const p = s / r; return set(x1 - r + r * Math.cos(p), z0 + r - r * Math.sin(p), -Math.sin(p), -Math.cos(p)); }
  s -= ARC;
  if (s < LS) return set(x1 - r - s, z0, -1, 0);
  s -= LS;
  if (s < ARC) { const p = s / r; return set(x0 + r - r * Math.sin(p), z0 + r - r * Math.cos(p), -Math.cos(p), Math.sin(p)); }
  s -= ARC;
  if (s < LE) return set(x0, z0 + r + s, 0, 1);
  s -= LE;
  const p = s / r;
  return set(x0 + r - r * Math.cos(p), z1 - r + r * Math.sin(p), Math.sin(p), Math.cos(p));
}

// `quarter` turns a station's local frame (track along +x, platform on the city side) into the world.
export const STATIONS = [
  { name: 'Harbor', s: 275, x: -65, z: 320, quarter: 0 },
  { name: 'Airport', s: LS + ARC + 270, x: 450, z: -60, quarter: 1 },
  { name: 'Hillside', s: LS + ARC + LE + ARC + 275, x: 65, z: -320, quarter: 2 },
  { name: 'Westwood', s: 2 * LS + 3 * ARC + LE + 260, x: -450, z: 50, quarter: 3 },
];

export const HOME = { x: -300, z: 42, quarter: 1 }; // front door faces east, toward the park
export const TOWER = { x: 68, z: -65, quarter: 3, floors: 34 }; // entrance faces west
export const CAFE = { x: 26, z: 30, quarter: 3 };
export const LAKE = { x: -150, z: -28, rx: 52, rz: 34 };
export const FOUNTAIN = { x: -46, z: 30 };
export const PIER = { x: 20, z0: 334, z1: 470 };
export const LIGHTHOUSE = { x: 300, z: 446 };
export const OBSERVATORY = { x: -140, z: -600 };
export const AIRPORT = {
  x0: 488, x1: 1040, z0: -192, z1: 184,
  runway: { x0: 536, x1: 1032, z: 100, w: 36 },
  taxi: { z: 20, w: 18 },
  terminal: { x: 640, z: -94, w: 150, d: 40 },
  tower: { x: 770, z: -150 },
  plane: { x: 508, z: 100, yaw: Math.PI / 2 }, // on the stand, already lined up with the runway
};

// Sundown Valley: dry country north-east of the airport. Route 9 leaves the east end of First
// Street (z = -260), runs along a shelf north of the airport, turns north and joins a loop of
// open road four and a half kilometres round. Cinder Springs is the town on the loop's west side;
// Hollow Rock Canyon is cut by the loop's north side.
export const VALLEY = { x0: 1120, x1: 2700, z0: -1620, z1: -400 };
export const ROUTE9 = { z: -260, x0: 390, x1: 1240 }; // the stretch from Meridian to where it turns north
export const TOWN = { x0: 1240, x1: 1560, z0: -1070, z1: -930 }; // Main Street is its south side, Back Street its north
export const CANYON = { x0: 1640, x1: 2360, z: -1340, half: 23 }; // the road runs along z, rock either side
export const LOOKOUT = { x: 2010, z: -1280 }; // the lip of the south wall, reached by the dirt road up its back
// crossings outside the two city grids, by name
export const VNODES = {
  turn: [1240, -260], south: [1240, -520], se: [2560, -520], east: [2560, -930], ne: [2560, -1340], nw: [1240, -1340],
  back: [1240, -1070], main: [1240, -930], cross: [1560, -930], rear: [1560, -1070],
};
// roads between them, each from its western or northern end; kind is 'highway', 'open' or 'street'
export const VEDGES = [
  ['turn', 'south', 'highway'], ['south', 'se', 'open'], ['east', 'se', 'open'], ['ne', 'east', 'open'], ['nw', 'ne', 'open'],
  ['nw', 'back', 'open'], ['back', 'main', 'street'], ['main', 'south', 'open'], ['main', 'cross', 'street'], ['cross', 'east', 'open'],
  ['rear', 'cross', 'street'], ['back', 'rear', 'street'],
];

// Marisol Field: a second airport on new ground north of Marisol, reached by two avenues carried
// on north from First Street and joined by Airfield Road. The field lies north of z = bay; only a
// neck of land east of x = neck joins it to Marisol, so west of the neck the sea still reaches
// Marisol's north shore (Villa Corallina keeps boats there).
export const AIRPORT2 = {
  x0: -1436, x1: -700, z0: -700, z1: -212, bay: -400, neck: -1140,
  runway: { x0: -1370, x1: -850, z: -590, w: 34 },
  taxi: { z: -526, w: 16 },
  terminal: { x: -1015, z: -442, w: 60, d: 22 },
  road: { z: -370, x0: -1080, x1: -950 }, // Airfield Road, between the two avenues
  plane: { x: -1396, z: -590, yaw: Math.PI / 2 }, // on the stand, lined up with the runway
};

// flat, empty ground at height 0, kept clear for whatever is built next: { x0, x1, z0, z1 }
export const LOTS = {
  valleySouthEast: { x0: 2140, x1: 2540, z0: -650, z1: -545 }, // between Tall Shadow Ranch and the east road, north of the south road
  valleyRoad: { x0: 1600, x1: 2160, z0: -915, z1: -845 }, // along the south side of the valley road, east of town
  townEdge: { x0: 1260, x1: 1550, z0: -850, z1: -745 }, // between the town's houses and Broken Wheel Ranch
  fieldNorth: { x0: -1420, x1: -720, z0: -692, z1: -620 }, // north of Marisol Field's runway
  fieldEast: { x0: -895, x1: -715, z0: -505, z1: -240 }, // east of the terminal and the avenues, on the neck north of Marisol
  route9Shelf: { x0: 500, x1: 1120, z0: -322, z1: -284 }, // north of Route 9, behind the telegraph poles
};

/** Is this point on, or within `pad` metres of, one of the roads outside the city grids? */
export function onOpenRoad(x, z, pad = 0) {
  if (Math.abs(z - ROUTE9.z) < 7 + pad && x > ROUTE9.x0 && x < ROUTE9.x1 + 7 + pad) return true;
  for (const [a, c] of VEDGES) {
    const [ax, az] = VNODES[a], [cx, cz] = VNODES[c];
    if (x > Math.min(ax, cx) - 7 - pad && x < Math.max(ax, cx) + 7 + pad && z > Math.min(az, cz) - 7 - pad && z < Math.max(az, cz) + 7 + pad) return true;
  }
  const R = AIRPORT2.road;
  if (Math.abs(z - R.z) < 7 + pad && x > R.x0 - 7 - pad && x < R.x1 + 7 + pad) return true;
  if ((Math.abs(x - R.x0) < 7 + pad || Math.abs(x - R.x1) < 7 + pad) && z > R.z - 7 - pad && z < CITY2.z0 + pad) return true;
  return false;
}

export function areaName(x, z) {
  if (x < CAUSEWAY.x1 - 4 && x > CAUSEWAY.x0 - 4 && Math.abs(z - CAUSEWAY.z) < 14) return 'Halcyon Causeway';
  if (x > AIRPORT2.x0 - 60 && x < AIRPORT2.x1 + 60 && z > AIRPORT2.z0 - 80 && (z < AIRPORT2.bay + 6 || (x > AIRPORT2.neck - 10 && z < LAND2.z0 - 30))) return 'Marisol Field';
  if (x > VALLEY.x0 - 120 && z < VALLEY.z1 + 60 && z > VALLEY.z0 - 160 && x < VALLEY.x1 + 200) {
    if (x > CANYON.x0 - 40 && x < CANYON.x1 + 40 && Math.abs(z - CANYON.z) < 200) return z > CANYON.z + 30 ? 'Lookout Mesa' : 'Hollow Rock Canyon';
    if (x > TOWN.x0 - 30 && x < TOWN.x1 + 40 && z > TOWN.z0 - 60 && z < TOWN.z1 + 60) return 'Cinder Springs';
    return 'Sundown Valley';
  }
  if (z < -196 && z > -340 && x > 470 && x < 1360) return 'Route 9';
  if (x > 1100 && x < 1360 && z < -196 && z > -440) return 'Route 9';
  if (x < -700 && x > -1580 && z > -330 && z < 500) {
    if (x < CITY2.x0 + 8) return 'Marisol Beach';
    if (z > CITY2.z1 - 6) return 'Marisol Marina';
    if (x < XS2[1]) return 'Coral Parade';
    if (x > XS2[3]) return 'Marisol Heights';
    return 'Marisol';
  }
  if (x > 470 && Math.abs(z) < 215) return 'Meridian International';
  if (z < -345) return 'Northern Hills';
  if (z > 338) return 'Harbor Beach';
  if (x < CITY.x0 || x > CITY.x1 || z < CITY.z0 || z > CITY.z1) {
    for (const s of STATIONS) if (Math.hypot(x - s.x, z - s.z) < 60) return s.name + ' Station';
    return z > CITY.z1 ? 'Harbor Front' : z < CITY.z0 ? 'Hillside' : x < 0 ? 'Westwood' : 'Eastside';
  }
  let i = 0, j = 0;
  while (i < 5 && x > XS[i + 1]) i++;
  while (j < 3 && z > ZS[j + 1]) j++;
  const t = BLOCKS[j][i];
  if (t === 'park') return 'Central Park';
  if (i === 0 || t === 'res') return 'Westwood';
  if (j === 3) return 'Harbor District';
  if (t === 'civic') return 'Civic Quarter';
  if (i === 5) return 'Eastside';
  return 'Downtown';
}
