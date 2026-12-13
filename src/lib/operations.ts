import type {
  BarcodeMapping,
  Batch,
  PresetItem,
  SaleRecord,
  ShopType,
  WasteRecord,
} from './types';

export interface TaazaOpsBackup {
  version: 1;
  exportedAt: string;
  shop: string;
  shopType?: ShopType;
  batches: Batch[];
  sales: SaleRecord[];
  waste: WasteRecord[];
  customBarcodes: BarcodeMapping[];
  customItems?: PresetItem[];
}

export type ForecastCondition = 'rainy' | 'normal' | 'festival';

export const FORECAST_CONDITIONS: Array<{
  key: ForecastCondition;
  label: string;
  factor: number;
}> = [
  { key: 'rainy', label: 'Rainy (-25%)', factor: 0.75 },
  { key: 'normal', label: 'Normal (0%)', factor: 1.0 },
  { key: 'festival', label: 'Festival / Rush (+40%)', factor: 1.4 },
];

export function serializeBackup(data: {
  shop: string;
  shopType?: ShopType;
  batches: Batch[];
  sales: SaleRecord[];
  waste: WasteRecord[];
  customBarcodes?: BarcodeMapping[];
  customItems?: PresetItem[];
}): string {
  const payload: TaazaOpsBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    shop: data.shop,
    shopType: data.shopType,
    batches: data.batches,
    sales: data.sales,
    waste: data.waste,
    customBarcodes: data.customBarcodes ?? [],
    customItems: data.customItems ?? [],
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): TaazaOpsBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Choose a valid TaazaOps backup file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must contain a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.batches) || !Array.isArray(obj.sales)) {
    throw new Error('Backup file is missing batches or sales history.');
  }

  const validBatches = obj.batches.filter(
    (b): b is Batch =>
      Boolean(b) &&
      typeof b === 'object' &&
      typeof (b as Batch).id === 'string' &&
      typeof (b as Batch).name === 'string' &&
      typeof (b as Batch).qty === 'number' &&
      typeof (b as Batch).createdAt === 'number' &&
      typeof (b as Batch).expiresAt === 'number'
  );

  const validSales = obj.sales.filter(
    (s): s is SaleRecord =>
      Boolean(s) &&
      typeof s === 'object' &&
      typeof (s as SaleRecord).date === 'string' &&
      typeof (s as SaleRecord).item === 'string' &&
      typeof (s as SaleRecord).qty === 'number'
  );

  const validWaste = Array.isArray(obj.waste)
    ? obj.waste.filter(
        (w): w is WasteRecord =>
          Boolean(w) &&
          typeof w === 'object' &&
          typeof (w as WasteRecord).item === 'string' &&
          typeof (w as WasteRecord).qty === 'number' &&
          typeof (w as WasteRecord).at === 'number'
      )
    : [];

  const validBarcodes = Array.isArray(obj.customBarcodes)
    ? obj.customBarcodes.filter(
        (c): c is BarcodeMapping =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as BarcodeMapping).code === 'string' &&
          typeof (c as BarcodeMapping).name === 'string' &&
          typeof (c as BarcodeMapping).category === 'string'
      )
    : [];

  const validCustomItems = Array.isArray(obj.customItems)
    ? obj.customItems.filter(
        (p): p is PresetItem =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as PresetItem).name === 'string' &&
          typeof (p as PresetItem).category === 'string' &&
          typeof (p as PresetItem).hours === 'number'
      )
    : [];

  const validShopTypes: ShopType[] = [
    'Sweet Shop',
    'Bakery',
    'Dairy & Fresh',
    'Cafe/Snacks',
  ];

  return {
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : new Date().toISOString(),
    shop:
      typeof obj.shop === 'string' && obj.shop.trim()
        ? obj.shop.trim()
        : 'My Fresh Shop',
    shopType: validShopTypes.includes(obj.shopType as ShopType)
      ? (obj.shopType as ShopType)
      : undefined,
    batches: validBatches,
    sales: validSales,
    waste: validWaste,
    customBarcodes: validBarcodes,
    customItems: validCustomItems,
  };
}

/**
 * Deducts qtyToSell from active batches of itemName in FIFO order (oldest createdAt first).
 */
export function applyFifoSale(
  batches: Batch[],
  itemName: string,
  qtyToSell: number
): {
  nextBatches: Batch[];
  soldCount: number;
  touchedBatches: Batch[];
  allocations: Array<{ batchBefore: Batch; soldQty: number }>;
} {
  if (qtyToSell <= 0) {
    return { nextBatches: batches, soldCount: 0, touchedBatches: [], allocations: [] };
  }

  const orderedIds = batches
    .filter((b) => b.qty > 0 && b.name === itemName)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt || a.expiresAt - b.expiresAt)
    .map((b) => b.id);

  if (orderedIds.length === 0) {
    return { nextBatches: batches, soldCount: 0, touchedBatches: [], allocations: [] };
  }

  let remainingToSell = qtyToSell;
  const deductions = new Map<string, number>();

  for (const id of orderedIds) {
    if (remainingToSell <= 0) break;
    const batch = batches.find((b) => b.id === id);
    if (!batch || batch.qty <= 0) continue;
    const take = Math.min(batch.qty, remainingToSell);
    deductions.set(id, take);
    remainingToSell -= take;
  }

  let soldCount = 0;
  const touchedBatches: Batch[] = [];
  const allocations: Array<{ batchBefore: Batch; soldQty: number }> = [];
  const nextBatches = batches.map((b) => {
    const take = deductions.get(b.id);
    if (!take) return b;
    soldCount += take;
    allocations.push({ batchBefore: b, soldQty: take });
    const updated = { ...b, qty: b.qty - take };
    touchedBatches.push(updated);
    return updated;
  });

  return { nextBatches, soldCount, touchedBatches, allocations };
}

