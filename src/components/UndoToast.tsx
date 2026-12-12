import { RotateCcw, X } from 'lucide-react';

export interface UndoToastItem {
  id: string;
  message: string;
}

interface UndoToastProps {
  toast: UndoToastItem | null;
  undoLabel: string;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoToast({
  toast,
  undoLabel,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-[8.25rem] md:bottom-5 left-4 md:left-6 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-white shadow-xl"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-semibold leading-snug min-w-0">
          {toast.message}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-green-500 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-green-400 active:scale-[0.98] transition whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {undoLabel}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss undo notice"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
