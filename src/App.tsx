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
  Volume2,
  VolumeX,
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
import {
  formatCountdown,
  getFreshnessTier,
  pctElapsed,
  remainingMs,
  sortBatchesByShortestRemaining,
} from './lib/freshness';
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
  buildWhatsAppPromoMessage,
  canConfirmReset,
  computeFinancialSummary,
  formatRupees,
  parseBackupJson,
  reconcileBatchRemaining,
  serializeBackup,
} from './lib/operations';
import { formatValidityTime } from './lib/poster';
import {
  playCashChime,
  playWarningAlert,
  setSoundMuted as applyEngineMute,
} from './lib/sound';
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
  WasteRecord,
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
  const [waste, setWaste] = useState<WasteRecord[]>(store.loadWaste);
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
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    const muted = store.loadSoundMuted();
    applyEngineMute(muted);
    return muted;
  });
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
  useEffect(() => {
    applyEngineMute(soundMuted);
    store.saveSoundMuted(soundMuted);
  }, [soundMuted]);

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

  // Local alerts + Web Audio double-chime at 75% Clearance, 90% Urgent, and 95% Expired
  useEffect(() => {
    let changed = false;
    let shouldChime = false;
    const triggered: InAppAlert[] = [];

    const next = batchesRef.current.map((b) => {
      if (b.qty <= 0) return b;
      const pct = pctElapsed(b, now);
      const copy = { ...b };

      if (pct >= 95 && !b.alerted95) {
        copy.alerted95 = true;
        copy.alerted90 = true;
        copy.alerted75 = true;
        changed = true;
        shouldChime = true;
        const title = `EXPIRED: ${b.name}`;
        const body = `${b.qty} units past shelf life. Remove and log waste.`;
        localNotify(title, body, `${b.id}-95`);
        triggered.push({ id: `${b.id}-95`, tone: 'expired', title, body });
        syncBatchToCloud(copy, shopId);
      } else if (pct >= 90 && !b.alerted90) {
        copy.alerted90 = true;
        copy.alerted75 = true;
        changed = true;
        shouldChime = true;
        const title = `URGENT 90%: ${b.name}`;
        const body = `${b.qty} units nearly expired. Run 50% Off Clearance now!`;
        triggered.push({ id: `${b.id}-90`, tone: 'flash', title, body });
        syncBatchToCloud(copy, shopId);
      } else if (pct >= 75 && !b.alerted75) {
        copy.alerted75 = true;
        changed = true;
        shouldChime = true;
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
      if (shouldChime) {
        playWarningAlert();
      }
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
      alerted90: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, newBatch], newBatch);
    playCashChime();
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

  const effectiveUnitPrice = (batch: Batch): number | undefined => {
    if (typeof batch.unitPrice !== 'number' || batch.unitPrice <= 0) {
      return undefined;
    }
    if (batch.discounted50) {
      return Math.max(1, Math.round(batch.unitPrice * 0.5));
    }
    return batch.unitPrice;
  };

  const handleDec = (batch: Batch, amount: number) => {
    const sold = Math.min(amount, batch.qty);
    if (sold <= 0) return;
    const isClearance =
      Boolean(batch.discounted50) || pctElapsed(batch, Date.now()) >= 75;
    recordSale(
      batch.name,
      batch.category,
      sold,
      effectiveUnitPrice(batch),
      isClearance
    );
    const updated: Batch = { ...batch, qty: batch.qty - sold };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
    playCashChime();
  };

  const handleClearance50 = (batch: Batch) => {
    const nextState = !batch.discounted50;
    const updated: Batch = { ...batch, discounted50: nextState };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
    if (nextState) {
      playCashChime();
      setStatusBanner(
        `Applied 50% OFF clearance pricing to ${batch.name}${
          batch.unitPrice
            ? ` (₹${Math.max(1, Math.round(batch.unitPrice * 0.5))}/unit)`
            : ''
        }. Sales now count toward Clearance Savings.`
      );
    } else {
      setStatusBanner(`Removed 50% clearance tag from ${batch.name}.`);
    }
  };

  const handleShareWhatsApp = async (batch: Batch) => {
    const promo = buildWhatsAppPromoMessage({
      shopName: shopProfile.shopName,
      itemName: batch.name,
      qty: batch.qty,
      unitPrice: batch.unitPrice,
      validUntil: formatValidityTime(batch.expiresAt),
      discountLabel: batch.discounted50 ? '50% OFF' : 'FLASH CLEARANCE',
    });

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${batch.name} Clearance — ${shopProfile.shopName}`,
          text: promo,
        });
        setStatusBanner(`Shared promo for ${batch.name}.`);
        return;
      } catch {
        // Fall through to clipboard + status notice
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promo);
        setStatusBanner(`Copied WhatsApp clearance message for ${batch.name}!`);
        return;
      }
    } catch {
      // Ignore clipboard failures
    }
    setStatusBanner(promo);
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
        unitPrice: effectiveUnitPrice(batchBefore),
        clearanceSaved:
          Boolean(batchBefore.discounted50) ||
          pctElapsed(batchBefore, currentMs) >= 75,
      })
    );
    setSales((prev) => [...prev, ...newRecords]);
    setBatches(res.nextBatches);
    store.saveBatches(res.nextBatches);
    res.touchedBatches.forEach((b) => syncBatchToCloud(b, shopId));
    playCashChime();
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
        const isClearance =
          Boolean(batch.discounted50) || pctElapsed(batch, Date.now()) >= 75;
        recordSale(
          batch.name,
          batch.category,
          soldDiff,
          effectiveUnitPrice(batch),
          isClearance
        );
        playCashChime();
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
    const isClearance =
      Boolean(batch.discounted50) || pctElapsed(batch, Date.now()) >= 75;
    const saleId = recordSale(
      batch.name,
      batch.category,
      batch.qty,
      effectiveUnitPrice(batch),
      isClearance
    );
    const updated: Batch = { ...batch, qty: 0 };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
    playCashChime();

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
      alerted90: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, demoBatch], demoBatch);
    playCashChime();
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
    playWarningAlert();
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
  const activeSorted = sortBatchesByShortestRemaining(batches);
  const activeCount = activeSorted.length;
  const soonestBatch = activeSorted[0] ?? null;
  const urgentCount = activeSorted.filter((b) => pctElapsed(b, now) >= 75).length;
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
    activeBatches: activeSorted.slice(0, 20).map((b) => {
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
    <div className="min-h-screen bg-[#F6F8F7] text-slate-900 pb-28 md:pb-20">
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
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/88 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#064E3B] whitespace-nowrap shrink-0"
            >
              <img src="/icon-192.png" alt="" className="h-7 w-7 rounded-lg shadow-2xs" />
              <span className="font-display">TaazaOps</span>
            </a>

            <span
              data-testid="header-active-badge"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-mono-num font-bold text-[#064E3B] whitespace-nowrap shrink-0"
            >
              <span>{activeCount}</span>
              <span className="hidden md:inline font-sans font-semibold">
                {activeCount === 1 ? t.activeBatchSingular : t.activeBatchPlural}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="header-sound-toggle"
              aria-label={soundMuted ? t.unmuteSound : t.muteSound}
              aria-pressed={soundMuted}
              onClick={() => setSoundMuted((prev) => !prev)}
              title={soundMuted ? t.unmuteSound : t.muteSound}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition shrink-0 ${
                soundMuted
                  ? 'border-slate-200 bg-slate-100 text-slate-500 hover:text-slate-800'
                  : 'border-emerald-200 bg-emerald-50 text-[#064E3B] hover:bg-emerald-100'
              }`}
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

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
                        ? 'bg-[#064E3B] text-white shadow-xs'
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
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 sm:px-3.5 text-xs sm:text-sm font-bold text-slate-800 shadow-2xs hover:bg-slate-100 active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4 text-[#064E3B] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.settings}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="no-print mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-6 space-y-5">
        {/* Deep-Emerald & Slate Hero Operations Banner + Bento KPI Summary */}
        <section
          aria-label="Daily operations summary"
          className="rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#0F172A] p-4 sm:p-6 text-white shadow-[0_18px_40px_-20px_rgba(6,78,59,0.55)] border border-emerald-800/60 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100/90">
                <button
                  type="button"
                  onClick={() => setSetupOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 font-bold text-white transition"
                >
                  <Store className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[200px] sm:max-w-xs">{shopProfile.shopName}</span>
                  <span className="text-emerald-200/70" aria-hidden="true">·</span>
                  <span className="text-emerald-200">{t.shopTypes[shopProfile.shopType]}</span>
                </button>
                {activeCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                    <span className="font-mono-num">
                      {soonestBatch
                        ? `Next: ${soonestBatch.name} (${formatCountdown(remainingMs(soonestBatch, now))})`
                        : `${activeCount} active`}
                    </span>
                  </span>
                )}
              </div>
              {urgentCount > 0 && (
                <p className="mt-1.5 text-xs sm:text-sm font-semibold text-amber-200">
                  {urgentCount} urgent tray{urgentCount > 1 ? 's' : ''} at 75%+ clearance window — share promo or apply 50% Off below.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-white/12 bg-white/10 backdrop-blur-xs p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-emerald-100/90 truncate">
                  {t.unitsSold}
                </span>
                <TrendingUp className="hidden sm:block h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              </div>
              <div
                data-testid="kpi-sold-total"
                className="mt-1 text-2xl sm:text-3xl font-mono-num font-extrabold text-white tracking-tight"
              >
                {soldTotal}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/10 backdrop-blur-xs p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-rose-100/90 truncate">
                  {t.loggedWaste}
                </span>
                <Trash2 className="hidden sm:block h-4 w-4 text-rose-300 shrink-0" aria-hidden="true" />
              </div>
              <div
                data-testid="kpi-waste-total"
                className="mt-1 text-2xl sm:text-3xl font-mono-num font-extrabold text-rose-200 tracking-tight"
              >
                {wasteTotal}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/10 backdrop-blur-xs p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-semibold text-slate-200 truncate">
                  {t.activeBatches}
                </span>
                <Activity className="hidden sm:block h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              </div>
              <div
                data-testid="kpi-active-count"
                className="mt-1 text-2xl sm:text-3xl font-mono-num font-extrabold text-white tracking-tight"
              >
                {activeCount}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-emerald-300/35 bg-white text-slate-900 p-3.5 sm:p-4 shadow-sm">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm font-bold text-[#064E3B] min-w-0">
                  <span className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-[#064E3B] text-white shrink-0">
                    <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </span>
                  <span className="leading-tight">{t.moneySavedClearance}</span>
                </div>
                <span className="hidden sm:inline-flex rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#064E3B] whitespace-nowrap shrink-0">
                  ROI +₹
                </span>
              </div>
              <div
                data-testid="kpi-clearance-saved"
                className="mt-1.5 text-xl sm:text-3xl font-mono-num font-extrabold text-[#064E3B] tracking-tight"
              >
                {formatRupees(financial.clearanceSavedRupees)}
              </div>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-600 leading-snug">
                {t.savedFromClearanceNote}
              </p>
            </div>

            <div className="rounded-2xl border border-rose-300/40 bg-white text-slate-900 p-3.5 sm:p-4 shadow-sm">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm font-bold text-[#9F1239] min-w-0">
                  <span className="inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-[#E11D48] text-white shrink-0">
                    <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </span>
                  <span className="leading-tight">{t.wasteLoss}</span>
                </div>
                <span className="hidden sm:inline-flex rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-[#E11D48] whitespace-nowrap shrink-0">
                  Loss ₹
                </span>
              </div>
              <div
                data-testid="kpi-waste-loss"
                className="mt-1.5 text-xl sm:text-3xl font-mono-num font-extrabold text-[#E11D48] tracking-tight"
              >
                {formatRupees(financial.wasteLossRupees)}
              </div>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-600 leading-snug">
                {t.fromExpiredBatchesNote}
              </p>
            </div>
          </div>
        </section>

        {/* Transient Action Feedback Banner */}
        {statusBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#064E3B] shadow-2xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 text-[#064E3B] shrink-0" aria-hidden="true" />
              <span className="truncate sm:whitespace-normal">{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner('')}
              aria-label="Dismiss status message"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#064E3B] hover:bg-emerald-100 shrink-0"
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
                    ? 'border-[#9F1239] bg-[#9F1239] text-white'
                    : al.tone === 'flash'
                    ? 'border-[#D97706] bg-gradient-to-r from-[#D97706] to-[#E11D48] text-white'
                    : 'border-emerald-300 bg-emerald-50 text-[#064E3B]'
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

        {/* Workspace View Switcher (Desktop Segmented Bar + Mobile All-in-One Scroll Toggle) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Workspace view selector"
            className="hidden md:inline-flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'all'
                  ? 'bg-[#064E3B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              {t.allInOneScroll}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'log'}
              onClick={() => setActiveTab('log')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'log'
                  ? 'bg-[#064E3B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {t.quickLogTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'board'}
              onClick={() => setActiveTab('board')}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'board'
                  ? 'bg-[#064E3B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.liveBoardTab}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-num font-bold ${
                  activeTab === 'board'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-[#064E3B]'
                }`}
              >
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
                  ? 'bg-[#064E3B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              {t.forecastTab}
            </button>
          </div>

          <div className="flex md:hidden w-full items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-600">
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
                  ? 'border-[#064E3B] bg-[#064E3B] text-white'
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
                onClearance50={handleClearance50}
                onReconcile={handleReconcile}
                onSoldOut={handleSoldOut}
                onPoster={setPosterFor}
                onShareWhatsApp={handleShareWhatsApp}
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
              onClearance50={handleClearance50}
              onReconcile={handleReconcile}
              onSoldOut={handleSoldOut}
              onPoster={setPosterFor}
              onShareWhatsApp={handleShareWhatsApp}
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
