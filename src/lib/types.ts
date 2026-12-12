export type Category =
  | 'Sweets/Chhena'
  | 'Bakery'
  | 'Dairy'
  | 'Fried/Savory'
  | 'Groceries/Dry';

export interface PresetItem {
  name: string;
  category: Category;
  hours: number;
}

export interface Batch {
  id: string;
  name: string;
  category: Category;
  qty: number;
  initialQty: number;
  createdAt: number;
  expiresAt: number;
  alerted75: boolean;
  alerted95: boolean;
  shopId?: string;
  pushed75?: boolean;
  pushed95?: boolean;
}

export interface SaleRecord {
  date: string; // YYYY-MM-DD
  item: string;
  category?: Category;
  qty: number;
}

export interface WasteRecord {
  item: string;
  category?: Category;
  qty: number;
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
