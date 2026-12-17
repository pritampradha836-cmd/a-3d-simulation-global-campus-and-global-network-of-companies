import { Bell, Globe, Building2, LineChart, SlidersHorizontal, RefreshCw } from 'lucide-react';
import type { ViewMode } from '../types/global.ts';

interface TopBarProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  unreadAlertsCount: number;
  onOpenAlertDrawer: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastUpdatedAt: number | null;
}

export function TopBar({
  activeView,
  onChangeView,
  unreadAlertsCount,
  onOpenAlertDrawer,
  onRefresh,
  isRefreshing,
  lastUpdatedAt,
}: TopBarProps) {
  const navItems: Array<{ id: ViewMode; label: string; icon: typeof Globe }> = [
    { id: 'globe', label: '3D Globe', icon: Globe },
    { id: 'campus', label: 'Campus 3D', icon: Building2 },
    { id: 'dashboard', label: 'Markets & Routes', icon: LineChart },
    { id: 'alerts', label: 'Alert Rules', icon: SlidersHorizontal },
  ];

  const syncTime = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Syncing';

  return (
    <header className="fixed top-0 left-0 right-0 z-30 h-14 px-5 bg-[#0B101C]/95 border-b border-slate-800 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line Brand Wordmark */}
      <button
        type="button"
        onClick={() => onChangeView('globe')}
        className="font-display text-lg font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-sky-300 transition-colors cursor-pointer"
      >
        Meridian Global
      </button>

      {/* Zone 2: Clean Single-Line Navigation Tabs */}
      <nav className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Live Refresh + Alerts Trigger */}
      <div className="flex items-center gap-2.5 shrink-0">
        <span className="hidden lg:inline text-xs text-slate-400 font-mono-tabular whitespace-nowrap">
          Live {syncTime}
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh live market and logistics feeds"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700/80 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Sync</span>
        </button>
        <button
          type="button"
          onClick={onOpenAlertDrawer}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            unreadAlertsCount > 0
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-200 hover:bg-amber-500/25'
              : 'bg-slate-900 border-slate-700/80 text-slate-200 hover:bg-slate-800'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span className="font-mono-tabular">Alerts ({unreadAlertsCount})</span>
        </button>
      </div>
    </header>
  );
}
