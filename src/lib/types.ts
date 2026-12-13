export type Category =
  | 'Sweets/Chhena'
  | 'Bakery'
  | 'Dairy'
  | 'Fried/Savory'
  | 'Groceries/Dry';

export type ShopType =
  | 'Sweet Shop'
  | 'Bakery'
  | 'Dairy & Fresh'
  | 'Cafe/Snacks';

export type LanguageCode = 'en' | 'hi' | 'bn';

export interface ShopProfile {
  shopName: string;
  shopType: ShopType;
  setupCompleted: boolean;
}

export interface PresetItem {
  name: string;
  category: Category;
  hours: number;
  defaultPrice?: number;
}

export interface Batch {
  id: string;
  name: string;
  category: Category;
  qty: number;
  initialQty: number;
  unitPrice?: number;
  createdAt: number;
  expiresAt: number;
  alerted75: boolean;
  alerted90?: boolean;
  alerted95: boolean;
  discounted50?: boolean;
  shopId?: string;
  pushed75?: boolean;
  pushed95?: boolean;
}

export interface SaleRecord {
  id?: string;
  date: string; // YYYY-MM-DD
  item: string;
  category?: Category;
  qty: number;
  unitPrice?: number;
  clearanceSaved?: boolean;
}

export interface WasteRecord {
  id?: string;
  item: string;
  category?: Category;
  qty: number;
  unitPrice?: number;
  at: number;
}

export interface BarcodeMapping {
  code: string;
  name: string;
  category: Category;
}

export type FreshnessTierKey = 'fresh' | 'push' | 'flash' | 'expired';

export interface FreshnessTier {
  key: FreshnessTierKey;
  label: string;
  badgeText: string;
}
