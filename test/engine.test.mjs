import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, advance, issueOrders, defaultOrders, dayStartMin } from '../js/engine.js';
import { gameNow, hhmm, stamp } from '../js/clock.js';
import { SCENARIO, distToRouteKm } from '../js/scenario.js';

const HOUR = 3600 * 1000;

test('game clock runs 10x real time', () => {
  const t0 = 1_000_000;
  const s = newCampaign({ seed: 'x', realNowMs: t0 });
  const start = gameNow(s.clock, t0);
  assert.equal(hhmm(start), '0600H');
  // 1 real hour = 10 game hours
  assert.equal(gameNow(s.clock, t0 + HOUR) - start, 600);
  // 1 game day = 2.4 real hours
  assert.equal(gameNow(s.clock, t0 + 2.4 * HOUR) - start, 1440);
});

test('campaign is repeatable with the same seed', () => {
  const a = newCampaign({ seed: 'same', realNowMs: 0 });
  const b = newCampaign({ seed: 'same', realNowMs: 0 });
  advance(a, 24 * HOUR);
  advance(b, 24 * HOUR);
  assert.deepEqual(a.score, b.score);
  assert.equal(a.day, b.day);
});

test('one real day offline = 10 game days processed', () => {
  const s = newCampaign({ seed: 'offline', realNowMs: 0 });
  advance(s, 24 * HOUR);
  assert.equal(s.day, 11);
  for (let d = 1; d <= 10; d++) {
    assert.ok(s.aars[d], `AAR for day ${d}`);
    assert.ok(s.aars[d].result, `result for day ${d}`);
  }
  assert.ok(s.bn.morale >= 0 && s.bn.morale <= 100);
});

test('good IPB and an ambush on the real route interdicts the enemy', () => {
  let wins = 0;
  for (let i = 0; i < 40; i++) {
    const s = newCampaign({ seed: 'ipb' + i, realNowMs: 0 });
    const plan = s.plans[1];
    const route = SCENARIO.routes[plan.routeId].pts;
    const mid = route[Math.floor(route.length / 2)];
    s.nais.push({ id: 'NAI 1', lat: mid[0], lng: mid[1], radiusKm: 2 });
    s.sitemp.mlcoa = { route: plan.routeId, target: plan.target, window: plan.window };
    s.sitemp.mdcoa = { route: 'R3', target: 'fob', window: 'night' };
    const o = defaultOrders();
    o.tasks.B = { task: 'ambush', nai: 'NAI 1', village: null };
    o.tasks.C = { task: 'patrol', nai: 'NAI 1', village: null };
    issueOrders(s, o, 0);
    advance(s, 2.4 * HOUR + 1000);
    const aar = s.aars[1];
    assert.equal(aar.ipb.naiHit, true);
    assert.equal(aar.ipb.targetOk, true);
    if (aar.result.outcome === 'interdicted') wins++;
  }
  assert.ok(wins >= 28, `interdicted ${wins}/40`);
});

test('route helper measures distance', () => {
  const r = SCENARIO.routes.R1.pts;
  assert.ok(distToRouteKm(r[2], r) < 0.01);
  assert.ok(distToRouteKm([11.70, 13.79], r) > 20);
});

test('stamp format', () => {
  assert.equal(stamp(dayStartMin(3)), 'D3 0600H');
});
