import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Barcode,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { compressImageToBase64, requestAiSnap } from '../lib/aiClient';
import {
  CATEGORIES,
  PRESET_ITEMS,
  QUANTITY_CHIPS,
  QUICK_HOURS,
} from '../lib/catalog';
import type { Translations } from '../lib/i18n';
import { hoursUntilExpiry } from '../lib/operations';
import { playScanBeep } from '../lib/sound';
import type {
  BarcodeMapping,
  Category,
  LanguageCode,
  PresetItem,
} from '../lib/types';
import {
  BarcodeScannerModal,
  type BarcodeDetectionResult,
} from './BarcodeScannerModal';

interface BatchLoggerProps {
  customBarcodes: BarcodeMapping[];
  customItems: PresetItem[];
  defaultCategory?: Category;
  lang: LanguageCode;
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

const CATEGORY_EMOJI: Record<Category, string> = {
  'Sweets/Chhena': '🍯',
  Bakery: '🥐',
  Dairy: '🥛',
  'Fried/Savory': '🥟',
  'Groceries/Dry': '🌾',
};

interface DetectedBanner {
  badge: string;
  itemName: string;
  category: Category;
  hours?: number;
  unitPrice?: number;
  tip?: string;
}

export function BatchLogger({
  customBarcodes,
  customItems,
  defaultCategory = 'Sweets/Chhena',
  lang,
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
  const [expiryDateTime, setExpiryDateTime] = useState<string>('');
  const [unitPrice, setUnitPrice] = useState<string>(() => {
    const first = PRESET_ITEMS.find((i) => i.category === defaultCategory);
    return first?.defaultPrice ? String(first.defaultPrice) : '';
  });
  const [qty, setQty] = useState<number>(20);
  const [error, setError] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState<string>('');
  const [detectedCard, setDetectedCard] = useState<DetectedBanner | null>(null);
  const [snapLoading, setSnapLoading] = useState(false);

  const snapInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCategory(defaultCategory);
    const first =
      customItems.find((i) => i.category === defaultCategory) ??
      PRESET_ITEMS.find((i) => i.category === defaultCategory);
    if (first) {
      setIsCustomMode(false);
      setName(first.name);
      setHours(String(first.hours));
      setExpiryDateTime('');
      setDetectedCard(null);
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
    setDetectedCard(null);
    if (!isCustomMode) {
      const first =
        PRESET_ITEMS.find((i) => i.category === cat) ??
        customItems.find((i) => i.category === cat);
      if (first) {
        setName(first.name);
        setHours(String(first.hours));
        setExpiryDateTime('');
        setUnitPrice(first.defaultPrice ? String(first.defaultPrice) : '');
      }
    }
  };

  const selectPreset = (preset: PresetItem) => {
    setIsCustomMode(false);
    setName(preset.name);
    setHours(String(preset.hours));
    setExpiryDateTime('');
    setUnitPrice(preset.defaultPrice ? String(preset.defaultPrice) : '');
    setError('');
    setScanNotice('');
    setDetectedCard(null);
  };

  const handleBarcodeDetected = (res: BarcodeDetectionResult) => {
    playScanBeep();
    setCategory(res.category);
    setName(res.name);
    if (typeof res.hours === 'number' && res.hours > 0) {
      setHours(String(res.hours));
      setExpiryDateTime('');
    }
    if (typeof res.unitPrice === 'number' && res.unitPrice > 0) {
      setUnitPrice(String(res.unitPrice));
    }
    setIsCustomMode(true);
    setScannerOpen(false);
    setError('');
    setDetectedCard({
      badge: res.sourceLabel || 'Barcode Scanned',
      itemName: res.name,
      category: res.category,
      hours: res.hours,
      unitPrice: res.unitPrice,
    });
    setScanNotice('');
  };

  const handleSnapFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setScanNotice('');
    setDetectedCard(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(
        'You are offline. Connect to the internet to use AI Snap & Estimate — manual batch logging still works offline.'
      );
      return;
    }

    setSnapLoading(true);
    try {
      const { imageBase64, mimeType } = await compressImageToBase64(file);
      const aiRes = await requestAiSnap({
        imageBase64,
        mimeType,
        language: lang,
      });
      playScanBeep();
      setCategory(aiRes.category);
      setName(aiRes.itemName);
      setHours(String(aiRes.estimatedShelfLifeHours));
      if (aiRes.suggestedPriceINR && aiRes.suggestedPriceINR > 0) {
        setUnitPrice(String(aiRes.suggestedPriceINR));
      }
      setExpiryDateTime('');
      setIsCustomMode(true);
      setDetectedCard({
        badge: 'Gemini Vision Detected',
        itemName: aiRes.itemName,
        category: aiRes.category,
        hours: aiRes.estimatedShelfLifeHours,
        unitPrice: aiRes.suggestedPriceINR,
        tip: aiRes.storageTip,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not analyze food photo. You can still log the batch manually.'
      );
    } finally {
      setSnapLoading(false);
    }
  };

  const handleExpiryDateTimeChange = (val: string) => {
    setExpiryDateTime(val);
    if (!val.trim()) {
      setError('');
      return;
    }
    try {
      const calcHours = hoursUntilExpiry(val);
      setHours(String(calcHours));
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Pick an expiry date and time in the future.'
      );
    }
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
    setDetectedCard(null);
    setExpiryDateTime('');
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
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.05),0_12px_28px_-16px_rgba(6,78,59,0.12)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="logger-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
            {t.quickBatchLogger}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t.quickBatchSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50/90 px-3 py-2 text-xs sm:text-sm font-bold text-[#064E3B] hover:bg-emerald-100 active:scale-[0.98] transition whitespace-nowrap"
          >
            <Barcode className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t.scanBarcode}
          </button>
          <button
            type="button"
            disabled={snapLoading}
            onClick={() => snapInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:from-emerald-950 hover:to-emerald-800 disabled:opacity-75 active:scale-[0.98] transition whitespace-nowrap shadow-sm shadow-emerald-950/20"
          >
            {snapLoading ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {snapLoading ? t.analyzingPhoto : t.aiSnapEstimate}
          </button>
          <input
            ref={snapInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Snap or upload food photo for AI estimation"
            onChange={handleSnapFile}
            className="hidden"
          />
        </div>
      </div>

      {snapLoading && (
        <div
          role="status"
          data-testid="ai-snap-loading"
          className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-[#064E3B]"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[#064E3B] shrink-0" aria-hidden="true" />
          <span>{t.scanningVision}</span>
        </div>
      )}

      {/* Category Tabs with Domain Food Icons */}
      <div className="mt-5">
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
                className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#064E3B] text-white shadow-md shadow-emerald-950/20 -translate-y-0.5'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 border border-slate-200/70'
                }`}
              >
                <span aria-hidden="true">{CATEGORY_EMOJI[cat]}</span>
                <span>{t.categories[cat]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preset Items + Custom Item Switch */}
      <div className="mt-5">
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
                setDetectedCard(null);
              }
            }}
            className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl px-3 text-xs font-bold transition whitespace-nowrap ${
              isCustomMode
                ? 'border border-[#064E3B] bg-emerald-50 text-[#064E3B] shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {isCustomMode ? t.customItemActive : t.customItem}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {categoryPresets.map((item) => {
            const selected = !isCustomMode && name === item.name;
            return (
              <button
                key={`${item.category}-${item.name}`}
                type="button"
                onClick={() => selectPreset(item)}
                aria-pressed={selected}
                className={`min-h-[54px] flex flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                  selected
                    ? 'border-[#064E3B] bg-emerald-50/90 text-emerald-950 ring-1 ring-emerald-700/20 shadow-2xs'
                    : 'border-slate-200/90 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100/80'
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
        {detectedCard && (
          <div
            role="status"
            data-testid="ai-snap-notice"
            className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-white p-3.5 text-xs text-emerald-950 shadow-2xs space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#064E3B]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {detectedCard.badge}
              </span>
              <span className="font-mono-num font-bold text-emerald-800">
                {detectedCard.hours ? `${detectedCard.hours}h` : ''}
                {detectedCard.unitPrice ? ` · ₹${detectedCard.unitPrice}` : ''}
              </span>
            </div>
            <p className="font-bold text-sm text-slate-900">
              {detectedCard.itemName} · {t.categories[detectedCard.category]}
            </p>
            {detectedCard.tip && (
              <p className="text-emerald-800 font-medium">Tip: {detectedCard.tip}</p>
            )}
          </div>
        )}

        {scanNotice && !detectedCard && (
          <div
            role="status"
            data-testid="ai-snap-notice"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-950"
          >
            {scanNotice}
          </div>
        )}

        {/* Row 1: Item Name + Optional Rupee Price */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7">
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
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#064E3B] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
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
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-num font-bold text-slate-900 focus:border-[#064E3B] focus:outline-none"
            />
          </div>
        </div>

        {/* Row 2: Shelf Life (hours) + Optional Expiry Date & Time Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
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
                setExpiryDateTime('');
                setError('');
              }}
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-num font-bold text-slate-900 focus:border-[#064E3B] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-7">
            <label
              htmlFor="batch-expiry-datetime"
              className="block text-xs font-semibold text-slate-600"
            >
              {t.expiryDateTimeOptional}
            </label>
            <input
              id="batch-expiry-datetime"
              type="datetime-local"
              value={expiryDateTime}
              onChange={(e) => handleExpiryDateTimeChange(e.target.value)}
              className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-num font-medium text-slate-900 focus:border-[#064E3B] focus:outline-none"
            />
          </div>
        </div>

        {isCustomMode && name.trim().length > 0 && (
          <button
            type="button"
            onClick={handleSaveAsPreset}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#064E3B]" aria-hidden="true" />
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
              onClick={() => {
                setHours(String(h));
                setExpiryDateTime('');
              }}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-mono-num font-bold transition ${
                Number(hours) === h
                  ? 'bg-[#064E3B] text-white shadow-xs'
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
                className="min-h-[48px] rounded-xl border border-emerald-200/90 bg-emerald-50/90 text-base font-mono-num font-bold text-[#064E3B] hover:bg-emerald-100 hover:border-emerald-400 active:scale-[0.97] transition shadow-2xs"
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
              className="w-32 min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-mono-num font-bold text-slate-900 focus:border-[#064E3B] focus:outline-none"
            />
            <span className="text-sm text-slate-500">{t.unitsInBatch}</span>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-rose-700"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064E3B] to-emerald-700 px-5 py-3 text-base font-bold text-white shadow-md shadow-emerald-950/20 hover:from-emerald-950 hover:to-emerald-800 active:scale-[0.99] transition"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t.logFreshBatch} ({qty} {t.units})
        </button>
      </form>

      {scannerOpen && (
        <BarcodeScannerModal
          customBarcodes={customBarcodes}
          lang={lang}
          onSaveBarcode={onSaveBarcode}
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </section>
  );
}
