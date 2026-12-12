import type { BarcodeMapping, Batch, SaleRecord, WasteRecord } from './types';

const KEYS = {
  batches: 'taazaops_batches_v1',
  sales: 'taazaops_sales_v1',
  waste: 'taazaops_waste_v1',
  shop: 'taazaops_shop_v1',
  shopId: 'taazaops_shop_id_v1',
  customBarcodes: 'taazaops_barcodes_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function loadBatches(): Batch[] {
  return readJson<Batch[]>(KEYS.batches, []);
}

export function saveBatches(batches: Batch[]): void {
  writeJson(KEYS.batches, batches);
}

export function loadSales(): SaleRecord[] {
  return readJson<SaleRecord[]>(KEYS.sales, []);
}

export function saveSales(sales: SaleRecord[]): void {
  writeJson(KEYS.sales, sales);
}

export function loadWaste(): WasteRecord[] {
  return readJson<WasteRecord[]>(KEYS.waste, []);
}

export function saveWaste(waste: WasteRecord[]): void {
  writeJson(KEYS.waste, waste);
}

export function loadShop(): string {
  try {
    return localStorage.getItem(KEYS.shop) || 'Annapurna Fresh & Sweets';
  } catch {
    return 'Annapurna Fresh & Sweets';
  }
}

export function saveShop(name: string): void {
  try {
    localStorage.setItem(KEYS.shop, name);
  } catch {
    // ignore
  }
}

export function loadOrCreateShopId(): string {
  try {
    const existing = localStorage.getItem(KEYS.shopId);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `shop-${Date.now()}`;
    localStorage.setItem(KEYS.shopId, generated);
    return generated;
  } catch {
    return 'shop-local';
  }
}

export function loadCustomBarcodes(): BarcodeMapping[] {
  return readJson<BarcodeMapping[]>(KEYS.customBarcodes, []);
}

export function saveCustomBarcodes(list: BarcodeMapping[]): void {
  writeJson(KEYS.customBarcodes, list);
}
