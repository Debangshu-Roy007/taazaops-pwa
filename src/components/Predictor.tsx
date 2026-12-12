import { useMemo, useState } from 'react';
import { BarChart3, Database, Plus, Timer } from 'lucide-react';
import { PRESET_ITEMS } from '../lib/catalog';
import {
  buildDemo14DaySales,
  predictDemand,
  toDateKey,
} from '../lib/forecast';
import type { Category, SaleRecord } from '../lib/types';

interface PredictorProps {
  sales: SaleRecord[];
  onLoadDemoSales: (records: SaleRecord[]) => void;
  onFastTest: () => void;
  onLogSuggested: (payload: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
  }) => void;
}

export function Predictor({
  sales,
  onLoadDemoSales,
  onFastTest,
  onLogSuggested,
}: PredictorProps) {
  const [horizon, setHorizon] = useState<'today' | 'tomorrow'>('today');

  const targetDateKey = useMemo(() => {
    const d = new Date();
    if (horizon === 'tomorrow') {
      d.setDate(d.getDate() + 1);
    }
    return toDateKey(d);
  }, [horizon]);

  const rows = useMemo(
    () => predictDemand(sales, targetDateKey),
    [sales, targetDateKey]
  );

  const handleLoadDemo = () => {
    onLoadDemoSales(buildDemo14DaySales(new Date()));
  };

  return (
    <section
      aria-labelledby="predictor-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="predictor-heading" className="text-lg font-bold text-slate-900">
            Demand Predictor &amp; Fast Test
          </h2>
          <p className="text-xs text-slate-500">
            Weighted moving average of your last 4 same-weekday sales + 10% safety buffer.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setHorizon('today')}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              horizon === 'today'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setHorizon('tomorrow')}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              horizon === 'tomorrow'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tomorrow
          </button>
        </div>
      </div>

      {/* Action buttons */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleLoadDemo}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-green-600 bg-green-50 px-4 py-2.5 text-sm font-bold text-green-800 hover:bg-green-100 active:scale-[0.99] transition"
        >
          <Database className="h-4 w-4 shrink-0" aria-hidden="true" />
          Load 14-Day Demo Data
        </button>
        <button
          type="button"
          onClick={onFastTest}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 active:scale-[0.99] transition"
        >
          <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
          1-Minute Fast Test Batch
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center">
          <BarChart3 className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No prior same-weekday sales logged yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tap &ldquo;Load 14-Day Demo Data&rdquo; to preview weighted demand recommendations.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5" data-testid="forecast-list">
          {rows.map((row) => {
            const preset = PRESET_ITEMS.find((p) => p.name === row.item);
            const defaultHours = preset?.hours ?? 12;

            return (
              <div
                key={row.item}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900">{row.item}</div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    {row.category} · {row.targetWeekdayLabel}s:{' '}
                    <span className="font-mono-num font-semibold text-slate-800">
                      {row.sameWeekdaySales.map((s) => s.qty).join(', ')}
                    </span>{' '}
                    · Avg{' '}
                    <span className="font-mono-num">{row.weightedAverage}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="text-lg font-mono-num font-extrabold text-green-700 leading-none">
                      {row.recommendedQty}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">+10% prep</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onLogSuggested({
                        name: row.item,
                        category: row.category,
                        hours: defaultHours,
                        qty: row.recommendedQty,
                      })
                    }
                    aria-label={`Log ${row.recommendedQty} units of ${row.item}`}
                    className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-green-600 px-3 text-xs font-bold text-white hover:bg-green-700 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Log
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
