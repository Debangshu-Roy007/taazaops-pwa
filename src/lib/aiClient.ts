import type { Category, LanguageCode } from './types';

export interface AiSnapResult {
  itemName: string;
  category: Category;
  estimatedShelfLifeHours: number;
  storageTip: string;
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

export async function compressImageToBase64(
  file: File
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxDim = 1024;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unsupported image preview'));
        el.src = objectUrl;
      });

      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 512) * scale));
      const targetH = Math.max(1, Math.round((img.height || 512) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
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
      data.error || 'AI photo estimate failed. You can enter the item manually.'
    );
  }

  return {
    itemName: data.itemName || 'Fresh Batch',
    category: data.category || 'Sweets/Chhena',
    estimatedShelfLifeHours: Number(data.estimatedShelfLifeHours) || 8,
    storageTip: data.storageTip || 'Store covered away from direct heat.',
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
    throw new Error(data.error || 'TaazaAI could not answer right now.');
  }

  return {
    reply: data.reply || 'Done.',
    logAction: data.logAction ?? { shouldLog: false },
  };
}
