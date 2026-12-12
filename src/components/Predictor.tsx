import { useMemo, useState } from 'react';
import { BarChart3, Database, Plus, Timer } from 'lucide-react';
import { PRESET_ITEMS } from '../lib/catalog';
import {
  buildDemo14DaySales,
  predictDemand,
  toDateKey,
} from '../lib/forecast';
import type { Translations } from '../lib/i18n';
import {
  applyForecastMultiplier,
  FORECAST_CONDITIONS,
  type ForecastCondition,
} from '../lib/operations';
import type { Category, SaleRecord } from '../lib/types';

interface PredictorProps {
  sales: SaleRecord[];
  t: Translations;
  onLoadDemoSales: (records: SaleRecord[]) => void;
  onFastTest: () => void;
  onLogSuggested: (payload: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
    unitPrice?: number;
  }) => void;
}

export function Predictor({
  sales,
  t,
  onLoadDemoSales,
  onFastTest,
  onLogSuggested,
}: PredictorProps) {
  const [horizon, setHorizon] = useState<'today' | 'tomorrow'>('today');
  const [condition, setCondition] = useState<ForecastCondition>('normal');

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

  const conditionLabels: Record<ForecastCondition, string> = {
    rainy: t.rainyLabel,
    normal: t.normalLabel,
    festival: t.festivalLabel,
  };

  return (
    <section
      aria-labelledby="predictor-heading"
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_-14px_rgba(15,23,42,0.08)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="predictor-heading" className="text-lg font-bold tracking-tight text-slate-900">
            {t.demandPredictorTitle}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t.demandPredictorSub}</p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 border border-slate-200/60">
          <button
            type="button"
            onClick={() => setHorizon('today')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              horizon === 'today'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.today}
          </button>
          <button
            type="button"
            onClick={() => setHorizon('tomorrow')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              horizon === 'tomorrow'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.tomorrow}
          </button>
        </div>
      </div>

      {/* Weather & Event Forecast Multiplier */}
      <div className="mt-4">
        <span className="block text-xs font-semibold text-slate-600 mb-1.5">
          {t.weatherMultiplierLabel}
        </span>
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          role="group"
          aria-label="Weather and event forecast multiplier"
        >
          {FORECAST_CONDITIONS.map((item) => {
            const active = condition === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCondition(item.key)}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition active:scale-[0.98] whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                    : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {conditionLabels[item.key]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action buttons */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleLoadDemo}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100/80 active:scale-[0.99] transition"
        >
          <Database className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t.loadDemoData}
        </button>
        <button
          type="button"
          onClick={onFastTest}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 active:scale-[0.99] transition shadow-xs"
        >
          <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t.fastTestBatch}
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center">
          <BarChart3 className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            {t.noSameWeekdayTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t.noSameWeekdaySub}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5" data-testid="forecast-list">
          {rows.map((row) => {
            const preset = PRESET_ITEMS.find((p) => p.name === row.item);
            const defaultHours = preset?.hours ?? 12;
            const adjustedQty = applyForecastMultiplier(
              row.recommendedQty,
              condition
            );

            return (
              <div
                key={row.item}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-gradient-to-r from-slate-50/70 to-white p-3.5 hover:border-slate-300 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900">{row.item}</div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    {t.categories[row.category]} · {row.targetWeekdayLabel}s:{' '}
                    <span className="font-mono-num font-semibold text-slate-800">
                      {row.sameWeekdaySales.map((s) => s.qty).join(', ')}
                    </span>{' '}
                    · Avg{' '}
                    <span className="font-mono-num">{row.weightedAverage}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-lg font-mono-num font-extrabold text-emerald-700 leading-none">
                      {adjustedQty}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {condition === 'normal'
                        ? t.prepNormal
                        : conditionLabels[condition]}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onLogSuggested({
                        name: row.item,
                        category: row.category,
                        hours: defaultHours,
                        qty: adjustedQty,
                        unitPrice: preset?.defaultPrice,
                      })
                    }
                    aria-label={`Log ${adjustedQty} units of ${row.item}`}
                    className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-[0.97] transition whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.logBtn}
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
