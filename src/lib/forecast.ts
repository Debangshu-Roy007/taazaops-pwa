import type { Category, SaleRecord } from './types';

export interface WeekdayPoint {
  date: string;
  qty: number;
}

export interface ForecastItem {
  item: string;
  category: Category;
  targetWeekdayLabel: string;
  sameWeekdaySales: WeekdayPoint[];
  weightedAverage: number;
  recommendedQty: number;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const DEMO_CATALOG: Array<{
  item: string;
  category: Category;
  base: number;
  weekendBoost: number;
}> = [
  { item: 'Rasgulla', category: 'Sweets/Chhena', base: 42, weekendBoost: 1.35 },
  { item: 'Samosa', category: 'Fried/Savory', base: 60, weekendBoost: 1.25 },
  { item: 'Fresh Paneer', category: 'Dairy', base: 24, weekendBoost: 1.3 },
  { item: 'Veg Puff', category: 'Bakery', base: 30, weekendBoost: 1.2 },
  { item: 'Idli / Dosa Batter', category: 'Groceries/Dry', base: 18, weekendBoost: 1.4 },
];

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function weekdayFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function buildDemo14DaySales(referenceDate: Date = new Date()): SaleRecord[] {
  const records: SaleRecord[] = [];
  for (let daysAgo = 14; daysAgo >= 1; daysAgo--) {
    const dt = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - daysAgo
    );
    const dateKey = toDateKey(dt);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;

    DEMO_CATALOG.forEach((entry, idx) => {
      const wave = ((daysAgo + idx * 3) % 5) - 2; // deterministic -2..+2 variation
      const trend = daysAgo <= 7 ? 3 : 0; // slight recent uplift
      const factor = isWeekend ? entry.weekendBoost : 1;
      const qty = Math.max(4, Math.round(entry.base * factor + wave * 2 + trend));
      records.push({
        date: dateKey,
        item: entry.item,
        category: entry.category,
        qty,
      });
    });
  }
  return records;
}

/**
 * Weighted moving average using the last 4 same-weekday sales + 10% buffer.
 * Weights descend from most recent to oldest: [4, 3, 2, 1].
 */
export function predictDemand(
  sales: SaleRecord[],
  targetDateKey: string = toDateKey(new Date())
): ForecastItem[] {
  if (!sales.length) return [];

  const targetWeekday = weekdayFromDateKey(targetDateKey);
  const targetWeekdayLabel = WEEKDAY_NAMES[targetWeekday];

  // Aggregate daily sales per item and track category
  const byItem = new Map<
    string,
    { category: Category; daily: Map<string, number> }
  >();

  for (const row of sales) {
    const existing = byItem.get(row.item) || {
      category: row.category || 'Sweets/Chhena',
      daily: new Map<string, number>(),
    };
    if (row.category) existing.category = row.category;
    existing.daily.set(row.date, (existing.daily.get(row.date) || 0) + row.qty);
    byItem.set(row.item, existing);
  }

  const weights = [4, 3, 2, 1];
  const results: ForecastItem[] = [];

  for (const [item, info] of byItem.entries()) {
    const sameWeekdayDates = Array.from(info.daily.entries())
      .filter(([date]) => date < targetDateKey && weekdayFromDateKey(date) === targetWeekday)
      .sort((a, b) => (a[0] < b[0] ? 1 : -1)) // newest first
      .slice(0, 4)
      .map(([date, qty]) => ({ date, qty }));

    if (sameWeekdayDates.length === 0) continue;

    let weightedSum = 0;
    let weightTotal = 0;
    sameWeekdayDates.forEach((pt, idx) => {
      const w = weights[idx] ?? 1;
      weightedSum += pt.qty * w;
      weightTotal += w;
    });

    const weightedAverage = weightedSum / weightTotal;
    const recommendedQty = Math.ceil(weightedAverage * 1.1);

    results.push({
      item,
      category: info.category,
      targetWeekdayLabel,
      sameWeekdaySales: sameWeekdayDates,
      weightedAverage: Math.round(weightedAverage * 10) / 10,
      recommendedQty,
    });
  }

  return results.sort((a, b) => b.recommendedQty - a.recommendedQty);
}
