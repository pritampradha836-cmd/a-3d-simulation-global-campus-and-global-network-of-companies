import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Building2,
  Globe2,
  Plus,
  Wind,
  Users,
  ShoppingBag,
  Network,
  Download,
} from 'lucide-react';
import { formatCurrencyValue } from '../data/mncCatalog.ts';
import type {
  AsnNetworkTelemetry,
  CompanyDetailPayload,
  LiveStockQuote,
  LogisticsHub,
  MncCatalogEntry,
  RouteMode,
  SupplyChainRoute,
  WeatherTelemetry,
} from '../types/global.ts';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  sceneMode: 'globe' | 'campus';
  onSwitchSceneMode: (mode: 'globe' | 'campus') => void;
  companies: MncCatalogEntry[];
  selectedSymbol: string;
  onSelectCompany: (symbol: string) => void;
  onOpenRegisterModal: () => void;
  routeFilter: RouteMode;
  onChangeRouteFilter: (mode: RouteMode) => void;
  onCampusPreset: (preset: 'overview' | 'hq' | 'network' | 'retail') => void;
  quotes: Record<string, LiveStockQuote>;
  hqWeather: Record<string, WeatherTelemetry>;
  asnTelemetry: Record<string, AsnNetworkTelemetry>;
  routes: SupplyChainRoute[];
  selectedHub: LogisticsHub | null;
  companyDetail: CompanyDetailPayload | null;
  flightsCount: number;
  hasLiveOverview: boolean;
  onExportRoutesCsv: () => void;
}

export function BottomDock({
  collapsed,
  onToggleCollapse,
  sceneMode,
  onSwitchSceneMode,
  companies,
  selectedSymbol,
  onSelectCompany,
  onOpenRegisterModal,
  routeFilter,
  onChangeRouteFilter,
  onCampusPreset,
  quotes,
  hqWeather,
  asnTelemetry,
  routes,
  selectedHub,
  companyDetail,
  flightsCount,
  hasLiveOverview,
  onExportRoutesCsv,
}: BottomDockProps) {
  const [regionFilter, setRegionFilter] = useState<'All' | 'USA' | 'India' | 'Global'>('All');

  const filteredCompanies = companies.filter((c) => {
    if (regionFilter === 'USA') return c.region === 'USA';
    if (regionFilter === 'India') return c.region === 'India';
    if (regionFilter === 'Global') return c.region !== 'USA' && c.region !== 'India';
    return true;
  });

  const company = companies.find((c) => c.symbol === selectedSymbol) ?? companies[0];
  const quote = quotes[company.symbol];
  const weather = hqWeather[company.symbol];
  const asn = asnTelemetry[company.symbol];
  const companyRoutes = routes.filter((r) => r.companySymbols.includes(company.symbol));

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1040px,96vw)] flex flex-col items-center pointer-events-none">
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-1 text-[11px] font-medium text-slate-200 bg-[#0B101C] border border-b-0 border-slate-700/80 rounded-t-lg hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full bg-[#0B101C]/95 border border-slate-700/80 rounded-xl shadow-2xl px-4 py-3 flex flex-col gap-2.5">
          {/* Region Filter + Register Company + MNC Live Ticker Strip */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 bg-slate-900 border border-slate-800 rounded-lg p-0.5 shrink-0">
              {(['All', 'USA', 'India', 'Global'] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setRegionFilter(reg)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    regionFilter === reg ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>

            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto meridian-scroll pb-0.5">
              {filteredCompanies.map((item) => {
                const q = quotes[item.symbol];
                const active = item.symbol === selectedSymbol;
                const positive = (q?.changePercent ?? 0) >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => onSelectCompany(item.symbol)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 border-sky-400 text-white'
                        : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-semibold">{item.shortName}</span>
                    {q ? (
                      <span className="text-[11px] font-mono-tabular flex items-center gap-1">
                        <span className="text-slate-200">{formatCurrencyValue(q.price, q.currency)}</span>
                        <span className={positive ? 'text-emerald-400' : 'text-rose-400'}>
                          {positive ? '+' : ''}
                          {q.changePercent.toFixed(2)}%
                        </span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-mono-tabular">{item.symbol}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenRegisterModal}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 text-slate-950 rounded-lg hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register</span>
            </button>
          </div>

          {/* Middle Strip: Selected Company / Hub Telemetry + Workforce & BGP Network */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-300">
              <span className="font-semibold text-white">{company.name}</span>
              <span className="text-slate-500">·</span>
              <span>{company.hqCity}</span>
              {quote && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono-tabular text-slate-100">
                    {formatCurrencyValue(quote.price, quote.currency)}{' '}
                    <span className={quote.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      ({quote.changePercent >= 0 ? '+' : ''}
                      {quote.changePercent.toFixed(2)}%)
                    </span>
                  </span>
                </>
              )}
              {weather && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-300 font-mono-tabular">
                    <Wind className="w-3 h-3 text-sky-400" />
                    {weather.temperatureC.toFixed(0)}°C {weather.conditionLabel}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-300">
              {asn && (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-cyan-300">
                  <Network className="w-3.5 h-3.5" />
                  {asn.asn}: {asn.v4Prefixes} v4 / {asn.v6Prefixes} v6 ({asn.visibilityPct}% RIS)
                </span>
              )}
              {companyDetail && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    <span>{companyDetail.workforcePhase}</span>
                    <span className="text-slate-500">({companyDetail.localTimeFormatted})</span>
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1">
                    <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                    <span>{companyDetail.retailPhase}</span>
                  </span>
                </>
              )}
              {selectedHub && sceneMode === 'globe' && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300 font-mono-tabular">
                    Hub: {selectedHub.name}
                    {selectedHub.peeringNetworks ? ` (${selectedHub.peeringNetworks} peers)` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Bottom Action Strip: Scene Mode + Route Filters / Campus Camera Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchSceneMode('globe')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  sceneMode === 'globe'
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span>Globe Network</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchSceneMode('campus')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  sceneMode === 'campus'
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{company.shortName} Campus &amp; Network</span>
              </button>
            </div>

            {sceneMode === 'globe' ? (
              <div className="flex items-center gap-2 overflow-x-auto">
                <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-md p-0.5 overflow-x-auto">
                  {(
                    [
                      ['all', `All (${routes.length})`],
                      ['maritime', 'Maritime'],
                      ['air', `Air (${flightsCount})`],
                      ['data', 'Data Network'],
                      ['delayed', `Advisories (${routes.filter((r) => r.status !== 'nominal').length})`],
                    ] as Array<[RouteMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onChangeRouteFilter(mode)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        routeFilter === mode
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!hasLiveOverview}
                  onClick={onExportRoutesCsv}
                  title="Export live supply chain telemetry and active route paths as CSV"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-900 border border-slate-700/80 text-slate-200 rounded-md hover:border-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-sky-400" />
                  <span>Routes CSV</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 hidden lg:inline">
                  {company.employeesReported.toLocaleString()} employees · {companyRoutes.length} corridors
                </span>
                <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-md p-0.5">
                  {(
                    [
                      ['overview', 'Full Plaza'],
                      ['hq', 'Employee HQ'],
                      ['network', 'Data Center & Pods'],
                      ['retail', 'Customer Retail'],
                    ] as Array<['overview' | 'hq' | 'network' | 'retail', string]>
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onCampusPreset(preset)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
