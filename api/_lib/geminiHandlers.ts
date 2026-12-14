import type { IncomingMessage, ServerResponse } from 'http';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
} from '@google/genai';

const MODEL_CANDIDATES = [
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

let cachedWorkingModel: string | null = null;

const ALLOWED_CATEGORIES = [
  'Sweets/Chhena',
  'Bakery',
  'Dairy',
  'Fried/Savory',
  'Groceries/Dry',
] as const;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export interface NodeServerlessRequest extends IncomingMessage {
  body?: unknown;
}

export interface NodeServerlessResponse extends ServerResponse {
  status?: (code: number) => NodeServerlessResponse;
  json?: (data: unknown) => unknown;
}

const MISSING_KEY_MESSAGE =
  'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Vercel Environment Variables (or Settings > Secrets) and redeploy.';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeCategory(raw: unknown): (typeof ALLOWED_CATEGORIES)[number] {
  if (typeof raw === 'string') {
    const exact = ALLOWED_CATEGORIES.find(
      (c) => c.toLowerCase() === raw.trim().toLowerCase()
    );
    if (exact) return exact;
  }
  return 'Sweets/Chhena';
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    msg.toLowerCase().includes('not found') ||
    msg.toLowerCase().includes('is not supported')
  );
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>
) {
  const candidates = cachedWorkingModel
    ? [cachedWorkingModel, ...MODEL_CANDIDATES.filter((m) => m !== cachedWorkingModel)]
    : [...MODEL_CANDIDATES];

  let lastError: unknown;
  for (const model of candidates) {
    try {
      const config =
        model === 'gemini-4-hydrogen'
          ? {
              ...params.config,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            }
          : params.config;
      const result = await ai.models.generateContent({
        ...params,
        config,
        model,
      });
      cachedWorkingModel = model;
      return result;
    } catch (err) {
      lastError = err;
      if (isModelNotFoundError(err)) {
        if (cachedWorkingModel === model) {
          cachedWorkingModel = null;
        }
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function parseJsonSafe(raw: string): Record<string, unknown> {
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(trimmed || '{}') as Record<string, unknown>;
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
  let msg = rawMsg;
  try {
    const parsed = JSON.parse(rawMsg) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      msg = parsed.error.message;
    }
  } catch {
    // keep rawMsg
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API permission denied. Check your GEMINI_API_KEY in Vercel Environment Variables or Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a few seconds and try again.',
    };
  }
  return {
    status: 500,
    message: msg,
  };
}

interface OpenFoodFactsProduct {
  productName?: string;
  brands?: string;
  categories?: string;
  quantity?: string;
}

async function fetchOpenFoodFactsProduct(
  barcode: string
): Promise<OpenFoodFactsProduct | null> {
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
      barcode
    )}.json?fields=product_name,brands,categories,quantity`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'TaazaOps/1.0 (shop-ops-pwa)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        brands?: string;
        categories?: string;
        quantity?: string;
      };
    };
    if (json.status !== 1 || !json.product?.product_name?.trim()) {
      return null;
    }
    return {
      productName: json.product.product_name.trim(),
      brands: json.product.brands?.trim(),
      categories: json.product.categories?.trim(),
      quantity: json.product.quantity?.trim(),
    };
  } catch {
    return null;
  }
}

export function handleHealth(): HandlerResult {
  return {
    status: 200,
    body: {
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    },
  };
}

export async function handleAiSnap(rawBody: unknown): Promise<HandlerResult> {
  const ai = getAiClient();
  if (!ai) {
    return {
      status: 503,
      body: { error: MISSING_KEY_MESSAGE },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const { imageBase64, mimeType, language } = body;

  if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
    return { status: 400, body: { error: 'Missing image data.' } };
  }
  if (imageBase64.length > 10_000_000) {
    return {
      status: 413,
      body: { error: 'Photo is too large. Please take a smaller photo.' },
    };
  }

  const safeMime =
    typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())
      ? mimeType.toLowerCase()
      : 'image/jpeg';

  const langHint =
    language === 'hi'
      ? 'Write storageTip in simple Hindi.'
      : language === 'bn'
      ? 'Write storageTip in simple Bengali.'
      : 'Write storageTip in simple English.';

  try {
    const response = await generateWithFallback(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: imageBase64.replace(/^data:[^;]+;base64,/, ''),
            },
          },
          {
            text:
              'Identify this perishable food item or raw dairy/bakery/grocery ingredient for an Indian food shop counter. ' +
              'Return itemName (concise 2-4 words), category (must be exactly one of: Sweets/Chhena, Bakery, Dairy, Fried/Savory, Groceries/Dry), ' +
              'estimatedShelfLifeHours (realistic counter or cold-display shelf life in hours as a positive number, e.g. 5, 8, 12, 24, 48), ' +
              'suggestedPriceINR (typical retail price per unit or pack in Indian Rupees as a positive number, e.g. 15, 45, 90), ' +
              `and storageTip (a short 1-line practical storage tip under 90 characters). ${langHint}`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            itemName: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: [...ALLOWED_CATEGORIES],
            },
            estimatedShelfLifeHours: { type: Type.NUMBER },
            suggestedPriceINR: { type: Type.NUMBER },
            storageTip: { type: Type.STRING },
          },
          required: [
            'itemName',
            'category',
            'estimatedShelfLifeHours',
            'suggestedPriceINR',
            'storageTip',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text ?? '{}');
    const itemName =
      typeof parsed.itemName === 'string' && parsed.itemName.trim()
        ? parsed.itemName.trim().slice(0, 60)
        : 'Fresh Food Batch';
    const category = normalizeCategory(parsed.category);
    const rawHours = Number(parsed.estimatedShelfLifeHours);
    const estimatedShelfLifeHours =
      Number.isFinite(rawHours) && rawHours > 0
        ? Math.min(720, Math.round(rawHours * 10) / 10)
        : 8;
    const rawPrice = Number(parsed.suggestedPriceINR);
    const suggestedPriceINR =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? Math.min(10000, Math.round(rawPrice))
        : 20;
    const storageTip =
      typeof parsed.storageTip === 'string' && parsed.storageTip.trim()
        ? parsed.storageTip.trim().slice(0, 140)
        : 'Keep covered at cool counter temperature.';

    return {
      status: 200,
      body: {
        itemName,
        category,
        estimatedShelfLifeHours,
        suggestedPriceINR,
        storageTip,
      },
    };
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    return { status, body: { error: message } };
  }
}

export async function handleAiBarcode(rawBody: unknown): Promise<HandlerResult> {
  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const { barcode } = body;
  const cleanCode = typeof barcode === 'string' ? barcode.trim() : '';
  if (!cleanCode || cleanCode.length > 64) {
    return { status: 400, body: { error: 'Invalid barcode value.' } };
  }

  const offProduct = await fetchOpenFoodFactsProduct(cleanCode);
  const ai = getAiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        openFoodFactsName: offProduct?.productName,
        error: MISSING_KEY_MESSAGE,
      },
    };
  }

  const productSummary = offProduct
    ? `OpenFoodFacts match: name="${offProduct.productName}", brands="${offProduct.brands ?? ''}", quantity="${offProduct.quantity ?? ''}", categories="${offProduct.categories ?? ''}".`
    : 'No OpenFoodFacts entry matched this barcode.';

  try {
    const response = await generateWithFallback(ai, {
      contents:
        `Barcode: ${cleanCode}\n${productSummary}\n` +
        'Determine the best Indian shop counter product details. If OpenFoodFacts matched, use its real product name cleanly (with pack size if helpful, max 45 chars). ' +
        'Estimate realistic Indian retail counter/opened/cold-shelf life in hours (estimatedShelfLifeHours), the closest category (exactly one of: Sweets/Chhena, Bakery, Dairy, Fried/Savory, Groceries/Dry), ' +
        'and a typical Indian MRP unit price in INR (suggestedPriceINR).',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            itemName: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: [...ALLOWED_CATEGORIES],
            },
            estimatedShelfLifeHours: { type: Type.NUMBER },
            suggestedPriceINR: { type: Type.NUMBER },
          },
          required: [
            'itemName',
            'category',
            'estimatedShelfLifeHours',
            'suggestedPriceINR',
          ],
        },
      },
    });

    const parsed = parseJsonSafe(response.text ?? '{}');
    const fallbackName = offProduct?.productName
      ? [offProduct.brands, offProduct.productName, offProduct.quantity]
          .filter(Boolean)
          .join(' ')
          .slice(0, 60)
      : `Item ${cleanCode.slice(-6)}`;

    const itemName =
      typeof parsed.itemName === 'string' && parsed.itemName.trim()
        ? parsed.itemName.trim().slice(0, 60)
        : fallbackName;
    const category = normalizeCategory(parsed.category);
    const rawHours = Number(parsed.estimatedShelfLifeHours);
    const estimatedShelfLifeHours =
      Number.isFinite(rawHours) && rawHours > 0
        ? Math.min(720, Math.round(rawHours * 10) / 10)
        : 24;
    const rawPrice = Number(parsed.suggestedPriceINR);
    const suggestedPriceINR =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? Math.min(10000, Math.round(rawPrice))
        : 40;

    return {
      status: 200,
      body: {
        barcode: cleanCode,
        itemName,
        category,
        estimatedShelfLifeHours,
        suggestedPriceINR,
        brandOrPack: offProduct?.brands || offProduct?.quantity || undefined,
        source: offProduct ? 'openfoodfacts+ai' : 'ai-only',
      },
    };
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    return {
      status,
      body: {
        openFoodFactsName: offProduct?.productName,
        error: message,
      },
    };
  }
}

export async function handleAiChat(rawBody: unknown): Promise<HandlerResult> {
  const ai = getAiClient();
  if (!ai) {
    return {
      status: 503,
      body: { error: MISSING_KEY_MESSAGE },
    };
  }

  const body =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const { message, language, context } = body;

  if (typeof message !== 'string' || !message.trim()) {
    return { status: 400, body: { error: 'Message cannot be empty.' } };
  }
  if (message.length > 1000) {
    return {
      status: 400,
      body: { error: 'Message is too long (max 1000 characters).' },
    };
  }

  const langDirective =
    language === 'hi'
      ? 'Reply concisely in simple Hindi (Devanagari) suitable for speaking aloud.'
      : language === 'bn'
      ? 'Reply concisely in simple Bengali suitable for speaking aloud.'
      : 'Reply concisely in plain everyday English suitable for speaking aloud.';

  const safeContext = JSON.stringify(context ?? {}).slice(0, 12000);

  try {
    const response = await generateWithFallback(ai, {
      contents: `Shop live context JSON:\n${safeContext}\n\nShopkeeper message: ${message.trim()}`,
      config: {
        systemInstruction:
          `You are TaazaAI, a focused counter operations co-pilot for an Indian perishable food shopkeeper. ${langDirective} ` +
          'Stay strictly focused on shop inventory, shelf-life alerts, clearance discounts, ₹ ROI/waste, and tomorrow/today prep forecasts using the provided live JSON context. ' +
          'Keep spoken replies crisp (1-3 short sentences, no markdown bullets or emojis). ' +
          'When asked what expires soon or about clearance, list exact item names, remaining minutes, and recommend a concrete clearance discount (e.g., 50% OFF). ' +
          'ONLY when the user explicitly commands you to log/add a new batch (e.g., "Log 30 Samosa for 6 hours at ₹12", "Add 25 Rasgulla for 8 hours"), ' +
          'set logAction.shouldLog to true with itemName, category (one of: Sweets/Chhena, Bakery, Dairy, Fried/Savory, Groceries/Dry), ' +
          'shelfLifeHours (default 8 if omitted), qty (positive integer), and unitPrice (exact ₹ price if mentioned, else 0). Otherwise set logAction.shouldLog to false.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            logAction: {
              type: Type.OBJECT,
              properties: {
                shouldLog: { type: Type.BOOLEAN },
                itemName: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  enum: [...ALLOWED_CATEGORIES],
                },
                shelfLifeHours: { type: Type.NUMBER },
                qty: { type: Type.INTEGER },
                unitPrice: { type: Type.NUMBER },
              },
              required: ['shouldLog'],
            },
          },
          required: ['reply', 'logAction'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text ?? '{}');
    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'Done.';

    const rawAction = parsed.logAction as
      | {
          shouldLog?: unknown;
          itemName?: unknown;
          category?: unknown;
          shelfLifeHours?: unknown;
          qty?: unknown;
          unitPrice?: unknown;
        }
      | undefined;

    let sanitizedAction: {
      shouldLog: boolean;
      itemName?: string;
      category?: (typeof ALLOWED_CATEGORIES)[number];
      shelfLifeHours?: number;
      qty?: number;
      unitPrice?: number;
    } = { shouldLog: false };

    if (rawAction?.shouldLog === true) {
      const qty = Math.round(Number(rawAction.qty));
      const hours = Number(rawAction.shelfLifeHours);
      const itemName =
        typeof rawAction.itemName === 'string'
          ? rawAction.itemName.trim()
          : '';
      if (itemName && Number.isFinite(qty) && qty > 0) {
        const rawPrice = Number(rawAction.unitPrice);
        sanitizedAction = {
          shouldLog: true,
          itemName: itemName.slice(0, 60),
          category: normalizeCategory(rawAction.category),
          shelfLifeHours:
            Number.isFinite(hours) && hours > 0 ? Math.min(720, hours) : 8,
          qty,
          unitPrice:
            Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : undefined,
        };
      }
    }

    return {
      status: 200,
      body: { reply, logAction: sanitizedAction },
    };
  } catch (err) {
    const { status, message: errMsg } = extractErrorDetails(err);
    return { status, body: { error: errMsg } };
  }
}

export async function parseRequestBody(req: NodeServerlessRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body || '{}');
      } catch {
        throw new Error('INVALID_JSON');
      }
    }
    return req.body;
  }

  return await new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 10_500_000;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

export function sendJson(
  res: NodeServerlessResponse,
  status: number,
  body: Record<string, unknown>
): void {
  if (typeof res.status === 'function') {
    const out = res.status(status);
    if (out && typeof out.json === 'function') {
      out.json(body);
      return;
    }
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function createVercelHandler(
  allowedMethod: 'GET' | 'POST',
  handler: (body: unknown) => Promise<HandlerResult> | HandlerResult
) {
  return async function vercelHandler(
    req: NodeServerlessRequest,
    res: NodeServerlessResponse
  ): Promise<void> {
    if (req.method === 'OPTIONS') {
      res.setHeader('Allow', `${allowedMethod}, OPTIONS`);
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== allowedMethod) {
      res.setHeader('Allow', allowedMethod);
      sendJson(res, 405, { error: `Method ${req.method ?? 'UNKNOWN'} not allowed.` });
      return;
    }

    let body: unknown = {};
    if (allowedMethod === 'POST') {
      try {
        body = await parseRequestBody(req);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'PAYLOAD_TOO_LARGE') {
          sendJson(res, 413, { error: 'Request payload is too large.' });
          return;
        }
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
        return;
      }
    }

    const result = await handler(body);
    sendJson(res, result.status, result.body);
  };
}
