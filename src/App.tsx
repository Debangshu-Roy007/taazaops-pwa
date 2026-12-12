import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  IndianRupee,
  LayoutGrid,
  PlusCircle,
  Settings,
  Store,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { BatchLogger } from './components/BatchLogger';
import { Board } from './components/Board';
import { BottomNavBar, type WorkspaceTab } from './components/BottomNavBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PosterModal } from './components/PosterModal';
import { Predictor } from './components/Predictor';
import { PrintLabelModal } from './components/PrintLabelModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ShopSetupModal } from './components/ShopSetupModal';
import { TaazaAiAssistant } from './components/TaazaAiAssistant';
import { UndoToast } from './components/UndoToast';
import type { TaazaAiContext } from './lib/aiClient';
import { SHOP_TYPES } from './lib/catalog';
import {
  isFirebaseConfigured,
  syncAllBatchesToCloud,
  syncBatchToCloud,
} from './lib/firebaseSync';
import { getFreshnessTier, pctElapsed, remainingMs } from './lib/freshness';
import { predictDemand, toDateKey } from './lib/forecast';
import { getTranslations, LANGUAGE_OPTIONS } from './lib/i18n';
import {
  enableAlerts,
  initSW,
  keepAwake,
  localNotify,
  sendTestAlert,
} from './lib/notifications';
import {
  applyFifoSale,
  canConfirmReset,
  computeFinancialSummary,
  formatRupees,
  parseBackupJson,
  reconcileBatchRemaining,
  serializeBackup,
} from './lib/operations';
import * as store from './lib/storage';
import type {
  BarcodeMapping,
  Batch,
  Category,
  LanguageCode,
  PresetItem,
  SaleRecord,
  ShopProfile,
  ShopType,
} from './lib/types';

interface InAppAlert {
  id: string;
  tone: 'flash' | 'expired' | 'info';
  title: string;
  body: string;
}

interface PendingUndo {
  id: string;
  message: string;
  restore: () => void;
}

