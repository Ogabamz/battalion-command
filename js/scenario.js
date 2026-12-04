// Scenario 1: "Konduga-Bama axis". Training scenario only.
// Real ground from OpenStreetMap (roads, rivers, settlements, wetland, woodland).
// The FOB, the enemy camps, the routes and all events are FICTIONAL game objects.
// They do not show the real location of any unit, camp or operation.

export const SCENARIO = {
  id: 'konduga-bama-2',
  name: 'Konduga-Bama axis',
  unit: '99 Bn (fictional)',
  bounds: [[11.30, 13.30], [11.76, 13.80]],
  center: [11.53, 13.55],
  grid: { originLat: 11.30, originLng: 13.30, kmPerDegLat: 110.6, kmPerDegLng: 109.0 },

  fob: { name: 'FOB LION', lat: 11.566, lng: 13.552 },

  // ---- Real ground (OpenStreetMap) ----
  msr: {
    name: 'MSR: A4-7 Konduga-Bama',
    pts: [[11.709, 13.3213], [11.6585, 13.4034], [11.617, 13.4631], [11.6001, 13.4896], [11.5733, 13.5363], [11.5448, 13.5911], [11.5343, 13.6133], [11.5321, 13.6268], [11.5314, 13.6421], [11.5289, 13.6592], [11.5385, 13.674], [11.537, 13.6857], [11.5128, 13.6878], [11.4903, 13.7218], [11.4692, 13.7529], [11.448, 13.7597]],
  },
  roads: [
    { name: 'Bama-Banki road', pts: [[11.5372, 13.6856], [11.5574, 13.6933], [11.5768, 13.6978], [11.5945, 13.7054], [11.6156, 13.7071], [11.6442, 13.7107], [11.6572, 13.7188], [11.6886, 13.7437], [11.7015, 13.7579]] },
  ],
  rivers: [
    { name: 'Yedseram', pts: [[11.474, 13.439], [11.483, 13.459], [11.495, 13.451], [11.513, 13.461], [11.52, 13.482], [11.523, 13.5], [11.531, 13.495], [11.54, 13.509], [11.532, 13.515], [11.541, 13.531], [11.539, 13.542], [11.529, 13.551], [11.538, 13.569], [11.533, 13.575], [11.521, 13.574], [11.533, 13.595], [11.531, 13.605], [11.519, 13.614], [11.511, 13.623], [11.509, 13.635], [11.502, 13.647], [11.512, 13.659], [11.514, 13.671], [11.53, 13.68], [11.539, 13.678], [11.546, 13.681], [11.574, 13.659], [11.589, 13.66], [11.603, 13.652], [11.617, 13.662], [11.624, 13.669], [11.642, 13.675], [11.644, 13.686], [11.667, 13.706], [11.681, 13.72], [11.704, 13.728], [11.722, 13.733], [11.749, 13.735], [11.758, 13.758]] },
    { name: 'Ngadda', pts: [[11.656, 13.395], [11.662, 13.382], [11.67, 13.361], [11.684, 13.348], [11.70, 13.32], [11.721, 13.285]] },
    { name: 'River (Konduga)', pts: [[11.535, 13.433], [11.55, 13.438], [11.565, 13.442], [11.582, 13.433], [11.597, 13.427], [11.615, 13.417], [11.631, 13.422], [11.645, 13.404], [11.65, 13.402]] },
    { name: 'Bararam', pts: [[11.278, 13.553], [11.299, 13.568], [11.321, 13.573], [11.341, 13.581], [11.354, 13.592], [11.369, 13.603], [11.384, 13.598], [11.404, 13.605], [11.421, 13.61], [11.437, 13.614], [11.452, 13.627], [11.467, 13.636], [11.487, 13.648], [11.507, 13.654]] },
    { name: 'River (south-east)', pts: [[11.284, 13.669], [11.302, 13.665], [11.316, 13.689], [11.332, 13.693], [11.358, 13.705], [11.374, 13.719], [11.38, 13.725], [11.392, 13.761], [11.41, 13.745], [11.42, 13.768], [11.437, 13.764], [11.448, 13.783]] },
  ],
  settlements: [
    { name: 'Konduga', lat: 11.6533, lng: 13.4179, big: true },
    { name: 'Bama', lat: 11.5235, lng: 13.6912, big: true },
    { name: 'Kawuri', lat: 11.5735, lng: 13.5366 },
    { name: 'Mairami', lat: 11.6031, lng: 13.4889 },
    { name: 'Lawanti', lat: 11.5851, lng: 13.4806 },
    { name: 'Maidurmari', lat: 11.5354, lng: 13.4781 },
    { name: 'Kashomri', lat: 11.5902, lng: 13.5786 },
    { name: 'Aulari', lat: 11.5425, lng: 13.5938 },
    { name: 'Banari', lat: 11.5182, lng: 13.6025 },
    { name: 'Ngalimari', lat: 11.5634, lng: 13.6596 },
    { name: 'Goniri', lat: 11.5058, lng: 13.6738 },
    { name: 'Malum Jalumiri', lat: 11.4952, lng: 13.6373 },
    { name: 'Bararam Kura', lat: 11.4816, lng: 13.616 },
    { name: 'Goni Kurmi', lat: 11.4743, lng: 13.6315 },
    { name: 'Urga', lat: 11.4641, lng: 13.405 },
    { name: 'Kulburi', lat: 11.4095, lng: 13.6031 },
    { name: 'Bula Yagujabala', lat: 11.4484, lng: 13.6259 },
    { name: 'Mandarari', lat: 11.6608, lng: 13.3957 },
    { name: 'Bazamri', lat: 11.6747, lng: 13.4522 },
    { name: 'Yale', lat: 11.7074, lng: 13.7091 },
  ],
  wetlands: [{ lat: 11.581, lng: 13.495, r: 900 }, { lat: 11.583, lng: 13.427, r: 900 }],
  woods: [[[11.605, 13.628], [11.60, 13.645], [11.575, 13.665], [11.545, 13.665], [11.535, 13.65], [11.548, 13.63], [11.575, 13.628]]],
  // Game area: forest fringe to the south (enemy safe haven).
  forest: [[11.31, 13.35], [11.40, 13.36], [11.42, 13.50], [11.415, 13.66], [11.39, 13.76], [11.31, 13.76]],

  // ---- Game objects (fictional) ----
  // Villages that the enemy may attack: real places, game nicknames.
  villages: {
    ALFA: { name: 'ALFA (Mairami)', lat: 11.6031, lng: 13.4889 },
    BRAVO: { name: 'BRAVO (Aulari)', lat: 11.5425, lng: 13.5938 },
    CHARLIE: { name: 'CHARLIE (Bararam Kura)', lat: 11.4816, lng: 13.616 },
  },

  // Step 2C: key terrain candidates. The player picks the real KT.
  ktCandidates: [
    { id: 'K1', name: 'Ngadda crossing at Konduga', lat: 11.657, lng: 13.401, key: true, why: 'The MSR crosses the Ngadda here. Whoever holds it controls the link to Maiduguri.' },
    { id: 'K2', name: 'Yedseram bridge, Bama', lat: 11.537, lng: 13.676, key: true, why: 'The MSR crosses the Yedseram here. Lose it and Bama is cut off.' },
    { id: 'K3', name: 'Kawuri junction', lat: 11.574, lng: 13.537, key: true, why: 'Tracks from the south meet the MSR here. It overlooks the western approaches to the FOB.' },
    { id: 'K4', name: 'Yedseram fords south of the FOB', lat: 11.529, lng: 13.572, key: true, why: 'Enemy groups from the forest must cross the river here to reach the FOB or Aulari.' },
    { id: 'D1', name: 'Open farmland north of Kashomri', lat: 11.66, lng: 13.58, key: false, why: 'Open ground far from any enemy approach. It gives no advantage to either side.' },
    { id: 'D2', name: 'Bazamri hamlet', lat: 11.6747, lng: 13.4522, key: false, why: 'North of the MSR and away from the enemy approaches. Not key terrain.' },
  ],

  // Step 3: mobility corridors (shown on the map).
  corridors: [
    { id: 'MC1', name: 'MC1 Urga corridor', pts: [[11.38, 13.43], [11.47, 13.43], [11.55, 13.45], [11.60, 13.48]] },
    { id: 'MC2', name: 'MC2 Yedseram west', pts: [[11.38, 13.45], [11.48, 13.49], [11.53, 13.52], [11.566, 13.55]] },
    { id: 'MC3', name: 'MC3 Bararam valley', pts: [[11.37, 13.60], [11.43, 13.61], [11.49, 13.60], [11.54, 13.59]] },
    { id: 'MC4', name: 'MC4 Bama approach', pts: [[11.39, 13.70], [11.46, 13.67], [11.51, 13.63], [11.55, 13.57]] },
    { id: 'MC5', name: 'MC5 Southern lateral', pts: [[11.43, 13.31], [11.46, 13.45], [11.47, 13.60], [11.45, 13.78]] },
  ],

  // Hidden enemy start points. Revealed only in the AAR.
  camps: {
    C1: { lat: 11.37, lng: 13.44 },
    C2: { lat: 11.37, lng: 13.60 },
    C3: { lat: 11.385, lng: 13.70 },
  },

  // Step 4: avenues of approach = the enemy's possible routes.
  // "nai" is the best place to watch the route (usually a river crossing).
  routes: {
    R1: { aa: 'AA1', name: 'Urga track to ALFA', target: 'village:ALFA', nai: { lat: 11.50, lng: 13.43, name: 'Urga track' },
      pts: [[11.37, 13.44], [11.44, 13.42], [11.50, 13.428], [11.535, 13.435], [11.56, 13.45], [11.585, 13.47], [11.6031, 13.4889]] },
    R4: { aa: 'AA1', name: 'Yedseram ford to the MSR (west)', target: 'msr', nai: { lat: 11.52, lng: 13.484, name: 'SW ford' },
      pts: [[11.37, 13.44], [11.45, 13.46], [11.50, 13.475], [11.52, 13.485], [11.56, 13.50], [11.587, 13.513]] },
    R2: { aa: 'AA2', name: 'Yedseram crossing to FOB (west)', target: 'fob', nai: { lat: 11.535, lng: 13.52, name: 'W crossing' },
      pts: [[11.37, 13.44], [11.43, 13.47], [11.48, 13.50], [11.535, 13.52], [11.555, 13.54], [11.566, 13.552]] },
    R6: { aa: 'AA3', name: 'Bararam valley to CHARLIE', target: 'village:CHARLIE', nai: { lat: 11.43, lng: 13.611, name: 'Bararam valley' },
      pts: [[11.37, 13.60], [11.40, 13.605], [11.43, 13.611], [11.455, 13.618], [11.4816, 13.616]] },
    R7: { aa: 'AA3', name: 'Fords to BRAVO', target: 'village:BRAVO', nai: { lat: 11.524, lng: 13.578, name: 'Aulari fords' },
      pts: [[11.37, 13.60], [11.42, 13.585], [11.47, 13.575], [11.51, 13.578], [11.524, 13.578], [11.5425, 13.5938]] },
    R3: { aa: 'AA4', name: 'Bama approach to FOB (east)', target: 'fob', nai: { lat: 11.512, lng: 13.621, name: 'Banari crossing' },
      pts: [[11.385, 13.70], [11.44, 13.675], [11.49, 13.64], [11.512, 13.621], [11.54, 13.585], [11.566, 13.552]] },
    R5: { aa: 'AA4', name: 'Bama approach to the MSR (east)', target: 'msr', nai: { lat: 11.505, lng: 13.648, name: 'Jalumiri ford' },
      pts: [[11.385, 13.70], [11.44, 13.685], [11.48, 13.66], [11.505, 13.648], [11.532, 13.627]] },
    R8: { aa: 'AA5', name: 'Southern lateral (resupply run)', target: 'movement', nai: { lat: 11.465, lng: 13.50, name: 'Lateral track' },
      pts: [[11.42, 13.31], [11.45, 13.40], [11.465, 13.50], [11.47, 13.60], [11.46, 13.70], [11.45, 13.79]] },
  },
};

