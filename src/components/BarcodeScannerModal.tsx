import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  Check,
  Keyboard,
  Loader2,
  QrCode,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react';
import { requestBarcodeLookup } from '../lib/aiClient';
import { BUILTIN_BARCODES, CATEGORIES, lookupBarcode } from '../lib/catalog';
import type { BarcodeMapping, Category, LanguageCode } from '../lib/types';

export interface BarcodeDetectionResult {
  name: string;
  category: Category;
  hours?: number;
  unitPrice?: number;
  sourceLabel?: string;
}

interface BarcodeScannerModalProps {
  customBarcodes: BarcodeMapping[];
  lang: LanguageCode;
  onSaveBarcode: (mapping: BarcodeMapping) => void;
  onDetected: (result: BarcodeDetectionResult) => void;
  onClose: () => void;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (opts?: { formats?: string[] }): BarcodeDetectorInstance;
}

const SUPPORTED_HTML5_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerModal({
  customBarcodes,
  lang,
  onSaveBarcode,
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const html5ScannerRef = useRef<Html5Qrcode | null>(null);
  const detectedLockRef = useRef(false);

  const [tab, setTab] = useState<'camera' | 'manual'>('camera');
  const [scannerEngine, setScannerEngine] = useState<'native' | 'html5' | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [detectedCodeBanner, setDetectedCodeBanner] = useState('');

  const [manualCode, setManualCode] = useState('');
  const [unmatchedCode, setUnmatchedCode] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newCategory, setNewCategory] = useState<Category>('Sweets/Chhena');
  const [lookupError, setLookupError] = useState('');

  const processBarcode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code || detectedLockRef.current) return;
      detectedLockRef.current = true;
      setLookupError('');
      setDetectedCodeBanner(`Scanned code: ${code}`);

      // 1. Check saved local barcodes first (works 100% offline)
      const localMatch = lookupBarcode(code, customBarcodes);
      if (localMatch) {
        onDetected({
          name: localMatch.name,
          category: localMatch.category,
          sourceLabel: `Local Barcode (${code})`,
        });
        return;
      }

      // 2. If online, query OpenFoodFacts + Gemini AI enrichment
      if (typeof navigator === 'undefined' || navigator.onLine) {
        setLookingUp(true);
        try {
          const aiRes = await requestBarcodeLookup({ barcode: code, language: lang });
          onSaveBarcode({
            code,
            name: aiRes.itemName,
            category: aiRes.category,
          });
          onDetected({
            name: aiRes.itemName,
            category: aiRes.category,
            hours: aiRes.estimatedShelfLifeHours,
            unitPrice: aiRes.suggestedPriceINR,
            sourceLabel:
              aiRes.source === 'openfoodfacts+ai'
                ? `OpenFoodFacts + Gemini AI (${code})`
                : `Gemini Barcode Estimate (${code})`,
          });
          return;
        } catch (err) {
          const typed = err as Error & { openFoodFactsName?: string };
          if (typed.openFoodFactsName) {
            setNewItemName(typed.openFoodFactsName);
          }
          setLookupError(
            typed.message ||
              'Could not auto-identify barcode online. Save it manually below.'
          );
        } finally {
          setLookingUp(false);
        }
      }

      // 3. Fallback to manual save prompt for unknown offline/unmatched barcodes
      detectedLockRef.current = false;
      setManualCode(code);
      setUnmatchedCode(code);
      setTab('manual');
    },
    [customBarcodes, lang, onDetected, onSaveBarcode]
  );

  useEffect(() => {
    if (tab !== 'camera') {
      return;
    }

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;
    detectedLockRef.current = false;

    const stopHtml5 = async () => {
      const instance = html5ScannerRef.current;
      html5ScannerRef.current = null;
      if (instance) {
        try {
          if (instance.isScanning) {
            await instance.stop();
          }
          instance.clear();
        } catch {
          // Ignore cleanup errors
        }
      }
    };

    const startHtml5Fallback = async () => {
      if (cancelled) return;
      try {
        setScannerEngine('html5');
        const scanner = new Html5Qrcode('taaza-barcode-reader', {
          formatsToSupport: SUPPORTED_HTML5_FORMATS,
          verbose: false,
        });
        html5ScannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
          },
          (decodedText) => {
            if (!cancelled && decodedText?.trim()) {
              void stopHtml5().then(() => processBarcode(decodedText));
            }
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
        if (!cancelled) {
          setCameraActive(true);
          setCameraError('');
        }
      } catch {
        if (!cancelled) {
          setCameraActive(false);
          setCameraError(
            'Camera permission denied or unavailable on this device. Switch to Manual Entry & Samples.'
          );
        }
      }
    };

    const startCamera = async () => {
      setCameraError('');
      setCameraActive(false);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Camera unavailable in this browser. Use Manual Entry & Samples tab.'
        );
        return;
      }

      const Detector = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
      ).BarcodeDetector;

      // Prefer native BarcodeDetector when available for low-latency mobile scanning
      if (Detector) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          setScannerEngine('native');
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
            setCameraActive(true);
          }

          const detector = new Detector({
            formats: ['ean_13', 'upc_a', 'ean_8', 'code_128', 'qr_code'],
          });

          const scanFrame = async () => {
            if (cancelled || !videoRef.current || detectedLockRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                const raw = codes[0]?.rawValue?.trim();
                if (raw) {
                  stream?.getTracks().forEach((t) => t.stop());
                  await processBarcode(raw);
                  return;
                }
              }
            } catch {
              // Keep scanning on transient frame errors
            }
            rafId = requestAnimationFrame(scanFrame);
          };
          rafId = requestAnimationFrame(scanFrame);
          return;
        } catch {
          // Fall back to html5-qrcode if native detector stream fails
          if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
          }
        }
      }

      await startHtml5Fallback();
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      void stopHtml5();
    };
  }, [tab, processBarcode]);

  const handleManualLookup = () => {
    const trimmed = manualCode.trim();
    if (!trimmed) {
      setLookupError('Enter a barcode number first.');
      return;
    }
    detectedLockRef.current = false;
    void processBarcode(trimmed);
  };

  const handleSaveCustom = () => {
    const trimmedName = newItemName.trim();
    if (!trimmedName) {
      setLookupError('Enter an item name to save this barcode.');
      return;
    }
    const mapping: BarcodeMapping = {
      code: unmatchedCode,
      name: trimmedName,
      category: newCategory,
    };
    onSaveBarcode(mapping);
    onDetected({
      name: mapping.name,
      category: mapping.category,
      sourceLabel: `Saved Barcode (${mapping.code})`,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-sm"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="barcode-modal-title"
              className="text-lg font-extrabold tracking-tight text-slate-900 flex items-center gap-2"
            >
              <ScanLine className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <span>Live Barcode Scanner</span>
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Supports EAN-13, UPC-A, EAN-8, Code-128 &amp; QR. Looks up OpenFoodFacts + Gemini AI shelf life &amp; ₹ price.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode scanner"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
              tab === 'camera'
                ? 'bg-[#064E3B] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Live Camera Scan
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
              tab === 'manual'
                ? 'bg-[#064E3B] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            Manual Entry &amp; Samples
          </button>
        </div>

        {lookingUp && (
          <div
            role="status"
            className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950"
          >
            <Loader2 className="h-4 w-4 animate-spin text-emerald-700 shrink-0" aria-hidden="true" />
            <div>
              <p>{detectedCodeBanner || 'Barcode detected'}</p>
              <p className="text-emerald-700 mt-0.5">
                Looking up OpenFoodFacts &amp; estimating Indian counter shelf life with Gemini…
              </p>
            </div>
          </div>
        )}

        {tab === 'camera' ? (
          <div className="mt-4 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 relative min-h-[240px] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  scannerEngine === 'native' && cameraActive ? 'block' : 'hidden'
                }`}
              />
              <div
                id="taaza-barcode-reader"
                className={`w-full ${
                  scannerEngine === 'html5' ? 'block' : 'hidden'
                }`}
              />

              {cameraActive && scannerEngine === 'native' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]"
                />
              )}

              {!cameraActive && !lookingUp && (
                <div className="flex flex-col items-center gap-2.5 px-5 py-6 text-center text-slate-200">
                  <Camera className="h-9 w-9 text-emerald-400" aria-hidden="true" />
                  <span className="text-xs leading-relaxed max-w-xs">
                    {cameraError || 'Starting live rear camera viewfinder…'}
                  </span>
                  {cameraError && (
                    <button
                      type="button"
                      onClick={() => setTab('manual')}
                      className="mt-1 min-h-[40px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 transition"
                    >
                      Open Manual Entry &amp; Samples
                    </button>
                  )}
                </div>
              )}
            </div>

            {lookupError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {lookupError}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="manual-barcode-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Enter barcode number (looks up local cache, OpenFoodFacts &amp; Gemini AI)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="manual-barcode-input"
                  type="text"
                  inputMode="numeric"
                  value={manualCode}
                  onChange={(e) => {
                    setManualCode(e.target.value);
                    setUnmatchedCode('');
                    setLookupError('');
                  }}
                  placeholder="e.g. 8901491101844 or 8901058000011"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono-num text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={handleManualLookup}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Lookup
                </button>
              </div>
              {lookupError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {lookupError}
                </p>
              )}
            </div>

            {unmatchedCode && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                <p className="text-xs font-semibold text-amber-900">
                  Save barcode <span className="font-mono-num">{unmatchedCode}</span> locally for instant offline scans:
                </p>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Item name (e.g. Malai Paneer 200g)"
                  aria-label="New barcode item name"
                  className="w-full min-h-[44px] rounded-xl border border-amber-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewCategory(cat)}
                      className={`min-h-[38px] rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                        newCategory === cat
                          ? 'bg-[#064E3B] text-white'
                          : 'bg-white text-slate-700 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 text-sm font-bold text-white hover:bg-emerald-900"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Save &amp; Autofill Item
                </button>
              </div>
            )}

            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <QrCode className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Sample Shop Barcodes (tap to autofill)</span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BUILTIN_BARCODES.map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() =>
                      onDetected({
                        name: b.name,
                        category: b.category,
                        sourceLabel: `Sample Barcode (${b.code})`,
                      })
                    }
                    className="min-h-[44px] flex flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-emerald-600 hover:bg-emerald-50 transition"
                  >
                    <span className="text-sm font-semibold text-slate-900">{b.name}</span>
                    <span className="text-xs text-slate-500">
                      {b.category} · <span className="font-mono-num">{b.code}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
