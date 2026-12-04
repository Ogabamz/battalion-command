// Browser interface: map, panels, guided tour and the game loop.
import { SAVE_KEY, TIME_SCALE, ORDER_DELAY_MIN } from './config.js';
import { gameNow, hhmm, stamp, calendar, season, setPaused, setScale, skipAhead, dayOf } from './clock.js';
import { SCENARIO, TARGET_LABELS, WINDOW_LABELS, TASKS, toGrid, distToRouteKm } from './scenario.js';
import { newCampaign, advance, issueOrders, securityIndex, dayStartMin, COYS } from './engine.js';

const L = window.L;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') === '1';
const SAVE = DEMO ? SAVE_KEY + '-demo' : SAVE_KEY;
const ROUTES = SCENARIO.routes;

// ---------- State ----------
function load() {
  if (DEMO) return null;
  try { const raw = localStorage.getItem(SAVE); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(SAVE, JSON.stringify(s)); } catch { /* storage blocked */ }
}
function fresh() {
  const c = newCampaign(DEMO ? { seed: params.get('seed') || 'demo-7' } : {});
  c.draft = clone(c.orders.active);
  c.ui = { readDay: 0, ipbDay: 0 };
  return c;
}

let s = load() || fresh();
if (!s.draft) s.draft = clone(s.orders.active);
if (!s.ui) s.ui = { readDay: 0, ipbDay: 0 };
if (!s.ipb) s.ipb = { step: 0, kt: {} };
let tab = 'mission';
let tool = null;
let aarDay = null;
let awayNote = '';
let lastLogKey = s.log[0] ? `${s.log[0].t}|${s.log.length}` : '';

{
  const before = s.processedTo;
  const now = advance(s, Date.now());
  const gap = now - before;
  if (gap > 60) awayNote = `While you were away, ${Math.round(gap / 60)} game hours passed. Check the Log and the AAR.`;
  lastLogKey = s.log[0] ? `${s.log[0].t}|${s.log.length}` : '';
  save();
}

// ---------- Map ----------
const map = L.map('map', { zoomSnap: 0.25, zoomControl: true }).fitBounds(SCENARIO.bounds, { padding: [10, 10] });
const base = {
  'Topographic': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; OpenStreetMap contributors, SRTM | OpenTopoMap (CC-BY-SA)' }),
  'Satellite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery &copy; Esri, Maxar' }),
  'Street': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }),
  'Plain (overlays only)': L.layerGroup(),
};
(params.get('base') === 'plain' ? base['Plain (overlays only)'] : base['Topographic']).addTo(map);
L.control.layers(base, null, { position: 'topright' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
map.attributionControl.addAttribution('Ground data &copy; OpenStreetMap contributors');

const G = {};
['grid', 'base', 'areas', 'terrain', 'coo', 'kt', 'mc', 'aa', 'sitemp', 'nai', 'intel', 'aar'].forEach((k) => { G[k] = L.layerGroup(); });
G.grid.addTo(map); G.base.addTo(map); G.aar.addTo(map);

const DEFAULT_VIEW = { areas: false, terrain: true, coo: false, kt: false, mc: false, aa: false, sitemp: true, nai: true, intel: true };
let view = { ...DEFAULT_VIEW };
const CHIP_NAMES = { terrain: 'Terrain', coo: 'Obstacles', kt: 'Key terrain', mc: 'MCs', aa: 'AAs', sitemp: 'SITEMP', nai: 'NAIs', intel: 'INTSUM' };

function applyView() {
  for (const k of Object.keys(CHIP_NAMES).concat(['areas'])) {
    if (view[k]) G[k].addTo(map); else G[k].remove();
  }
  $('#chips').innerHTML = Object.entries(CHIP_NAMES).map(([k, n]) => `<button class="chip ${view[k] ? 'on' : ''}" data-k="${k}">${n}</button>`).join('');
}
$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  view[b.dataset.k] = !view[b.dataset.k];
  applyView();
});

