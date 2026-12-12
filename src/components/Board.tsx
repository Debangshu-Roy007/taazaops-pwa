import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Clock,
  Megaphone,
  PackageCheck,
  Printer,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  formatCountdown,
  getFreshnessTier,
  pctElapsed,
  remainingMs,
  sortBatchesByShortestRemaining,
} from '../lib/freshness';
import type { Translations } from '../lib/i18n';
import type { Batch } from '../lib/types';

interface BoardProps {
  batches: Batch[];
  now: number;
  t: Translations;
  onDec: (batch: Batch, amount: number) => void;
  onQuickFifoSell: (itemName: string, amount: number) => void;
  onReconcile: (batch: Batch, physicalRemaining: number) => void;
  onSoldOut: (batch: Batch) => void;
  onPoster: (batch: Batch) => void;
  onPrintTag: (batch: Batch) => void;
  onRemove: (batch: Batch) => void;
}

export function Board({
  batches,
  now,
  t,
  onDec,
  onQuickFifoSell,
  onReconcile,
  onSoldOut,
  onPoster,
  onPrintTag,
  onRemove,
}: BoardProps) {
  const [filter, setFilter] = useState<'all' | 'urgent'>('all');
  const [fifoItem, setFifoItem] = useState<string>('');
  const [reconcileId, setReconcileId] = useState<string | null>(null);
  const [reconcileInput, setReconcileInput] = useState<string>('');
  const [reconcileError, setReconcileError] = useState<string>('');

  const sorted = sortBatchesByShortestRemaining(batches);
  const urgentCount = sorted.filter((b) => pctElapsed(b, now) >= 75).length;
  const visible =
    filter === 'urgent'
      ? sorted.filter((b) => pctElapsed(b, now) >= 75)
      : sorted;

  const activeItemsSummary = useMemo(() => {
    const totals = new Map<string, number>();
    for (const b of sorted) {
      totals.set(b.name, (totals.get(b.name) || 0) + b.qty);
    }
    return Array.from(totals.entries()).map(([name, totalQty]) => ({
      name,
      totalQty,
    }));
  }, [sorted]);

  useEffect(() => {
    if (activeItemsSummary.length === 0) {
      if (fifoItem !== '') setFifoItem('');
      return;
    }
    if (!activeItemsSummary.some((i) => i.name === fifoItem)) {
      setFifoItem(activeItemsSummary[0].name);
    }
  }, [activeItemsSummary, fifoItem]);

  const openReconcile = (batch: Batch) => {
    setReconcileId(batch.id);
    setReconcileInput(String(batch.qty));
    setReconcileError('');
  };

  const submitReconcile = (batch: Batch) => {
    const parsed = Number(reconcileInput);
    if (
      reconcileInput.trim() === '' ||
      !Number.isFinite(parsed) ||
      !Number.isInteger(parsed) ||
      parsed < 0 ||
      parsed > batch.qty
    ) {
      setReconcileError(`Enter a whole number from 0 to ${batch.qty}.`);
      return;
    }
    setReconcileId(null);
    setReconcileError('');
    onReconcile(batch, parsed);
  };

  return (
    <section
      aria-labelledby="board-heading"
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_-14px_rgba(15,23,42,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="board-heading" className="text-lg font-bold tracking-tight text-slate-900">
            {t.liveFreshnessBoard}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {t.sortedShortest} · {sorted.length}{' '}
            {sorted.length === 1 ? t.activeBatchSingular : t.activeBatchPlural}
          </p>
        </div>

        {sorted.length > 0 && (
          <div className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 border border-slate-200/60">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.allFilter} ({sorted.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('urgent')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                filter === 'urgent'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.urgentFilter} ({urgentCount})
            </button>
          </div>
        )}
      </div>

      {/* Auto-FIFO Quick Sell Bar */}
      {activeItemsSummary.length > 0 && (
        <div
          aria-label="Auto-FIFO quick sell bar"
          className="mt-4 rounded-xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/80 via-emerald-50/40 to-white p-3.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <ShoppingBag
                className="h-4 w-4 text-emerald-700 shrink-0"
                aria-hidden="true"
              />
              <label
                htmlFor="fifo-item-select"
                className="text-xs font-bold text-emerald-950 whitespace-nowrap shrink-0"
              >
                {t.sellItemFifo}
              </label>
              <select
                id="fifo-item-select"
                value={fifoItem}
                onChange={(e) => setFifoItem(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-emerald-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {activeItemsSummary.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} ({item.totalQty} {t.ofLeft})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:w-48 shrink-0">
              {[1, 2, 5].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => fifoItem && onQuickFifoSell(fifoItem, amt)}
                  aria-label={`Quick sell ${amt} ${fifoItem} FIFO`}
                  className="min-h-[44px] rounded-xl bg-emerald-600 text-sm font-mono-num font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-[0.97] transition"
                >
                  -{amt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            {sorted.length === 0 ? t.noActiveBatches : t.noUrgentBatches}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {sorted.length === 0 ? t.noActiveBatchesSub : t.noUrgentBatchesSub}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3" data-testid="freshness-board-list">
          {visible.map((batch) => {
            const pct = pctElapsed(batch, now);
            const tier = getFreshnessTier(pct);
            const rem = remainingMs(batch, now);
            const pctDisplay = Math.min(100, Math.round(pct));
            const isReconciling = reconcileId === batch.id;
            const parsedReconcile = Number(reconcileInput);
            const previewSold =
              reconcileInput.trim() !== '' &&
              Number.isInteger(parsedReconcile) &&
              parsedReconcile >= 0 &&
              parsedReconcile <= batch.qty
                ? batch.qty - parsedReconcile
                : null;

            let cardFrame =
              'border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-md';
            let statusPill =
              'bg-emerald-50 text-emerald-800 border border-emerald-200/80';
            let barFill = 'bg-gradient-to-r from-emerald-500 to-green-600';

            if (tier.key === 'push') {
              cardFrame =
                'border-amber-300/90 bg-gradient-to-b from-amber-50/50 to-white shadow-[0_1px_3px_rgba(217,119,6,0.08)] hover:shadow-md';
              statusPill = 'bg-amber-100 text-amber-900 border border-amber-300';
              barFill = 'bg-gradient-to-r from-amber-400 to-amber-600';
            } else if (tier.key === 'flash') {
              cardFrame =
                'border-orange-300 bg-gradient-to-b from-orange-50/70 to-white shadow-[0_2px_8px_rgba(234,88,12,0.12)] hover:shadow-md';
              statusPill = 'flash text-white border border-orange-500 shadow-xs';
              barFill = 'flash';
            } else if (tier.key === 'expired') {
              cardFrame =
                'border-red-300 bg-gradient-to-b from-red-50/80 to-white shadow-[0_2px_8px_rgba(185,28,28,0.1)]';
              statusPill = 'bg-red-900 text-white border border-red-950';
              barFill = 'bg-red-800';
            }

            return (
              <article
                key={batch.id}
                data-testid={`batch-card-${batch.id}`}
                data-tier={tier.key}
                className={`rounded-2xl border overflow-hidden transition-all duration-200 ${cardFrame}`}
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap ${statusPill}`}
                        >
                          {t.tierLabels[tier.key]}
                        </span>
                        <span className="text-[11px] font-mono-num font-semibold text-slate-500">
                          {pctDisplay}% elapsed
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold tracking-tight text-slate-900 truncate">
                        {batch.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {t.categories[batch.category]}
                        {typeof batch.unitPrice === 'number' && batch.unitPrice > 0
                          ? ` · ₹${batch.unitPrice}/unit`
                          : ''}{' '}
                        ·{' '}
                        {new Date(batch.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="text-right shrink-0 rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-2">
                      <div className="text-2xl font-mono-num font-extrabold text-slate-900 leading-none">
                        {batch.qty}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 mt-1">
                        of {batch.initialQty} {t.ofLeft}
                      </div>
                    </div>
                  </div>

                  {/* Live countdown & smooth freshness progress bar */}
                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span
                        className={`font-mono-num ${
                          tier.key === 'expired'
                            ? 'text-red-900'
                            : tier.key === 'flash'
                            ? 'text-orange-700'
                            : tier.key === 'push'
                            ? 'text-amber-800'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatCountdown(rem)}
                      </span>
                      <span className="text-[11px] text-slate-500">{tier.badgeText}</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200/60">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ease-out ${barFill}`}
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
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-white text-base font-mono-num font-bold text-slate-900 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.97] transition shadow-2xs"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => onDec(batch, 5)}
                      aria-label={`Sell 5 units of ${batch.name}`}
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-white text-base font-mono-num font-bold text-slate-900 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.97] transition shadow-2xs"
                    >
                      -5
                    </button>
                    <button
                      type="button"
                      onClick={() => onSoldOut(batch)}
                      aria-label={`Mark ${batch.name} sold out`}
                      className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 px-2 text-sm font-bold text-white hover:from-emerald-700 hover:to-green-700 active:scale-[0.97] transition whitespace-nowrap shadow-xs"
                    >
                      <PackageCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t.soldOut}
                    </button>
                  </div>

                  {/* End-of-Day Tray Reconcile & Printable Sticker Tag */}
                  {!isReconciling ? (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openReconcile(batch)}
                        aria-label={`Reconcile remaining tray count for ${batch.name}`}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition whitespace-nowrap"
                      >
                        <ClipboardCheck className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
                        <span className="truncate">{t.reconcileRemaining}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintTag(batch)}
                        aria-label={`Print shelf-life tag for ${batch.name}`}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition whitespace-nowrap"
                      >
                        <Printer className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
                        <span className="truncate">{t.printTag}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`reconcile-input-${batch.id}`}
                          className="text-xs font-bold text-slate-800"
                        >
                          {t.physicalLeftLabel} (max {batch.qty}):
                        </label>
                        {previewSold !== null && (
                          <span className="text-xs font-semibold text-green-700 font-mono-num">
                            +{previewSold} {t.units}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id={`reconcile-input-${batch.id}`}
                          type="number"
                          min={0}
                          max={batch.qty}
                          step={1}
                          value={reconcileInput}
                          onChange={(e) => {
                            setReconcileInput(e.target.value);
                            setReconcileError('');
                          }}
                          className="w-28 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base font-mono-num font-bold text-slate-900 focus:border-green-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => submitReconcile(batch)}
                          className="min-h-[44px] flex-1 rounded-xl bg-green-600 px-3 text-xs font-bold text-white hover:bg-green-700 whitespace-nowrap"
                        >
                          {t.saveTrayCount}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReconcileId(null);
                            setReconcileError('');
                          }}
                          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {t.cancel}
                        </button>
                      </div>
                      {reconcileError && (
                        <p role="alert" className="text-xs font-medium text-red-600">
                          {reconcileError}
                        </p>
                      )}
                    </div>
                  )}

                  {tier.key === 'flash' && (
                    <button
                      type="button"
                      onClick={() => onPoster(batch)}
                      className="mt-2.5 w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-bold text-white hover:bg-orange-700 active:scale-[0.99] transition shadow-xs"
                    >
                      <Megaphone className="h-4 w-4" aria-hidden="true" />
                      {t.generatePoster}
                    </button>
                  )}

                  {tier.key === 'expired' && (
                    <button
                      type="button"
                      onClick={() => onRemove(batch)}
                      className="mt-2.5 w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-900 px-4 text-sm font-bold text-white hover:bg-red-950 active:scale-[0.99] transition"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t.logWasteRemove} ({batch.qty} {t.units})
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
