import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFifoSale,
  applyForecastMultiplier,
  buildBatchLabelPayload,
  buildWhatsAppPromoMessage,
  canConfirmReset,
  computeFinancialSummary,
  formatRupees,
  hoursUntilExpiry,
  parseBackupJson,
  reconcileBatchRemaining,
  serializeBackup,
} from './operations';
import { getTranslations } from './i18n';
import type { Batch } from './types';

function makeBatch(overrides: Partial<Batch> & { id: string }): Batch {
  return {
    name: 'Rasgulla',
    category: 'Sweets/Chhena',
    qty: 10,
    initialQty: 10,
    createdAt: 1_000_000,
    expiresAt: 2_000_000,
    alerted75: false,
    alerted95: false,
    ...overrides,
  };
}

test('serializeBackup and parseBackupJson round-trip shop, batches, sales, waste, and barcodes', () => {
  const b1 = makeBatch({ id: 'b1', qty: 12, unitPrice: 20 });
  const raw = serializeBackup({
    shop: 'Sweet Mart',
    shopType: 'Sweet Shop',
    batches: [b1],
    sales: [
      {
        date: '2026-12-11',
        item: 'Rasgulla',
        category: 'Sweets/Chhena',
        qty: 25,
        unitPrice: 20,
        clearanceSaved: true,
      },
    ],
    waste: [{ item: 'Samosa', category: 'Fried/Savory', qty: 3, unitPrice: 15, at: 1700000000000 }],
    customBarcodes: [{ code: '12345', name: 'Test Sweet', category: 'Sweets/Chhena' }],
    customItems: [{ name: 'Malai Toast', category: 'Bakery', hours: 10, defaultPrice: 30 }],
  });

  const restored = parseBackupJson(raw);
  assert.equal(restored.shop, 'Sweet Mart');
  assert.equal(restored.shopType, 'Sweet Shop');
  assert.equal(restored.batches.length, 1);
  assert.equal(restored.batches[0].qty, 12);
  assert.equal(restored.sales.length, 1);
  assert.equal(restored.waste.length, 1);
  assert.equal(restored.customBarcodes.length, 1);
  assert.equal(restored.customItems?.length, 1);

  assert.throws(() => parseBackupJson('not json'));
  assert.throws(() => parseBackupJson('{"shop":"OnlyShop"}'));
});

test('applyFifoSale deducts from oldest active batch first and spills remainder cleanly', () => {
  const newer = makeBatch({ id: 'newer', createdAt: 2000, expiresAt: 5000, qty: 10 });
  const older = makeBatch({ id: 'older', createdAt: 1000, expiresAt: 8000, qty: 3 });
  const otherItem = makeBatch({ id: 'other', name: 'Samosa', createdAt: 500, qty: 8 });

  // Sell 5 Rasgulla -> takes all 3 from 'older', then 2 from 'newer'
  const res = applyFifoSale([newer, older, otherItem], 'Rasgulla', 5);
  assert.equal(res.soldCount, 5);
  assert.equal(res.nextBatches.find((b) => b.id === 'older')?.qty, 0);
  assert.equal(res.nextBatches.find((b) => b.id === 'newer')?.qty, 8);
  assert.equal(res.nextBatches.find((b) => b.id === 'other')?.qty, 8);
});

test('applyForecastMultiplier scales rainy (-25%), normal (0%), and festival (+40%)', () => {
  assert.equal(applyForecastMultiplier(100, 'rainy'), 75);
  assert.equal(applyForecastMultiplier(100, 'normal'), 100);
  assert.equal(applyForecastMultiplier(100, 'festival'), 140);
  assert.equal(applyForecastMultiplier(31, 'rainy'), 24);
  assert.equal(applyForecastMultiplier(31, 'festival'), 44);
});

