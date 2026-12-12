import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCountdown,
  getFreshnessTier,
  pctElapsed,
  sortBatchesByShortestRemaining,
} from './freshness';
import { buildDemo14DaySales, predictDemand, toDateKey } from './forecast';
import { CATEGORIES, lookupBarcode, PRESET_ITEMS } from './catalog';
import type { Batch, SaleRecord } from './types';

test('freshness thresholds map 0-59, 60-74, 75-94, 95+ accurately', () => {
  assert.equal(getFreshnessTier(0).key, 'fresh');
  assert.equal(getFreshnessTier(59.9).key, 'fresh');
  assert.equal(getFreshnessTier(60).key, 'push');
  assert.equal(getFreshnessTier(74.9).key, 'push');
  assert.equal(getFreshnessTier(75).key, 'flash');
  assert.equal(getFreshnessTier(94.9).key, 'flash');
  assert.equal(getFreshnessTier(95).key, 'expired');
  assert.equal(getFreshnessTier(120).key, 'expired');
});

test('pctElapsed and sortBatchesByShortestRemaining order active batches ascending by expiry', () => {
  const base = 1_700_000_000_000;
  const batches: Batch[] = [
    {
      id: 'b1',
      name: 'Later',
      category: 'Bakery',
      qty: 10,
      initialQty: 10,
      createdAt: base,
      expiresAt: base + 10_000,
      alerted75: false,
      alerted95: false,
    },
    {
      id: 'b2',
      name: 'Soonest',
      category: 'Dairy',
      qty: 5,
      initialQty: 5,
      createdAt: base,
      expiresAt: base + 2_000,
      alerted75: false,
      alerted95: false,
    },
    {
      id: 'b3',
      name: 'SoldOut',
      category: 'Dairy',
      qty: 0,
      initialQty: 10,
      createdAt: base,
      expiresAt: base + 1_000,
      alerted75: false,
      alerted95: false,
    },
  ];

  assert.equal(pctElapsed(batches[0], base + 7_500), 75);
  const sorted = sortBatchesByShortestRemaining(batches);
  assert.deepEqual(
    sorted.map((b) => b.id),
    ['b2', 'b1']
  );
  assert.equal(formatCountdown(90_000), '1m 30s left');
  assert.equal(formatCountdown(-5_000), 'Expired 5s ago');
});

test('weighted moving average uses last 4 same-weekday sales plus 10% buffer', () => {
  // Target: Saturday 2026-12-12
  // Prior 4 Saturdays (descending recency weights 4, 3, 2, 1):
  // 2026-12-05: 40 (weight 4)
  // 2026-11-28: 30 (weight 3)
  // 2026-11-21: 20 (weight 2)
  // 2026-11-14: 10 (weight 1)
  // Older Saturday 2026-11-07: 999 (must be ignored!)
  // Non-Saturday 2026-12-11: 500 (must be ignored!)
  const sales: SaleRecord[] = [
    { date: '2026-12-05', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 40 },
    { date: '2026-11-28', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 30 },
    { date: '2026-11-21', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 20 },
    { date: '2026-11-14', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 10 },
    { date: '2026-11-07', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 999 },
    { date: '2026-12-11', item: 'Rasgulla', category: 'Sweets/Chhena', qty: 500 },
  ];

  // Weighted avg = (40*4 + 30*3 + 20*2 + 10*1) / 10 = (160 + 90 + 40 + 10) / 10 = 30
  // +10% buffer = ceil(30 * 1.1) = 33
  const forecast = predictDemand(sales, '2026-12-12');
  assert.equal(forecast.length, 1);
  assert.equal(forecast[0].sameWeekdaySales.length, 4);
  assert.equal(forecast[0].weightedAverage, 30);
  assert.equal(forecast[0].recommendedQty, 33);
  assert.equal(forecast[0].targetWeekdayLabel, 'Saturday');
});

test('14-day demo data produces non-empty same-weekday forecasts for today', () => {
  const ref = new Date(2026, 11, 12); // Dec 12, 2026
  const demo = buildDemo14DaySales(ref);
  assert.ok(demo.length >= 70);
  const forecast = predictDemand(demo, toDateKey(ref));
  assert.ok(forecast.length >= 5);
  for (const row of forecast) {
    assert.equal(row.sameWeekdaySales.length, 2);
    assert.ok(row.recommendedQty >= Math.ceil(row.weightedAverage * 1.1));
  }
});

test('catalog covers all 5 categories and barcode lookup returns name and category only', () => {
  assert.deepEqual(CATEGORIES, [
    'Sweets/Chhena',
    'Bakery',
    'Dairy',
    'Fried/Savory',
    'Groceries/Dry',
  ]);
  for (const cat of CATEGORIES) {
    assert.ok(
      PRESET_ITEMS.some((i) => i.category === cat),
      `Missing preset items for ${cat}`
    );
  }
  const hit = lookupBarcode('8901058000011');
  assert.deepEqual(hit, { name: 'Fresh Paneer 200g', category: 'Dairy' });
  assert.equal('hours' in (hit as object), false);
  assert.equal('qty' in (hit as object), false);
});