export function applyForecastMultiplier(
  baseQty: number,
  condition: ForecastCondition
): number {
  const entry = FORECAST_CONDITIONS.find((c) => c.key === condition);
  const factor = entry ? entry.factor : 1.0;
  if (factor === 1.0) return baseQty;
  return Math.max(1, Math.ceil(baseQty * factor));
}

export function reconcileBatchRemaining(
  batch: Batch,
  physicalRemaining: number
): {
  updatedBatch: Batch;
  soldDiff: number;
} {
  if (
    !Number.isFinite(physicalRemaining) ||
    !Number.isInteger(physicalRemaining) ||
    physicalRemaining < 0 ||
    physicalRemaining > batch.qty
  ) {
    throw new Error(
      `Enter a whole number between 0 and ${batch.qty} for physical units left.`
    );
  }
  const soldDiff = batch.qty - physicalRemaining;
  return {
    updatedBatch: { ...batch, qty: physicalRemaining },
    soldDiff,
  };
}

export function computeFinancialSummary(
  sales: SaleRecord[],
  waste: WasteRecord[]
): {
  clearanceSavedRupees: number;
  wasteLossRupees: number;
  clearanceUnits: number;
} {
  let clearanceSavedRupees = 0;
  let clearanceUnits = 0;
  for (const s of sales) {
    if (s.clearanceSaved && s.qty > 0) {
      clearanceUnits += s.qty;
      if (typeof s.unitPrice === 'number' && Number.isFinite(s.unitPrice) && s.unitPrice > 0) {
        clearanceSavedRupees += s.qty * s.unitPrice;
      }
    }
  }

  let wasteLossRupees = 0;
  for (const w of waste) {
    if (
      w.qty > 0 &&
      typeof w.unitPrice === 'number' &&
      Number.isFinite(w.unitPrice) &&
      w.unitPrice > 0
    ) {
      wasteLossRupees += w.qty * w.unitPrice;
    }
  }

  return {
    clearanceSavedRupees: Math.round(clearanceSavedRupees),
    wasteLossRupees: Math.round(wasteLossRupees),
    clearanceUnits,
  };
}

export function formatRupees(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString('en-IN')}`;
}

export function canConfirmReset(input: string): boolean {
  return input.trim().toUpperCase() === 'RESET';
}

export function hoursUntilExpiry(
  expiryDateTimeLocal: string,
  nowMs: number = Date.now()
): number {
  const trimmed = expiryDateTimeLocal.trim();
  if (!trimmed) {
    throw new Error('Pick a valid expiry date and time.');
  }
  const targetMs = new Date(trimmed).getTime();
  if (!Number.isFinite(targetMs)) {
    throw new Error('Pick a valid expiry date and time.');
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    throw new Error('Expiry date and time must be in the future.');
  }
  const hours = Math.round((diffMs / 3_600_000) * 100) / 100;
  return Math.max(0.01, hours);
}

export function buildBatchLabelPayload(batch: Batch, shopName: string): string {
  return JSON.stringify({
    app: 'TaazaOps',
    id: batch.id,
    shop: shopName,
    item: batch.name,
    cat: batch.category,
    qty: batch.qty,
    loggedAt: new Date(batch.createdAt).toISOString(),
    expiresAt: new Date(batch.expiresAt).toISOString(),
  });
}

export function buildWhatsAppPromoMessage(params: {
  shopName: string;
  itemName: string;
  qty: number;
  unitPrice?: number;
  validUntil: string;
  discountLabel?: string;
}): string {
  const discount = params.discountLabel?.trim() || '50% OFF';
  const hasPrice =
    typeof params.unitPrice === 'number' &&
    Number.isFinite(params.unitPrice) &&
    params.unitPrice > 0;
  const halfPrice = hasPrice
    ? Math.max(1, Math.round((params.unitPrice as number) * 0.5))
    : null;
  const priceLine = halfPrice
    ? ` (Now ₹${halfPrice}/unit, MRP ₹${Math.round(params.unitPrice as number)})`
    : '';

  return `FLASH CLEARANCE at ${params.shopName}: Fresh ${params.itemName} — ${discount}${priceLine}! Only ${params.qty} left until ${params.validUntil}. Grab yours at the counter!`;
}
