import { useEffect, useState, type FormEvent } from 'react';
import { Barcode, BookmarkPlus, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  CATEGORIES,
  PRESET_ITEMS,
  QUANTITY_CHIPS,
  QUICK_HOURS,
} from '../lib/catalog';
import type { Translations } from '../lib/i18n';
import type { BarcodeMapping, Category, PresetItem } from '../lib/types';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface BatchLoggerProps {
  customBarcodes: BarcodeMapping[];
  customItems: PresetItem[];
  defaultCategory?: Category;
  t: Translations;
  onSaveBarcode: (mapping: BarcodeMapping) => void;
  onSaveCustomItem: (item: PresetItem) => void;
  onAdd: (payload: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
    unitPrice?: number;
  }) => void;
}

export function BatchLogger({
  customBarcodes,
  customItems,
  defaultCategory = 'Sweets/Chhena',
  t,
  onSaveBarcode,
  onSaveCustomItem,
  onAdd,
}: BatchLoggerProps) {
  const [category, setCategory] = useState<Category>(defaultCategory);
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [name, setName] = useState(() => {
    const first = PRESET_ITEMS.find((i) => i.category === defaultCategory);
    return first?.name ?? 'Rasgulla';
  });
  const [hours, setHours] = useState<string>(() => {
    const first = PRESET_ITEMS.find((i) => i.category === defaultCategory);
    return String(first?.hours ?? 8);
  });
  const [unitPrice, setUnitPrice] = useState<string>(() => {
    const first = PRESET_ITEMS.find((i) => i.category === defaultCategory);
    return first?.defaultPrice ? String(first.defaultPrice) : '';
  });
  const [qty, setQty] = useState<number>(20);
  const [error, setError] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState<string>('');

  useEffect(() => {
    setCategory(defaultCategory);
    const first =
      customItems.find((i) => i.category === defaultCategory) ??
      PRESET_ITEMS.find((i) => i.category === defaultCategory);
    if (first) {
      setIsCustomMode(false);
      setName(first.name);
      setHours(String(first.hours));
      setUnitPrice(first.defaultPrice ? String(first.defaultPrice) : '');
    }
  }, [defaultCategory]);

  const categoryPresets = [
    ...PRESET_ITEMS.filter((item) => item.category === category),
    ...customItems.filter(
      (item) =>
        item.category === category &&
        !PRESET_ITEMS.some(
          (p) => p.name.toLowerCase() === item.name.toLowerCase()
        )
    ),
  ];

  const selectCategory = (cat: Category) => {
    setCategory(cat);
    setScanNotice('');
    if (!isCustomMode) {
      const first =
        PRESET_ITEMS.find((i) => i.category === cat) ??
        customItems.find((i) => i.category === cat);
      if (first) {
        setName(first.name);
        setHours(String(first.hours));
        setUnitPrice(first.defaultPrice ? String(first.defaultPrice) : '');
      }
    }
  };

  const selectPreset = (preset: PresetItem) => {
    setIsCustomMode(false);
    setName(preset.name);
    setHours(String(preset.hours));
    setUnitPrice(preset.defaultPrice ? String(preset.defaultPrice) : '');
    setError('');
    setScanNotice('');
  };

  const handleBarcodeDetected = (res: { name: string; category: Category }) => {
    // Strictly autofills name and category only (never quantity or shelf life hours)
    setCategory(res.category);
    setName(res.name);
    setIsCustomMode(true);
    setScannerOpen(false);
    setError('');
    setScanNotice(
      `Barcode autofilled "${res.name}" (${res.category}). Confirm shelf-life hours & quantity.`
    );
  };

  const parseOptionalPrice = (): number | undefined => {
    const trimmed = unitPrice.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    return Math.round(n * 100) / 100;
  };

  const handleSaveAsPreset = () => {
    const trimmedName = name.trim();
    const parsedHours = Number(hours);
    if (!trimmedName) {
      setError('Enter an item name before saving to presets.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setError('Enter a valid shelf life in hours (greater than 0).');
      return;
    }
    const price = parseOptionalPrice();
    onSaveCustomItem({
      name: trimmedName,
      category,
      hours: parsedHours,
      defaultPrice: price,
    });
    setIsCustomMode(false);
    setScanNotice(
      `Saved "${trimmedName}" to ${t.categories[category]} presets${
        price ? ` (₹${price}/unit)` : ''
      }.`
    );
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedHours = Number(hours);
    const trimmedPrice = unitPrice.trim();
    const parsedPrice = trimmedPrice ? Number(trimmedPrice) : undefined;

    if (!trimmedName) {
      setError('Enter an item name or tap a preset.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setError('Enter a valid shelf life in hours (greater than 0).');
      return;
    }
    if (
      trimmedPrice !== '' &&
      (parsedPrice === undefined || !Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setError('Enter a valid Rupee price or leave it blank.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Tap +10, +20, +50, +100 or enter a batch quantity above 0.');
      return;
    }

    setError('');
    setScanNotice('');
    onAdd({
      name: trimmedName,
      category,
      hours: parsedHours,
      qty: Math.round(qty),
      unitPrice:
        parsedPrice !== undefined && parsedPrice > 0
          ? Math.round(parsedPrice * 100) / 100
          : undefined,
    });
  };

  return (
    <section
      aria-labelledby="logger-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="logger-heading" className="text-lg font-bold text-slate-900">
            {t.quickBatchLogger}
          </h2>
          <p className="text-xs text-slate-500">{t.quickBatchSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-green-600 bg-green-50 px-3.5 py-2 text-sm font-semibold text-green-800 hover:bg-green-100 transition whitespace-nowrap shrink-0"
        >
          <Barcode className="h-4 w-4" aria-hidden="true" />
          {t.scanBarcode}
        </button>
      </div>

      {/* Category Tabs */}
      <div className="mt-4">
        <span className="block text-xs font-semibold text-slate-600 mb-2">
          {t.stepCategory}
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Food categories">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => selectCategory(cat)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-green-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.categories[cat]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preset Items + Custom Item Switch */}
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-slate-600">
            {t.stepPresetItems} ({t.categories[category]})
          </span>
          <button
            type="button"
            onClick={() => {
              setIsCustomMode((prev) => !prev);
              if (!isCustomMode) {
                setName('');
                setUnitPrice('');
                setScanNotice('');
              }
            }}
            className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap ${
              isCustomMode
                ? 'border border-green-600 bg-green-50 text-green-800'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {isCustomMode ? t.customItemActive : t.customItem}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {categoryPresets.map((item) => {
            const selected = !isCustomMode && name === item.name;
            return (
              <button
                key={`${item.category}-${item.name}`}
                type="button"
                onClick={() => selectPreset(item)}
                aria-pressed={selected}
                className={`min-h-[52px] flex flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition ${
                  selected
                    ? 'border-green-600 bg-green-50 text-green-950'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span className="text-sm font-bold leading-tight">{item.name}</span>
                <span className="text-xs text-slate-500 mt-0.5 font-mono-num">
                  {item.hours}h shelf life
                  {item.defaultPrice ? ` · ₹${item.defaultPrice}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        {scanNotice && (
          <div
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-medium text-green-900"
          >
            {scanNotice}
          </div>
        )}

        {/* Item Name + Shelf Life + Optional Rupee Price */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label htmlFor="batch-item-name" className="block text-xs font-semibold text-slate-600">
              {t.itemNameLabel}
            </label>
            <input
              id="batch-item-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsCustomMode(true);
                setError('');
              }}
              placeholder={t.itemNamePlaceholder}
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-green-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="batch-shelf-hours" className="block text-xs font-semibold text-slate-600">
              {t.shelfLifeHours}
            </label>
            <input
              id="batch-shelf-hours"
              type="number"
              min="0.001"
              step="any"
              value={hours}
              onChange={(e) => {
                setHours(e.target.value);
                setError('');
              }}
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-num font-bold text-slate-900 focus:border-green-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="batch-unit-price" className="block text-xs font-semibold text-slate-600">
              {t.unitPriceOptional}
            </label>
            <input
              id="batch-unit-price"
              type="number"
              min="0"
              step="any"
              value={unitPrice}
              onChange={(e) => {
                setUnitPrice(e.target.value);
                setError('');
              }}
              placeholder={t.unitPricePlaceholder}
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-num font-bold text-slate-900 focus:border-green-600 focus:outline-none"
            />
          </div>
        </div>

        {isCustomMode && name.trim().length > 0 && (
          <button
            type="button"
            onClick={handleSaveAsPreset}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
            {t.saveCustomPreset}
          </button>
        )}

        {/* Quick shelf-life hour chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">{t.hoursLabel}</span>
          {QUICK_HOURS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHours(String(h))}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-mono-num font-semibold transition ${
                Number(hours) === h
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {h}h
            </button>
          ))}
        </div>

        {/* Quantity Chips */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="batch-qty-input" className="text-xs font-semibold text-slate-600">
              {t.stepQuantity}
            </label>
            <button
              type="button"
              onClick={() => setQty(0)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t.clearQty}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {QUANTITY_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQty((prev) => Math.max(0, prev) + chip);
                  setError('');
                }}
                className="min-h-[48px] rounded-xl border border-green-200 bg-green-50 text-base font-mono-num font-bold text-green-800 hover:bg-green-100 active:scale-[0.98] transition"
              >
                +{chip}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <input
              id="batch-qty-input"
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(e) => {
                setQty(Math.max(0, Number(e.target.value) || 0));
                setError('');
              }}
              className="w-32 min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-mono-num font-bold text-slate-900 focus:border-green-600 focus:outline-none"
            />
            <span className="text-sm text-slate-500">{t.unitsInBatch}</span>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-base font-bold text-white shadow-sm hover:bg-green-700 active:scale-[0.99] transition"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t.logFreshBatch} ({qty} {t.units})
        </button>
      </form>

      {scannerOpen && (
        <BarcodeScannerModal
          customBarcodes={customBarcodes}
          onSaveBarcode={onSaveBarcode}
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </section>
  );
}
