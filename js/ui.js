// Browser interface: map, panels and the game loop.
import { SAVE_KEY, TIME_SCALE, ORDER_DELAY_MIN } from './config.js';
import { gameNow, hhmm, stamp, calendar, season, setPaused, setScale, skipAhead, dayOf } from './clock.js';
import { SCENARIO, TARGET_LABELS, WINDOW_LABELS, TASKS, toGrid } from './scenario.js';
import { newCampaign, advance, issueOrders, defaultOrders, securityIndex, dayStartMin, COYS } from './engine.js';

const L = window.L;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- State ----------
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}

let s = load() || newCampaign();
if (!s.draft) s.draft = clone(s.orders.active);
let tab = 'reports';
let tool = null;
let aarDay = null;
let intsumDay = null;
let awayNote = '';
const layerOn = { terrain: true, obstacle: true, key: true, nais: true, intel: true };

// Catch up on everything that happened while the page was closed.
{
  const before = s.processedTo;
  const now = advance(s, Date.now());
  const gap = now - before;
  if (gap > 60) awayNote = `While you were away, ${Math.round(gap / 60)} game hours passed (${Math.round(gap / 60 / TIME_SCALE * 10) / 10} real hours). Check the Log and the AAR.`;
  save();
}

// ---------- Map ----------
const map = L.map('map', { zoomSnap: 0.5 }).fitBounds(SCENARIO.bounds);
const base = {
  'Topographic (OpenTopoMap)': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: 'Map data &copy; OpenStreetMap contributors, SRTM | Style &copy; OpenTopoMap (CC-BY-SA)' }),
  'Street (OpenStreetMap)': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }),
  'Satellite (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' }),
};
base['Topographic (OpenTopoMap)'].addTo(map);
L.control.layers(base, null, { position: 'topright' }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);

const gGame = L.layerGroup().addTo(map);
const gGrid = L.layerGroup().addTo(map);
const gOv = { terrain: L.layerGroup().addTo(map), obstacle: L.layerGroup().addTo(map), key: L.layerGroup().addTo(map) };
const gNai = L.layerGroup().addTo(map);
const gIntel = L.layerGroup().addTo(map);
const gAar = L.layerGroup().addTo(map);

