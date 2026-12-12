import type { Batch, FreshnessTier } from './types';

export function pctElapsed(
  batch: Pick<Batch, 'createdAt' | 'expiresAt'>,
  now: number = Date.now()
): number {
  const total = batch.expiresAt - batch.createdAt;
  if (total <= 0) return 100;
  const elapsed = now - batch.createdAt;
  if (elapsed <= 0) return 0;
  return (elapsed / total) * 100;
}

export function remainingMs(
  batch: Pick<Batch, 'expiresAt'>,
  now: number = Date.now()
): number {
  return batch.expiresAt - now;
}

export function getFreshnessTier(pct: number): FreshnessTier {
  if (pct >= 95) {
    return {
      key: 'expired',
      label: 'EXPIRED',
      badgeText: '95%+ · Remove & Log Waste',
    };
  }
  if (pct >= 75) {
    return {
      key: 'flash',
      label: 'FLASH DISCOUNT',
      badgeText: '75–94% · Poster Unlocked',
    };
  }
  if (pct >= 60) {
    return {
      key: 'push',
      label: 'PUSH SALES',
      badgeText: '60–74% · Suggest at Counter',
    };
  }
  return {
    key: 'fresh',
    label: 'FRESH',
    badgeText: '0–59% · Optimal Freshness',
  };
}

export function formatCountdown(ms: number): string {
  const abs = Math.abs(Math.round(ms / 1000));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  const core =
    h > 0
      ? `${h}h ${pad(m)}m ${pad(s)}s`
      : m > 0
      ? `${m}m ${pad(s)}s`
      : `${s}s`;

  return ms < 0 ? `Expired ${core} ago` : `${core} left`;
}

export function sortBatchesByShortestRemaining<T extends Pick<Batch, 'qty' | 'expiresAt'>>(
  batches: T[]
): T[] {
  return batches
    .filter((b) => b.qty > 0)
    .slice()
    .sort((a, b) => a.expiresAt - b.expiresAt);
}