test('reconcileBatchRemaining computes units sold diff and validates range', () => {
  const batch = makeBatch({ id: 'r1', qty: 20, initialQty: 25 });
  const { updatedBatch, soldDiff } = reconcileBatchRemaining(batch, 12);
  assert.equal(updatedBatch.qty, 12);
  assert.equal(soldDiff, 8);

  const zeroLeft = reconcileBatchRemaining(batch, 0);
  assert.equal(zeroLeft.updatedBatch.qty, 0);
  assert.equal(zeroLeft.soldDiff, 20);

  assert.throws(() => reconcileBatchRemaining(batch, -1));
  assert.throws(() => reconcileBatchRemaining(batch, 21));
  assert.throws(() => reconcileBatchRemaining(batch, 5.5));
});

test('computeFinancialSummary totals clearance savings and waste loss in Rupees', () => {
  const summary = computeFinancialSummary(
    [
      { date: '2026-12-12', item: 'Rasgulla', qty: 10, unitPrice: 20, clearanceSaved: false },
      { date: '2026-12-12', item: 'Rasgulla', qty: 8, unitPrice: 25, clearanceSaved: true },
      { date: '2026-12-12', item: 'Samosa', qty: 4, unitPrice: 15, clearanceSaved: true },
      { date: '2026-12-12', item: 'NoPrice', qty: 5, clearanceSaved: true },
    ],
    [
      { item: 'Paneer', qty: 2, unitPrice: 90, at: 1000 },
      { item: 'NoPriceWaste', qty: 3, at: 2000 },
    ]
  );

  assert.equal(summary.clearanceSavedRupees, 8 * 25 + 4 * 15); // 260
  assert.equal(summary.wasteLossRupees, 2 * 90); // 180
  assert.equal(summary.clearanceUnits, 17);
  assert.equal(formatRupees(1250), '₹1,250');
});

test('canConfirmReset requires typing RESET and i18n dictionaries stay populated', () => {
  assert.equal(canConfirmReset(''), false);
  assert.equal(canConfirmReset('clear'), false);
  assert.equal(canConfirmReset('RESET'), true);
  assert.equal(canConfirmReset('  reset '), true);

  for (const lang of ['en', 'hi', 'bn'] as const) {
    const dict = getTranslations(lang);
    assert.ok(dict.logFreshBatch.length > 0);
    assert.ok(dict.undo.length > 0);
    assert.ok(dict.moneySavedClearance.length > 0);
    assert.ok(dict.wasteLoss.length > 0);
    assert.ok(dict.aiSnapEstimate.length > 0);
    assert.ok(dict.printTag.length > 0);
    assert.ok(dict.settings.length > 0);
    assert.ok(dict.quickLogTab.length > 0);
    assert.ok(dict.liveBoardTab.length > 0);
    assert.ok(dict.forecastTab.length > 0);
    assert.ok(dict.allInOneScroll.length > 0);
    assert.ok(dict.scanningVision.length > 0);
    assert.ok(dict.clearance50Off.length > 0);
    assert.ok(dict.whatsappShare.length > 0);
  }
});

test('hoursUntilExpiry calculates positive rounded hours and rejects past dates', () => {
  const now = new Date('2026-12-12T10:00:00').getTime();
  assert.equal(hoursUntilExpiry('2026-12-12T16:30', now), 6.5);
  assert.equal(hoursUntilExpiry('2026-12-13T10:00', now), 24);
  assert.throws(() => hoursUntilExpiry('2026-12-12T09:00', now));
  assert.throws(() => hoursUntilExpiry('', now));

  const batch = makeBatch({ id: 'qr-test-1', name: 'Fresh Chhena', qty: 10 });
  const qrPayload = JSON.parse(buildBatchLabelPayload(batch, 'Shanti Bakery'));
  assert.equal(qrPayload.id, 'qr-test-1');
  assert.equal(qrPayload.item, 'Fresh Chhena');
  assert.equal(qrPayload.shop, 'Shanti Bakery');

  const promo = buildWhatsAppPromoMessage({
    shopName: 'Shanti Sweets',
    itemName: 'Rasgulla',
    qty: 12,
    unitPrice: 20,
    validUntil: '08:30 PM',
  });
  assert.ok(promo.includes('Shanti Sweets'));
  assert.ok(promo.includes('Rasgulla'));
  assert.ok(promo.includes('50% OFF'));
  assert.ok(promo.includes('₹10/unit'));
});