const sym = (cls, text, size = 22) => L.divIcon({ className: '', html: `<div class="sym ${cls}" style="width:${size}px;height:${size}px"><span>${esc(text)}</span></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const label = (text, cls = '') => L.divIcon({ className: `map-label ${cls}`, html: esc(text), iconSize: null });
const mid = (pts) => pts[Math.floor(pts.length / 2)];

function drawStatic() {
  const g = SCENARIO.grid;
  for (let e = 0; e <= 55; e += 5) {
    const lng = g.originLng + e / g.kmPerDegLng;
    L.polyline([[11.30, lng], [11.76, lng]], { color: '#6a6f99', weight: 0.5, opacity: 0.35, interactive: false }).addTo(G.grid);
    L.marker([11.303, lng], { icon: label(String(e * 10).padStart(3, '0'), 'grid'), interactive: false }).addTo(G.grid);
  }
  for (let n = 0; n <= 50; n += 5) {
    const lat = g.originLat + n / g.kmPerDegLat;
    L.polyline([[lat, 13.30], [lat, 13.80]], { color: '#6a6f99', weight: 0.5, opacity: 0.35, interactive: false }).addTo(G.grid);
    L.marker([lat, 13.302], { icon: label(String(n * 10).padStart(3, '0'), 'grid'), interactive: false }).addTo(G.grid);
  }
  L.rectangle(SCENARIO.bounds, { color: '#3f5a2a', weight: 2.5, fill: false, dashArray: '10 6', interactive: false }).addTo(G.base);
  L.marker([SCENARIO.fob.lat, SCENARIO.fob.lng], { icon: sym('fob', 'FOB', 30), zIndexOffset: 1000 }).bindTooltip(`${SCENARIO.fob.name} · ${SCENARIO.unit} · ${toGrid(SCENARIO.fob.lat, SCENARIO.fob.lng)}`).addTo(G.base);
  for (const [k, v] of Object.entries(SCENARIO.villages)) {
    L.marker([v.lat, v.lng], { icon: sym('village', k[0], 22), zIndexOffset: 900 }).bindTooltip(`${v.name} · ${toGrid(v.lat, v.lng)}`).addTo(G.base);
  }

  // Step 1: areas
  L.rectangle(SCENARIO.bounds, { color: '#3f5a2a', weight: 0, fillColor: '#3f5a2a', fillOpacity: 0.06, interactive: false }).addTo(G.areas);
  L.polygon([[11.30, 13.30], [11.42, 13.30], [11.43, 13.50], [11.42, 13.66], [11.45, 13.80], [11.30, 13.80]], { color: '#c0392b', weight: 2, dashArray: '4 6', fillColor: '#c0392b', fillOpacity: 0.08 }).bindTooltip('AOI: enemy safe haven and approaches').addTo(G.areas);
  L.marker([11.55, 13.33], { icon: label('AO: 99 Bn', 'big'), interactive: false }).addTo(G.areas);
  L.marker([11.33, 13.55], { icon: label('AOI: forest fringe (enemy)', 'big'), interactive: false }).addTo(G.areas);

  // Step 2A: terrain overlay
  for (const r of SCENARIO.rivers) {
    L.polyline(r.pts, { color: '#1f6fb2', weight: 3, opacity: 0.9 }).bindTooltip(`${r.name} river`).addTo(G.terrain);
    L.marker(mid(r.pts), { icon: label(r.name, 'river'), interactive: false }).addTo(G.terrain);
  }
  L.polyline(SCENARIO.msr.pts, { color: '#c0392b', weight: 5, opacity: 0.9 }).bindTooltip(SCENARIO.msr.name).addTo(G.terrain);
  L.marker([11.69, 13.35], { icon: label('MSR A4-7'), interactive: false }).addTo(G.terrain);
  for (const r of SCENARIO.roads) L.polyline(r.pts, { color: '#c0392b', weight: 3, opacity: 0.7 }).bindTooltip(r.name).addTo(G.terrain);
  for (const w of SCENARIO.woods) L.polygon(w, { color: '#2e7d32', weight: 1, fillColor: '#2e7d32', fillOpacity: 0.25 }).bindTooltip('Woodland and scrub').addTo(G.terrain);
  L.polygon(SCENARIO.forest, { color: '#2e7d32', weight: 1.5, dashArray: '5 5', fillColor: '#2e7d32', fillOpacity: 0.18 }).bindTooltip('Forest fringe (game area): enemy safe haven').addTo(G.terrain);
  for (const st of SCENARIO.settlements) {
    L.circleMarker([st.lat, st.lng], { radius: st.big ? 7 : 4, color: '#5b4a2e', weight: 1.5, fillColor: '#d9b77e', fillOpacity: 1 }).bindTooltip(`${st.name} · ${toGrid(st.lat, st.lng)}`).addTo(G.terrain);
    L.marker([st.lat, st.lng], { icon: label(st.name, st.big ? 'big' : ''), interactive: false }).addTo(G.terrain);
  }

  // Step 2B: combined obstacle overlay
  const wet = () => season(gameNow(s.clock, Date.now())) === 'rainy';
  for (const r of SCENARIO.rivers) L.polyline(r.pts, { color: '#8e2f1c', weight: 12, opacity: 0.28 }).bindTooltip(`${r.name}: ${wet() ? 'severely restricted (in flood)' : 'restricted: cross only at fords in the dry season'}`).addTo(G.coo);
  for (const w of SCENARIO.wetlands) L.circle([w.lat, w.lng], { radius: w.r, color: '#8e2f1c', weight: 1, fillColor: '#8e2f1c', fillOpacity: 0.4 }).bindTooltip('Wetland: severely restricted').addTo(G.coo);
  L.polygon(SCENARIO.forest, { color: '#d97706', weight: 1, fillColor: '#d97706', fillOpacity: 0.25 }).bindTooltip('Forest: restricted for vehicles, good cover for motorcycles and foot').addTo(G.coo);
  for (const w of SCENARIO.woods) L.polygon(w, { color: '#d97706', weight: 1, fillColor: '#d97706', fillOpacity: 0.3 }).bindTooltip('Woodland: restricted').addTo(G.coo);
  L.circle([11.5235, 13.6912], { radius: 1600, color: '#d97706', weight: 1, fillColor: '#d97706', fillOpacity: 0.3 }).bindTooltip('Bama BUA: restricted').addTo(G.coo);
  for (const r of Object.values(ROUTES)) {
    L.marker([r.nai.lat, r.nai.lng], { icon: sym('ov-terrain', 'X', 18) }).bindTooltip(`Crossing point: ${r.nai.name}`).addTo(G.coo);
  }

  // Step 3: mobility corridors
  const mcCol = ['#7b5ea7', '#1f8a70', '#b0490a', '#1f6fb2', '#6b5a3a'];
  SCENARIO.corridors.forEach((m, i) => {
    L.polyline(m.pts, { color: mcCol[i], weight: 30, opacity: 0.2, lineCap: 'round' }).bindTooltip(m.name).addTo(G.mc);
    L.marker(mid(m.pts), { icon: label(m.name), interactive: false }).addTo(G.mc);
  });

  // Step 4: avenues of approach
  for (const [id, r] of Object.entries(ROUTES)) {
    L.polyline(r.pts, { color: '#d9480f', weight: 3, dashArray: '8 6', opacity: 0.9 }).bindTooltip(`${r.aa}: ${r.name} → ${TARGET_LABELS[r.target]}`).addTo(G.aa);
    L.circleMarker(r.pts[r.pts.length - 1], { radius: 6, color: '#d9480f', weight: 3, fill: false }).addTo(G.aa);
    L.marker(r.pts[Math.min(2, r.pts.length - 2)], { icon: label(`${r.aa}·${id}`, 'aa'), interactive: false }).addTo(G.aa);
  }
}

function drawKt() {
  G.kt.clearLayers();
  SCENARIO.ktCandidates.forEach((k, i) => {
    const ans = s.ipb.kt[k.id];
    const cls = ans === undefined ? '' : ans === k.key ? 'yes' : 'no';
    L.marker([k.lat, k.lng], { icon: sym(`kt ${cls}`, String(i + 1), 24), zIndexOffset: 800 }).bindTooltip(`${i + 1}. ${k.name}`).addTo(G.kt);
    L.marker([k.lat, k.lng], { icon: label(`  ${k.name}`), interactive: false }).addTo(G.kt);
  });
}

function drawSitemp() {
  G.sitemp.clearLayers();
  const ml = s.sitemp.mlcoa, md = s.sitemp.mdcoa;
  if (md.route && ROUTES[md.route]) {
    L.polyline(ROUTES[md.route].pts, { color: '#c0392b', weight: 5, dashArray: '2 8', opacity: 0.9 }).addTo(G.sitemp);
    L.marker(ROUTES[md.route].pts[ROUTES[md.route].pts.length - 1], { icon: label('MDCOA', 'aa'), interactive: false }).addTo(G.sitemp);
  }
  if (ml.route && ROUTES[ml.route]) {
    L.polyline(ROUTES[ml.route].pts, { color: '#f29b25', weight: 6, opacity: 0.95 }).addTo(G.sitemp);
    L.marker(ROUTES[ml.route].pts[ROUTES[ml.route].pts.length - 2], { icon: label('MLCOA', 'aa'), interactive: false }).addTo(G.sitemp);
  }
}

function drawNais() {
  G.nai.clearLayers();
  for (const n of s.nais) {
    L.circle([n.lat, n.lng], { radius: n.radiusKm * 1000, color: '#5b4bc4', weight: 2.5, dashArray: '6 4', fillOpacity: 0.08 }).bindTooltip(`${n.id}${n.name ? ': ' + n.name : ''} · ${toGrid(n.lat, n.lng)}`).addTo(G.nai);
    L.marker([n.lat + 0.012, n.lng], { icon: label(n.id), interactive: false }).addTo(G.nai);
  }
}

function drawIntel(day = s.day) {
  G.intel.clearLayers();
  (s.intsums[day] || []).forEach((r, i) => {
    if (r.lat == null) return;
    L.marker([r.lat, r.lng], { icon: sym('intel', String(i + 1), 20), zIndexOffset: 700 }).bindTooltip(`${i + 1}. ${r.src} ${r.grade}: ${r.text}`).addTo(G.intel);
  });
}

function redrawAll() { drawKt(); drawSitemp(); drawNais(); drawIntel(); applyView(); }

map.on('click', (e) => {
  if (tool !== 'nai') return;
  addNai(e.latlng.lat, e.latlng.lng, 'Own choice');
  setTool(null);
});

function addNai(lat, lng, name, route) {
  let i = 1;
  while (s.nais.some((n) => n.id === `NAI ${i}`)) i++;
  s.nais.push({ id: `NAI ${i}`, name, lat, lng, radiusKm: 1.5, route: route || null });
  drawNais(); save(); renderTab();
}

function setTool(t) {
  tool = t;
  const hint = $('#toolhint');
  if (!t) { hint.classList.add('hidden'); map.getContainer().style.cursor = ''; }
  else { hint.textContent = 'Click the map to place your NAI. Press Esc to cancel.'; hint.classList.remove('hidden'); map.getContainer().style.cursor = 'crosshair'; }
}

// ---------- Header ----------
const RANKS = [[-1e9, 'Under review'], [0, 'Lt Col'], [300, 'Col'], [800, 'Brig Gen'], [1500, 'Maj Gen'], [2500, 'Lt Gen']];
function rankOf(score) {
  let i = 0;
  while (i + 1 < RANKS.length && score >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  const lo = Math.max(0, RANKS[i][0]);
  const pct = next ? Math.max(0, Math.min(100, ((score - lo) / (next[0] - lo)) * 100)) : 100;
  return { name: RANKS[i][1], next: next ? next[1] : null, toNext: next ? next[0] - score : 0, pct };
}

function stat(name, value, cls = '') {
  return `<span class="stat ${cls ? 's-' + cls : ''}">${esc(name)} <b>${esc(value)}</b></span>`;
}

function renderTop() {
  const now = gameNow(s.clock, Date.now());
  const cal = calendar(now);
  $('#unit').textContent = `${SCENARIO.unit} · ${SCENARIO.name}`;
  $('#clock').innerHTML = `<i class="ti ti-clock"></i> Day ${dayOf(now)} · <b>${hhmm(now)}</b> · ${esc(cal.label)} · ${season(now)} season · ${s.clock.scale}x${s.clock.paused ? '<span class="paused">PAUSED</span>' : ''}`;
  const r = rankOf(s.score.total);
  $('#rank').innerHTML = `<div><i class="ti ti-star"></i> <b>${esc(r.name)}</b> · ${Math.round(s.score.total)} pts${r.next ? ` · ${Math.round(r.toNext)} to ${esc(r.next)}` : ''}</div><div class="bar"><span style="width:${r.pct}%"></span></div>`;
  const b = s.bn;
  $('#stats').innerHTML = [
    stat('Morale', `${Math.round(b.morale)}%`, b.morale < 40 ? 'bad' : b.morale < 60 ? 'warn' : ''),
    stat('Fuel', `${b.fuelDays.toFixed(1)}d`, b.fuelDays < 1 ? 'bad' : b.fuelDays < 2.5 ? 'warn' : ''),
    stat('Ammo', `${Math.round(b.ammo)}%`, b.ammo < 50 ? 'warn' : ''),
    stat('Civil trust', `${Math.round(s.civil)}%`, s.civil < 35 ? 'bad' : s.civil < 50 ? 'warn' : ''),
    stat('AOR security', `${securityIndex(s)}`),
    stat('Cas', `${b.kia} KIA · ${b.wia} WIA`, b.kia ? 'warn' : ''),
  ].join('');
}

// ---------- Daily checklist ----------
function estimateFilled() {
  return ['mission', 'specified', 'implied', 'constraints', 'ccir', 'coaCompare', 'decision'].filter((k) => (s.estimate[k] || '').trim().length >= 10).length;
}
function ordersToday() {
  const t0 = dayStartMin(s.day) - 30;
  return (s.orders.pending && s.orders.pending.issuedAt >= t0) || (s.orders.active.issuedAt >= t0);
}
function checklist() {
  return [
    { id: 'intel', t: 'Read the INTSUM', sub: 'Mission tab', done: s.ui.readDay === s.day, go: () => setTab('mission') },
    { id: 'ipb', t: 'Do your IPB (MLCOA and NAIs)', sub: 'IPB tab, steps 1 to 7', done: s.ui.ipbDay === s.day && !!s.sitemp.mlcoa.route && s.nais.length > 0, go: () => setTab('ipb') },
    { id: 'est', t: 'Write the combat estimate', sub: 'Estimate tab', done: estimateFilled() >= 5, go: () => setTab('estimate') },
    { id: 'orders', t: 'Issue orders', sub: `Orders take ${ORDER_DELAY_MIN} game minutes to arrive`, done: ordersToday(), go: () => setTab('orders') },
  ];
}
function sgtTip() {
  const c = checklist();
  const next = c.find((x) => !x.done);
  const tips = {
    intel: 'Good morning, Sir! The overnight reports are in. Read them and click a report to see where it came from on the map. Not every report is true. Watch the grades.',
    ipb: 'Sir, the terrain and obstacle overlays are ready for you. Go through the IPB steps. Pick the enemy\'s most likely route and put NAIs on the river crossings.',
    est: 'Sir, write the estimate. Short on time? Press <b>Draft it from my IPB</b> and then edit it.',
    orders: 'Sir, the boys are waiting for orders! Check the tasks that your DSO filled in, then press <b>Issue orders</b>.',
  };
  if (!next) return 'All done for today, Sir. The enemy will move when the enemy moves. Keep an eye on the clock, and come back for the AAR at 0600H.';
  return tips[next.id];
}

function sgtHtml(text) {
  return `<div class="sgt"><div class="face">SGT</div><div class="say"><b>Sgt Musa:</b> ${text}</div></div>`;
}

// ---------- Tabs ----------
function setTab(t) {
  tab = t;
  if (t !== 'aar') { G.aar.clearLayers(); }
  if (t === 'ipb') applyStepView(); else { view = { ...DEFAULT_VIEW }; applyView(); drawIntel(); }
  renderTab();
}
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) setTab(b.dataset.tab);
});

function renderTab() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const body = $('#tabbody');
  const fn = { mission: tabMission, ipb: tabIpb, estimate: tabEstimate, orders: tabOrders, aar: tabAar, log: tabLog, exercise: tabExercise }[tab];
  body.innerHTML = '';
  fn(body);
}

function tabMission(el) {
  s.ui.readDay = s.day;
  const day = s.day;
  const list = checklist();
  const nextIdx = list.findIndex((x) => !x.done);
  el.innerHTML = `
    ${sgtHtml(sgtTip())}
    ${awayNote ? `<p class="note">${esc(awayNote)}</p>` : ''}
    <h3>Today's mission · Day ${day}</h3>
    <div id="checks"></div>
    <h3><i class="ti ti-file-search"></i> INTSUM ${day}</h3>
    <p class="muted">Issued ${stamp(dayStartMin(day) - 30)}. Grade = source reliability (A-F) and credibility (1-6). Click a report to find it on the map.</p>
    <div id="replist"></div>`;
  const ch = $('#checks', el);
  list.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = `check ${c.done ? 'done' : ''} ${i === nextIdx ? 'next' : ''}`;
    d.innerHTML = `<div class="box">${c.done ? '<i class="ti ti-check"></i>' : i + 1}</div><div class="t"><b>${esc(c.t)}</b><small>${esc(c.sub)}</small></div><i class="ti ti-chevron-right"></i>`;
    d.onclick = c.go;
    ch.appendChild(d);
  });
  const rl = $('#replist', el);
  (s.intsums[day] || []).forEach((r, i) => {
    const c = document.createElement('div');
    c.className = 'card report';
    c.innerHTML = `<div class="meta"><span><b>${i + 1}.</b> ${esc(r.src)} <span class="grade">${esc(r.grade)}</span></span><span>${esc(stamp(r.t))}</span></div><div>${esc(r.text)}</div>`;
    c.onclick = () => { if (r.lat != null) map.flyTo([r.lat, r.lng], 12, { duration: 0.6 }); };
    rl.appendChild(c);
  });
  awayNote = '';
  save();
  // Update the checklist tick for "Read the INTSUM" on the first render.
  if (list[0].done === false) setTimeout(() => { if (tab === 'mission') renderTab(); }, 50);
}

// ---------- IPB slide pack ----------
const STEPS = [
  { id: '1', name: 'Areas', view: { areas: true, terrain: false } },
  { id: '2A', name: 'Terrain', view: { terrain: true } },
  { id: '2B', name: 'Obstacles', view: { terrain: false, coo: true } },
  { id: '2C', name: 'Key terrain', view: { terrain: false, kt: true } },
  { id: '3', name: 'MCs', view: { terrain: false, mc: true, kt: true } },
  { id: '4', name: 'AAs', view: { terrain: false, aa: true } },
  { id: '5a', name: 'MLCOA', view: { terrain: false, aa: true, sitemp: true, intel: true } },
  { id: '5b', name: 'MDCOA', view: { terrain: false, aa: true, sitemp: true } },
  { id: '6', name: 'Event (NAIs)', view: { terrain: false, sitemp: true, nai: true } },
  { id: '7', name: 'DSO', view: { terrain: false, sitemp: true, nai: true } },
];

function applyStepView() {
  const st = STEPS[s.ipb.step];
  view = { areas: false, terrain: false, coo: false, kt: false, mc: false, aa: false, sitemp: false, nai: false, intel: false, ...st.view };
  drawKt(); drawSitemp(); drawNais(); drawIntel(); applyView();
}

function goStep(i) {
  s.ipb.step = Math.max(0, Math.min(STEPS.length - 1, i));
  save();
  applyStepView();
  renderTab();
}

function slide(st, draw, why, body = '', done = false) {
  return `<div class="slide"><div class="hd"><span>Step ${st.id} · ${esc(st.name)}</span>${done ? '<span class="tag done">Done for you</span>' : ''}</div>
    <div class="bd"><p><span class="tag draw">DRAW</span>${draw}</p><p><span class="tag why">WHY</span>${why}</p>${body}</div></div>`;
}

function routeOptions(sel, name) {
  const aas = {};
  for (const [id, r] of Object.entries(ROUTES)) (aas[r.aa] = aas[r.aa] || []).push([id, r]);
  return Object.entries(aas).map(([aa, list]) => list.map(([id, r]) => `<label class="opt ${sel === id ? 'sel' : ''}"><input type="radio" name="${name}" value="${id}" ${sel === id ? 'checked' : ''}> <span><b>${aa} · ${esc(r.name)}</b><br><span class="muted">${esc(TARGET_LABELS[r.target])}</span></span></label>`).join('')).join('');
}

function tabIpb(el) {
  const i = s.ipb.step;
  const st = STEPS[i];
  const wet = season(gameNow(s.clock, Date.now())) === 'rainy';
  let html = `<div class="steps">${STEPS.map((x, j) => `<button data-step="${j}" class="${j === i ? 'cur' : j < i ? 'done' : ''}">${x.id}</button>`).join('')}</div>`;
  switch (st.id) {
    case '1':
      html += slide(st, 'The AO is the dashed box: your ground. The AOI (red) is the forest fringe to the south where the enemy lives and moves.', 'You must know where the enemy comes from, not only where you are. Enemy groups leave the forest, cross the Yedseram and strike north.', sgtHtml('Sir, the map is the real ground from OpenStreetMap. Press <b>Next</b> to see the terrain overlay.'));
      break;
    case '2A':
      html += slide(st, 'Major roads red (MSR A4-7 Konduga-Bama). Rivers blue, following their bends (Yedseram, Ngadda, Bararam). Settlements by name. Woodland and the forest fringe green.', 'The MSR is your lifeline. The Yedseram lies across every enemy route from the south. Villages along the river are exposed.',
        `<div class="legend"><span class="sw" style="background:#c0392b"></span>MSR and major roads<span class="sw" style="background:#1f6fb2"></span>Rivers<span class="sw" style="background:#d9b77e;height:12px;width:12px;border-radius:50%"></span>Settlements<span class="sw" style="background:#2e7d32;opacity:.5"></span>Woodland and forest</div>`, true);
      break;
    case '2B':
      html += slide(st, `Severely restricted: wetlands near Lawanti and Konduga${wet ? ' and all rivers (rainy season)' : ''}. Restricted: forest, woodland, Bama BUA${wet ? '' : ' and the rivers (dry season: cross at fords)'}. Crossing points marked X.`, `The enemy moves on motorcycles. ${wet ? 'In the rainy season the rivers flood and the enemy must use the few crossing points.' : 'In the dry season the rivers are low, but banks and soft sand still force motorcycles onto the fords.'} The crossing points are where you can see and stop them.`,
        `<div class="legend"><span class="sw" style="background:#8e2f1c;opacity:.5"></span>Severely restricted<span class="sw" style="background:#d97706;opacity:.5"></span>Restricted<span class="sym ov-terrain" style="width:16px;height:16px">X</span>Crossing point</div>`, true);
      break;
    case '2C': {
      const items = SCENARIO.ktCandidates.map((k, j) => {
        const a = s.ipb.kt[k.id];
        const fb = a === undefined ? '' : `<div class="fb ${a === k.key ? 'good' : 'bad'}"><b>${a === k.key ? 'Correct.' : 'Not quite.'}</b> ${esc(k.why)}</div>`;
        return `<div class="card"><div class="kt"><span class="num">${j + 1}</span><b style="flex:1">${esc(k.name)}</b>
          <button class="btn small ${a === true ? 'on' : ''}" data-kt="${k.id}" data-v="1">Key</button>
          <button class="btn small ${a === false ? 'on' : ''}" data-kt="${k.id}" data-v="0">Not key</button></div>${fb}</div>`;
      }).join('');
      const got = SCENARIO.ktCandidates.filter((k) => s.ipb.kt[k.id] === k.key).length;
      html += slide(st, 'Mark the ground that gives a marked advantage to whoever holds it. Six candidates are numbered on the map.', 'Key terrain tells you what to guard and where the enemy must go. Here it is the river crossings and the MSR junctions.',
        `<p class="muted">Your call on each one (${got}/${SCENARIO.ktCandidates.length} correct):</p>${items}`);
      break;
    }
    case '3':
      html += slide(st, 'Five mobility corridors: ground where a force can move in formation. Each runs from the forest fringe north to the river.', 'The corridors follow open ground between the woodland and the rivers. Motorcycles move fast along them.', '', true);
      break;
    case '4':
      html += slide(st, 'Avenues of approach (orange dashed): the enemy\'s possible routes inside the corridors, each to an objective. AA1 to AA5, with 8 routes.', 'Every route must cross the Yedseram or follow a valley. Each one has a crossing point where you can watch it.',
        Object.entries(ROUTES).map(([id, r]) => `<div class="card soft"><b>${r.aa} · ${id}</b> ${esc(r.name)}<br><span class="muted">→ ${esc(TARGET_LABELS[r.target])} · watch at ${esc(r.nai.name)}</span></div>`).join(''), true);
      break;
    case '5a': {
      const reps = (s.intsums[s.day] || []).map((r, j) => `<div class="card report" data-rep="${j}"><div class="meta"><span><b>${j + 1}.</b> ${esc(r.src)} <span class="grade">${esc(r.grade)}</span></span></div>${esc(r.text)}</div>`).join('');
      html += slide(st, 'Pick the route the enemy will most likely use today and the time window. Compare the INTSUM pins (purple) with the AAs (orange).', 'Your NAIs, patrols and stand-to all follow from the MLCOA. A good grade (A-B, 1-2) is worth more than a poor one.',
        `${sgtHtml('Sir, look for the report pins that sit on an orange route. Two reports on one route is a strong sign.')}
        <h3>Today's reports</h3>${reps}
        <h3>MLCOA: enemy route</h3><div id="mlRoutes">${routeOptions(s.sitemp.mlcoa.route, 'ml')}</div>
        <label>MLCOA: time window</label><select id="mlW"><option value="">Select</option>${Object.entries(WINDOW_LABELS).map(([k, v]) => `<option value="${k}" ${s.sitemp.mlcoa.window === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`);
      break;
    }
    case '5b':
      html += slide(st, 'Pick the course of action that would hurt you most, even if it is less likely.', 'The MDCOA drives your contingency plan: the QRF, stand-to and C-UAS. A drone-backed raid on the FOB is the usual worst case.',
        `<h3>MDCOA: enemy route</h3>${routeOptions(s.sitemp.mdcoa.route, 'md')}
        <label>MDCOA: time window</label><select id="mdW"><option value="">Select</option>${Object.entries(WINDOW_LABELS).map(([k, v]) => `<option value="${k}" ${s.sitemp.mdcoa.window === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`);
      break;
    case '6': {
      const rec = [s.sitemp.mlcoa.route, s.sitemp.mdcoa.route].filter(Boolean);
      const rows = Object.entries(ROUTES).map(([id, r]) => {
        const have = s.nais.find((n) => n.route === id);
        return `<div class="card ${rec.includes(id) ? 'soft' : ''}"><div class="row"><span><b>${r.aa} · ${esc(r.nai.name)}</b>${rec.includes(id) ? ' <span class="tag why">Recommended</span>' : ''}<br><span class="muted">${esc(r.name)}</span></span>
          ${have ? `<button class="btn small danger" style="flex:none" data-delnai="${esc(have.id)}">Remove ${esc(have.id)}</button>` : `<button class="btn small" style="flex:none" data-addnai="${id}">Add NAI</button>`}</div></div>`;
      }).join('');
      html += slide(st, 'Place NAIs where you expect to see the enemy: the crossing points on the MLCOA and MDCOA routes. One click puts an NAI on a crossing.', 'An NAI tells your patrols, ambushes and UAVs where to look. If the enemy passes through it, you get to strike first.',
        `${rows}<p><button class="btn small" id="manualNai"><i class="ti ti-crosshair"></i> Place an NAI by hand</button></p>`);
      break;
    }
    case '7': {
      const opts = [['', 'Not watched'], ...COYS.flatMap((c) => [[`${c}:patrol`, `${c} Coy patrol`], [`${c}:ambush`, `${c} Coy ambush`]]), ['air', 'UAV and air strike']];
      const cur = (nai) => {
        const c = COYS.find((x) => ['patrol', 'ambush'].includes(s.draft.tasks[x].task) && s.draft.tasks[x].nai === nai);
        if (c) return `${c}:${s.draft.tasks[c].task}`;
        return s.draft.air === nai ? 'air' : '';
      };
      const rows = s.nais.map((n) => `<div class="card"><b>${esc(n.id)}</b> ${esc(n.name || '')}<label>If the enemy enters ${esc(n.id)}, who strikes?</label>
        <select data-dso="${esc(n.id)}">${opts.map(([v, t]) => `<option value="${v}" ${cur(n.id) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('');
      html += slide(st, 'Link each NAI to a decision: who watches it and who strikes. Keep one company at the FOB as QRF.', 'The DSO turns your IPB into orders. It shows the commander the decision points in one picture.',
        (s.nais.length ? rows : '<p class="note">Add NAIs in Step 6 first.</p>') + `<p class="muted">Your choices go straight into the draft orders.</p><p><button class="btn primary" id="toOrders"><i class="ti ti-speakerphone"></i> Go to orders</button></p>`);
      break;
    }
    default: break;
  }
  html += `<div class="row" style="margin-top:12px"><button class="btn" id="prev" ${i === 0 ? 'disabled' : ''}><i class="ti ti-arrow-left"></i> Back</button><button class="btn primary" id="next" ${i === STEPS.length - 1 ? 'disabled' : ''}>Next <i class="ti ti-arrow-right"></i></button></div>`;
  el.innerHTML = html;

  el.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => goStep(Number(b.dataset.step)); });
  $('#prev', el).onclick = () => goStep(i - 1);
  $('#next', el).onclick = () => goStep(i + 1);
  el.querySelectorAll('[data-kt]').forEach((b) => {
    b.onclick = () => { s.ipb.kt[b.dataset.kt] = b.dataset.v === '1'; drawKt(); save(); renderTab(); };
  });
  el.querySelectorAll('[data-rep]').forEach((c) => {
    c.onclick = () => { const r = s.intsums[s.day][Number(c.dataset.rep)]; if (r.lat != null) map.flyTo([r.lat, r.lng], 11.5, { duration: 0.6 }); };
  });
  const pickRoute = (key) => (e) => {
    const id = e.target.value;
    s.sitemp[key].route = id;
    s.sitemp[key].target = ROUTES[id].target;
    if (key === 'mlcoa') s.ui.ipbDay = s.day;
    drawSitemp(); save(); renderTab();
  };
  el.querySelectorAll('input[name=ml]').forEach((r) => { r.onchange = pickRoute('mlcoa'); });
  el.querySelectorAll('input[name=md]').forEach((r) => { r.onchange = pickRoute('mdcoa'); });
  const mlW = $('#mlW', el); if (mlW) mlW.onchange = (e) => { s.sitemp.mlcoa.window = e.target.value; s.ui.ipbDay = s.day; save(); };
  const mdW = $('#mdW', el); if (mdW) mdW.onchange = (e) => { s.sitemp.mdcoa.window = e.target.value; save(); };
  el.querySelectorAll('[data-addnai]').forEach((b) => {
    b.onclick = () => { const r = ROUTES[b.dataset.addnai]; s.ui.ipbDay = s.day; addNai(r.nai.lat, r.nai.lng, r.nai.name, b.dataset.addnai); };
  });
  el.querySelectorAll('[data-delnai]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.delnai;
      s.nais = s.nais.filter((n) => n.id !== id);
      COYS.forEach((c) => { if (s.draft.tasks[c].nai === id) s.draft.tasks[c] = { task: 'rest', nai: null, village: null }; });
      if (s.draft.air === id) s.draft.air = null;
      drawNais(); save(); renderTab();
    };
  });
  const mn = $('#manualNai', el); if (mn) mn.onclick = () => setTool('nai');
  el.querySelectorAll('[data-dso]').forEach((sel) => {
    sel.onchange = () => {
      const nai = sel.dataset.dso;
      COYS.forEach((c) => { if (s.draft.tasks[c].nai === nai) s.draft.tasks[c] = { task: 'rest', nai: null, village: null }; });
      if (s.draft.air === nai) s.draft.air = null;
      const v = sel.value;
      if (v === 'air') s.draft.air = nai;
      else if (v) { const [c, t] = v.split(':'); s.draft.tasks[c] = { task: t, nai, village: null }; }
      save(); renderTab();
    };
  });
  const to = $('#toOrders', el); if (to) to.onclick = () => setTab('orders');
}

// ---------- Estimate ----------
const EST_FIELDS = [
  ['mission', 'Q2 Mission (who, what, when, where, why)'],
  ['specified', 'Specified tasks'],
  ['implied', 'Implied tasks'],
  ['constraints', 'Constraints and freedoms'],
  ['ccir', 'CCIRs (PIRs and FFIRs)'],
  ['coaCompare', 'COAs and comparison'],
  ['decision', 'Decision and concept of operations'],
];

function draftEstimate() {
  const ml = ROUTES[s.sitemp.mlcoa.route];
  const md = ROUTES[s.sitemp.mdcoa.route];
  const naiTxt = s.nais.map((n) => `${n.id} (${n.name || toGrid(n.lat, n.lng)})`).join(', ') || 'the river crossings';
  const watch = COYS.filter((c) => ['patrol', 'ambush'].includes(s.draft.tasks[c].task)).map((c) => `${c} Coy to ${s.draft.tasks[c].task} ${s.draft.tasks[c].nai}`).join(', ');
  const qrf = COYS.find((c) => s.draft.tasks[c].task === 'defend_fob');
  return {
    mission: `99 Bn is to secure the MSR between Konduga and Bama and protect Mairami, Aulari and Bararam Kura in order to deny the enemy freedom of action in the AO.`,
    specified: 'Secure the MSR. Protect villages ALFA, BRAVO and CHARLIE. Run the resupply convoy. Hold FOB LION.',
    implied: `Watch ${naiTxt}. Clear the MSR before each convoy. Keep a QRF at the FOB. Keep the trust of the people.`,
    constraints: `Orders take ${ORDER_DELAY_MIN} min to arrive. Fuel ${s.bn.fuelDays.toFixed(1)} days. ROE: protect civilians. Freedom: choose patrol areas.`,
    ccir: `PIR 1: Will the enemy use ${ml ? ml.name : 'the most likely route'}? PIR 2: When will the enemy cross the Yedseram? PIR 3: Does the enemy have drones tonight? FFIR: Fuel below 2 days.`,
    coaCompare: `COA 1: Strike forward at the crossings on ${ml ? ml.aa : 'the MLCOA'}. COA 2: Static defence of the FOB and villages. COA 1 is better: it meets the enemy before the objective and keeps the initiative.${md ? ` Cover the MDCOA (${md.name}) with the QRF.` : ''}`,
    decision: `I will ${watch || 'patrol the crossings'}, keep ${qrf ? qrf + ' Coy' : 'a company'} as QRF at the FOB, set C-UAS ${s.draft.cuas} and stand-to at ${s.draft.standTo}.`,
  };
}

function tabEstimate(el) {
  el.innerHTML = `
    ${sgtHtml('Sir, press <b>Draft it from my IPB</b> and I will write a first draft from your SITEMP, NAIs and DSO. You edit it. The DS will read it.')}
    <p><button class="btn primary" id="draft"><i class="ti ti-wand"></i> Draft it from my IPB</button> <span class="muted">${estimateFilled()}/7 parts complete</span></p>
    ${EST_FIELDS.map(([k, t]) => `<label>${esc(t)}</label><textarea data-k="${k}">${esc(s.estimate[k])}</textarea>`).join('')}
    <p><button class="btn primary" id="toOrders"><i class="ti ti-speakerphone"></i> Go to orders</button></p>`;
  el.querySelectorAll('textarea').forEach((ta) => { ta.oninput = () => { s.estimate[ta.dataset.k] = ta.value; save(); }; });
  $('#draft', el).onclick = () => {
    const d = draftEstimate();
    for (const [k] of EST_FIELDS) if (!(s.estimate[k] || '').trim()) s.estimate[k] = d[k];
    save(); renderTab();
  };
  $('#toOrders', el).onclick = () => setTab('orders');
}

// ---------- Orders ----------
function ordersSummary(o) {
  const t = COYS.map((c) => {
    const x = o.tasks[c];
    const extra = x.task === 'patrol' || x.task === 'ambush' ? ` in ${x.nai || '(no NAI)'}` : x.task === 'protect_village' ? ` ${x.village || ''}` : '';
    return `<b>${c} Coy:</b> ${esc(TASKS[x.task])}${esc(extra)}`;
  });
  t.push(`<b>C-UAS:</b> ${esc(o.cuas)} · <b>Stand-to:</b> ${esc(o.standTo)} · <b>Convoy:</b> ${o.convoy ? 'daily 1100H' : 'no'} · <b>Air:</b> ${esc(o.air || 'none')} · <b>CJTF:</b> ${esc(o.cjtf || 'none')}`);
  return t.map((x) => `<div>${x}</div>`).join('');
}

function tabOrders(el) {
  const d = s.draft;
  const naiOpts = (sel, blank = 'Select NAI') => `<option value="">${blank}</option>` + s.nais.map((n) => `<option ${n.id === sel ? 'selected' : ''}>${esc(n.id)}</option>`).join('');
  const vilOpts = (sel, blank) => `<option value="">${blank}</option>` + Object.entries(SCENARIO.villages).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
  const sel = (map_, v) => Object.entries(map_).map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  el.innerHTML = `
    ${sgtHtml(s.nais.length ? 'Sir, your DSO has filled in the NAI tasks. Check the rest and press <b>Issue orders</b>.' : 'Sir, you have no NAIs yet. Do IPB Steps 6 and 7 first: they fill these orders for you.')}
    <h3>Orders in effect</h3>
    <div class="card soft">${ordersSummary(s.orders.active)}</div>
    ${s.orders.pending ? `<p class="note"><i class="ti ti-truck-delivery"></i> New orders are on the way. They take effect at ${esc(stamp(s.orders.pending.effectiveAt))}.</p>` : ''}
    <h3>Draft orders</h3>
    ${COYS.map((c) => {
      const x = d.tasks[c]; const st = s.bn.coys[c];
      return `<div class="card"><div class="row"><b style="flex:none">${c} Coy</b><span class="muted" style="text-align:right">fatigue ${Math.round(st.fatigue)}%</span></div>
        <select data-coy="${c}" data-f="task">${sel(TASKS, x.task)}</select>
        ${x.task === 'patrol' || x.task === 'ambush' ? `<select data-coy="${c}" data-f="nai" style="margin-top:6px">${naiOpts(x.nai)}</select>` : ''}
        ${x.task === 'protect_village' ? `<select data-coy="${c}" data-f="village" style="margin-top:6px">${vilOpts(x.village, 'Select village')}</select>` : ''}
      </div>`;
    }).join('')}
    <div class="card"><b>Support and battalion tasks</b>
      <label>Counter-UAS posture</label><select id="cuas">${sel({ normal: 'Normal', high: 'High (jammers manned all night)' }, d.cuas)}</select>
      <label>Stand-to</label><select id="standTo">${sel({ dawn: 'Dawn (0400H-0700H)', dusk: 'Dusk (1730H-2030H)', midnight: 'Midnight (2300H-0200H)', continuous: 'Continuous (tires everyone)' }, d.standTo)}</select>
      <label>UAV and air strike on</label><select id="air">${naiOpts(d.air, 'No request')}</select>
      <label>CJTF early warning in</label><select id="cjtf">${vilOpts(d.cjtf, 'No tasking')}</select>
      <label class="row" style="color:inherit"><input type="checkbox" id="convoy" ${d.convoy ? 'checked' : ''} style="flex:none"> Run the daily resupply convoy (1100H)</label>
    </div>
    <p class="muted">Order delay: ${ORDER_DELAY_MIN} game minutes (${Math.round(ORDER_DELAY_MIN / s.clock.scale)} real minutes). Issue early.</p>
    <div class="row"><button class="btn primary" id="issue"><i class="ti ti-send"></i> Issue orders</button><button class="btn" id="reset">Copy current orders</button></div>`;
  el.querySelectorAll('[data-coy]').forEach((x) => {
    x.onchange = () => { d.tasks[x.dataset.coy][x.dataset.f] = x.value || null; save(); if (x.dataset.f === 'task') renderTab(); };
  });
  $('#cuas', el).onchange = (e) => { d.cuas = e.target.value; save(); };
  $('#standTo', el).onchange = (e) => { d.standTo = e.target.value; save(); };
  $('#air', el).onchange = (e) => { d.air = e.target.value || null; save(); };
  $('#cjtf', el).onchange = (e) => { d.cjtf = e.target.value || null; save(); };
  $('#convoy', el).onchange = (e) => { d.convoy = e.target.checked; save(); };
  $('#issue', el).onclick = () => {
    const bad = COYS.filter((c) => (['patrol', 'ambush'].includes(d.tasks[c].task) && !d.tasks[c].nai) || (d.tasks[c].task === 'protect_village' && !d.tasks[c].village));
    if (bad.length) { toast('Orders not complete', `Give ${bad.join(', ')} Coy an NAI or a village.`, 'warn'); return; }
    issueOrders(s, d, Date.now());
    toast('Orders issued', `They reach the companies at ${stamp(s.orders.pending.effectiveAt)}.`, 'good');
    save(); renderTab();
  };
  $('#reset', el).onclick = () => { s.draft = clone(s.orders.active); save(); renderTab(); };
}

// ---------- AAR and replay ----------
const OUTCOME = {
  interdicted: ['ENEMY STOPPED', true], repelled: ['ATTACK REPELLED', true], village_warned: ['VILLAGE WARNED', true],
  village_attacked: ['VILLAGE ATTACKED', false], fob_penetrated: ['FOB PENETRATED', false], ied_emplaced: ['IED PLANTED', false], enemy_resupplied: ['ENEMY RESUPPLIED', false],
};

function aarDays() {
  return Object.keys(s.aars).map(Number).filter((d) => s.aars[d] && s.aars[d].result).sort((a, b) => b - a);
}

function densify(pts, per = 25) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < per; k++) {
    const t = k / per;
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

let replayTimer = null;
function replay(day, ms = 6000) {
  return new Promise((resolve) => {
    clearInterval(replayTimer);
    G.aar.clearLayers();
    const plan = s.plans[day];
    const a = s.aars[day];
    const r = ROUTES[plan.routeId];
    const nais = a.yourNais || [];
    nais.forEach((n) => L.circle([n.lat, n.lng], { radius: n.radiusKm * 1000, color: '#5b4bc4', weight: 2, dashArray: '6 4', fillOpacity: 0.08 }).addTo(G.aar));
    L.polyline(r.pts, { color: '#c0392b', weight: 2, opacity: 0.35, dashArray: '4 6' }).addTo(G.aar);
    map.flyToBounds(L.latLngBounds(r.pts.concat([[SCENARIO.fob.lat, SCENARIO.fob.lng]])).pad(0.25), { duration: 0.8 });
    const path = densify(r.pts);
    let stop = path.length - 1;
    const contact = a.result.contactNai && nais.find((n) => n.id === a.result.contactNai);
    if (contact) {
      const idx = path.findIndex((p) => distToRouteKm([contact.lat, contact.lng], [p, p]) <= contact.radiusKm);
      if (idx >= 0) stop = idx;
    }
    const trail = L.polyline([path[0]], { color: '#7a0d0d', weight: 6, dashArray: '10 5' }).addTo(G.aar);
    const en = L.marker(path[0], { icon: sym('enemy pulse', 'EN', 24), zIndexOffset: 2000 }).bindTooltip(`${plan.fighters} fighters${plan.drones ? ' + drones' : ''}`, { permanent: true, direction: 'right', className: 'map-label' }).addTo(G.aar);
    let i = 0;
    const stepMs = Math.max(16, ms / (stop + 1));
    setTimeout(() => {
      replayTimer = setInterval(() => {
        i++;
        if (i > stop) {
          clearInterval(replayTimer);
          const [txt, ok] = contact ? [`CONTACT! ${contact.id}`, true] : OUTCOME[a.result.outcome] || ['ACTION', false];
          L.marker(path[stop], { icon: label(txt, `burst ${ok ? 'ok' : ''}`), zIndexOffset: 3000, interactive: false }).addTo(G.aar);
          L.circle(path[stop], { radius: 1200, color: ok ? '#2e7d32' : '#c0392b', weight: 3, fillOpacity: 0.25 }).addTo(G.aar);
          resolve(a.result);
          return;
        }
        trail.addLatLng(path[i]);
        en.setLatLng(path[i]);
      }, stepMs);
    }, 900);
  });
}

function tabAar(el) {
  const days = aarDays();
  if (!days.length) {
    el.innerHTML = `${sgtHtml('No enemy action yet, Sir. When the enemy moves, come here and press <b>Replay</b> to watch it on the map.')}`;
    return;
  }
  const day = aarDay && days.includes(aarDay) ? aarDay : days[0];
  const a = s.aars[day];
  const plan = s.plans[day];
  const ipb = a.ipb;
  const res = a.result;
  const ys = a.yourSitemp || s.sitemp;
  const yes = (v) => (v ? '<span class="good"><i class="ti ti-circle-check"></i></span>' : '<span class="bad"><i class="ti ti-circle-x"></i></span>');
  const lessons = [];
  const r = ROUTES[plan.routeId];
  if (!ipb.naiHit) lessons.push(`No NAI covered the enemy route. The enemy used ${r.aa}: ${r.name}. The best place to watch it was ${r.nai.name}.`);
  if (!ipb.targetOk) lessons.push(`The objective was "${TARGET_LABELS[plan.target]}". Which reports pointed to it?`);
  if (!ipb.windowOk) lessons.push(`The enemy moved at ${hhmm(plan.time)} (${WINDOW_LABELS[plan.window]}). Match stand-to and patrol timings to it.`);
  if (plan.drones) lessons.push('The enemy used armed drones. A high C-UAS posture defeats them.');
  if (ipb.estPts < 15) lessons.push('The estimate was not complete. Use "Draft it from my IPB" to save time.');
  const [otxt, ok] = OUTCOME[res.outcome] || [res.outcome, false];
  el.innerHTML = `
    <div class="row"><h2 style="margin:0">AAR · Day ${day}</h2><select id="aday" style="flex:none;width:auto">${days.map((d) => `<option value="${d}" ${d === day ? 'selected' : ''}>Day ${d}</option>`).join('')}</select></div>
    <p><button class="btn primary" id="replay"><i class="ti ti-player-play"></i> Replay the enemy action</button></p>
    <div class="card" style="text-align:center"><div class="big ${ok ? 'good' : 'bad'}">${esc(otxt)}</div><div class="muted">${esc(TARGET_LABELS[plan.target])} · ${hhmm(plan.time)} · ${plan.fighters} fighters${plan.drones ? ' · armed drones' : ''}</div></div>
    <div class="compare">
      <div class="card"><b>Your MLCOA</b><br>${esc(ys.mlcoa.route ? `${ROUTES[ys.mlcoa.route].aa} · ${ROUTES[ys.mlcoa.route].name}` : 'Not set')}<br><span class="muted">${esc(WINDOW_LABELS[ys.mlcoa.window] || '')}</span></div>
      <div class="card"><b>What the enemy did</b><br>${esc(`${r.aa} · ${r.name}`)}<br><span class="muted">${esc(WINDOW_LABELS[plan.window])}</span></div>
    </div>
    <h3>IPB score: ${ipb.total}/100</h3>
    <div class="score-grid">
      <span>NAI on the enemy route (40)</span>${yes(ipb.naiHit)}
      <span>Objective correct (15)</span>${yes(ipb.targetOk)}
      <span>Route correct (10)</span>${yes(ipb.routeOk)}
      <span>Time window correct (10)</span>${yes(ipb.windowOk)}
      <span>MDCOA considered (10)</span>${yes(ipb.mdOk)}
      <span>Estimate complete (15)</span><span>${ipb.estPts}</span>
    </div>
    <h3>What happened (${res.opsPts >= 0 ? '+' : ''}${res.opsPts} pts)</h3>
    ${res.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
    <p class="muted">Own: ${res.ownKia} KIA, ${res.ownWia} WIA. Civilians harmed: ${res.civHarm}.</p>
    ${lessons.length ? `<h3>Teaching points</h3>${lessons.map((l) => `<p>• ${esc(l)}</p>`).join('')}` : sgtHtml('Textbook, Sir! Your IPB matched the enemy.')}`;
  $('#aday', el).onchange = (e) => { aarDay = Number(e.target.value); G.aar.clearLayers(); renderTab(); };
  $('#replay', el).onclick = () => replay(day);
}

function tabLog(el) {
  el.innerHTML = `<h2>Battalion log</h2>` + s.log.slice(0, 200).map((l) => `<div class="log-item"><span class="t">${esc(stamp(l.t))}</span><span class="${l.kind === 'good' ? 'good' : l.kind === 'bad' ? 'bad' : l.kind === 'warn' ? 'warn' : ''}">${esc(l.text)}</span></div>`).join('');
}

function tabExercise(el) {
  el.innerHTML = `
    <h2>More</h2>
    <p><button class="btn primary" id="tour2"><i class="ti ti-help-circle"></i> Replay the guided tour</button></p>
    <h3>Time</h3>
    <p>Game time runs <b>${s.clock.scale}x</b> real time. At 10x, a game period takes 10% of the real period: 1 real hour = 10 game hours, and 1 game day = 2.4 real hours. The battle goes on when you close the page.</p>
    <label>Time scale</label>
    <select id="scale">${[1, 10, 30, 60, 240].map((v) => `<option value="${v}" ${v === s.clock.scale ? 'selected' : ''}>${v}x${v === TIME_SCALE ? ' (default)' : ''}</option>`).join('')}</select>
    <p class="row"><button class="btn" id="pause">${s.clock.paused ? 'Resume' : 'Pause'}</button><button class="btn" id="skip">Skip to the enemy action</button></p>
    <p class="muted">Pause, skip and scale are DS tools for solo training. The online version will not allow them.</p>
    <h3>Save file</h3>
    <p class="row"><button class="btn" id="export">Export save</button><label class="btn" style="text-align:center;margin:0;color:var(--olive)">Import save<input type="file" id="import" accept=".json" hidden></label></p>
    <h3>New campaign</h3>
    <p><button class="btn danger" id="newgame">Start a new campaign</button></p>
    <h3>About</h3>
    <p class="muted">Training game. The ground comes from OpenStreetMap (roads, rivers, settlements). The FOB, enemy camps, routes and events are fictional. They do not show any real unit location or operation.</p>`;
  $('#tour2', el).onclick = () => startTour();
  $('#scale', el).onchange = (e) => { setScale(s.clock, Number(e.target.value), Date.now()); save(); renderTop(); };
  $('#pause', el).onclick = () => { setPaused(s.clock, !s.clock.paused, Date.now()); save(); renderTop(); renderTab(); };
  $('#skip', el).onclick = () => skipToAction();
  $('#export', el).onclick = () => {
    const blob = new Blob([JSON.stringify(s, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `battalion-command-day${s.day}.json`;
    a.click();
  };
  $('#import', el).onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.clock || !data.plans || data.scenario !== SCENARIO.id) throw new Error('bad file');
      s = data; if (!s.draft) s.draft = clone(s.orders.active); if (!s.ui) s.ui = { readDay: 0, ipbDay: 0 }; if (!s.ipb) s.ipb = { step: 0, kt: {} };
      save(); redrawAll(); renderTop(); renderTab();
    } catch { toast('Import failed', 'That file is not a save for this scenario.', 'bad'); }
  };
  $('#newgame', el).onclick = () => {
    if (!confirm('Start a new campaign? Your current campaign will be lost unless you export it first.')) return;
    s = fresh(); aarDay = null; G.aar.clearLayers();
    save(); redrawAll(); renderTop(); setTab('mission');
  };
}

function skipToAction() {
  const now = gameNow(s.clock, Date.now());
  const plan = s.plans[s.day];
  const target = plan && !plan.resolved && plan.time > now ? plan.time + 1 : dayStartMin(s.day + 1) + 1;
  skipAhead(s.clock, target - now, Date.now());
  tick(true);
}

// ---------- Toasts ----------
function toast(title, text, kind = 'info', action) {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = `<b>${esc(title)}</b>${esc(text)}`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn small'; b.style.marginTop = '6px'; b.textContent = action.label;
    b.onclick = () => { action.fn(); t.remove(); };
    t.appendChild(document.createElement('br')); t.appendChild(b);
  }
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), action ? 12000 : 6000);
}

// ---------- Guided tour ----------
const TOUR = [
  { sel: null, title: 'Welcome, Commander!', text: 'You command 99 Bn on the real ground between Konduga and Bama. The enemy hides in the forest to the south. Your job: read the intelligence, work out where the enemy will strike, and stop them first. This tour takes one minute.' },
  { sel: '#clock', title: 'The clock never stops', text: 'Game time runs 10 times faster than real time. One game day takes 2.4 real hours. The battle goes on even when you close the page.' },
  { sel: '#stats', title: 'Your battalion', text: 'Morale, fuel, ammunition, civil trust and casualties. Fuel only comes by convoy. Civil trust brings you better tip-offs.' },
  { sel: '#rank', title: 'Earn promotion', text: 'Good IPB and good results earn points. Points earn promotion from Lt Col upwards.' },
  { sel: '#map', title: 'The real ground', text: 'Rivers, roads and villages come from OpenStreetMap. The blue box is FOB LION. A, B and C are the villages you protect. Use the chips at the top to switch overlays on and off.' },
  { sel: '[data-tab=mission]', tab: 'mission', title: 'Start here every day', text: 'The Mission tab gives you a 4-step checklist and the morning INTSUM. Sgt Musa tells you what to do next.' },
  { sel: '[data-tab=ipb]', tab: 'ipb', title: 'IPB, one step at a time', text: 'The IPB tab is your slide pack: Steps 1 to 7. The terrain and obstacle overlays are done for you. You pick the key terrain, the MLCOA and the NAIs.' },
  { sel: '[data-tab=estimate]', tab: 'estimate', title: 'The estimate', text: 'One button drafts the estimate from your IPB. Edit it in your own words.' },
  { sel: '[data-tab=orders]', tab: 'orders', title: 'Orders', text: 'Your DSO fills in most of the orders. Check them and press Issue orders. They take 90 game minutes to reach the companies.' },
  { sel: '[data-tab=aar]', tab: 'aar', title: 'Watch what happened', text: 'After the enemy moves, the AAR replays the action on the map and scores your IPB. This is where you learn.' },
  { sel: '#tourBtn', tab: 'mission', title: 'That is it!', text: 'Press Tour at any time to see this again. Good luck, Sir.' },
];
let tourI = 0;
function startTour() { tourI = 0; $('#tour').classList.remove('hidden'); showTour(); }
function endTour() { $('#tour').classList.add('hidden'); try { localStorage.setItem('bc-tour-done', '1'); } catch { /* ignore */ } }
function showTour() {
  const st = TOUR[tourI];
  if (st.tab && st.tab !== tab) setTab(st.tab);
  const spot = $('#tour .spot');
  const bub = $('#tour .bubble');
  bub.innerHTML = `<h4>${esc(st.title)}</h4><p>${esc(st.text)}</p><div class="nav"><button class="btn small" id="tskip">Skip tour</button><span class="muted">${tourI + 1}/${TOUR.length}</span><button class="btn primary small" id="tnext">${tourI === TOUR.length - 1 ? 'Start playing' : 'Next'}</button></div>`;
  const W = window.innerWidth, H = window.innerHeight;
  if (st.sel && $(st.sel)) {
    const r = $(st.sel).getBoundingClientRect();
    Object.assign(spot.style, { display: 'block', left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    const bw = Math.min(330, W - 24);
    let left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), W - bw - 12);
    let top = r.bottom + 14;
    if (top + 200 > H) top = Math.max(12, r.top - 214);
    if (r.height > H * 0.5) { top = Math.max(12, r.top + 20); left = Math.min(r.left + 20, W - bw - 12); }
    Object.assign(bub.style, { left: `${left}px`, top: `${top}px` });
  } else {
    Object.assign(spot.style, { display: 'block', left: `${W / 2}px`, top: `${H / 2}px`, width: '0px', height: '0px' });
    Object.assign(bub.style, { left: `${(W - Math.min(330, W - 24)) / 2}px`, top: `${H / 2 - 110}px` });
  }
  $('#tskip').onclick = endTour;
  $('#tnext').onclick = () => { if (tourI === TOUR.length - 1) endTour(); else { tourI++; showTour(); } };
}
$('#tourBtn').onclick = startTour;

// ---------- Game loop ----------
let saveCount = 0;
function tick(force = false) {
  const prevDay = s.day;
  const resolvedBefore = s.plans[s.day] && s.plans[s.day].resolved;
  advance(s, Date.now());
  const key = s.log[0] ? `${s.log[0].t}|${s.log.length}` : '';
  renderTop();
  if (key !== lastLogKey || force) {
    const fresh = [];
    for (const l of s.log) { if (`${l.t}` === lastLogKey.split('|')[0]) break; fresh.push(l); if (fresh.length > 4) break; }
    lastLogKey = key;
    const plan = s.plans[prevDay];
    if (plan && plan.resolved && !resolvedBefore) {
      const res = s.aars[prevDay].result;
      const [txt, ok] = OUTCOME[res.outcome] || ['ACTION', false];
      toast(ok ? 'Contact! Good news, Sir' : 'Enemy action!', `${txt}: ${res.lines[0] || ''}`, ok ? 'good' : 'bad', { label: 'Watch the replay', fn: () => { aarDay = prevDay; setTab('aar'); replay(prevDay); } });
    } else if (s.day !== prevDay) {
      toast(`Day ${s.day} begins`, 'New INTSUM is in. The AAR for yesterday is ready.', 'info');
    }
    drawIntel(); drawNais();
    if (['mission', 'aar', 'log'].includes(tab) || (tab === 'orders' && !document.activeElement?.matches('select'))) renderTab();
    save();
  } else if (++saveCount % 10 === 0) save();
}

drawStatic();
redrawAll();
renderTop();
renderTab();
setInterval(tick, 1000);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setTool(null); });
window.addEventListener('beforeunload', save);
window.addEventListener('resize', () => { if (!$('#tour').classList.contains('hidden')) showTour(); });

let tourSeen = false;
try { tourSeen = localStorage.getItem('bc-tour-done') === '1'; } catch { /* ignore */ }
if (!tourSeen && !DEMO && params.get('tour') !== '0') setTimeout(startTour, 600);

// Hooks for the demo video and for testing.
window.__bc = {
  get state() { return s; }, setTab, goStep, replay, skipToAction, startTour, addNai, renderTab, map,
  caption(text, small) { const c = $('#caption'); if (!text) { c.classList.add('hidden'); return; } c.innerHTML = `${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`; c.classList.remove('hidden'); },
};