export const TARGET_LABELS = {
  fob: 'Raid on FOB LION',
  msr: 'IED on the MSR',
  'village:ALFA': 'Attack on ALFA (Mairami)',
  'village:BRAVO': 'Attack on BRAVO (Aulari)',
  'village:CHARLIE': 'Attack on CHARLIE (Bararam Kura)',
  movement: 'Resupply run through the AO',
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
  clear_msr: 'Clear the MSR',
  escort: 'Escort the convoy',
};

// Six-figure grid reference on the game grid (100 m resolution).
export function toGrid(lat, lng) {
  const g = SCENARIO.grid;
  const e = Math.round((lng - g.originLng) * g.kmPerDegLng * 10);
  const n = Math.round((lat - g.originLat) * g.kmPerDegLat * 10);
  return `GR ${String(e).padStart(3, '0')}${String(n).padStart(3, '0')}`;
}

function toXY(lat, lng) {
  const g = SCENARIO.grid;
  return [(lng - g.originLng) * g.kmPerDegLng, (lat - g.originLat) * g.kmPerDegLat];
}

export function distKm(a, b) {
  const [x1, y1] = toXY(a[0], a[1]);
  const [x2, y2] = toXY(b[0], b[1]);
  return Math.hypot(x2 - x1, y2 - y1);
}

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
