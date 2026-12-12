import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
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

function getAiClient() {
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
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Check your GEMINI_API_KEY in Settings > Secrets.',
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  // Feature 1: Vision Snap Food / Raw Material Estimator
  app.post('/api/ai/snap', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType, language } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      res.status(400).json({ error: 'Missing image data.' });
      return;
    }
    if (imageBase64.length > 10_000_000) {
      res.status(413).json({ error: 'Photo is too large. Please take a smaller photo.' });
      return;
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
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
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
              storageTip: { type: Type.STRING },
            },
            required: [
              'itemName',
              'category',
              'estimatedShelfLifeHours',
              'storageTip',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        itemName?: unknown;
        category?: unknown;
        estimatedShelfLifeHours?: unknown;
        storageTip?: unknown;
      };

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
      const storageTip =
        typeof parsed.storageTip === 'string' && parsed.storageTip.trim()
          ? parsed.storageTip.trim().slice(0, 140)
          : 'Keep covered at cool counter temperature.';

      res.json({
        itemName,
        category,
        estimatedShelfLifeHours,
        storageTip,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // Feature 2: TaazaAI Conversational & Voice Command Assistant
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { message, language, context } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    if (message.length > 1000) {
      res.status(400).json({ error: 'Message is too long (max 1000 characters).' });
      return;
    }

    const langDirective =
      language === 'hi'
        ? 'Reply concisely in simple Hindi (Devanagari) suitable for speaking aloud.'
        : language === 'bn'
        ? 'Reply concisely in simple Bengali suitable for speaking aloud.'
        : 'Reply concisely in plain everyday English suitable for speaking aloud.';

    const safeContext = JSON.stringify(context ?? {}).slice(0, 12000);

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Shop live context JSON:\n${safeContext}\n\nShopkeeper message: ${message.trim()}`,
        config: {
          systemInstruction:
            `You are TaazaAI, a practical counter operations assistant for a perishable food shopkeeper. ${langDirective} ` +
            'Use only the provided live batches, ₹ savings/waste stats, and demand forecast data when answering questions. ' +
            'Keep spoken replies crisp (1-3 short sentences, no markdown bullets or emojis). ' +
            'ONLY when the user explicitly commands you to log/add a new batch (e.g., "Log 25 Rasgulla for 8 hours", "Add 30 Samosa"), ' +
            'set logAction.shouldLog to true with itemName, category (one of: Sweets/Chhena, Bakery, Dairy, Fried/Savory, Groceries/Dry), ' +
            'shelfLifeHours (default 8 if omitted), qty (positive integer), and unitPrice (0 if omitted). Otherwise set logAction.shouldLog to false.',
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

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        reply?: unknown;
        logAction?: {
          shouldLog?: unknown;
          itemName?: unknown;
          category?: unknown;
          shelfLifeHours?: unknown;
          qty?: unknown;
          unitPrice?: unknown;
        };
      };

      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'Done.';

      let sanitizedAction: {
        shouldLog: boolean;
        itemName?: string;
        category?: (typeof ALLOWED_CATEGORIES)[number];
        shelfLifeHours?: number;
        qty?: number;
        unitPrice?: number;
      } = { shouldLog: false };

      if (parsed.logAction?.shouldLog === true) {
        const qty = Math.round(Number(parsed.logAction.qty));
        const hours = Number(parsed.logAction.shelfLifeHours);
        const itemName =
          typeof parsed.logAction.itemName === 'string'
            ? parsed.logAction.itemName.trim()
            : '';
        if (itemName && Number.isFinite(qty) && qty > 0) {
          const rawPrice = Number(parsed.logAction.unitPrice);
          sanitizedAction = {
            shouldLog: true,
            itemName: itemName.slice(0, 60),
            category: normalizeCategory(parsed.logAction.category),
            shelfLifeHours:
              Number.isFinite(hours) && hours > 0 ? Math.min(720, hours) : 8,
            qty,
            unitPrice:
              Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : undefined,
          };
        }
      }

      res.json({ reply, logAction: sanitizedAction });
    } catch (err) {
      const { status, message: errMsg } = extractErrorDetails(err);
      res.status(status).json({ error: errMsg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TaazaOps server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
