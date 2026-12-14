import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleAiBarcode,
  handleAiChat,
  handleAiSnap,
  handleHealth,
} from './api/_lib/geminiHandlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    const result = handleHealth();
    res.status(result.status).json(result.body);
  });

  // Feature 1: Vision Snap Food / Raw Material Estimator
  app.post('/api/ai/snap', async (req, res) => {
    const result = await handleAiSnap(req.body);
    res.status(result.status).json(result.body);
  });

  // Feature 2: OpenFoodFacts + Gemini Barcode Lookup & Shelf-Life Estimator
  app.post('/api/ai/barcode', async (req, res) => {
    const result = await handleAiBarcode(req.body);
    res.status(result.status).json(result.body);
  });

  // Feature 3: TaazaAI Conversational & Voice Command Assistant
  app.post('/api/ai/chat', async (req, res) => {
    const result = await handleAiChat(req.body);
    res.status(result.status).json(result.body);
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
