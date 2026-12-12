import { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import {
  DISCOUNT_PRESETS,
  formatValidityTime,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  renderClearancePoster,
  shareOrDownloadPoster,
} from '../lib/poster';
import type { Batch } from '../lib/types';

interface PosterModalProps {
  batch: Batch;
  shop: string;
  onClose: () => void;
}

export function PosterModal({ batch, shop, onClose }: PosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shopName, setShopName] = useState(shop);
  const [discountBadge, setDiscountBadge] = useState('20% OFF');
  const [validUntilText, setValidUntilText] = useState(() =>
    formatValidityTime(batch.expiresAt)
  );
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderClearancePoster(canvas, {
      shopName,
      itemName: batch.name,
      category: batch.category,
      qtyRemaining: batch.qty,
      discountBadge,
      validUntilText,
    });
  }, [batch, shopName, discountBadge, validUntilText]);

  const safeSlug = batch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `taazaops-${safeSlug}-clearance.png`;

  const handleShare = async (forceDownload = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    try {
      const result = await shareOrDownloadPoster(
        canvas,
        filename,
        `${discountBadge} on ${batch.name}`,
        `${shopName}: ${discountBadge} on fresh ${batch.name} (${validUntilText})`,
        forceDownload
      );
      setStatusMsg(
        result === 'shared'
          ? 'Poster shared via device share sheet.'
          : '1080×1920 PNG poster downloaded.'
      );
    } catch {
      setStatusMsg('Could not export poster PNG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="poster-modal-title" className="text-lg font-bold text-slate-900">
              Clearance Poster (1080×1920)
            </h3>
            <p className="text-xs text-slate-500">
              Customize offer badge and share to WhatsApp Status or download PNG.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close clearance poster modal"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Scaled preview of 1080x1920 canvas */}
          <div className="md:col-span-5 flex justify-center">
            <div className="w-56 sm:w-64 aspect-[9/16] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
              <canvas
                ref={canvasRef}
                data-testid="clearance-poster-canvas"
                width={POSTER_WIDTH}
                height={POSTER_HEIGHT}
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-4">
            <div>
              <label htmlFor="poster-shop-input" className="block text-xs font-semibold text-slate-600">
                Shop Name
              </label>
              <input
                id="poster-shop-input"
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-medium text-slate-900 focus:border-green-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="poster-badge-input" className="block text-xs font-semibold text-slate-600">
                Discount Badge
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {DISCOUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDiscountBadge(preset)}
                    className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition whitespace-nowrap ${
                      discountBadge === preset
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                id="poster-badge-input"
                type="text"
                value={discountBadge}
                onChange={(e) => setDiscountBadge(e.target.value)}
                placeholder="e.g. 20% OFF or Buy 2 Get 1"
                className="mt-2 w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-bold text-slate-900 focus:border-green-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="poster-validity-input" className="block text-xs font-semibold text-slate-600">
                Validity Time
              </label>
              <input
                id="poster-validity-input"
                type="text"
                value={validUntilText}
                onChange={(e) => setValidUntilText(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-medium text-slate-900 focus:border-green-600 focus:outline-none"
              />
            </div>

            {statusMsg && (
              <p role="status" className="text-xs font-semibold text-green-700">
                {statusMsg}
              </p>
            )}

            <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleShare(false)}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-4 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-60 transition"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share Poster
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleShare(true)}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition whitespace-nowrap"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PNG
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
