import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type {
  NodeServerlessRequest,
  NodeServerlessResponse,
} from '../../api/_lib/geminiHandlers.js';
import healthHandler from '../../api/health.js';
import snapHandler from '../../api/ai/snap.js';
import barcodeHandler from '../../api/ai/barcode.js';
import chatHandler from '../../api/ai/chat.js';

function makeMockReq(
  method: string,
  body?: unknown,
  rawString?: string
): NodeServerlessRequest {
  const stream = rawString !== undefined ? Readable.from([rawString]) : Readable.from([]);
  const req = stream as unknown as NodeServerlessRequest;
  req.method = method;
  if (body !== undefined) {
    req.body = body;
  }
  return req;
}

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  let ended = false;

  const resObj = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return resObj;
    },
    status(code: number) {
      statusCode = code;
      resObj.statusCode = code;
      return resObj;
    },
    json(data: unknown) {
      jsonBody = data;
      ended = true;
      return resObj;
    },
    end(chunk?: string) {
      if (chunk && jsonBody === undefined) {
        try {
          jsonBody = JSON.parse(chunk);
        } catch {
          jsonBody = chunk;
        }
      }
      ended = true;
      return resObj;
    },
  };
  const res = resObj as unknown as NodeServerlessResponse;

  return {
    res,
    read: () => ({
      status: statusCode || res.statusCode,
      headers,
      body: jsonBody as Record<string, unknown> | undefined,
      ended,
    }),
  };
}

test('vercel.json routes /api/* cleanly and configures Vite dist output', () => {
  const raw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8');
  const parsed = JSON.parse(raw) as {
    framework: string;
    outputDirectory: string;
    functions: Record<string, { maxDuration: number }>;
    rewrites: Array<{ source: string; destination: string }>;
  };
  assert.equal(parsed.framework, 'vite');
  assert.equal(parsed.outputDirectory, 'dist');
  assert.equal(parsed.functions['api/**/*.ts'].maxDuration, 30);
  assert.equal(parsed.rewrites[0].source, '/((?!api/).*)');
  assert.equal(parsed.rewrites[0].destination, '/index.html');
});

test('Vercel /api/health returns 200 GET and rejects POST with 405', async () => {
  const getMock = makeMockRes();
  await healthHandler(makeMockReq('GET'), getMock.res);
  const getRes = getMock.read();
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body?.ok, true);

  const postMock = makeMockRes();
  await healthHandler(makeMockReq('POST', {}), postMock.res);
  assert.equal(postMock.read().status, 405);
});

test('Vercel /api/ai/* endpoints enforce POST method, validate payloads, and surface 503 when key missing', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  try {
    // Method guard
    const getSnap = makeMockRes();
    await snapHandler(makeMockReq('GET'), getSnap.res);
    assert.equal(getSnap.read().status, 405);

    // Invalid JSON body fallback stream parsing
    const badJson = makeMockRes();
    await chatHandler(makeMockReq('POST', undefined, '{bad-json'), badJson.res);
    assert.equal(badJson.read().status, 400);

    // Missing GEMINI_API_KEY -> clear 503 message referencing Vercel Environment Variables
    delete process.env.GEMINI_API_KEY;
    const snapMissingKey = makeMockRes();
    await snapHandler(makeMockReq('POST', { imageBase64: 'abc' }), snapMissingKey.res);
    assert.equal(snapMissingKey.read().status, 503);
    assert.match(String(snapMissingKey.read().body?.error), /Vercel Environment Variables/);

    const chatMissingKey = makeMockRes();
    await chatHandler(makeMockReq('POST', { message: 'hello' }), chatMissingKey.res);
    assert.equal(chatMissingKey.read().status, 503);

    // Input validation with dummy key set
    process.env.GEMINI_API_KEY = 'dummy-test-key';
    const emptySnap = makeMockRes();
    await snapHandler(makeMockReq('POST', {}), emptySnap.res);
    assert.equal(emptySnap.read().status, 400);

    const badBarcode = makeMockRes();
    await barcodeHandler(makeMockReq('POST', { barcode: '' }), badBarcode.res);
    assert.equal(badBarcode.read().status, 400);

    const emptyChat = makeMockRes();
    await chatHandler(makeMockReq('POST', { message: '   ' }), emptyChat.res);
    assert.equal(emptyChat.read().status, 400);
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
});
