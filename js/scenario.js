// Scenario 1: "Konduga-Bama axis". Training scenario only.
// The base map shows the real ground (OpenStreetMap, OpenTopoMap, satellite).
// The FOB, the villages, the camps and the routes below are FICTIONAL game objects.
// They do not show the real location of any unit, camp or operation.

export const SCENARIO = {
  id: 'konduga-bama-1',
  name: 'Konduga-Bama axis',
  unit: '99 Bn (fictional)',
  bounds: [[11.30, 13.30], [11.76, 13.80]],
  center: [11.54, 13.55],
  grid: { originLat: 11.30, originLng: 13.30, kmPerDegLat: 110.6, kmPerDegLng: 109.0 },

  fob: { name: 'FOB LION', lat: 11.585, lng: 13.565 },
  towns: [
    { name: 'Konduga', lat: 11.652, lng: 13.419 },
    { name: 'Bama', lat: 11.522, lng: 13.686 },
  ],
  msr: [[11.652, 13.419], [11.60, 13.53], [11.585, 13.565], [11.555, 13.625], [11.522, 13.686]],
  villages: {
    ALFA: { name: 'Village ALFA', lat: 11.615, lng: 13.47 },
    BRAVO: { name: 'Village BRAVO', lat: 11.545, lng: 13.60 },
    CHARLIE: { name: 'Village CHARLIE', lat: 11.50, lng: 13.52 },
  },
  forest: [[11.33, 13.36], [11.45, 13.38], [11.47, 13.55], [11.44, 13.74], [11.33, 13.74]],

  // Hidden from the player. Revealed only in the AAR.
  camps: {
    C1: { lat: 11.38, lng: 13.45 },
    C2: { lat: 11.37, lng: 13.62 },
    C3: { lat: 11.40, lng: 13.70 },
  },
  routes: {
    R1: { target: 'village:ALFA', pts: [[11.38, 13.45], [11.45, 13.44], [11.52, 13.45], [11.58, 13.46], [11.615, 13.47]] },
    R2: { target: 'fob', pts: [[11.37, 13.62], [11.45, 13.58], [11.51, 13.555], [11.56, 13.56], [11.585, 13.565]] },
    R3: { target: 'fob', pts: [[11.40, 13.70], [11.47, 13.66], [11.53, 13.63], [11.57, 13.59], [11.585, 13.565]] },
    R4: { target: 'msr', pts: [[11.37, 13.62], [11.44, 13.55], [11.52, 13.52], [11.59, 13.53], [11.60, 13.53]] },
    R5: { target: 'msr', pts: [[11.40, 13.70], [11.46, 13.69], [11.52, 13.66], [11.555, 13.625]] },
    R6: { target: 'village:CHARLIE', pts: [[11.38, 13.45], [11.43, 13.49], [11.47, 13.51], [11.50, 13.52]] },
    R7: { target: 'village:BRAVO', pts: [[11.37, 13.62], [11.43, 13.63], [11.49, 13.61], [11.545, 13.60]] },
    R8: { target: 'movement', pts: [[11.42, 13.33], [11.47, 13.42], [11.50, 13.52], [11.52, 13.64], [11.55, 13.77]] },
  },
};

export const TARGET_LABELS = {
  fob: 'Raid on the FOB',
  msr: 'IED on the MSR',
  'village:ALFA': 'Attack on Village ALFA',
  'village:BRAVO': 'Attack on Village BRAVO',
  'village:CHARLIE': 'Attack on Village CHARLIE',
  movement: 'Move through the AO (resupply)',
};

export const WINDOW_LABELS = {
  day: 'Day (1000H-1800H)',
  evening: 'Evening (1800H-2200H)',
  night: 'Night (2200H-0600H)',
};

export const TASKS = {
  rest: 'Rest and refit',
  defend_fob: 'Defend FOB / QRF',
  patrol: 'Patrol an NAI',
  ambush: 'Ambush in an NAI',
  protect_village: 'Protect a village',
  clear_msr: 'Clear the MSR (route clearance)',
  escort: 'Escort the convoy',
};

// Six-figure grid reference on the game grid (100 m resolution).
export function toGrid(lat, lng) {
  const g = SCENARIO.grid;
  const e = Math.round((lng - g.originLng) * g.kmPerDegLng * 10);
  const n = Math.round((lat - g.originLat) * g.kmPerDegLat * 10);
  return `GR ${String(e).padStart(3, '0')}${String(n).padStart(3, '0')}`;
}

// Distance in km (flat-earth approximation, good at this scale).
function toXY(lat, lng) {
  const g = SCENARIO.grid;
  return [(lng - g.originLng) * g.kmPerDegLng, (lat - g.originLat) * g.kmPerDegLat];
}

export function distKm(a, b) {
  const [x1, y1] = toXY(a[0], a[1]);
  const [x2, y2] = toXY(b[0], b[1]);
  return Math.hypot(x2 - x1, y2 - y1);
}

// Shortest distance (km) from a point to a route polyline.
export function distToRouteKm(pt, pts) {
  const [px, py] = toXY(pt[0], pt[1]);
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = toXY(pts[i][0], pts[i][1]);
    const [bx, by] = toXY(pts[i + 1][0], pts[i + 1][1]);
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}
