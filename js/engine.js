// Game engine. Pure logic, no browser code, so it runs in Node tests too.
import { DAY_MIN, DAY_START_MIN, ORDER_DELAY_MIN, CONVOY_TIME_MIN } from './config.js';
import { newClock, gameNow, dayOf, stamp, season } from './clock.js';
import { makeRng } from './rng.js';
import { SCENARIO, TARGET_LABELS, WINDOW_LABELS, toGrid, distToRouteKm, distKm } from './scenario.js';

const COYS = ['A', 'B', 'C'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function dayStartMin(day) {
  return (day - 1) * DAY_MIN + DAY_START_MIN;
}

function defaultOrders() {
  return {
    tasks: {
      A: { task: 'defend_fob', nai: null, village: null },
      B: { task: 'rest', nai: null, village: null },
      C: { task: 'rest', nai: null, village: null },
    },
    cuas: 'normal',
    standTo: 'dawn',
    convoy: false,
    air: null,
    cjtf: null,
    issuedAt: 0,
    effectiveAt: 0,
  };
}

export function newCampaign({ seed = String(Date.now()), realNowMs = Date.now(), scale } = {}) {
  const start = dayStartMin(1);
  const s = {
    version: 1,
    seed,
    scenario: SCENARIO.id,
    clock: newClock(realNowMs, start, scale),
    processedTo: start,
    day: 0,
    bn: {
      morale: 70,
      fuelDays: 5,
      ammo: 100,
      kia: 0,
      wia: 0,
      vehiclesLost: 0,
      coys: Object.fromEntries(COYS.map((c) => [c, { strength: 100, fatigue: 10 }])),
    },
    civil: 50,
    enemy: { strength: 60, drones: 2, ied: null },
    overlays: { terrain: [], obstacle: [], key: [] },
    nais: [],
    sitemp: { mlcoa: { route: '', target: '', window: '' }, mdcoa: { route: '', target: '', window: '' } },
    ipb: { step: 0, kt: {} },
    estimate: { mission: '', specified: '', implied: '', constraints: '', ccir: '', coaCompare: '', decision: '' },
    orders: { active: defaultOrders(), pending: null },
    plans: {},
    intsums: {},
    aars: {},
    log: [],
    score: { total: 0, days: [] },
    lastOutcome: null,
  };
  startDay(s, 1);
  return s;
}

function log(s, t, text, kind = 'info') {
  s.log.unshift({ t, text, kind });
  if (s.log.length > 400) s.log.length = 400;
}

// ---------- Enemy plan ----------
function windowRange(win, day) {
  const base = (day - 1) * DAY_MIN;
  if (win === 'day') return [base + 600, base + 1080];
  if (win === 'evening') return [base + 1080, base + 1320];
  return [base + 1320, base + 1800]; // night: 2200H to 0600H next day
}

export function generatePlan(s, day) {
  const rng = makeRng(s.seed, 'plan', day);
  const e = s.enemy;
  const wet = season(dayStartMin(day)) === 'rainy';
  const weights = [
    ['fob', 2 + (e.strength > 60 ? 1 : 0) + (s.lastOutcome === 'raid_success' ? 1 : 0)],
    ['msr', 3 + (wet ? 1 : 0) + (e.ied ? -2 : 0)],
    ['village', 3 + (s.civil < 40 ? 1 : 0)],
    ['movement', 2 + (e.strength < 35 ? 3 : 0)],
  ];
  let target = rng.weighted(weights);
  if (target === 'village') target = rng.pick(['village:ALFA', 'village:BRAVO', 'village:CHARLIE']);
  const routeIds = Object.keys(SCENARIO.routes).filter((id) => SCENARIO.routes[id].target === target);
  const routeId = rng.pick(routeIds);
  const win = target.startsWith('village') ? rng.pick(['evening', 'evening', 'night']) : target === 'fob' || target === 'msr' ? 'night' : rng.pick(['night', 'day']);
  const [lo, hi] = windowRange(win, day);
  const time = lo + rng.int(0, hi - lo - 30);
  const fighters = Math.round(15 + (e.strength / 100) * 60 + rng.int(0, 15));
  const drones = target === 'fob' && e.drones > 0 && rng.chance(0.65);
  // Most dangerous COA for the AAR teaching point.
  const mdcoa = e.drones > 0 ? 'fob' : 'village:ALFA';
  return { day, target, routeId, window: win, time, fighters, drones, mdcoa, resolved: false };
}

// ---------- INTSUM ----------
const GRADES_GOOD = ['B2', 'B3', 'C2', 'A2'];
const GRADES_POOR = ['C3', 'D3', 'E4', 'C4', 'F6'];

function indicatorText(target, where) {
  switch (target) {
    case 'fob': return `Intercept: radio chatter about "greeting the big house". Fighters gathering near ${where}.`;
    case 'msr': return `Herder reports men digging near the road at night, close to ${where}.`;
    case 'movement': return `Many motorcycles with loads crossing near ${where}, moving east.`;
    default: return `Strangers asking about ${TARGET_LABELS[target].replace('Attack on ', '')} and its market day. Seen near ${where}.`;
  }
}

export function generateIntsum(s, day) {
  const plan = s.plans[day];
  const rng = makeRng(s.seed, 'intsum', day);
  const reports = [];
  const t0 = dayStartMin(day) - 30;
  const route = SCENARIO.routes[plan.routeId].pts;
  const sources = ['Patrol', 'CJTF', 'HUMINT', 'UAV', 'SIGINT', 'Sentry'];

  // True indicators. Better civil confidence gives more and better tips.
  const nTrue = s.civil >= 60 ? 2 : 1;
  for (let i = 0; i < nTrue; i++) {
    const p = route[rng.int(1, route.length - 2)];
    const jitter = [p[0] + (rng.next() - 0.5) * 0.02, p[1] + (rng.next() - 0.5) * 0.02];
    const src = rng.pick(sources);
    const text = i === 0 ? indicatorText(plan.target, toGrid(jitter[0], jitter[1])) : `${src === 'UAV' ? 'UAV' : 'Patrol'}: fresh motorcycle tracks at ${toGrid(jitter[0], jitter[1])}, heading ${route[route.length - 1][0] > p[0] ? 'north' : 'south'}.`;
    reports.push({ src, grade: rng.pick(GRADES_GOOD), text, lat: jitter[0], lng: jitter[1], truth: true });
  }
  if (plan.drones && rng.chance(0.6)) {
    reports.push({ src: 'Sentry', grade: 'B2', text: 'Small drone heard over the FOB perimeter at about 0200H. No attack followed.', lat: SCENARIO.fob.lat, lng: SCENARIO.fob.lng, truth: true });
  }

  // False or misleading reports. Low civil confidence gives more noise.
  const nFalse = s.civil < 40 ? 3 : s.civil < 60 ? 2 : 1;
  const otherRoutes = Object.keys(SCENARIO.routes).filter((id) => id !== plan.routeId);
  for (let i = 0; i < nFalse; i++) {
    const rid = rng.pick(otherRoutes);
    const r = SCENARIO.routes[rid];
    const p = r.pts[rng.int(1, r.pts.length - 2)];
    const src = rng.pick(sources);
    reports.push({ src, grade: rng.pick(GRADES_POOR.concat(GRADES_GOOD.slice(2))), text: indicatorText(r.target, toGrid(p[0], p[1])), lat: p[0], lng: p[1], truth: false });
  }

  if (s.enemy.ied) {
    reports.push({ src: 'Logistics', grade: 'A1', text: 'Drivers report a freshly disturbed patch on the MSR shoulder. Not confirmed.', lat: s.enemy.ied.lat, lng: s.enemy.ied.lng, truth: true });
  }

  // Shuffle, so the order gives no clue.
  for (let i = reports.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [reports[i], reports[j]] = [reports[j], reports[i]];
  }
  reports.forEach((r, i) => { r.id = `${day}-${i + 1}`; r.t = t0 + i * 7; });
  return reports;
}

// ---------- Day cycle ----------
function startDay(s, day) {
  s.day = day;
  s.plans[day] = generatePlan(s, day);
  s.intsums[day] = generateIntsum(s, day);
  log(s, dayStartMin(day), `INTSUM ${day} received: ${s.intsums[day].length} reports.`, 'intel');
}

function endOfDayUpkeep(s, day) {
  const o = s.orders.active;
  const mounted = COYS.filter((c) => ['patrol', 'clear_msr', 'escort', 'protect_village', 'ambush'].includes(o.tasks[c].task)).length;
  const wet = season(dayStartMin(day)) === 'rainy';
  s.bn.fuelDays = clamp(s.bn.fuelDays - (1 + 0.25 * mounted) * (wet ? 1.2 : 1), 0, 7);
  for (const c of COYS) {
    const t = o.tasks[c].task;
    const f = s.bn.coys[c];
    f.fatigue = clamp(f.fatigue + (t === 'rest' ? -25 : t === 'defend_fob' ? 4 : 12), 0, 100);
    f.strength = clamp(f.strength + (t === 'rest' ? 3 : 0), 0, 100);
  }
  if (o.standTo === 'continuous') COYS.forEach((c) => { s.bn.coys[c].fatigue = clamp(s.bn.coys[c].fatigue + 6, 0, 100); });
  s.bn.morale = clamp(s.bn.morale + (s.bn.morale < 60 ? 2 : -1) - (COYS.some((c) => s.bn.coys[c].fatigue > 80) ? 5 : 0), 0, 100);
  s.enemy.strength = clamp(s.enemy.strength + 2, 0, 100);
  if (s.bn.fuelDays <= 0.5) log(s, dayStartMin(day + 1), 'Fuel is critical. Mounted patrols are not possible until a convoy arrives.', 'warn');

  // Surrenders when the enemy is weak.
  const rng = makeRng(s.seed, 'surrender', day);
  if (s.enemy.strength < 25 && rng.chance(0.35)) {
    const n = rng.int(3, 12);
    s.enemy.strength = clamp(s.enemy.strength - 4, 0, 100);
    s.civil = clamp(s.civil + 5, 0, 100);
    s.score.total += 20;
    log(s, dayStartMin(day + 1) - 60, `${n} fighters surrendered at ${SCENARIO.villages[rng.pick(['ALFA', 'BRAVO', 'CHARLIE'])].name}. Hand them over for safe-corridor processing.`, 'good');
  }
}

// ---------- Resolution ----------
function fatigueFactor(c, s) {
  return 1 - s.bn.coys[c].fatigue / 150;
}

function naiOnRoute(s, naiId, routePts) {
  const n = s.nais.find((x) => x.id === naiId);
  if (!n) return false;
  return distToRouteKm([n.lat, n.lng], routePts) <= n.radiusKm;
}

function standToMatches(standTo, time) {
  const m = ((time % DAY_MIN) + DAY_MIN) % DAY_MIN;
  if (standTo === 'continuous') return true;
  if (standTo === 'dawn') return m >= 240 && m < 420;
  if (standTo === 'dusk') return m >= 1050 && m < 1230;
  if (standTo === 'midnight') return m >= 1380 || m < 120;
  return false;
}

export function scoreIpb(s, plan) {
  const route = SCENARIO.routes[plan.routeId].pts;
  const naiHit = s.nais.some((n) => distToRouteKm([n.lat, n.lng], route) <= n.radiusKm);
  const targetOk = s.sitemp.mlcoa.target === plan.target;
  const routeOk = s.sitemp.mlcoa.route === plan.routeId;
  const windowOk = s.sitemp.mlcoa.window === plan.window;
  const mdOk = !!s.sitemp.mdcoa.target;
  const est = s.estimate;
  const filled = ['mission', 'specified', 'implied', 'constraints', 'ccir', 'coaCompare', 'decision'].filter((k) => (est[k] || '').trim().length >= 10).length;
  const estPts = Math.round((filled / 7) * 15);
  const total = (naiHit ? 40 : 0) + (targetOk ? 15 : 0) + (routeOk ? 10 : 0) + (windowOk ? 10 : 0) + (mdOk ? 10 : 0) + estPts;
  return { naiHit, targetOk, routeOk, windowOk, mdOk, estPts, total };
}

export function resolveEnemyAction(s, plan) {
  const rng = makeRng(s.seed, 'resolve', plan.day);
  const o = s.orders.active;
  const route = SCENARIO.routes[plan.routeId].pts;
  const lines = [];
  let ownKia = 0, ownWia = 0, enemyLoss = 0, civHarm = 0;
  let outcome = '';
  const fuelOk = s.bn.fuelDays > 0.5;

  // 1. Detection and interdiction on the route.
  let interdicted = false;
  let contactNai = null;
  for (const c of COYS) {
    const t = o.tasks[c];
    if ((t.task === 'patrol' || t.task === 'ambush') && t.nai && naiOnRoute(s, t.nai, route)) {
      const base = t.task === 'ambush' ? 0.6 : 0.65;
      const p = base * fatigueFactor(c, s) * (t.task === 'patrol' && !fuelOk ? 0.4 : 1);
      if (rng.chance(p)) {
        interdicted = true;
        const loss = t.task === 'ambush' ? rng.int(25, 45) : rng.int(10, 25);
        enemyLoss += loss;
        ownWia += t.task === 'ambush' ? rng.int(0, 1) : rng.int(0, 3);
        contactNai = t.nai;
        lines.push(`${c} Coy ${t.task === 'ambush' ? 'sprang its ambush' : 'made contact on patrol'} in ${t.nai}. The enemy group broke off with heavy losses.`);
        break;
      } else {
        lines.push(`${c} Coy was in ${t.nai} on the enemy route but did not detect the enemy.`);
      }
    }
  }
  if (!interdicted && o.air && naiOnRoute(s, o.air, route)) {
    if (rng.chance(0.5)) {
      interdicted = true;
      enemyLoss += rng.int(15, 30);
      contactNai = o.air;
      lines.push(`The air strike on ${o.air} hit the enemy column on the move.`);
    } else {
      lines.push(`Air asset over ${o.air} arrived late and found nothing.`);
    }
  }

  // 2. Action at the objective.
  if (interdicted) {
    outcome = 'interdicted';
  } else if (plan.target === 'fob') {
    let def = 1 + COYS.filter((c) => o.tasks[c].task === 'defend_fob').length * 1.2;
    if (standToMatches(o.standTo, plan.time)) { def += 1; lines.push('Troops were at stand-to when the attack began.'); }
    let atk = plan.fighters / 22 + rng.next() * 1.5;
    if (plan.drones) {
      if (o.cuas === 'high') lines.push('Counter-UAS teams jammed the enemy drones before they dropped munitions.');
      else { atk += 1.5; ownWia += rng.int(1, 4); lines.push('Enemy drones dropped munitions inside the perimeter before the ground assault.'); }
    }
    if (def >= atk) {
      outcome = 'repelled';
      enemyLoss += rng.int(15, 35);
      ownWia += rng.int(0, 3);
      lines.push(`The ${plan.fighters}-strong assault on ${SCENARIO.fob.name} was repelled.`);
    } else {
      outcome = 'fob_penetrated';
      ownKia += rng.int(2, 6); ownWia += rng.int(4, 10);
      s.bn.vehiclesLost += rng.int(1, 3);
      s.bn.ammo = clamp(s.bn.ammo - 25, 0, 100);
      s.bn.morale = clamp(s.bn.morale - 15, 0, 100);
      s.lastOutcome = 'raid_success';
      lines.push(`The enemy broke into ${SCENARIO.fob.name}, burnt vehicles and took weapons before withdrawing.`);
    }
  } else if (plan.target === 'msr') {
    const p = route[route.length - 1];
    s.enemy.ied = { lat: p[0], lng: p[1], since: plan.day };
    outcome = 'ied_emplaced';
    lines.push(`The enemy emplaced an IED on the MSR at ${toGrid(p[0], p[1])}. It stays until you clear it or a convoy hits it.`);
  } else if (plan.target.startsWith('village:')) {
    const v = plan.target.split(':')[1];
    const guard = COYS.find((c) => o.tasks[c].task === 'protect_village' && o.tasks[c].village === v);
    const warned = o.cjtf === v && rng.chance(0.3 + s.civil / 200);
    if (guard) {
      outcome = 'repelled';
      enemyLoss += rng.int(10, 25);
      ownWia += rng.int(0, 2);
      lines.push(`${guard} Coy was in ${SCENARIO.villages[v].name} and drove off the attackers.`);
    } else if (warned) {
      outcome = 'village_warned';
      civHarm = rng.int(0, 3);
      lines.push(`CJTF in ${SCENARIO.villages[v].name} raised the alarm. Most people fled in time. ${civHarm} civilians hurt.`);
    } else {
      outcome = 'village_attacked';
      civHarm = rng.int(6, 25);
      lines.push(`The enemy attacked ${SCENARIO.villages[v].name}. ${civHarm} civilians killed or abducted. Food and livestock taken.`);
    }
  } else {
    outcome = 'enemy_resupplied';
    s.enemy.strength = clamp(s.enemy.strength + 8, 0, 100);
    lines.push('An enemy logistics column crossed your AO without contact. The enemy is now better supplied.');
  }

  // 3. Apply effects.
  s.enemy.strength = clamp(s.enemy.strength - Math.round(enemyLoss / 4), 0, 100);
  s.bn.kia += ownKia; s.bn.wia += ownWia;
  if (ownKia + ownWia) s.bn.morale = clamp(s.bn.morale - ownKia * 2 - ownWia, 0, 100);
  if (outcome === 'interdicted' || outcome === 'repelled') {
    s.bn.morale = clamp(s.bn.morale + 6, 0, 100);
    s.civil = clamp(s.civil + 3, 0, 100);
    if (s.lastOutcome === 'raid_success') s.lastOutcome = null;
  }
  if (civHarm > 3) s.civil = clamp(s.civil - 15, 0, 100);
  if (plan.drones && s.enemy.drones > 0 && rng.chance(0.3)) s.enemy.drones -= 1;

  const opsPts = { interdicted: 30, repelled: 15, village_warned: 0, ied_emplaced: -5, enemy_resupplied: -10, village_attacked: -40, fob_penetrated: -40 }[outcome] - ownKia * 10 - ownWia * 2;
  return { outcome, lines, ownKia, ownWia, enemyLoss, civHarm, opsPts, contactNai };
}

function runConvoy(s, t) {
  const day = dayOf(t);
  const rng = makeRng(s.seed, 'convoy', day);
  const o = s.orders.active;
  const lines = [];
  let cas = 0;
  if (s.enemy.ied) {
    const clearer = COYS.find((c) => o.tasks[c].task === 'clear_msr');
    if (clearer && rng.chance(0.75 * fatigueFactor(clearer, s))) {
      lines.push(`${clearer} Coy found and cleared the IED at ${toGrid(s.enemy.ied.lat, s.enemy.ied.lng)} before the convoy passed.`);
      s.score.total += 10;
      s.enemy.ied = null;
    } else {
      cas = rng.int(1, 4);
      s.bn.kia += Math.floor(cas / 2); s.bn.wia += cas - Math.floor(cas / 2);
      s.bn.vehiclesLost += 1;
      s.bn.morale = clamp(s.bn.morale - 8, 0, 100);
      lines.push(`The convoy struck an IED at ${toGrid(s.enemy.ied.lat, s.enemy.ied.lng)}. ${cas} casualties and one truck lost.`);
      s.score.total -= 15 + cas * 3;
      s.enemy.ied = null;
      s.bn.fuelDays = clamp(s.bn.fuelDays + 2, 0, 7);
      log(s, t, lines.join(' '), 'bad');
      return;
    }
  }
  const escort = COYS.find((c) => o.tasks[c].task === 'escort');
  if (!escort && rng.chance(0.25)) {
    cas = rng.int(1, 3);
    s.bn.wia += cas;
    lines.push(`The convoy had no escort and came under fire. ${cas} wounded.`);
    s.score.total -= 5 + cas * 2;
  }
  s.bn.fuelDays = clamp(s.bn.fuelDays + 4, 0, 7);
  s.bn.ammo = 100;
  lines.push('Convoy arrived. Fuel and ammunition replenished.');
  log(s, t, lines.join(' '), cas ? 'warn' : 'good');
}

function finishDay(s, day) {
  const plan = s.plans[day];
  const aar = s.aars[day] || {};
  aar.ipb = aar.ipb || scoreIpb(s, plan);
  aar.plan = { target: plan.target, targetLabel: TARGET_LABELS[plan.target], routeId: plan.routeId, window: plan.window, windowLabel: WINDOW_LABELS[plan.window], time: plan.time, fighters: plan.fighters, drones: plan.drones, mdcoa: plan.mdcoa };
  aar.yourSitemp = aar.yourSitemp || JSON.parse(JSON.stringify(s.sitemp));
  aar.yourNais = aar.yourNais || s.nais.map((n) => ({ ...n }));
  s.aars[day] = aar;
  const dayScore = (aar.ipb.total || 0) + (aar.result ? aar.result.opsPts : 0);
  s.score.total += dayScore;
  s.score.days.push({ day, ipb: aar.ipb.total, ops: aar.result ? aar.result.opsPts : 0 });
  endOfDayUpkeep(s, day);
  log(s, dayStartMin(day + 1) - 1, `AAR for Day ${day} is ready. Day score ${dayScore}.`, 'aar');
}

// ---------- Orders ----------
export function issueOrders(s, draft, realNowMs) {
  const now = gameNow(s.clock, realNowMs);
  const o = JSON.parse(JSON.stringify(draft));
  o.issuedAt = now;
  o.effectiveAt = now + ORDER_DELAY_MIN;
  s.orders.pending = o;
  log(s, now, `Orders issued. They take effect at ${stamp(o.effectiveAt)} after the order delay.`, 'orders');
  return o;
}

// ---------- Main loop ----------
// Process every event between the last processed time and "now", in order.
// This is how the battle goes on while the player is offline.
export function advance(s, realNowMs) {
  const target = gameNow(s.clock, realNowMs);
  let guard = 0;
  while (guard++ < 10000) {
    const events = [];
    const plan = s.plans[s.day];
    if (s.orders.pending) events.push({ t: s.orders.pending.effectiveAt, k: 'orders' });
    if (plan && !plan.resolved) events.push({ t: plan.time, k: 'enemy' });
    const convoyT = (s.day - 1) * DAY_MIN + CONVOY_TIME_MIN;
    if (!s._convoyDone || s._convoyDone < s.day) events.push({ t: convoyT, k: 'convoy' });
    events.push({ t: dayStartMin(s.day + 1), k: 'newday' });
    events.sort((a, b) => a.t - b.t);
    const ev = events[0];
    if (ev.t > target) break;
    if (ev.k === 'orders') {
      s.orders.active = s.orders.pending;
      s.orders.pending = null;
      log(s, ev.t, 'New orders are now in effect.', 'orders');
    } else if (ev.k === 'enemy') {
      const ipb = scoreIpb(s, plan);
      const result = resolveEnemyAction(s, plan);
      plan.resolved = true;
      s.aars[s.day] = { ipb, result, yourSitemp: JSON.parse(JSON.stringify(s.sitemp)), yourNais: s.nais.map((n) => ({ ...n })) };
      log(s, plan.time, result.lines.join(' '), ['interdicted', 'repelled'].includes(result.outcome) ? 'good' : result.outcome === 'ied_emplaced' ? 'info' : 'bad');
    } else if (ev.k === 'convoy') {
      s._convoyDone = s.day;
      if (s.orders.active.convoy && ev.t >= dayStartMin(1)) runConvoy(s, ev.t);
    } else if (ev.k === 'newday') {
      finishDay(s, s.day);
      startDay(s, s.day + 1);
    }
    s.processedTo = ev.t;
  }
  s.processedTo = Math.max(s.processedTo, target);
  return target;
}

export function securityIndex(s) {
  return Math.round((100 - s.enemy.strength) * 0.5 + s.civil * 0.5);
}

export { COYS, defaultOrders, distKm };
