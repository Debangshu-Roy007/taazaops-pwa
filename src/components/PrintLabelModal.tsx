import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Translations } from '../lib/i18n';
import { buildBatchLabelPayload } from '../lib/operations';
import type { Batch } from '../lib/types';

interface PrintLabelModalProps {
  batch: Batch;
  shop: string;
  t: Translations;
  onClose: () => void;
}

function formatDateTimeShort(ms: number): string {
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PrintLabelModal({
  batch,
  shop,
  t,
  onClose,
}: PrintLabelModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const payload = buildBatchLabelPayload(batch, shop);
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [batch, shop]);

  const shelfHours =
    Math.round(((batch.expiresAt - batch.createdAt) / 3_600_000) * 10) / 10;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-label-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="no-print flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <h3 id="print-label-title" className="text-base font-bold text-slate-900">
            {t.printTag}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close printable tag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal / Kitchen Sticker Surface */}
        <div
          data-testid="print-label-sheet"
          className="print-label-sheet mt-4 rounded-xl border-2 border-dashed border-slate-400 bg-white p-4 text-slate-900"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-green-800">
                {shop || 'TaazaOps Counter'}
              </div>
              <div className="mt-0.5 text-xl font-extrabold leading-tight text-slate-950 break-words">
                {batch.name}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-600">
                {t.categories[batch.category]} · {batch.qty} {t.units} ({shelfHours}h)
              </div>
            </div>

            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR code for batch ${batch.id}`}
                className="h-20 w-20 shrink-0 rounded border border-slate-200"
              />
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2 border border-slate-200">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Logged Time
              </div>
              <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                {formatDateTimeShort(batch.createdAt)}
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 p-2 border border-amber-300">
              <div className="text-[10px] font-bold uppercase text-amber-800">
                Exact Expiry Time
              </div>
              <div className="mt-0.5 font-mono-num font-bold text-amber-950">
                {formatDateTimeShort(batch.expiresAt)}
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600 font-mono-num border-t border-slate-200 pt-2">
            <span>BATCH ID</span>
            <span className="font-bold text-slate-900 truncate max-w-[200px]">
              {batch.id}
            </span>
          </div>
        </div>

        <div className="no-print mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-green-600 text-sm font-bold text-white hover:bg-green-700"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t.printSticker}
          </button>
        </div>
      </div>
    </div>
  );
}
