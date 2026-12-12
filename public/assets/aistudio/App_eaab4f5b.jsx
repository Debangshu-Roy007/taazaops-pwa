import { useEffect, useRef, useState } from 'react';
import BatchLogger from './components/BatchLogger';
import Board from './components/Board';
import PosterModal from './components/PosterModal';
import Predictor from './components/Predictor';
import * as store from './lib/storage';
import { pctElapsed } from './lib/freshness';
import { initSW, enableAlerts, sendTestAlert, localNotify, keepAwake } from './lib/notifications';

export default function App() {
  const [batches, setBatches] = useState(store.loadBatches);
  const [sales, setSales] = useState(store.loadSales);
  const [waste, setWaste] = useState(store.loadWaste);
  const [shop, setShop] = useState(store.loadShop);
  const [now, setNow] = useState(Date.now());
  const [posterFor, setPosterFor] = useState(null);
  const [msg, setMsg] = useState('');
  const ref = useRef(batches);
  ref.current = batches;

  useEffect(() => { initSW(); keepAwake(); }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => store.saveSales(sales), [sales]);
  useEffect(() => store.saveWaste(waste), [waste]);
  useEffect(() => store.saveShop(shop), [shop]);

  const update = (fn) => setBatches((prev) => {
    const n = fn(prev);
    store.saveBatches(n);
    return n;
  });

  // Local alerts: once at 75% and once at 95%
  useEffect(() => {
    let changed = false;
    const next = ref.current.map((b) => {
      if (b.qty <= 0) return b;
      const p = pctElapsed(b, now);
      const nb = { ...b };
      if (p >= 95 && !b.alerted95) {
        nb.alerted95 = true; nb.alerted75 = true; changed = true;
        localNotify('EXPIRED: ' + b.name, b.qty + ' units past shelf life. Remove now.', b.id + '95');
      } else if (p >= 75 && !b.alerted75) {
        nb.alerted75 = true; changed = true;
        localNotify('Flash discount: ' + b.name, b.qty + ' units left. Make a clearance poster!', b.id + '75');
      }
      return nb;
    });
    if (changed) update(() => next);
  }, [now]);

  const addBatch = ({ name, hours, qty }) => {
    const t = Date.now();
    update((p) => [...p, {
      id: crypto.randomUUID(), name, qty, initialQty: qty,
      createdAt: t, expiresAt: t + hours * 36e5, alerted75: false, alerted95: false,
    }]);
  };
  const recordSale = (b, n) =>
    setSales((s) => [...s, { date: new Date().toISOString().slice(0, 10), item: b.name, qty: n }]);
  const dec = (b, n) => {
    const k = Math.min(n, b.qty);
    recordSale(b, k);
    update((p) => p.map((x) => (x.id === b.id ? { ...x, qty: x.qty - k } : x)));
  };
  const soldOut = (b) => {
    recordSale(b, b.qty);
    update((p) => p.map((x) => (x.id === b.id ? { ...x, qty: 0 } : x)));
  };
  const remove = (b) => {
    setWaste((w) => [...w, { item: b.name, qty: b.qty, at: Date.now() }]);
    update((p) => p.map((x) => (x.id === b.id ? { ...x, qty: 0 } : x)));
  };
  const fastTest = () => {
    const t = Date.now();
    update((p) => [...p, {
      id: crypto.randomUUID(), name: 'DEMO Rasgulla', qty: 50, initialQty: 50,
      createdAt: t, expiresAt: t + 60000, alerted75: false, alerted95: false,
    }]);
  };
  const resetAll = () => {
    if (confirm('Clear all batches, sales and waste?')) {
      setBatches([]); store.saveBatches([]); setSales([]); setWaste([]);
    }
  };
  const enable = async () => setMsg((await enableAlerts()).msg);

  const wasteTotal = waste.reduce((a, w) => a + w.qty, 0);
  const soldTotal = sales.reduce((a, s) => a + s.qty, 0);

  return (
    <div className="min-h-screen bg-slate-100 p-3 max-w-md mx-auto space-y-4 pb-20">
      <header className="flex justify-between items-center gap-2">
        <h1 className="text-2xl font-black text-green-700">TaazaOps</h1>
        <input value={shop} onChange={(e) => setShop(e.target.value)}
          className="border rounded px-2 py-1 text-sm w-40" />
      </header>

      <div className="flex gap-2 flex-wrap">
        <button onClick={enable} className="px-3 py-2 rounded-lg bg-green-600 text-white text-sm">
          Enable Alerts
        </button>
        <button onClick={sendTestAlert} className="px-3 py-2 rounded-lg bg-slate-800 text-white text-sm">
          Send Test Alert to Phone
        </button>
        <button onClick={resetAll} className="px-3 py-2 rounded-lg bg-slate-300 text-sm">Reset</button>
      </div>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}

      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="bg-green-50 border border-green-200 rounded-xl p-3">Units sold: <b>{soldTotal}</b></div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-3">Logged waste: <b>{wasteTotal}</b></div>
      </div>

      <BatchLogger onAdd={addBatch} />
      <Board batches={batches} now={now} onDec={dec} onSoldOut={soldOut}
        onPoster={setPosterFor} onRemove={remove} />
      <Predictor sales={sales} setSales={setSales} onFastTest={fastTest} />

      {posterFor && <PosterModal batch={posterFor} shop={shop} onClose={() => setPosterFor(null)} />}
    </div>
  );
}
