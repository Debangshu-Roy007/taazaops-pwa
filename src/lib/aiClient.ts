import type { Category, LanguageCode } from './types';

export interface AiSnapResult {
  itemName: string;
  category: Category;
  estimatedShelfLifeHours: number;
  suggestedPriceINR?: number;
  storageTip: string;
}

export interface AiBarcodeResult {
  barcode: string;
  itemName: string;
  category: Category;
  estimatedShelfLifeHours: number;
  suggestedPriceINR?: number;
  brandOrPack?: string;
  source: 'openfoodfacts+ai' | 'ai-only';
}

export interface AiChatLogAction {
  shouldLog: boolean;
  itemName?: string;
  category?: Category;
  shelfLifeHours?: number;
  qty?: number;
  unitPrice?: number;
}

export interface AiChatResult {
  reply: string;
  logAction: AiChatLogAction;
}

export interface TaazaAiContext {
  shopName: string;
  shopType: string;
  financialSummary: {
    unitsSold: number;
    loggedWaste: number;
    activeBatchesCount: number;
    clearanceSavedRupees: number;
    wasteLossRupees: number;
  };
  activeBatches: Array<{
    name: string;
    category: Category;
    qty: number;
    remainingMinutes: number;
    pctElapsed: number;
    tier: string;
    unitPrice?: number;
  }>;
  todayForecast: Array<{
    item: string;
    category: Category;
    recommendedQty: number;
  }>;
  tomorrowForecast: Array<{
    item: string;
    category: Category;
    recommendedQty: number;
  }>;
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resize/compress uploaded food photos client-side to max 800px width, JPEG 0.8 quality.
 */
export async function compressImageToBase64(
  file: File
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxWidth = 800;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unsupported image preview'));
        el.src = objectUrl;
      });

      const naturalW = img.naturalWidth || img.width || 800;
      const naturalH = img.naturalHeight || img.height || 600;
      const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const base64 = dataUrl.split(',')[1] || '';
        if (base64) {
          return { imageBase64: base64, mimeType: 'image/jpeg' };
        }
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    // Fallback to raw file bytes below
  }

  const fallbackBase64 = await readBlobAsBase64(file);
  return {
    imageBase64: fallbackBase64,
    mimeType: file.type || 'image/jpeg',
  };
}

export async function requestAiSnap(params: {
  imageBase64: string;
  mimeType: string;
  language: LanguageCode;
}): Promise<AiSnapResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'You are offline. Connect to the internet to use AI Snap & Estimate — manual batch logging still works offline.'
    );
  }

  let res: Response;
  try {
    res = await fetch('/api/ai/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    throw new Error(
      'Could not reach TaazaAI server (offline or connection lost). You can still log the batch manually.'
    );
  }

  const data = (await res.json().catch(() => ({}))) as Partial<AiSnapResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      data.error ||
        `AI photo estimate failed (HTTP ${res.status}). You can enter the item manually.`
    );
  }

  const price = Number(data.suggestedPriceINR);
  return {
    itemName: data.itemName || 'Fresh Batch',
    category: data.category || 'Sweets/Chhena',
    estimatedShelfLifeHours: Number(data.estimatedShelfLifeHours) || 8,
    suggestedPriceINR: Number.isFinite(price) && price > 0 ? price : undefined,
    storageTip: data.storageTip || 'Store covered away from direct heat.',
  };
}

export async function requestBarcodeLookup(params: {
  barcode: string;
  language: LanguageCode;
}): Promise<AiBarcodeResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'You are offline. Enter item details manually or scan a saved shop barcode.'
    );
  }

  let res: Response;
  try {
    res = await fetch('/api/ai/barcode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    throw new Error(
      'Could not reach barcode lookup service. You can save this barcode manually below.'
    );
  }

  const data = (await res.json().catch(() => ({}))) as Partial<AiBarcodeResult> & {
    error?: string;
    openFoodFactsName?: string;
  };
  if (!res.ok) {
    const err = new Error(
      data.error ||
        `Barcode AI lookup failed (HTTP ${res.status}). Save item details manually below.`
    ) as Error & { openFoodFactsName?: string };
    if (data.openFoodFactsName) {
      err.openFoodFactsName = data.openFoodFactsName;
    }
    throw err;
  }

  const price = Number(data.suggestedPriceINR);
  return {
    barcode: params.barcode,
    itemName: data.itemName || 'Packaged Item',
    category: data.category || 'Groceries/Dry',
    estimatedShelfLifeHours: Number(data.estimatedShelfLifeHours) || 24,
    suggestedPriceINR: Number.isFinite(price) && price > 0 ? price : undefined,
    brandOrPack: data.brandOrPack,
    source: data.source || 'ai-only',
  };
}

export async function requestTaazaAiChat(params: {
  message: string;
  language: LanguageCode;
  context: TaazaAiContext;
}): Promise<AiChatResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'You are offline. Connect to the internet to chat with TaazaAI — your counter board and local alerts continue working offline.'
    );
  }

  let res: Response;
  try {
    res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    throw new Error(
      'Unable to connect to TaazaAI right now. Please check your internet connection.'
    );
  }

  const data = (await res.json().catch(() => ({}))) as Partial<AiChatResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      data.error || `TaazaAI could not answer right now (HTTP ${res.status}).`
    );
  }

  return {
    reply: data.reply || 'Done.',
    logAction: data.logAction ?? { shouldLog: false },
  };
}
