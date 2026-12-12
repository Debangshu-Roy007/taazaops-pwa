import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, RotateCcw, Store, X } from 'lucide-react';
import { BatchLogger } from './components/BatchLogger';
import { Board } from './components/Board';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PosterModal } from './components/PosterModal';
import { Predictor } from './components/Predictor';
import { PWAInstallButton } from './components/PWAInstallButton';
import { isFirebaseConfigured, syncBatchToCloud } from './lib/firebaseSync';
import { pctElapsed } from './lib/freshness';
import { toDateKey } from './lib/forecast';
import {
  enableAlerts,
  initSW,
  keepAwake,
  localNotify,
  sendTestAlert,
} from './lib/notifications';
import * as store from './lib/storage';
import type { BarcodeMapping, Batch, Category, SaleRecord } from './lib/types';

interface InAppAlert {
  id: string;
  tone: 'flash' | 'expired' | 'info';
  title: string;
  body: string;
}

export default function App() {
  const [batches, setBatches] = useState<Batch[]>(store.loadBatches);
  const [sales, setSales] = useState<SaleRecord[]>(store.loadSales);
  const [waste, setWaste] = useState(store.loadWaste);
  const [shop, setShop] = useState(store.loadShop);
  const [shopId] = useState(store.loadOrCreateShopId);
  const [customBarcodes, setCustomBarcodes] = useState<BarcodeMapping[]>(
    store.loadCustomBarcodes
  );
  const [now, setNow] = useState<number>(Date.now);
  const [posterFor, setPosterFor] = useState<Batch | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [inAppAlerts, setInAppAlerts] = useState<InAppAlert[]>([]);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const batchesRef = useRef(batches);
  batchesRef.current = batches;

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
  useEffect(() => store.saveShop(shop), [shop]);
  useEffect(() => store.saveCustomBarcodes(customBarcodes), [customBarcodes]);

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
    setInAppAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)].slice(0, 4));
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

  const addBatch = ({
    name,
    category,
    hours,
    qty,
  }: {
    name: string;
    category: Category;
    hours: number;
    qty: number;
  }) => {
    const t = Date.now();
    const newBatch: Batch = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `batch-${t}`,
      name,
      category,
      qty,
      initialQty: qty,
      createdAt: t,
      expiresAt: t + hours * 3_600_000,
      alerted75: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, newBatch], newBatch);
  };

  const recordSale = (batch: Batch, qtySold: number) => {
    if (qtySold <= 0) return;
    setSales((prev) => [
      ...prev,
      {
        date: toDateKey(new Date()),
        item: batch.name,
        category: batch.category,
        qty: qtySold,
      },
    ]);
  };

  const handleDec = (batch: Batch, amount: number) => {
    const sold = Math.min(amount, batch.qty);
    recordSale(batch, sold);
    const updated: Batch = { ...batch, qty: batch.qty - sold };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
  };

  const handleSoldOut = (batch: Batch) => {
    recordSale(batch, batch.qty);
    const updated: Batch = { ...batch, qty: 0 };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
  };

  const handleRemoveWaste = (batch: Batch) => {
    if (batch.qty > 0) {
      setWaste((prev) => [
        ...prev,
        {
          item: batch.name,
          category: batch.category,
          qty: batch.qty,
          at: Date.now(),
        },
      ]);
    }
    const updated: Batch = { ...batch, qty: 0 };
    updateBatches(
      (prev) => prev.map((x) => (x.id === batch.id ? updated : x)),
      updated
    );
  };

  const handleFastTest = () => {
    const t = Date.now();
    const demoBatch: Batch = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `demo-${t}`,
      name: 'DEMO Rasgulla',
      category: 'Sweets/Chhena',
      qty: 50,
      initialQty: 50,
      createdAt: t,
      expiresAt: t + 60_000,
      alerted75: false,
      alerted95: false,
      shopId,
    };
    updateBatches((prev) => [...prev, demoBatch], demoBatch);
    setStatusBanner(
      '1-Minute Fast Test Batch added: reaches 60% in 36s, 75% Flash Discount in 45s, 95% Expired in 57s.'
    );
  };

  const handleLoadDemoSales = (records: SaleRecord[]) => {
    setSales(records);
    setStatusBanner(
      'Loaded 14 days of demo sales. Demand predictor shows weighted last-4 same-weekday forecasts.'
    );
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
    setBatches([]);
    store.saveBatches([]);
    setSales([]);
    setWaste([]);
    setInAppAlerts([]);
    setStatusBanner('Cleared all batches, sales history, and logged waste.');
    setResetConfirmOpen(false);
  };

  const handleSaveBarcode = (mapping: BarcodeMapping) => {
    setCustomBarcodes((prev) => [
      mapping,
      ...prev.filter((b) => b.code !== mapping.code),
    ]);
  };

  const soldTotal = sales.reduce((acc, s) => acc + s.qty, 0);
  const wasteTotal = waste.reduce((acc, w) => acc + w.qty, 0);
  const activeCount = batches.filter((b) => b.qty > 0).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Compact Top App Bar (<= 15% mobile viewport height) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-green-700 whitespace-nowrap shrink-0"
          >
            <img
              src="/icon-192.png"
              alt=""
              className="h-7 w-7 rounded-lg"
            />
            <span className="font-display">TaazaOps</span>
          </a>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleEnableAlerts}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-green-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-green-700 transition whitespace-nowrap shrink-0"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              Enable Alerts
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-5 space-y-5">
        {/* Shop Controls + Alert Actions Bar */}
        <section
          aria-label="Shop settings and alert controls"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Store className="h-5 w-5 text-green-600 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <label htmlFor="shop-name-input" className="block text-[11px] font-semibold text-slate-500">
                  Shop Name (shown on clearance posters)
                </label>
                <input
                  id="shop-name-input"
                  type="text"
                  value={shop}
                  onChange={(e) => setShop(e.target.value)}
                  className="mt-0.5 w-full max-w-sm min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 focus:border-green-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSendTestAlert}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 active:scale-[0.99] transition whitespace-nowrap shrink-0"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" />
                Send Test Alert to Phone
              </button>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Storage: Offline-first localStorage
              {isFirebaseConfigured ? ' + Firebase Cloud Sync & FCM' : ' (Firebase optional)'}
            </span>
            {statusBanner && (
              <span role="status" className="font-semibold text-green-700">
                {statusBanner}
              </span>
            )}
          </div>
        </section>

        {/* Live Triggered In-App Alert Feed */}
        {inAppAlerts.length > 0 && (
          <div className="space-y-2" aria-live="assertive">
            {inAppAlerts.map((al) => (
              <div
                key={al.id}
                role="alert"
                className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-xs ${
                  al.tone === 'expired'
                    ? 'border-red-900 bg-red-900 text-white'
                    : al.tone === 'flash'
                    ? 'border-orange-500 bg-orange-600 text-white'
                    : 'border-green-300 bg-green-50 text-green-950'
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

        {/* KPI Strip */}
        <section aria-label="Daily operations summary" className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">Units sold</div>
            <div
              data-testid="kpi-sold-total"
              className="mt-1 text-2xl sm:text-3xl font-mono-num font-bold text-green-700"
            >
              {soldTotal}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">Logged waste</div>
            <div
              data-testid="kpi-waste-total"
              className="mt-1 text-2xl sm:text-3xl font-mono-num font-bold text-red-700"
            >
              {wasteTotal}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">Active batches</div>
            <div
              data-testid="kpi-active-count"
              className="mt-1 text-2xl sm:text-3xl font-mono-num font-bold text-slate-900"
            >
              {activeCount}
            </div>
          </div>
        </section>

        {/* Responsive 2-column Workspace on Desktop, Single-Column Big-Button Flow on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5">
            <BatchLogger
              customBarcodes={customBarcodes}
              onSaveBarcode={handleSaveBarcode}
              onAdd={addBatch}
            />
          </div>

          <div className="lg:col-span-7 space-y-5">
            <Board
              batches={batches}
              now={now}
              onDec={handleDec}
              onSoldOut={handleSoldOut}
              onPoster={setPosterFor}
              onRemove={handleRemoveWaste}
            />

            <Predictor
              sales={sales}
              onLoadDemoSales={handleLoadDemoSales}
              onFastTest={handleFastTest}
              onLogSuggested={addBatch}
            />
          </div>
        </div>
      </main>

      {posterFor && (
        <PosterModal
          batch={posterFor}
          shop={shop}
          onClose={() => setPosterFor(null)}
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
              Reset all local data?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              This will clear all active batches, recorded sales history, and logged waste on this device.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700"
              >
                Clear Everything
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
