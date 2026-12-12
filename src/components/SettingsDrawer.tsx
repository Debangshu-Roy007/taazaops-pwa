import {
  Bell,
  BellRing,
  Download,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Store,
  Upload,
  X,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';
import type { ShopProfile } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsDrawerProps {
  open: boolean;
  shopProfile: ShopProfile;
  isFirebaseConfigured: boolean;
  t: Translations;
  onClose: () => void;
  onShopNameChange: (value: string) => void;
  onOpenShopSetup: () => void;
  onExportJson: () => void;
  onTriggerImportJson: () => void;
  onEnableAlerts: () => void;
  onSendTestAlert: () => void;
  onOpenReset: () => void;
}

export function SettingsDrawer({
  open,
  shopProfile,
  isFirebaseConfigured,
  t,
  onClose,
  onShopNameChange,
  onOpenShopSetup,
  onExportJson,
  onTriggerImportJson,
  onEnableAlerts,
  onSendTestAlert,
  onOpenReset,
}: SettingsDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="settings-drawer-title"
                className="text-base font-bold text-slate-900"
              >
                {t.settings}
              </h2>
              <p className="text-xs text-slate-500">
                {shopProfile.shopName} · {t.shopTypes[shopProfile.shopType]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Shop Identity */}
          <section aria-label={t.shopProfileSection} className="space-y-3">
            <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              {t.shopProfileSection}
            </h3>
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
              <div>
                <label
                  htmlFor="shop-name-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <Store className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>{t.shopNameLabel}</span>
                </label>
                <input
                  id="shop-name-input"
                  type="text"
                  value={shopProfile.shopName}
                  onChange={(e) => onShopNameChange(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 shadow-2xs focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShopSetup();
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
              >
                <Settings2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                {t.shopSetupTrigger} ({t.shopTypes[shopProfile.shopType]})
              </button>
            </div>
          </section>

          {/* Alerts & Notifications */}
          <section aria-label={t.alertsSection} className="space-y-3">
            <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              {t.alertsSection}
            </h3>
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-2.5">
              <button
                type="button"
                onClick={onEnableAlerts}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-[0.99] transition"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {t.enableAlerts}
              </button>
              <button
                type="button"
                onClick={onSendTestAlert}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 active:scale-[0.99] transition"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" />
                {t.sendTestAlert}
              </button>
            </div>
          </section>

          {/* Backup & Device Sync */}
          <section aria-label={t.backupRestoreSection} className="space-y-3">
            <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              {t.backupRestoreSection}
            </h3>
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 transition whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  {t.exportJson}
                </button>
                <button
                  type="button"
                  onClick={onTriggerImportJson}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-100 transition whitespace-nowrap"
                >
                  <Upload className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  {t.importJson}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <PWAInstallButton />
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {t.storagePrefix}
                {isFirebaseConfigured ? t.firebaseEnabled : t.firebaseOptional}
              </p>
            </div>
          </section>

          {/* Safe Reset */}
          <section aria-label={t.dangerZoneSection} className="space-y-3">
            <h3 className="text-xs font-bold tracking-wide text-red-700 uppercase">
              {t.dangerZoneSection}
            </h3>
            <div className="rounded-2xl border border-red-200/80 bg-red-50/50 p-4 flex items-center justify-between gap-3">
              <p className="text-xs text-red-900/80 leading-snug">
                Clear active batches, sales history, and waste logs with confirmation.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReset();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 text-xs sm:text-sm font-bold text-red-700 hover:bg-red-50 transition whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t.reset}
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
