import { useState, type FormEvent } from 'react';
import { Store, X } from 'lucide-react';
import { SHOP_TYPES } from '../lib/catalog';
import type { Translations } from '../lib/i18n';
import type { ShopType } from '../lib/types';

interface ShopSetupModalProps {
  initialName?: string;
  initialType?: ShopType;
  t: Translations;
  onComplete: (shopName: string, shopType: ShopType) => void;
  onSkip: () => void;
}

export function ShopSetupModal({
  initialName = '',
  initialType = 'Sweet Shop',
  t,
  onComplete,
  onSkip,
}: ShopSetupModalProps) {
  const [name, setName] = useState(
    initialName === 'My Fresh Shop' ? '' : initialName
  );
  const [shopType, setShopType] = useState<ShopType>(initialType);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter your shop name or tap Skip for now.');
      return;
    }
    setError('');
    onComplete(trimmed, shopType);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100 text-green-700 shrink-0">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="shop-setup-title"
                className="text-lg font-extrabold text-slate-900"
              >
                {t.setupTitle}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{t.setupSubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label={t.setupSkip}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="setup-shop-name"
              className="block text-xs font-bold text-slate-700"
            >
              {t.setupShopNameLabel}
            </label>
            <input
              id="setup-shop-name"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder={t.setupShopNamePlaceholder}
              className="mt-1.5 w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-green-600 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-slate-700 mb-2">
              {t.setupShopTypeLabel}
            </span>
            <div
              className="grid grid-cols-2 gap-2"
              role="group"
              aria-label={t.setupShopTypeLabel}
            >
              {SHOP_TYPES.map((item) => {
                const active = shopType === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setShopType(item.type)}
                    className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-bold transition ${
                      active
                        ? 'border-green-600 bg-green-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {t.shopTypes[item.type]}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {t.setupSkip}
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 rounded-xl bg-green-600 px-4 text-sm font-bold text-white hover:bg-green-700 transition"
            >
              {t.setupStart}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
