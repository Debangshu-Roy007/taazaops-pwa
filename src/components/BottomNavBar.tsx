import { Activity, BarChart3, PlusCircle } from 'lucide-react';
import type { Translations } from '../lib/i18n';

export type WorkspaceTab = 'all' | 'log' | 'board' | 'forecast';

interface BottomNavBarProps {
  activeTab: WorkspaceTab;
  activeCount: number;
  t: Translations;
  onSelectTab: (tab: 'log' | 'board' | 'forecast') => void;
}

export function BottomNavBar({
  activeTab,
  activeCount,
  t,
  onSelectTab,
}: BottomNavBarProps) {
  const tabs: Array<{
    key: 'log' | 'board' | 'forecast';
    label: string;
    icon: typeof PlusCircle;
    badge?: number;
  }> = [
    { key: 'log', label: t.quickLogTab, icon: PlusCircle },
    { key: 'board', label: t.liveBoardTab, icon: Activity, badge: activeCount },
    { key: 'forecast', label: t.forecastTab, icon: BarChart3 },
  ];

  return (
    <nav
      aria-label="Mobile primary navigation"
      className="no-print fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-slate-200/90 bg-white/92 backdrop-blur-xl shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.12)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-14 max-w-lg grid-cols-3 items-center px-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition ${
                isActive
                  ? 'text-emerald-700 bg-emerald-50/90'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <div className="relative inline-flex items-center justify-center">
                <Icon
                  className={`h-[19px] w-[19px] ${
                    isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'
                  }`}
                  aria-hidden="true"
                />
                {typeof tab.badge === 'number' && (
                  <span
                    data-testid="bottom-nav-active-badge"
                    className={`ml-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[10px] font-mono-num font-bold ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