function makeRecordId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [batches, setBatches] = useState<Batch[]>(store.loadBatches);
  const [sales, setSales] = useState<SaleRecord[]>(store.loadSales);
  const [waste, setWaste] = useState(store.loadWaste);
  const [shopProfile, setShopProfile] = useState<ShopProfile>(
    store.loadShopProfile
  );
  const [setupOpen, setSetupOpen] = useState<boolean>(
    () => !store.hasSavedShopSetup()
  );
  const [shopId] = useState(store.loadOrCreateShopId);
  const [customBarcodes, setCustomBarcodes] = useState<BarcodeMapping[]>(
    store.loadCustomBarcodes
  );
  const [customItems, setCustomItems] = useState<PresetItem[]>(
    store.loadCustomItems
  );
  const [lang, setLang] = useState<LanguageCode>(store.loadLanguage);
  const [now, setNow] = useState<number>(Date.now);
  const [posterFor, setPosterFor] = useState<Batch | null>(null);
  const [printTagFor, setPrintTagFor] = useState<Batch | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('all');
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [inAppAlerts, setInAppAlerts] = useState<InAppAlert[]>([]);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const batchesRef = useRef(batches);
  batchesRef.current = batches;

  const t = getTranslations(lang);

  useEffect(() => {
    initSW();
    keepAwake();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => store.saveSales(sales), [sales]);
  useEffect(() => store.saveWaste(waste), [waste]);
  useEffect(() => store.saveCustomBarcodes(customBarcodes), [customBarcodes]);
  useEffect(() => store.saveCustomItems(customItems), [customItems]);
  useEffect(() => store.saveLanguage(lang), [lang]);

  // Auto-dismiss Undo toast after 5 seconds
  useEffect(() => {
    if (!pendingUndo) return;
    const timer = setTimeout(() => {
      setPendingUndo(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [pendingUndo]);

  const defaultCategoryForShop: Category =
    SHOP_TYPES.find((s) => s.type === shopProfile.shopType)?.defaultCategory ??
    'Sweets/Chhena';

  const updateBatches = (fn: (prev: Batch[]) => Batch[], changedBatch?: Batch) => {
    setBatches((prev) => {
      const next = fn(prev);
      store.saveBatches(next);
      return next;
    });
    if (changedBatch) {
      syncBatchToCloud(changedBatch, shopId);
    }
  };

  const pushInAppAlert = (alert: InAppAlert) => {
    setInAppAlerts((prev) =>
      [alert, ...prev.filter((a) => a.id !== alert.id)].slice(0, 4)
    );
  };

  // Local alerts: fire once at 75% and once at 95%
  useEffect(() => {
    let changed = false;
    const triggered: InAppAlert[] = [];

    const next = batchesRef.current.map((b) => {
      if (b.qty <= 0) return b;
      const pct = pctElapsed(b, now);
      const copy = { ...b };

      if (pct >= 95 && !b.alerted95) {
        copy.alerted95 = true;
        copy.alerted75 = true;
        changed = true;
        const title = `EXPIRED: ${b.name}`;
        const body = `${b.qty} units past shelf life. Remove and log waste.`;
        localNotify(title, body, `${b.id}-95`);
        triggered.push({ id: `${b.id}-95`, tone: 'expired', title, body });
        syncBatchToCloud(copy, shopId);
      } else if (pct >= 75 && !b.alerted75) {
        copy.alerted75 = true;
        changed = true;
        const title = `Flash discount: ${b.name}`;
        const body = `${b.qty} units left. Make a clearance poster!`;
        localNotify(title, body, `${b.id}-75`);
        triggered.push({ id: `${b.id}-75`, tone: 'flash', title, body });
        syncBatchToCloud(copy, shopId);
      }
      return copy;
    });

    if (changed) {
      setBatches(next);
      store.saveBatches(next);
      triggered.forEach(pushInAppAlert);
    }
  }, [now, shopId]);

  const handleCompleteSetup = (shopName: string, shopType: ShopType) => {
    const next: ShopProfile = {
      shopName,
      shopType,
      setupCompleted: true,
    };
    setShopProfile(next);
    store.saveShopProfile(next);
    setSetupOpen(false);
    setStatusBanner(`Configured ${shopName} (${t.shopTypes[shopType]}).`);
  };

  const handleSkipSetup = () => {
    const next: ShopProfile = {
      shopName: store.DEFAULT_SHOP_NAME,
      shopType: shopProfile.shopType,
      setupCompleted: true,
    };
    setShopProfile(next);
    store.saveShopProfile(next);
    setSetupOpen(false);
  };

  const handleShopNameChange = (value: string) => {
    const next: ShopProfile = {
      ...shopProfile,
      shopName: value,
      setupCompleted: true,
    };
    setShopProfile(next);
    store.saveShopProfile(next);
  };

  const addBatch = ({
    name,
    category,
    hours,
    qty,
    unitPrice,
  }: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
    unitPrice?: number;
  }) => {
    const timestamp = Date.now();
    const newBatch: Batch = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `batch-${timestamp}`,
      name,
      category,
      qty,
      initialQty: qty,
      unitPrice:
        typeof unitPrice === 'number' && unitPrice > 0 ? unitPrice : undefined,
      createdAt: timestamp,
      expiresAt: timestamp + hours * 3_600_000,
      alerted75: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, newBatch], newBatch);
  };

  const recordSale = (
    item: string,
    category: Category,
    qtySold: number,
    unitPrice?: number,
    clearanceSaved?: boolean
  ): string | null => {
    if (qtySold <= 0) return null;
    const saleId = makeRecordId('sale');
    setSales((prev) => [
      ...prev,
      {
        id: saleId,
        date: toDateKey(new Date()),
        item,
        category,
        qty: qtySold,
        unitPrice,
        clearanceSaved,
      },
    ]);
    return saleId;
  };

  const handleDec = (batch: Batch, amount: number) => {
    const sold = Math.min(amount, batch.qty);
    const isClearance = pctElapsed(batch, Date.now()) >= 75;
    recordSale(batch.name, batch.category, sold, batch.unitPrice, isClearance);
    const updated: Batch = { ...batch, qty: batch.qty - sold };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
  };

  const handleQuickFifoSell = (itemName: string, amount: number) => {
    const res = applyFifoSale(batches, itemName, amount);
    if (res.soldCount <= 0) return;
    const currentMs = Date.now();
    const newRecords: SaleRecord[] = res.allocations.map(
      ({ batchBefore, soldQty }) => ({
        id: makeRecordId('sale'),
        date: toDateKey(new Date()),
        item: batchBefore.name,
        category: batchBefore.category,
        qty: soldQty,
        unitPrice: batchBefore.unitPrice,
        clearanceSaved: pctElapsed(batchBefore, currentMs) >= 75,
      })
    );
    setSales((prev) => [...prev, ...newRecords]);
    setBatches(res.nextBatches);
    store.saveBatches(res.nextBatches);
    res.touchedBatches.forEach((b) => syncBatchToCloud(b, shopId));
    setStatusBanner(
      `FIFO sold ${res.soldCount} ${itemName} from oldest active batch${
        res.touchedBatches.length > 1 ? 'es' : ''
      }.`
    );
  };

  const handleReconcile = (batch: Batch, physicalRemaining: number) => {
    try {
      const { updatedBatch, soldDiff } = reconcileBatchRemaining(
        batch,
        physicalRemaining
      );
      if (soldDiff > 0) {
        const isClearance = pctElapsed(batch, Date.now()) >= 75;
        recordSale(
          batch.name,
          batch.category,
          soldDiff,
          batch.unitPrice,
          isClearance
        );
      }
      updateBatches(
        (prev) => prev.map((x) => (x.id === batch.id ? updatedBatch : x)),
        updatedBatch
      );
      setStatusBanner(
        `Reconciled ${batch.name}: ${physicalRemaining} left on tray, logged +${soldDiff} units sold.`
      );
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Could not reconcile tray count.'
      );
    }
  };

  const handleSoldOut = (batch: Batch) => {
    const batchSnapshot = { ...batch };
    const isClearance = pctElapsed(batch, Date.now()) >= 75;
    const saleId = recordSale(
      batch.name,
      batch.category,
      batch.qty,
      batch.unitPrice,
      isClearance
    );
    const updated: Batch = { ...batch, qty: 0 };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );

    setPendingUndo({
      id: makeRecordId('undo'),
      message: `Marked ${batch.name} (${batch.qty} ${t.units}) sold out.`,
      restore: () => {
        if (saleId) {
          setSales((prev) => prev.filter((s) => s.id !== saleId));
        }
        updateBatches(
          (prev) =>
            prev.map((x) => (x.id === batchSnapshot.id ? batchSnapshot : x)),
          batchSnapshot
        );
        setStatusBanner(
          `Restored ${batchSnapshot.name} (${batchSnapshot.qty} ${t.units}).`
        );
      },
    });
  };

  const handleRemoveWaste = (batch: Batch) => {
    const batchSnapshot = { ...batch };
    const wasteId = batch.qty > 0 ? makeRecordId('waste') : null;
    if (batch.qty > 0 && wasteId) {
      setWaste((prev) => [
        ...prev,
        {
          id: wasteId,
          item: batch.name,
          category: batch.category,
          qty: batch.qty,
          unitPrice: batch.unitPrice,
          at: Date.now(),
        },
      ]);
    }
    const updated: Batch = { ...batch, qty: 0 };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );

    setPendingUndo({
      id: makeRecordId('undo'),
      message: `Logged waste for ${batch.name} (${batch.qty} ${t.units}).`,
      restore: () => {
        if (wasteId) {
          setWaste((prev) => prev.filter((w) => w.id !== wasteId));
        }
        updateBatches(
          (prev) =>
            prev.map((x) => (x.id === batchSnapshot.id ? batchSnapshot : x)),
          batchSnapshot
        );
        setStatusBanner(
          `Restored ${batchSnapshot.name} (${batchSnapshot.qty} ${t.units}).`
        );
      },
    });
  };

  const handleFastTest = () => {
    const timestamp = Date.now();
    const demoBatch: Batch = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `demo-${timestamp}`,
      name: 'DEMO Rasgulla',
      category: 'Sweets/Chhena',
      qty: 50,
      initialQty: 50,
      unitPrice: 15,
      createdAt: timestamp,
      expiresAt: timestamp + 60_000,
      alerted75: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, demoBatch], demoBatch);
    setStatusBanner(
      '1-Minute Fast Test Batch added (₹15/unit): reaches 75% Flash Discount in 45s, 95% Expired in 57s.'
    );
  };

  const handleLoadDemoSales = (records: SaleRecord[]) => {
    setSales(records);
    setStatusBanner(
      'Loaded 14 days of demo sales. Demand predictor shows weighted last-4 same-weekday forecasts.'
    );
  };

  const handleExportJson = () => {
    const json = serializeBackup({
      shop: shopProfile.shopName,
      shopType: shopProfile.shopType,
      batches,
      sales,
      waste,
      customBarcodes,
      customItems,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taazaops-backup-${toDateKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusBanner(
      `Exported JSON backup (${batches.length} batches, ${sales.length} sales entries).`
    );
  };

  const handleImportJsonFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupJson(text);
      const nextProfile: ShopProfile = {
        shopName: restored.shop,
        shopType: restored.shopType ?? shopProfile.shopType,
        setupCompleted: true,
      };
      setShopProfile(nextProfile);
      store.saveShopProfile(nextProfile);
      setSetupOpen(false);
      setBatches(restored.batches);
      store.saveBatches(restored.batches);
      setSales(restored.sales);
      store.saveSales(restored.sales);
      setWaste(restored.waste);
      store.saveWaste(restored.waste);
      setCustomBarcodes(restored.customBarcodes);
      store.saveCustomBarcodes(restored.customBarcodes);
      if (restored.customItems && restored.customItems.length > 0) {
        setCustomItems(restored.customItems);
        store.saveCustomItems(restored.customItems);
      }
      syncAllBatchesToCloud(restored.batches, shopId);
      setStatusBanner(
        `Restored backup: ${restored.batches.length} batches and ${restored.sales.length} sales records.`
      );
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Failed to import backup JSON.'
      );
    }
  };

  const handleEnableAlerts = async () => {
    const res = await enableAlerts(shopId);
    setStatusBanner(res.msg);
  };

  const handleSendTestAlert = async () => {
    const res = await sendTestAlert();
    setStatusBanner(res.msg);
    pushInAppAlert({
      id: `test-${Date.now()}`,
      tone: 'info',
      title: 'Test Alert Sent',
      body: 'Rasgulla batch reached 75% — tap Generate Clearance Poster on any urgent item.',
    });
  };

  const handleConfirmReset = () => {
    if (!canConfirmReset(resetConfirmText)) return;
    setBatches([]);
    store.saveBatches([]);
    setSales([]);
    setWaste([]);
    setInAppAlerts([]);
    setPendingUndo(null);
    setStatusBanner('Cleared all batches, sales history, and logged waste.');
    setResetConfirmText('');
    setResetConfirmOpen(false);
  };

  const handleSaveBarcode = (mapping: BarcodeMapping) => {
    setCustomBarcodes((prev) => [
      mapping,
      ...prev.filter((b) => b.code !== mapping.code),
    ]);
  };

  const handleSaveCustomItem = (item: PresetItem) => {
    setCustomItems((prev) => [
      item,
      ...prev.filter(
        (x) =>
          !(
            x.category === item.category &&
            x.name.toLowerCase() === item.name.toLowerCase()
          )
      ),
    ]);
  };

  const soldTotal = sales.reduce((acc, s) => acc + s.qty, 0);
  const wasteTotal = waste.reduce((acc, w) => acc + w.qty, 0);
  const activeCount = batches.filter((b) => b.qty > 0).length;
  const financial = computeFinancialSummary(sales, waste);

  const todayDate = new Date(now);
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const todayForecast = predictDemand(sales, toDateKey(todayDate)).map((r) => ({
    item: r.item,
    category: r.category,
    recommendedQty: r.recommendedQty,
  }));
  const tomorrowForecast = predictDemand(sales, toDateKey(tomorrowDate)).map((r) => ({
    item: r.item,
    category: r.category,
    recommendedQty: r.recommendedQty,
  }));

  const taazaContext: TaazaAiContext = {
    shopName: shopProfile.shopName,
    shopType: shopProfile.shopType,
    financialSummary: {
      unitsSold: soldTotal,
      loggedWaste: wasteTotal,
      activeBatchesCount: activeCount,
      clearanceSavedRupees: financial.clearanceSavedRupees,
      wasteLossRupees: financial.wasteLossRupees,
    },
    activeBatches: batches
      .filter((b) => b.qty > 0)
      .sort((a, b) => a.expiresAt - b.expiresAt)
      .slice(0, 20)
      .map((b) => {
        const pct = pctElapsed(b, now);
        const tier = getFreshnessTier(pct);
        return {
          name: b.name,
          category: b.category,
          qty: b.qty,
          remainingMinutes: Math.round(remainingMs(b, now) / 60_000),
          pctElapsed: Math.round(pct),
          tier: tier.badgeText,
          unitPrice: b.unitPrice,
        };
      }),
    todayForecast,
    tomorrowForecast,
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28 md:pb-20">
      {/* Hidden Backup Import File Input (triggered from Settings Drawer) */}
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Import TaazaOps JSON backup file"
        onChange={handleImportJsonFile}
        className="hidden"
      />

      {/* Sleek Sticky Glassmorphic Header */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <img src="/icon-192.png" alt="" className="h-7 w-7 rounded-lg shadow-2xs" />
              <span className="font-display">TaazaOps</span>
            </a>

            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-100/80 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition max-w-[240px] truncate"
            >
              <Store className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="truncate">{shopProfile.shopName}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-500 truncate">{t.shopTypes[shopProfile.shopType]}</span>
            </button>

            <span
              data-testid="header-active-badge"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-xs font-mono-num font-bold text-emerald-800 whitespace-nowrap shrink-0"
            >
              <span>{activeCount}</span>
              <span className="hidden md:inline font-sans font-semibold">
                {activeCount === 1 ? t.activeBatchSingular : t.activeBatchPlural}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    aria-label={opt.ariaLabel}
                    aria-pressed={active}
                    onClick={() => setLang(opt.code)}
                    className={`min-h-[34px] rounded-lg px-2 sm:px-2.5 text-xs font-bold transition whitespace-nowrap ${
                      active
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settings}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs hover:bg-slate-100 active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.settings}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="no-print mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-6 space-y-5">
        {/* Compact Shop Context Pill on Mobile */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs max-w-full truncate"
          >
            <Store className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span className="truncate">{shopProfile.shopName}</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-emerald-700 shrink-0">{t.shopTypes[shopProfile.shopType]}</span>
          </button>
        </div>

        {/* Transient Action Feedback Banner */}
        {statusBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/90 bg-emerald-50/90 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 shadow-2xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="truncate sm:whitespace-normal">{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner('')}
              aria-label="Dismiss status message"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Live Triggered In-App Alert Feed */}
        {inAppAlerts.length > 0 && (
          <div className="space-y-2" aria-live="assertive">
            {inAppAlerts.map((al) => (
              <div
                key={al.id}
                role="alert"
                className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm ${
                  al.tone === 'expired'
                    ? 'border-red-900 bg-red-900 text-white'
                    : al.tone === 'flash'
                    ? 'border-orange-500 bg-orange-600 text-white'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                }`}
              >
                <div>
                  <p className="font-bold">{al.title}</p>
                  <p className="text-xs opacity-95 mt-0.5">{al.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setInAppAlerts((prev) => prev.filter((x) => x.id !== al.id))
                  }
                  aria-label={`Dismiss ${al.title}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/15 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Premium Elevated KPI & Financial ROI Cards */}
        <section aria-label="Daily operations summary" className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-emerald-50/40 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                  {t.unitsSold}
                </span>
                <span className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div
                data-testid="kpi-sold-total"
                className="mt-1.5 text-2xl sm:text-3xl font-mono-num font-extrabold text-emerald-700 tracking-tight"
              >
                {soldTotal}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-rose-50/40 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                  {t.loggedWaste}
                </span>
                <span className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-700 border border-rose-200/70">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div
                data-testid="kpi-waste-total"
                className="mt-1.5 text-2xl sm:text-3xl font-mono-num font-extrabold text-rose-700 tracking-tight"
              >
                {wasteTotal}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-slate-100/70 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                  {t.activeBatches}
                </span>
                <span className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80">
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div
                data-testid="kpi-active-count"
                className="mt-1.5 text-2xl sm:text-3xl font-mono-num font-extrabold text-slate-900 tracking-tight"
              >
                {activeCount}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-white p-3.5 sm:p-5 shadow-[0_1px_3px_rgba(5,150,105,0.07)]">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm font-bold text-emerald-950 min-w-0">
                  <span className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs shrink-0">
                    <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </span>
                  <span className="leading-tight">{t.moneySavedClearance}</span>
                </div>
                <span className="hidden sm:inline-flex rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap shrink-0">
                  ROI +₹
                </span>
              </div>
              <div
                data-testid="kpi-clearance-saved"
                className="mt-2 text-xl sm:text-3xl font-mono-num font-extrabold text-emerald-800 tracking-tight"
              >
                {formatRupees(financial.clearanceSavedRupees)}
              </div>
              <p className="mt-0.5 text-[11px] sm:text-xs text-emerald-800/80 leading-snug">
                {t.savedFromClearanceNote}
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200/90 bg-gradient-to-br from-rose-50/80 via-white to-white p-3.5 sm:p-5 shadow-[0_1px_3px_rgba(225,29,72,0.06)]">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm font-bold text-rose-950 min-w-0">
                  <span className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-rose-600 text-white shadow-2xs shrink-0">
                    <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </span>
                  <span className="leading-tight">{t.wasteLoss}</span>
                </div>
                <span className="hidden sm:inline-flex rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 whitespace-nowrap shrink-0">
                  Loss ₹
                </span>
              </div>
              <div
                data-testid="kpi-waste-loss"
                className="mt-2 text-xl sm:text-3xl font-mono-num font-extrabold text-rose-800 tracking-tight"
              >
                {formatRupees(financial.wasteLossRupees)}
              </div>
              <p className="mt-0.5 text-[11px] sm:text-xs text-rose-800/80 leading-snug">
                {t.fromExpiredBatchesNote}
              </p>
            </div>
          </div>
        </section>

        {/* Workspace View Switcher (Desktop Segmented Bar + Mobile All-in-One Scroll Toggle) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Workspace view selector"
            className="hidden md:inline-flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-slate-100/90 p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              {t.allInOneScroll}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'log'}
              onClick={() => setActiveTab('log')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'log'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              {t.quickLogTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'board'}
              onClick={() => setActiveTab('board')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'board'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>{t.liveBoardTab}</span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-mono-num font-bold text-emerald-800">
                {activeCount}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'forecast'}
              onClick={() => setActiveTab('forecast')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'forecast'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              {t.forecastTab}
            </button>
          </div>

          <div className="flex md:hidden w-full items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500">
              {activeTab === 'all'
                ? t.allInOneScroll
                : activeTab === 'log'
                ? t.quickLogTab
                : activeTab === 'board'
                ? t.liveBoardTab
                : t.forecastTab}
            </span>
            <button
              type="button"
              aria-pressed={activeTab === 'all'}
              onClick={() =>
                setActiveTab((prev) => (prev === 'all' ? 'board' : 'all'))
              }
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'all'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              {t.allInOneScroll}
            </button>
          </div>
        </div>

        {/* Responsive 2-column Workspace in All-in-One Scroll, or Single Focused Tab View */}
        {activeTab === 'all' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 min-w-0">
              <BatchLogger
                customBarcodes={customBarcodes}
                customItems={customItems}
                defaultCategory={defaultCategoryForShop}
                lang={lang}
                t={t}
                onSaveBarcode={handleSaveBarcode}
                onSaveCustomItem={handleSaveCustomItem}
                onAdd={addBatch}
              />
            </div>

            <div className="lg:col-span-7 min-w-0 space-y-5">
              <Board
                batches={batches}
                now={now}
                t={t}
                onDec={handleDec}
                onQuickFifoSell={handleQuickFifoSell}
                onReconcile={handleReconcile}
                onSoldOut={handleSoldOut}
                onPoster={setPosterFor}
                onPrintTag={setPrintTagFor}
                onRemove={handleRemoveWaste}
              />

              <Predictor
                sales={sales}
                t={t}
                onLoadDemoSales={handleLoadDemoSales}
                onFastTest={handleFastTest}
                onLogSuggested={addBatch}
              />
            </div>
          </div>
        ) : activeTab === 'log' ? (
          <div className="mx-auto max-w-2xl">
            <BatchLogger
              customBarcodes={customBarcodes}
              customItems={customItems}
              defaultCategory={defaultCategoryForShop}
              lang={lang}
              t={t}
              onSaveBarcode={handleSaveBarcode}
              onSaveCustomItem={handleSaveCustomItem}
              onAdd={addBatch}
            />
          </div>
        ) : activeTab === 'board' ? (
          <div className="mx-auto max-w-4xl">
            <Board
              batches={batches}
              now={now}
              t={t}
              onDec={handleDec}
              onQuickFifoSell={handleQuickFifoSell}
              onReconcile={handleReconcile}
              onSoldOut={handleSoldOut}
              onPoster={setPosterFor}
              onPrintTag={setPrintTagFor}
              onRemove={handleRemoveWaste}
            />
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            <Predictor
              sales={sales}
              t={t}
              onLoadDemoSales={handleLoadDemoSales}
              onFastTest={handleFastTest}
              onLogSuggested={addBatch}
            />
          </div>
        )}
      </main>

      <SettingsDrawer
        open={settingsOpen}
        shopProfile={shopProfile}
        isFirebaseConfigured={isFirebaseConfigured}
        t={t}
        onClose={() => setSettingsOpen(false)}
        onShopNameChange={handleShopNameChange}
        onOpenShopSetup={() => setSetupOpen(true)}
        onExportJson={handleExportJson}
        onTriggerImportJson={() => importInputRef.current?.click()}
        onEnableAlerts={handleEnableAlerts}
        onSendTestAlert={handleSendTestAlert}
        onOpenReset={() => {
          setResetConfirmText('');
          setResetConfirmOpen(true);
        }}
      />

      {setupOpen && (
        <ShopSetupModal
          initialName={shopProfile.shopName}
          initialType={shopProfile.shopType}
          t={t}
          onComplete={handleCompleteSetup}
          onSkip={handleSkipSetup}
        />
      )}

      {posterFor && (
        <PosterModal
          batch={posterFor}
          shop={shopProfile.shopName}
          onClose={() => setPosterFor(null)}
        />
      )}

      {printTagFor && (
        <PrintLabelModal
          batch={printTagFor}
          shop={shopProfile.shopName}
          t={t}
          onClose={() => setPrintTagFor(null)}
        />
      )}

      {resetConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 id="reset-dialog-title" className="text-lg font-bold text-slate-900">
              {t.resetModalTitle}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">{t.resetModalBody}</p>

            <div className="mt-4">
              <label
                htmlFor="reset-confirm-input"
                className="block text-xs font-bold text-slate-700"
              >
                {t.resetInputLabel}
              </label>
              <input
                id="reset-confirm-input"
                type="text"
                autoFocus
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder={t.resetInputPlaceholder}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-mono-num font-bold text-slate-900 focus:border-red-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setResetConfirmOpen(false);
                  setResetConfirmText('');
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={!canConfirmReset(resetConfirmText)}
                onClick={handleConfirmReset}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300 transition"
              >
                {t.clearEverything}
              </button>
            </div>
          </div>
        </div>
      )}

      <UndoToast
        toast={pendingUndo ? { id: pendingUndo.id, message: pendingUndo.message } : null}
        undoLabel={t.undo}
        onUndo={() => {
          if (!pendingUndo) return;
          const fn = pendingUndo.restore;
          setPendingUndo(null);
          fn();
        }}
        onDismiss={() => setPendingUndo(null)}
      />

      <TaazaAiAssistant
        lang={lang}
        t={t}
        context={taazaContext}
        onLogBatch={(payload) => {
          addBatch(payload);
          setStatusBanner(
            `TaazaAI logged ${payload.qty} × ${payload.name} (${payload.hours}h).`
          );
        }}
      />

      <BottomNavBar
        activeTab={activeTab}
        activeCount={activeCount}
        t={t}
        onSelectTab={(tab) => setActiveTab(tab)}
      />

      <OfflineIndicator />
    </div>
  );
}
