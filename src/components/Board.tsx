import { useState } from 'react';
import { Clock, Megaphone, PackageCheck, Trash2 } from 'lucide-react';
import {
  formatCountdown,
  getFreshnessTier,
  pctElapsed,
  remainingMs,
  sortBatchesByShortestRemaining,
} from '../lib/freshness';
import type { Batch } from '../lib/types';

interface BoardProps {
  batches: Batch[];
  now: number;
  onDec: (batch: Batch, amount: number) => void;
  onSoldOut: (batch: Batch) => void;
  onPoster: (batch: Batch) => void;
  onRemove: (batch: Batch) => void;
}

export function Board({
  batches,
  now,
  onDec,
  onSoldOut,
  onPoster,
  onRemove,
}: BoardProps) {
  const [filter, setFilter] = useState<'all' | 'urgent'>('all');

  const sorted = sortBatchesByShortestRemaining(batches);
  const urgentCount = sorted.filter((b) => pctElapsed(b, now) >= 75).length;
  const visible =
    filter === 'urgent'
      ? sorted.filter((b) => pctElapsed(b, now) >= 75)
      : sorted;

  return (
    <section
      aria-labelledby="board-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="board-heading" className="text-lg font-bold text-slate-900">
            Live Freshness Board
          </h2>
          <p className="text-xs text-slate-500">
            Sorted by shortest remaining time · {sorted.length} active{' '}
            {sorted.length === 1 ? 'batch' : 'batches'}
          </p>
        </div>

        {sorted.length > 0 && (
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({sorted.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('urgent')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                filter === 'urgent'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Urgent 75%+ ({urgentCount})
            </button>
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            {sorted.length === 0
              ? 'No active batches on the counter yet'
              : 'No batches at 75%+ threshold right now'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {sorted.length === 0
              ? 'Log a fresh batch or tap "1-Minute Fast Test Batch" below to watch live thresholds.'
              : 'Switch back to All to inspect fresh batches.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3" data-testid="freshness-board-list">
          {visible.map((batch) => {
            const pct = pctElapsed(batch, now);
            const tier = getFreshnessTier(pct);
            const rem = remainingMs(batch, now);
            const pctDisplay = Math.min(100, Math.round(pct));

            let cardFrame = 'border-slate-200 bg-white';
            let statusBanner = 'bg-green-700 text-white';
            let barFill = 'bg-green-600';

            if (tier.key === 'push') {
              cardFrame = 'border-amber-300 bg-amber-50/40';
              statusBanner = 'bg-amber-600 text-white';
              barFill = 'bg-amber-500';
            } else if (tier.key === 'flash') {
              cardFrame = 'border-orange-400 bg-orange-50/50';
              statusBanner = 'flash text-white';
              barFill = 'flash';
            } else if (tier.key === 'expired') {
              cardFrame = 'border-red-900 bg-red-950/5';
              statusBanner = 'bg-red-900 text-white';
              barFill = 'bg-red-900';
            }

            return (
              <article
                key={batch.id}
                data-testid={`batch-card-${batch.id}`}
                data-tier={tier.key}
                className={`rounded-2xl border overflow-hidden transition-colors ${cardFrame}`}
              >
                {/* Explicit Status Strip */}
                <div
                  className={`flex items-center justify-between gap-2 px-4 py-2 text-xs font-bold tracking-wide ${statusBanner}`}
                >
                  <span>{tier.label}</span>
                  <span className="font-mono-num">{pctDisplay}% elapsed</span>
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-slate-900 truncate">
                        {batch.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {batch.category} · Logged{' '}
                        {new Date(batch.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-2xl font-mono-num font-bold text-slate-900 leading-none">
                        {batch.qty}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        of {batch.initialQty} left
                      </div>
                    </div>
                  </div>

                  {/* Live countdown & progress */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span
                        className={`font-mono-num ${
                          tier.key === 'expired'
                            ? 'text-red-900'
                            : tier.key === 'flash'
                            ? 'text-orange-700'
                            : tier.key === 'push'
                            ? 'text-amber-800'
                            : 'text-green-700'
                        }`}
                      >
                        {formatCountdown(rem)}
                      </span>
                      <span className="text-slate-500">{tier.badgeText}</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all duration-500 ${barFill}`}
                        style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Big touch actions */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onDec(batch, 1)}
                      aria-label={`Sell 1 unit of ${batch.name}`}
                      className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-base font-mono-num font-bold text-slate-900 hover:bg-slate-100 active:scale-[0.98] transition"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => onDec(batch, 5)}
                      aria-label={`Sell 5 units of ${batch.name}`}
                      className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-base font-mono-num font-bold text-slate-900 hover:bg-slate-100 active:scale-[0.98] transition"
                    >
                      -5
                    </button>
                    <button
                      type="button"
                      onClick={() => onSoldOut(batch)}
                      aria-label={`Mark ${batch.name} sold out`}
                      className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-green-600 px-2 text-sm font-bold text-white hover:bg-green-700 active:scale-[0.98] transition whitespace-nowrap"
                    >
                      <PackageCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Sold Out
                    </button>
                  </div>

                  {tier.key === 'flash' && (
                    <button
                      type="button"
                      onClick={() => onPoster(batch)}
                      className="mt-2.5 w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-bold text-white hover:bg-orange-700 active:scale-[0.99] transition shadow-xs"
                    >
                      <Megaphone className="h-4 w-4" aria-hidden="true" />
                      Generate Clearance Poster
                    </button>
                  )}

                  {tier.key === 'expired' && (
                    <button
                      type="button"
                      onClick={() => onRemove(batch)}
                      className="mt-2.5 w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-900 px-4 text-sm font-bold text-white hover:bg-red-950 active:scale-[0.99] transition"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Log Waste &amp; Remove ({batch.qty} units)
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
