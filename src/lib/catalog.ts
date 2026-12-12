import type { BarcodeMapping, Category, PresetItem, ShopType } from './types';

export const CATEGORIES: Category[] = [
  'Sweets/Chhena',
  'Bakery',
  'Dairy',
  'Fried/Savory',
  'Groceries/Dry',
];

export const SHOP_TYPES: Array<{
  type: ShopType;
  defaultCategory: Category;
}> = [
  { type: 'Sweet Shop', defaultCategory: 'Sweets/Chhena' },
  { type: 'Bakery', defaultCategory: 'Bakery' },
  { type: 'Dairy & Fresh', defaultCategory: 'Dairy' },
  { type: 'Cafe/Snacks', defaultCategory: 'Fried/Savory' },
];

export const PRESET_ITEMS: PresetItem[] = [
  // Sweets/Chhena
  { name: 'Rasgulla', category: 'Sweets/Chhena', hours: 8, defaultPrice: 15 },
  { name: 'Sandesh', category: 'Sweets/Chhena', hours: 10, defaultPrice: 20 },
  { name: 'Gulab Jamun', category: 'Sweets/Chhena', hours: 12, defaultPrice: 15 },
  { name: 'Kalakand', category: 'Sweets/Chhena', hours: 10, defaultPrice: 25 },
  { name: 'Malai Chamcham', category: 'Sweets/Chhena', hours: 6, defaultPrice: 25 },

  // Bakery
  { name: 'Fresh Cream Cake', category: 'Bakery', hours: 12, defaultPrice: 450 },
  { name: 'Butter Croissant', category: 'Bakery', hours: 18, defaultPrice: 60 },
  { name: 'Milk Bread', category: 'Bakery', hours: 48, defaultPrice: 45 },
  { name: 'Veg Puff', category: 'Bakery', hours: 8, defaultPrice: 25 },
  { name: 'Paneer Roll', category: 'Bakery', hours: 6, defaultPrice: 55 },

  // Dairy & Raw Materials
  { name: 'Fresh Chhena', category: 'Dairy', hours: 12, defaultPrice: 240 },
  { name: 'Khoya/Mawa', category: 'Dairy', hours: 24, defaultPrice: 140 },
  { name: 'Full Cream Milk', category: 'Dairy', hours: 24, defaultPrice: 68 },
  { name: 'Fresh Cream', category: 'Dairy', hours: 24, defaultPrice: 220 },
  { name: 'Paneer', category: 'Dairy', hours: 24, defaultPrice: 90 },
  { name: 'Curd / Dahi', category: 'Dairy', hours: 36, defaultPrice: 50 },
  { name: 'Sweet Lassi', category: 'Dairy', hours: 12, defaultPrice: 40 },

  // Fried/Savory
  { name: 'Samosa', category: 'Fried/Savory', hours: 5, defaultPrice: 15 },
  { name: 'Kachori', category: 'Fried/Savory', hours: 8, defaultPrice: 18 },
  { name: 'Jalebi', category: 'Fried/Savory', hours: 6, defaultPrice: 25 },
  { name: 'Dhokla', category: 'Fried/Savory', hours: 8, defaultPrice: 40 },

  // Groceries/Dry
  { name: 'Sprouts Pack', category: 'Groceries/Dry', hours: 24, defaultPrice: 35 },
  { name: 'Cut Fruit Box', category: 'Groceries/Dry', hours: 8, defaultPrice: 60 },
  { name: 'Idli / Dosa Batter', category: 'Groceries/Dry', hours: 36, defaultPrice: 70 },
  { name: 'Tofu Pack', category: 'Groceries/Dry', hours: 48, defaultPrice: 80 },
];

export const QUANTITY_CHIPS = [10, 20, 50, 100] as const;

export const QUICK_HOURS = [4, 6, 8, 12, 24, 48] as const;

// Known barcodes autofill ONLY name and category (never quantity or shelf-life hours)
export const BUILTIN_BARCODES: BarcodeMapping[] = [
  { code: '8901058000011', name: 'Fresh Paneer 200g', category: 'Dairy' },
  { code: '8901491101837', name: 'Sponge Rasgulla Pack', category: 'Sweets/Chhena' },
  { code: '8904004400123', name: 'Milk Bread Loaf', category: 'Bakery' },
  { code: '8901725123456', name: 'Masala Samosa Box', category: 'Fried/Savory' },
  { code: '8901234500099', name: 'Idli Dosa Batter 1kg', category: 'Groceries/Dry' },
];

export function lookupBarcode(
  code: string,
  customBarcodes: BarcodeMapping[] = []
): { name: string; category: Category } | null {
  const normalized = code.trim();
  if (!normalized) return null;
  const match =
    customBarcodes.find((b) => b.code === normalized) ||
    BUILTIN_BARCODES.find((b) => b.code === normalized);
  if (!match) return null;
  // Strictly return name and category only
  return { name: match.name, category: match.category };
}