const sym = (cls, text, size = 22) => L.divIcon({ className: '', html: `<div class="sym ${cls}" style="width:${size}px;height:${size}px"><span>${esc(text)}</span></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const label = (text, cls = '') => L.divIcon({ className: `map-label ${cls}`, html: esc(text), iconSize: null });

function drawStatic() {
  const g = SCENARIO.grid;
  for (let e = 0; e <= 55; e += 5) {
    const lng = g.originLng + e / g.kmPerDegLng;
    L.polyline([[11.30, lng], [11.76, lng]], { color: '#5a5f8a', weight: 0.6, opacity: 0.5, interactive: false }).addTo(gGrid);
    L.marker([11.305, lng], { icon: label(String(e * 10).padStart(3, '0'), 'grid'), interactive: false }).addTo(gGrid);
  }
  for (let n = 0; n <= 50; n += 5) {
    const lat = g.originLat + n / g.kmPerDegLat;
    L.polyline([[lat, 13.30], [lat, 13.80]], { color: '#5a5f8a', weight: 0.6, opacity: 0.5, interactive: false }).addTo(gGrid);
    L.marker([lat, 13.302], { icon: label(String(n * 10).padStart(3, '0'), 'grid'), interactive: false }).addTo(gGrid);
  }
  L.rectangle(SCENARIO.bounds, { color: '#4b5d3a', weight: 2, fill: false, dashArray: '8 6', interactive: false }).addTo(gGame);
  L.polygon(SCENARIO.forest, { color: '#3b6d11', weight: 1, fillOpacity: 0.12, dashArray: '4 4' }).bindTooltip('Forest fringe (game area): enemy safe haven').addTo(gGame);
  L.polyline(SCENARIO.msr, { color: '#1f2420', weight: 4, opacity: 0.65, dashArray: '10 6' }).bindTooltip('MSR (game overlay)').addTo(gGame);
  L.marker([SCENARIO.fob.lat, SCENARIO.fob.lng], { icon: sym('fob', 'FOB', 30) }).bindTooltip(`${SCENARIO.fob.name} (${SCENARIO.unit}) ${toGrid(SCENARIO.fob.lat, SCENARIO.fob.lng)}`).addTo(gGame);
  for (const [k, v] of Object.entries(SCENARIO.villages)) {
    L.marker([v.lat, v.lng], { icon: sym('village', k[0], 20) }).bindTooltip(`${v.name} ${toGrid(v.lat, v.lng)}`).addTo(gGame);
    L.marker([v.lat, v.lng], { icon: label(v.name), interactive: false }).addTo(gGame);
  }
}

function itemPopup(kind, item) {
  const div = document.createElement('div');
  const title = kind === 'nai' ? item.id : item.label;
  div.innerHTML = `<b>${esc(title)}</b><br>${esc(toGrid(item.lat, item.lng))}<br>`;
  const del = document.createElement('button');
  del.className = 'btn small danger';
  del.textContent = 'Delete';
  del.onclick = () => {
    if (kind === 'nai') s.nais = s.nais.filter((n) => n.id !== item.id);
    else s.overlays[kind] = s.overlays[kind].filter((o) => o.id !== item.id);
    map.closePopup();
    drawOverlays(); renderTab(); save();
  };
  div.appendChild(del);
  return div;
}

const OV_META = {
  terrain: { cls: 'ov-terrain', short: 'T', name: 'Terrain note' },
  obstacle: { cls: 'ov-obstacle', short: 'X', name: 'Obstacle' },
  key: { cls: 'ov-key', short: 'K', name: 'Key terrain' },
};

function drawOverlays() {
  for (const k of Object.keys(gOv)) {
    gOv[k].clearLayers();
    if (!layerOn[k]) continue;
    for (const o of s.overlays[k]) {
      L.marker([o.lat, o.lng], { icon: sym(OV_META[k].cls, OV_META[k].short, 20) }).bindPopup(() => itemPopup(k, o)).addTo(gOv[k]);
      L.marker([o.lat, o.lng], { icon: label(o.label), interactive: false }).addTo(gOv[k]);
    }
  }
  gNai.clearLayers();
  if (layerOn.nais) {
    for (const n of s.nais) {
      L.circle([n.lat, n.lng], { radius: n.radiusKm * 1000, color: '#534ab7', weight: 2, dashArray: '6 4', fillOpacity: 0.06 }).bindPopup(() => itemPopup('nai', n)).addTo(gNai);
      L.marker([n.lat, n.lng], { icon: label(n.id), interactive: false }).addTo(gNai);
    }
  }
}

function drawIntel() {
  gIntel.clearLayers();
  if (!layerOn.intel) return;
  const day = intsumDay || s.day;
  (s.intsums[day] || []).forEach((r, i) => {
    if (r.lat == null) return;
    L.marker([r.lat, r.lng], { icon: sym('intel', String(i + 1), 18) }).bindTooltip(`${i + 1}. ${r.src} ${r.grade}: ${r.text}`).addTo(gIntel);
  });
}

function drawAar(day) {
  gAar.clearLayers();
  if (!day || !s.plans[day]) return;
  const plan = s.plans[day];
  const r = SCENARIO.routes[plan.routeId];
  L.polyline(r.pts, { color: '#a32d2d', weight: 4, opacity: 0.9 }).bindTooltip(`Actual enemy route (${plan.routeId}) Day ${day}`).addTo(gAar);
  const start = r.pts[0];
  L.marker(start, { icon: sym('enemy', 'EN', 22) }).bindTooltip('Enemy start point (camp)').addTo(gAar);
  const end = r.pts[r.pts.length - 1];
  L.circleMarker(end, { radius: 9, color: '#a32d2d', weight: 3, fill: false }).bindTooltip(TARGET_LABELS[plan.target]).addTo(gAar);
  const aar = s.aars[day];
  (aar?.yourNais || []).forEach((n) => {
    L.circle([n.lat, n.lng], { radius: n.radiusKm * 1000, color: '#888780', weight: 1.5, dashArray: '2 4', fill: false }).bindTooltip(`Your ${n.id} at the time`).addTo(gAar);
  });
  map.fitBounds(L.latLngBounds(r.pts).pad(0.3));
}

map.on('click', (e) => {
  if (!tool) return;
  const { lat, lng } = e.latlng;
  if (tool === 'nai') {
    let i = 1;
    while (s.nais.some((n) => n.id === `NAI ${i}`)) i++;
    s.nais.push({ id: `NAI ${i}`, lat, lng, radiusKm: 1.5 });
  } else {
    const text = window.prompt(`${OV_META[tool].name} label:`, OV_META[tool].name);
    if (text === null) return;
    s.overlays[tool].push({ id: `${tool}-${Date.now()}`, lat, lng, label: text.slice(0, 60) || OV_META[tool].name });
  }
  drawOverlays(); renderTab(); save();
});

function setTool(t) {
  tool = t;
  const hint = $('#toolhint');
  if (!t) { hint.classList.add('hidden'); map.getContainer().style.cursor = ''; }
  else {
    hint.textContent = `Click the map to place: ${t === 'nai' ? 'NAI' : OV_META[t].name}. Press Stop when done.`;
    hint.classList.remove('hidden');
    map.getContainer().style.cursor = 'crosshair';
  }
  if (tab === 'ipb') renderTab();
}

// ---------- Top bar ----------
function statHtml(name, value, cls = '') {
  return `<span class="stat ${cls ? 's-' + cls : ''}">${esc(name)} <b>${esc(value)}</b></span>`;
}

function renderTop() {
  const now = gameNow(s.clock, Date.now());
  const cal = calendar(now);
  $('#unit').textContent = `${SCENARIO.unit} · ${SCENARIO.name}`;
  $('#clock').innerHTML = `Day ${dayOf(now)} · <b>${hhmm(now)}</b> · ${esc(cal.label)} · ${season(now)} season · ${s.clock.scale}x${s.clock.paused ? '<span class="paused">PAUSED</span>' : ''}`;
  const b = s.bn;
  $('#stats').innerHTML = [
    statHtml('Morale', `${Math.round(b.morale)}%`, b.morale < 40 ? 'bad' : b.morale < 60 ? 'warn' : ''),
    statHtml('Fuel', `${b.fuelDays.toFixed(1)} days`, b.fuelDays < 1 ? 'bad' : b.fuelDays < 2.5 ? 'warn' : ''),
    statHtml('Ammo', `${Math.round(b.ammo)}%`, b.ammo < 50 ? 'warn' : ''),
    statHtml('Civil confidence', `${Math.round(s.civil)}%`, s.civil < 35 ? 'bad' : s.civil < 50 ? 'warn' : ''),
    statHtml('AOR security', `${securityIndex(s)}`),
    statHtml('Cas', `${b.kia} KIA / ${b.wia} WIA`, b.kia ? 'warn' : ''),
    statHtml('Score', `${Math.round(s.score.total)}`),
  ].join('');
}

// ---------- Tabs ----------
function renderTab() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const body = $('#tabbody');
  const fn = { reports: tabReports, ipb: tabIpb, estimate: tabEstimate, orders: tabOrders, aar: tabAar, log: tabLog, exercise: tabExercise }[tab];
  body.innerHTML = '';
  fn(body);
}

$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  if (tab !== 'aar') { gAar.clearLayers(); if (tab !== 'reports') { intsumDay = null; drawIntel(); } }
  renderTab();
});

function tabReports(el) {
  const day = intsumDay || s.day;
  const days = Object.keys(s.intsums).map(Number).sort((a, b) => b - a);
  el.innerHTML = `
    ${awayNote ? `<p class="note">${esc(awayNote)}</p>` : ''}
    <div class="row"><h3>INTSUM ${day}</h3>
      <select id="isday">${days.map((d) => `<option value="${d}" ${d === day ? 'selected' : ''}>Day ${d}${d === s.day ? ' (current)' : ''}</option>`).join('')}</select></div>
    <p class="muted">Issued ${stamp(dayStartMin(day) - 30)}. Grade = source reliability (A-F) and information credibility (1-6). Some reports are false. Click a report to see it on the map.</p>
    <div id="replist"></div>
    <h3>Your task this cycle</h3>
    <p>1. Read the reports. 2. Update your overlays, NAIs and SITEMP (IPB tab). 3. Write the estimate. 4. Issue orders before the enemy moves. The next INTSUM and the AAR arrive at 0600H.</p>`;
  const list = $('#replist', el);
  (s.intsums[day] || []).forEach((r, i) => {
    const c = document.createElement('div');
    c.className = 'card report';
    c.innerHTML = `<div class="meta"><span>${i + 1}. ${esc(r.src)} · <span class="grade">${esc(r.grade)}</span></span><span>${esc(stamp(r.t))}</span></div><div>${esc(r.text)}</div>`;
    c.onclick = () => { if (r.lat != null) map.setView([r.lat, r.lng], 12); };
    list.appendChild(c);
  });
  $('#isday', el).onchange = (e) => { intsumDay = Number(e.target.value) === s.day ? null : Number(e.target.value); drawIntel(); renderTab(); };
  awayNote = '';
}

function options(map_, selected, blank) {
  return (blank ? `<option value="">${esc(blank)}</option>` : '') + Object.entries(map_).map(([k, v]) => `<option value="${esc(k)}" ${k === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
}

function tabIpb(el) {
  const btn = (t, txt) => `<button class="btn small ${tool === t ? 'on' : ''}" data-tool="${t}">${txt}</button>`;
  const chk = (k, txt) => `<label class="row" style="color:inherit"><input type="checkbox" data-layer="${k}" ${layerOn[k] ? 'checked' : ''} style="flex:none"> ${txt}</label>`;
  el.innerHTML = `
    <h3>IPB steps</h3>
    <p><b>Step 1.</b> Define the battlespace: the AO is the dashed box. Change the base map (top right) to satellite or topographic.</p>
    <p><b>Step 2.</b> Describe the battlespace effects. Build three separate overlays: terrain, combined obstacle and key terrain.</p>
    <p><b>Step 3.</b> Evaluate the threat from the INTSUM: tracks, tips, grades.</p>
    <p><b>Step 4.</b> Determine enemy COAs. Set the MLCOA and MDCOA below. Put NAIs where you expect to see the enemy move.</p>
    <h3>Map tools</h3>
    <div class="tools">${btn('terrain', 'Terrain note')}${btn('obstacle', 'Obstacle')}${btn('key', 'Key terrain')}${btn('nai', 'NAI')}<button class="btn small" data-tool="">Stop</button></div>
    <h3>Layers</h3>
    ${chk('terrain', `Terrain overlay (${s.overlays.terrain.length})`)}
    ${chk('obstacle', `Combined obstacle overlay (${s.overlays.obstacle.length})`)}
    ${chk('key', `Key terrain overlay (${s.overlays.key.length})`)}
    ${chk('nais', `NAIs (${s.nais.length})`)}
    ${chk('intel', 'INTSUM pins')}
    <h3>NAIs</h3>
    <div id="nailist">${s.nais.length ? '' : '<p class="muted">No NAIs yet. Use the NAI tool.</p>'}</div>
    <h3>SITEMP</h3>
    <label>MLCOA: enemy objective</label><select id="mlT">${options(TARGET_LABELS, s.sitemp.mlcoa.target, 'Select')}</select>
    <label>MLCOA: time window</label><select id="mlW">${options(WINDOW_LABELS, s.sitemp.mlcoa.window, 'Select')}</select>
    <label>MDCOA: enemy objective</label><select id="mdT">${options(TARGET_LABELS, s.sitemp.mdcoa.target, 'Select')}</select>
    <label>MDCOA: time window</label><select id="mdW">${options(WINDOW_LABELS, s.sitemp.mdcoa.window, 'Select')}</select>
    <p class="muted">The game scores your IPB at the moment the enemy acts: NAI on the real route (40), MLCOA objective (25), time window (10), MDCOA set (10), estimate complete (15).</p>`;
  el.querySelectorAll('[data-tool]').forEach((b) => { b.onclick = () => setTool(b.dataset.tool || null); });
  el.querySelectorAll('[data-layer]').forEach((c) => {
    c.onchange = () => { layerOn[c.dataset.layer] = c.checked; drawOverlays(); drawIntel(); };
  });
  const list = $('#nailist', el);
  s.nais.forEach((n) => {
    const row = document.createElement('div');
    row.className = 'card row';
    row.innerHTML = `<span><b>${esc(n.id)}</b><br><span class="muted">${esc(toGrid(n.lat, n.lng))}</span></span>
      <select>${[0.5, 1, 1.5, 2, 3].map((r) => `<option value="${r}" ${r === n.radiusKm ? 'selected' : ''}>radius ${r} km</option>`).join('')}</select>
      <button class="btn small danger" style="flex:none">Delete</button>`;
    row.querySelector('select').onchange = (e) => { n.radiusKm = Number(e.target.value); drawOverlays(); save(); };
    row.querySelector('button').onclick = () => { s.nais = s.nais.filter((x) => x !== n); drawOverlays(); renderTab(); save(); };
    row.querySelector('span').onclick = () => map.setView([n.lat, n.lng], 12);
    list.appendChild(row);
  });
  const bind = (id, obj, key) => { $(id, el).onchange = (e) => { obj[key] = e.target.value; save(); }; };
  bind('#mlT', s.sitemp.mlcoa, 'target'); bind('#mlW', s.sitemp.mlcoa, 'window');
  bind('#mdT', s.sitemp.mdcoa, 'target'); bind('#mdW', s.sitemp.mdcoa, 'window');
}

const EST_FIELDS = [
  ['mission', 'Mission from higher (who, what, when, where, why)'],
  ['specified', 'Specified tasks'],
  ['implied', 'Implied tasks'],
  ['constraints', 'Constraints and freedoms'],
  ['ccir', 'CCIRs (PIRs and FFIRs)'],
  ['coaCompare', 'COA development and comparison'],
  ['decision', 'Decision and concept of operations'],
];

function tabEstimate(el) {
  el.innerHTML = `
    <h3>Combat estimate</h3>
    <p class="muted">Write each part in short, active sentences. The game checks that each part is complete (10 characters or more). Your DS can read it in the save file.</p>
    ${EST_FIELDS.map(([k, t]) => `<label>${esc(t)}</label><textarea data-k="${k}">${esc(s.estimate[k])}</textarea>`).join('')}
    <p><button class="btn primary" id="toOrders">Go to orders</button></p>`;
  el.querySelectorAll('textarea').forEach((ta) => { ta.oninput = () => { s.estimate[ta.dataset.k] = ta.value; save(); }; });
  $('#toOrders', el).onclick = () => { tab = 'orders'; renderTab(); };
}

function ordersSummary(o) {
  const t = COYS.map((c) => {
    const x = o.tasks[c];
    const extra = x.task === 'patrol' || x.task === 'ambush' ? ` in ${x.nai || '(no NAI)'}` : x.task === 'protect_village' ? ` ${x.village || '(no village)'}` : '';
    return `${c} Coy: ${TASKS[x.task]}${extra}`;
  });
  t.push(`C-UAS: ${o.cuas}. Stand-to: ${o.standTo}. Convoy: ${o.convoy ? 'daily 1100H' : 'no'}. Air: ${o.air || 'none'}. CJTF screen: ${o.cjtf || 'none'}.`);
  return t.map((x) => `<div>${esc(x)}</div>`).join('');
}

function tabOrders(el) {
  const d = s.draft;
  const naiOpts = (sel) => `<option value="">Select NAI</option>` + s.nais.map((n) => `<option ${n.id === sel ? 'selected' : ''}>${esc(n.id)}</option>`).join('');
  const vilOpts = (sel, blank) => `<option value="">${blank}</option>` + Object.keys(SCENARIO.villages).map((v) => `<option ${v === sel ? 'selected' : ''}>${v}</option>`).join('');
  el.innerHTML = `
    <h3>Orders in effect</h3>
    <div class="card">${ordersSummary(s.orders.active)}</div>
    ${s.orders.pending ? `<p class="note">New orders are on their way. They take effect at ${esc(stamp(s.orders.pending.effectiveAt))}.</p>` : ''}
    <h3>Draft orders</h3>
    ${COYS.map((c) => {
      const x = d.tasks[c]; const st = s.bn.coys[c];
      return `<div class="card"><b>${c} Coy</b> <span class="muted">strength ${Math.round(st.strength)}% · fatigue ${Math.round(st.fatigue)}%</span>
        <select data-coy="${c}" data-f="task">${options(TASKS, x.task)}</select>
        ${x.task === 'patrol' || x.task === 'ambush' ? `<select data-coy="${c}" data-f="nai">${naiOpts(x.nai)}</select>` : ''}
        ${x.task === 'protect_village' ? `<select data-coy="${c}" data-f="village">${vilOpts(x.village, 'Select village')}</select>` : ''}
      </div>`;
    }).join('')}
    <div class="card"><b>Support and battalion tasks</b>
      <label>Counter-UAS posture</label><select id="cuas">${options({ normal: 'Normal', high: 'High (jammers manned all night)' }, d.cuas)}</select>
      <label>Stand-to</label><select id="standTo">${options({ dawn: 'Dawn (0400H-0700H)', dusk: 'Dusk (1730H-2030H)', midnight: 'Midnight (2300H-0200H)', continuous: 'Continuous (tires all coys)' }, d.standTo)}</select>
      <label>Air support request on</label><select id="air">${naiOpts(d.air).replace('Select NAI', 'No request')}</select>
      <label>CJTF early-warning screen in</label><select id="cjtf">${vilOpts(d.cjtf, 'No tasking')}</select>
      <label class="row" style="color:inherit"><input type="checkbox" id="convoy" ${d.convoy ? 'checked' : ''} style="flex:none"> Run the daily resupply convoy (1100H)</label>
    </div>
    <p class="muted">Order delay: ${ORDER_DELAY_MIN} game minutes (${ORDER_DELAY_MIN / s.clock.scale} real minutes). Issue early.</p>
    <div class="row"><button class="btn primary" id="issue">Issue orders</button><button class="btn" id="reset">Copy orders in effect</button></div>`;
  el.querySelectorAll('[data-coy]').forEach((sel) => {
    sel.onchange = () => {
      d.tasks[sel.dataset.coy][sel.dataset.f] = sel.value || null;
      save();
      if (sel.dataset.f === 'task') renderTab();
    };
  });
  $('#cuas', el).onchange = (e) => { d.cuas = e.target.value; save(); };
  $('#standTo', el).onchange = (e) => { d.standTo = e.target.value; save(); };
  $('#air', el).onchange = (e) => { d.air = e.target.value || null; save(); };
  $('#cjtf', el).onchange = (e) => { d.cjtf = e.target.value || null; save(); };
  $('#convoy', el).onchange = (e) => { d.convoy = e.target.checked; save(); };
  $('#issue', el).onclick = () => {
    const bad = COYS.filter((c) => (['patrol', 'ambush'].includes(d.tasks[c].task) && !d.tasks[c].nai) || (d.tasks[c].task === 'protect_village' && !d.tasks[c].village));
    if (bad.length) { alert(`Complete the orders for ${bad.join(', ')} Coy first.`); return; }
    issueOrders(s, d, Date.now());
    save(); renderTab();
  };
  $('#reset', el).onclick = () => { s.draft = clone(s.orders.active); save(); renderTab(); };
}

function tabAar(el) {
  const days = Object.keys(s.aars).map(Number).filter((d) => d < s.day).sort((a, b) => b - a);
  if (!days.length) {
    el.innerHTML = `<h3>After-action review</h3><p class="muted">The first AAR arrives at 0600H on Day 2. It shows what the enemy really did and how your IPB compared.</p>`;
    return;
  }
  const day = aarDay && days.includes(aarDay) ? aarDay : days[0];
  const a = s.aars[day];
  const p = a.plan;
  const yes = (v) => (v ? '<span class="good tick">Yes</span>' : '<span class="bad tick">No</span>');
  const res = a.result;
  const lessons = [];
  if (!a.ipb.naiHit) lessons.push(`No NAI covered the enemy route. Look again at the true reports in INTSUM ${day}: they lay along route ${p.routeId}.`);
  if (!a.ipb.targetOk) lessons.push(`The enemy objective was "${p.targetLabel}". Which indicators pointed to it?`);
  if (!a.ipb.windowOk) lessons.push(`The enemy acted at ${hhmm(p.time)} (${p.windowLabel}). Match stand-to and patrol timings to the threat window.`);
  if (p.drones) lessons.push('The enemy used armed drones. A high C-UAS posture defeats them.');
  if (a.ipb.estPts < 15) lessons.push('Your estimate was not complete. Finish every part before you issue orders.');
  el.innerHTML = `
    <div class="row"><h3>AAR Day ${day}</h3><select id="aday">${days.map((d) => `<option value="${d}" ${d === day ? 'selected' : ''}>Day ${d}</option>`).join('')}</select></div>
    <div class="compare">
      <div class="card"><b>Your SITEMP</b><div class="muted">MLCOA</div>${esc(TARGET_LABELS[a.yourSitemp?.mlcoa.target] || 'Not set')}<br>${esc(WINDOW_LABELS[a.yourSitemp?.mlcoa.window] || '')}</div>
      <div class="card"><b>What happened</b><div class="muted">Enemy COA</div>${esc(p.targetLabel)}<br>${esc(hhmm(p.time))} · ${p.fighters} fighters${p.drones ? ' · armed drones' : ''}</div>
    </div>
    <h3>IPB score: ${a.ipb.total}/100</h3>
    <div class="score-grid">
      <span>NAI on the enemy route (40)</span>${yes(a.ipb.naiHit)}
      <span>MLCOA objective correct (25)</span>${yes(a.ipb.targetOk)}
      <span>Time window correct (10)</span>${yes(a.ipb.windowOk)}
      <span>MDCOA considered (10)</span>${yes(a.ipb.mdOk)}
      <span>Estimate complete (15)</span><span>${a.ipb.estPts}</span>
    </div>
    <h3>Execution: ${esc(res.outcome.replace(/_/g, ' '))} (${res.opsPts >= 0 ? '+' : ''}${res.opsPts})</h3>
    ${res.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
    <p class="muted">Own: ${res.ownKia} KIA, ${res.ownWia} WIA. Civilians harmed: ${res.civHarm}.</p>
    ${lessons.length ? `<h3>Teaching points</h3>${lessons.map((l) => `<p>• ${esc(l)}</p>`).join('')}` : '<p class="good">Well done. Your IPB matched the enemy.</p>'}
    <p><button class="btn primary" id="showAar">Show the enemy route on the map</button> <button class="btn" id="hideAar">Clear</button></p>`;
  $('#aday', el).onchange = (e) => { aarDay = Number(e.target.value); gAar.clearLayers(); renderTab(); };
  $('#showAar', el).onclick = () => { intsumDay = day; layerOn.intel = true; drawIntel(); drawAar(day); };
  $('#hideAar', el).onclick = () => { gAar.clearLayers(); intsumDay = null; drawIntel(); };
}

function tabLog(el) {
  el.innerHTML = `<h3>Battalion log</h3>` + s.log.slice(0, 200).map((l) => `<div class="log-item"><span class="t">${esc(stamp(l.t))}</span><span class="${l.kind === 'good' ? 'good' : l.kind === 'bad' ? 'bad' : l.kind === 'warn' ? 'warn' : ''}">${esc(l.text)}</span></div>`).join('');
}

function tabExercise(el) {
  el.innerHTML = `
    <h3>Time</h3>
    <p>Game time runs <b>${s.clock.scale}x</b> real time. At 10x, a game period takes 10% of the real period: 1 real hour = 10 game hours, and 1 game day = 2.4 real hours. The battle goes on when you close the page.</p>
    <label>Time scale</label>
    <select id="scale">${[1, 10, 30, 60, 240].map((v) => `<option value="${v}" ${v === s.clock.scale ? 'selected' : ''}>${v}x${v === TIME_SCALE ? ' (default)' : ''}</option>`).join('')}</select>
    <p class="row"><button class="btn" id="pause">${s.clock.paused ? 'Resume' : 'Pause'}</button><button class="btn" id="skip">Skip to next 0600H</button></p>
    <p class="muted">Pause, skip and scale are exercise-control (DS) tools for solo training. The online community version will not allow them.</p>
    <h3>Save file</h3>
    <p class="row"><button class="btn" id="export">Export save</button><label class="btn" style="text-align:center;margin:0;color:var(--olive)">Import save<input type="file" id="import" accept=".json" hidden></label></p>
    <h3>New campaign</h3>
    <p><button class="btn danger" id="newgame">Start a new campaign</button></p>
    <h3>About</h3>
    <p class="muted">Training game. The base map shows real ground from open data. The FOB, villages, camps, routes and events are fictional. They do not show any real unit location or operation.</p>`;
  $('#scale', el).onchange = (e) => { setScale(s.clock, Number(e.target.value), Date.now()); save(); renderTop(); };
  $('#pause', el).onclick = () => { setPaused(s.clock, !s.clock.paused, Date.now()); save(); renderTop(); renderTab(); };
  $('#skip', el).onclick = () => {
    const now = gameNow(s.clock, Date.now());
    skipAhead(s.clock, dayStartMin(s.day + 1) - now + 0.5, Date.now());
    tick(true);
  };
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
      if (!data.clock || !data.plans) throw new Error('bad file');
      s = data; if (!s.draft) s.draft = clone(s.orders.active);
      save(); drawOverlays(); drawIntel(); renderTop(); renderTab();
    } catch { alert('That file is not a Battalion Command save.'); }
  };
  $('#newgame', el).onclick = () => {
    if (!confirm('Start a new campaign? Your current campaign will be lost unless you export it first.')) return;
    s = newCampaign(); s.draft = clone(s.orders.active);
    aarDay = null; intsumDay = null; gAar.clearLayers();
    save(); drawOverlays(); drawIntel(); renderTop(); renderTab();
  };
}

// ---------- Game loop ----------
let saveCount = 0;
function tick(force = false) {
  const key = `${s.day}|${s.log.length}|${s.log[0]?.t}|${!!s.orders.pending}`;
  advance(s, Date.now());
  const changed = key !== `${s.day}|${s.log.length}|${s.log[0]?.t}|${!!s.orders.pending}`;
  renderTop();
  if (changed || force) {
    drawIntel();
    if (['reports', 'aar', 'log'].includes(tab) || (tab === 'orders' && !document.activeElement?.matches('select'))) renderTab();
    save();
  } else if (++saveCount % 10 === 0) save();
}

drawStatic();
drawOverlays();
drawIntel();
renderTop();
renderTab();
setInterval(tick, 1000);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setTool(null); });
window.addEventListener('beforeunload', save);
