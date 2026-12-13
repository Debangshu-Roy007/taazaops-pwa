import type {
  BarcodeMapping,
  Batch,
  LanguageCode,
  PresetItem,
  SaleRecord,
  ShopProfile,
  WasteRecord,
} from './types';

export const DEFAULT_SHOP_NAME = 'My Fresh Shop';

const KEYS = {
  batches: 'taazaops_batches_v1',
  sales: 'taazaops_sales_v1',
  waste: 'taazaops_waste_v1',
  shop: 'taazaops_shop_v1',
  shopProfile: 'taazaops_shop_profile_v1',
  shopId: 'taazaops_shop_id_v1',
  customBarcodes: 'taazaops_barcodes_v1',
  customItems: 'taazaops_custom_items_v1',
  language: 'taazaops_lang_v1',
  soundMuted: 'taazaops_sound_muted_v1',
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

export function hasSavedShopSetup(): boolean {
  try {
    return Boolean(
      localStorage.getItem(KEYS.shopProfile) || localStorage.getItem(KEYS.shop)
    );
  } catch {
    return false;
  }
}

export function loadShopProfile(): ShopProfile {
  const stored = readJson<Partial<ShopProfile> | null>(KEYS.shopProfile, null);
  const legacyShop = (() => {
    try {
      return localStorage.getItem(KEYS.shop);
    } catch {
      return null;
    }
  })();

  return {
    shopName:
      (stored?.shopName && stored.shopName.trim()) ||
      (legacyShop && legacyShop.trim()) ||
      DEFAULT_SHOP_NAME,
    shopType: stored?.shopType ?? 'Sweet Shop',
    setupCompleted: Boolean(stored?.setupCompleted || legacyShop),
  };
}

export function saveShopProfile(profile: ShopProfile): void {
  writeJson(KEYS.shopProfile, profile);
  saveShop(profile.shopName);
}

export function loadShop(): string {
  try {
    return localStorage.getItem(KEYS.shop) || DEFAULT_SHOP_NAME;
  } catch {
    return DEFAULT_SHOP_NAME;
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

export function loadCustomItems(): PresetItem[] {
  return readJson<PresetItem[]>(KEYS.customItems, []);
}

export function saveCustomItems(items: PresetItem[]): void {
  writeJson(KEYS.customItems, items);
}

export function loadLanguage(): LanguageCode {
  try {
    const raw = localStorage.getItem(KEYS.language);
    if (raw === 'hi' || raw === 'bn' || raw === 'en') return raw;
    return 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: LanguageCode): void {
  try {
    localStorage.setItem(KEYS.language, lang);
  } catch {
    // ignore
  }
}

export function loadSoundMuted(): boolean {
  try {
    return localStorage.getItem(KEYS.soundMuted) === 'true';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEYS.soundMuted, muted ? 'true' : 'false');
  } catch {
    // ignore
  }
}
