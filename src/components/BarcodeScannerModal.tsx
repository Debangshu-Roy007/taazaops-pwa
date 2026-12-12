import { useEffect, useRef, useState } from 'react';
import { Camera, Check, QrCode, X } from 'lucide-react';
import { BUILTIN_BARCODES, CATEGORIES, lookupBarcode } from '../lib/catalog';
import type { BarcodeMapping, Category } from '../lib/types';

interface BarcodeScannerModalProps {
  customBarcodes: BarcodeMapping[];
  onSaveBarcode: (mapping: BarcodeMapping) => void;
  onDetected: (result: { name: string; category: Category }) => void;
  onClose: () => void;
}

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (opts?: { formats?: string[] }): BarcodeDetectorInstance;
}

export function BarcodeScannerModal({
  customBarcodes,
  onSaveBarcode,
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [unmatchedCode, setUnmatchedCode] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newCategory, setNewCategory] = useState<Category>('Sweets/Chhena');
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError('Camera unavailable on this browser. Enter or pick a barcode below.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const Detector = (
          window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
        ).BarcodeDetector;

        if (!Detector) {
          setCameraError(
            'Camera preview ready, but automatic BarcodeDetector is not supported in this browser. Type the code below.'
          );
          return;
        }

        const detector = new Detector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'],
        });

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              const raw = codes[0]?.rawValue?.trim();
              if (raw) {
                const found = lookupBarcode(raw, customBarcodes);
                if (found) {
                  onDetected(found);
                  return;
                }
                setManualCode(raw);
                setUnmatchedCode(raw);
              }
            }
          } catch {
            // Keep scanning on transient frame errors
          }
          rafId = requestAnimationFrame(scanFrame);
        };
        rafId = requestAnimationFrame(scanFrame);
      } catch {
        setCameraError('Camera permission denied or unavailable. Enter or tap a sample barcode below.');
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [customBarcodes, onDetected]);

  const handleLookup = (codeToCheck: string) => {
    const trimmed = codeToCheck.trim();
    if (!trimmed) {
      setLookupError('Enter a barcode number first.');
      return;
    }
    setLookupError('');
    const found = lookupBarcode(trimmed, customBarcodes);
    if (found) {
      onDetected(found);
      return;
    }
    setUnmatchedCode(trimmed);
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
    onDetected({ name: mapping.name, category: mapping.category });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="barcode-modal-title" className="text-lg font-bold text-slate-900">
              Scan Product Barcode
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Autofills item name and category only. Set shelf life and quantity manually.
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

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 relative aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />
          {!cameraActive && (
            <div className="flex flex-col items-center gap-2 px-4 text-center text-slate-300">
              <Camera className="h-8 w-8 text-green-400" aria-hidden="true" />
              <span className="text-xs leading-relaxed">
                {cameraError || 'Starting rear camera…'}
              </span>
            </div>
          )}
        </div>

        {cameraActive && cameraError && (
          <p className="mt-2 text-xs text-amber-700">{cameraError}</p>
        )}

        <div className="mt-4">
          <label htmlFor="manual-barcode-input" className="block text-xs font-semibold text-slate-700">
            Enter or scan barcode number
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
              placeholder="e.g. 8901058000011"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono-num text-slate-900 focus:border-green-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleLookup(manualCode)}
              className="min-h-[44px] rounded-xl bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 whitespace-nowrap shrink-0"
            >
              Lookup
            </button>
          </div>
          {lookupError && <p className="mt-1.5 text-xs font-medium text-red-600">{lookupError}</p>}
        </div>

        {unmatchedCode && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <p className="text-xs font-semibold text-amber-900">
              New barcode <span className="font-mono-num">{unmatchedCode}</span> — save name &amp; category for future scans:
            </p>
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder="Item name (e.g. Malai Paneer 200g)"
              aria-label="New barcode item name"
              className="w-full min-h-[44px] rounded-xl border border-amber-300 bg-white px-3 text-sm text-slate-900 focus:border-green-600 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`min-h-[38px] rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                    newCategory === cat
                      ? 'bg-green-600 text-white'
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
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Save &amp; Autofill Name + Category
            </button>
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <QrCode className="h-3.5 w-3.5 text-green-600" aria-hidden="true" />
            <span>Sample Shop Barcodes (tap to autofill)</span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {BUILTIN_BARCODES.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => onDetected({ name: b.name, category: b.category })}
                className="min-h-[44px] flex flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-green-500 hover:bg-green-50 transition"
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
    </div>
  );
}
