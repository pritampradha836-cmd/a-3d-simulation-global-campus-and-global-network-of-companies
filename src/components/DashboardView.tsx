import { useState, useMemo } from 'react';
import {
  Search,
  Building2,
  Globe2,
  Ship,
  Plane,
  Network,
  ExternalLink,
  Users,
  ShoppingBag,
  Wind,
  Waves,
  Plus,
  Download,
  Newspaper,
  RefreshCw,
} from 'lucide-react';
import { DEFAULT_CAMPUS_NODES, formatCurrencyValue } from '../data/mncCatalog.ts';
import {
  exportSupplyChainRoutesCsv,
  exportTelemetryAsCsv,
  exportTelemetryAsJson,
} from '../utils/exportReport.ts';
import type {
  CompanyDetailPayload,
  CompanyNewsPayload,
  MncCatalogEntry,
  OverviewPayload,
  SparkPoint,
} from '../types/global.ts';

interface DashboardViewProps {
  overview: OverviewPayload | null;
  companies: MncCatalogEntry[];
  selectedSymbol: string;
  onSelectCompany: (symbol: string) => void;
  onInspectCampus: (symbol: string) => void;
  onFocusRouteOnGlobe: (hubId: string) => void;
  onOpenRegisterModal: () => void;
  companyDetail: CompanyDetailPayload | null;
  companyNews: CompanyNewsPayload | null;
  companyNewsLoading: boolean;
  companyNewsError: string | null;
  onRefreshCompanyNews: () => void;
}

function StockSvgChart({
  points,
  positive,
  currency,
}: {
  points: SparkPoint[];
  positive: boolean;
  currency?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400 border border-slate-800 rounded-lg bg-slate-950/60">
        Waiting for live intraday price series...
      </div>
    );
  }

  const width = 680;
  const height = 210;
  const padX = 14;
  const padY = 18;
  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = Math.max(max - min, 0.01);

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.price - min) / span) * (height - padY * 2);
    return { x, y, point: p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - padY} L ${coords[0].x.toFixed(1)} ${height - padY} Z`;
  const strokeColor = positive ? '#10b981' : '#f43f5e';
  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="relative">
      <div className="flex items-center justify-between text-xs text-slate-400 mb-2 font-mono-tabular">
        <span>
          {new Date(active.point.time).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
        <span className="text-slate-100 font-semibold">{formatCurrencyValue(active.point.price, currency)}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 bg-slate-950/70 border border-slate-800 rounded-lg select-none"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const idx = Math.max(0, Math.min(coords.length - 1, Math.round(relX * (coords.length - 1))));
          setHoverIdx(idx);
        }}
      >
        <defs>
          <linearGradient id="meridianChartFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => {
          const gy = padY + ratio * (height - padY * 2);
          return (
            <line
              key={ratio}
              x1={padX}
              y1={gy}
              x2={width - padX}
              y2={gy}
              stroke="#1e293b"
              strokeDasharray="3 4"
            />
          );
        })}
        <path d={areaPath} fill="url(#meridianChartFill)" />
        <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round" />
        <line
          x1={active.x}
          y1={padY}
          x2={active.x}
          y2={height - padY}
          stroke="#475569"
          strokeDasharray="2 3"
        />
        <circle cx={active.x} cy={active.y} r="4.5" fill={strokeColor} stroke="#070b14" strokeWidth="2" />
      </svg>
      <div className="flex justify-between text-[11px] font-mono-tabular text-slate-400 mt-1.5">
        <span>Range Low: {formatCurrencyValue(min, currency)}</span>
        <span>Range High: {formatCurrencyValue(max, currency)}</span>
      </div>
    </div>
  );
}

export function DashboardView({
  overview,
  companies,
  selectedSymbol,
  onSelectCompany,
  onInspectCampus,
  onFocusRouteOnGlobe,
  onOpenRegisterModal,
  companyDetail,
  companyNews,
  companyNewsLoading,
  companyNewsError,
  onRefreshCompanyNews,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | 'USA' | 'India' | 'Global'>('All');
  const [chartRange, setChartRange] = useState<'1d' | '5d'>('1d');
  const [routeFilter, setRouteFilter] = useState<'all' | 'maritime' | 'air' | 'data' | 'delayed'>('all');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const handleExport = (format: 'csv' | 'json' | 'routes-csv') => {
    if (!overview) return;
    if (format === 'routes-csv') {
      const count = exportSupplyChainRoutesCsv(overview, { routeFilter });
      setExportNotice(`Exported ${count} route paths CSV`);
    } else if (format === 'csv') {
      exportTelemetryAsCsv(overview, companies);
      setExportNotice('Exported full telemetry CSV');
    } else {
      exportTelemetryAsJson(overview, companies);
      setExportNotice('Exported JSON report');
    }
    window.setTimeout(() => setExportNotice(null), 2800);
  };

  const selectedCompany = companies.find((c) => c.symbol === selectedSymbol) ?? companies[0];
  const selectedQuote = overview?.quotes[selectedCompany.symbol];
  const selectedWeather = overview?.hqWeather[selectedCompany.symbol];
  const selectedAsn = overview?.asnTelemetry?.[selectedCompany.symbol];
  const campusNodes = selectedCompany.campusNodes ?? DEFAULT_CAMPUS_NODES;

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (regionFilter === 'USA' && c.region !== 'USA') return false;
      if (regionFilter === 'India' && c.region !== 'India') return false;
      if (regionFilter === 'Global' && (c.region === 'USA' || c.region === 'India')) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q) ||
        c.hqCity.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.sector.toLowerCase().includes(q)
      );
    });
  }, [companies, searchQuery, regionFilter]);

  const filteredRoutes = useMemo(() => {
    const list = overview?.routes ?? [];
    if (routeFilter === 'maritime') return list.filter((r) => r.mode === 'maritime');
    if (routeFilter === 'air') return list.filter((r) => r.mode === 'air');
    if (routeFilter === 'data') return list.filter((r) => r.mode === 'data');
    if (routeFilter === 'delayed') return list.filter((r) => r.status !== 'nominal');
    return list;
  }, [overview?.routes, routeFilter]);

  const chartPoints =
    chartRange === '5d' && companyDetail?.chart5d.length
      ? companyDetail.chart5d
      : selectedQuote?.sparkline ?? [];

  const fxEntries = Object.entries(overview?.fx.rates ?? {});
  const delayedRoutesCount = (overview?.routes ?? []).filter((r) => r.status !== 'nominal').length;

  return (
    <div className="fixed inset-0 top-[92px] z-10 bg-[#070B14]/96 overflow-y-auto meridian-scroll">
      <div className="max-w-[1380px] mx-auto px-6 py-6 flex flex-col gap-6">
        {/* Report Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-semibold text-white">
              Global Markets &amp; Supply Chain Telemetry
            </h1>
            <p className="text-xs text-slate-400">
              Live quotes, meteorological corridor risks, BGP network visibility, and ADS-B flights
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {exportNotice && (
              <span className="text-xs text-emerald-400 font-medium mr-1">{exportNotice}</span>
            )}
            <button
              type="button"
              disabled={!overview}
              onClick={() => handleExport('routes-csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-sky-500/15 border border-sky-500/50 text-sky-200 rounded-lg hover:bg-sky-500/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Route Paths CSV</span>
            </button>
            <button
              type="button"
              disabled={!overview}
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 rounded-lg hover:border-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Full Telemetry CSV</span>
            </button>
            <button
              type="button"
              disabled={!overview}
              onClick={() => handleExport('json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 rounded-lg hover:border-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {/* Top Live Macro & Network Summary Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Registered Global MNCs</div>
            <div className="mt-1 text-2xl font-display font-semibold text-white font-mono-tabular">
              {Object.keys(overview?.quotes ?? {}).length} / {companies.length}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {companies.filter((c) => c.region === 'USA').length} USA ·{' '}
              {companies.filter((c) => c.region === 'India').length} India ·{' '}
              {companies.filter((c) => c.region !== 'USA' && c.region !== 'India').length} Global
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Supply &amp; Fiber Corridors</div>
            <div className="mt-1 text-2xl font-display font-semibold text-white font-mono-tabular">
              {overview?.routes.length ?? 0} Active
            </div>
            <div className={`mt-1 text-xs ${delayedRoutesCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {delayedRoutesCount > 0 ? `${delayedRoutesCount} weather or sea advisories` : 'All corridors nominal'}
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Live Airborne ADS-B &amp; IXPs</div>
            <div className="mt-1 text-2xl font-display font-semibold text-white font-mono-tabular">
              {overview?.flights.length ?? 0} Flights · {overview?.ixps?.length ?? 0} IXPs
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {overview?.sources.network ?? 'RIPEstat & PeeringDB Live'}
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">ECB Live FX (Base USD)</div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-tabular text-slate-100">
              {fxEntries.length > 0 ? (
                fxEntries.map(([ccy, rate]) => (
                  <span key={ccy}>
                    <span className="text-slate-400">{ccy}</span> {rate.toFixed(2)}
                  </span>
                ))
              ) : (
                <span className="text-slate-500">Syncing FX rates...</span>
              )}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Date: {overview?.fx.date ?? 'Live'}</div>
          </div>
        </section>

        {/* Main 2-Column Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Selected Company Stock Chart + Campus Network & Employees */}
          <div className="lg:col-span-7 bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{selectedCompany.symbol}</span>
                  <span>·</span>
                  <span>{selectedQuote?.exchange ?? 'Exchange'}</span>
                  <span>·</span>
                  <span>{selectedCompany.country}</span>
                  <span>·</span>
                  <span className="font-mono-tabular text-cyan-300">{selectedCompany.asn}</span>
                </div>
                <h2 className="mt-1 text-xl font-display font-semibold text-white">
                  {selectedCompany.name}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setChartRange('1d')}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      chartRange === '1d' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    1D Intraday
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartRange('5d')}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      chartRange === '5d' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    5D Hourly
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectCampus(selectedCompany.symbol)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-950 rounded-lg hover:bg-white transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Open 3D Campus</span>
                </button>
              </div>
            </div>

            {selectedQuote && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-800/80">
                <div>
                  <div className="text-[11px] text-slate-400">Last Price ({selectedQuote.currency})</div>
                  <div className="text-lg font-mono-tabular font-semibold text-white">
                    {formatCurrencyValue(selectedQuote.price, selectedQuote.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Session Change</div>
                  <div
                    className={`text-lg font-mono-tabular font-semibold ${
                      selectedQuote.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {selectedQuote.changePercent >= 0 ? '+' : ''}
                    {selectedQuote.changePercent.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Day High / Low</div>
                  <div className="text-sm font-mono-tabular text-slate-200 mt-1">
                    {formatCurrencyValue(selectedQuote.dayHigh, selectedQuote.currency)} /{' '}
                    {formatCurrencyValue(selectedQuote.dayLow, selectedQuote.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">BGP Network Visibility</div>
                  <div className="text-sm font-mono-tabular text-cyan-300 mt-1">
                    {selectedAsn
                      ? `${selectedAsn.v4Prefixes} v4 · ${selectedAsn.visibilityPct}% RIS`
                      : `Vol ${selectedQuote.volume.toLocaleString()}`}
                  </div>
                </div>
              </div>
            )}

            <StockSvgChart
              points={chartPoints}
              positive={(selectedQuote?.changePercent ?? 0) >= 0}
              currency={selectedQuote?.currency}
            />

            {/* Campus Network Topology & Active Employees */}
            <div className="pt-2 border-t border-slate-800/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Network className="w-4 h-4 text-cyan-400" />
                  <span>Campus Data Network &amp; Active Employees ({selectedCompany.campusTitle})</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {selectedCompany.employeesReported.toLocaleString()} total · Local{' '}
                  {companyDetail?.localTimeFormatted ?? '—'} · {companyDetail?.workforcePhase ?? 'Active'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {campusNodes.map((node) => {
                  const estStaff = Math.round((selectedCompany.employeesReported * node.headcountSharePct) / 100);
                  return (
                    <div
                      key={node.id}
                      className="p-3 rounded-lg bg-slate-900/75 border border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-100">{node.department}</span>
                        <span className="font-mono-tabular text-[11px] text-cyan-300">{node.buildingZone}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {node.activeRole} · ~{estStaff.toLocaleString()} staff ({node.headcountSharePct}%)
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-300">{node.networkSegment}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Real-World HQ Weather & Customer Retail Snapshot */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  <span>HQ Meteorology ({selectedCompany.hqCity})</span>
                </div>
                {selectedWeather ? (
                  <p className="text-slate-400 font-mono-tabular">
                    {selectedWeather.temperatureC.toFixed(1)}°C, {selectedWeather.conditionLabel}, wind gusts{' '}
                    {selectedWeather.windGustsKmh.toFixed(0)} km/h
                  </p>
                ) : (
                  <p className="text-slate-500">Loading weather...</p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                  <span>Customer Storefront ({companyDetail?.retailPhase ?? 'Open'})</span>
                </div>
                <p className="text-slate-400">{selectedCompany.products.join(' · ')}</p>
              </div>
            </div>

            {companyDetail?.summary && (
              <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-400 leading-relaxed flex items-start justify-between gap-4">
                <p className="line-clamp-2">{companyDetail.summary}</p>
                <a
                  href={companyDetail.wikiUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
                >
                  <span>Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {/* Live Google Search Grounded Financial News for Selected Company */}
            <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Newspaper className="w-3.5 h-3.5 text-sky-400" />
                  <span>{selectedCompany.shortName} Financial Headlines (Google Search)</span>
                </div>
                <button
                  type="button"
                  onClick={onRefreshCompanyNews}
                  disabled={companyNewsLoading}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${companyNewsLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {companyNewsLoading && !companyNews ? (
                <p className="text-xs text-slate-400">
                  Searching live financial headlines for {selectedCompany.name}...
                </p>
              ) : companyNewsError ? (
                <p className="text-xs text-amber-300">{companyNewsError}</p>
              ) : companyNews && companyNews.headlines.length > 0 ? (
                <div className="divide-y divide-slate-800/60">
                  {companyNews.headlines.map((item) => (
                    <div key={item.id} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-200 hover:text-sky-300 transition-colors truncate"
                        >
                          {item.headline}
                        </a>
                      ) : (
                        <span className="text-slate-200 truncate">{item.headline}</span>
                      )}
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-cyan-300/90 hover:text-sky-300 whitespace-nowrap shrink-0"
                        >
                          <span>{item.sourceName}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                          {item.sourceName}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No grounded headlines available.</p>
              )}
            </div>
          </div>

          {/* Right 5 Cols: Global MNC Equities Watchlist + Register Button */}
          <div className="lg:col-span-5 bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-white">Registered MNCs</h3>
              <button
                type="button"
                onClick={onOpenRegisterModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Company</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5">
                {(['All', 'USA', 'India', 'Global'] as const).map((reg) => (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegionFilter(reg)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      regionFilter === reg ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 min-w-[140px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ticker or city..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 w-full"
                />
              </div>
            </div>

            <div className="max-h-[540px] overflow-y-auto meridian-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 font-medium">Company</th>
                    <th className="py-2 font-medium text-right">Price</th>
                    <th className="py-2 font-medium text-right">Change</th>
                    <th className="py-2 font-medium text-right">3D</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCompanies.map((c) => {
                    const q = overview?.quotes[c.symbol];
                    const isSel = c.symbol === selectedSymbol;
                    const pos = (q?.changePercent ?? 0) >= 0;
                    return (
                      <tr
                        key={c.symbol}
                        onClick={() => onSelectCompany(c.symbol)}
                        className={`border-b border-slate-800/60 transition-colors cursor-pointer ${
                          isSel ? 'bg-sky-500/10' : 'hover:bg-slate-900/80'
                        }`}
                      >
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-slate-100">
                            {c.shortName}{' '}
                            {c.isCustomRegistered && (
                              <span className="text-[10px] text-cyan-300 font-normal">· Custom</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {c.symbol} · {c.hqCity}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular text-slate-100">
                          {q ? formatCurrencyValue(q.price, q.currency) : '—'}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono-tabular ${
                            pos ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {q ? `${pos ? '+' : ''}${q.changePercent.toFixed(2)}%` : '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectCampus(c.symbol);
                            }}
                            className="px-2 py-1 text-[11px] bg-slate-900 border border-slate-700 rounded hover:border-sky-400 text-slate-200 cursor-pointer"
                          >
                            Campus
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Active Supply Chain & Data Network Corridors Table */}
        <section className="bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Global Supply Chain &amp; Optical Data Network Corridors
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Live wind gusts, ocean wave height, airborne ADS-B traffic, and subsea fiber trunks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1 overflow-x-auto">
                {(
                  [
                    ['all', 'All Corridors'],
                    ['maritime', 'Maritime'],
                    ['air', 'Air Cargo'],
                    ['data', 'Data Network'],
                    ['delayed', 'Advisories Only'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRouteFilter(key)}
                    className={`px-3 py-1 text-xs rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      routeFilter === key ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!overview || filteredRoutes.length === 0}
                onClick={() => handleExport('routes-csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 rounded-lg hover:border-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                <span>Export Routes CSV ({filteredRoutes.length})</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 font-medium">Corridor</th>
                  <th className="py-2.5 font-medium">Mode</th>
                  <th className="py-2.5 font-medium">MNCs Served</th>
                  <th className="py-2.5 font-medium text-right">Wind Gusts</th>
                  <th className="py-2.5 font-medium text-right">Sea / Capacity</th>
                  <th className="py-2.5 font-medium text-right">Status</th>
                  <th className="py-2.5 font-medium text-right">Globe</th>
                </tr>
              </thead>
              <tbody>
                {filteredRoutes.map((route) => {
                  const statusColor =
                    route.status === 'delayed'
                      ? 'text-rose-400'
                      : route.status === 'caution'
                        ? 'text-amber-400'
                        : route.mode === 'data'
                          ? 'text-cyan-300'
                          : 'text-emerald-400';
                  return (
                    <tr key={route.id} className="border-b border-slate-800/60 hover:bg-slate-900/70">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-100">{route.name}</div>
                        <div className="text-[11px] text-slate-400">{route.delayReason}</div>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-200">
                          {route.mode === 'maritime' ? (
                            <Ship className="w-3.5 h-3.5 text-amber-400" />
                          ) : route.mode === 'data' ? (
                            <Network className="w-3.5 h-3.5 text-cyan-400" />
                          ) : (
                            <Plane className="w-3.5 h-3.5 text-sky-400" />
                          )}
                          {route.mode === 'maritime'
                            ? 'Ocean Freight'
                            : route.mode === 'data'
                              ? 'Subsea Fiber'
                              : 'Air Cargo'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono-tabular text-slate-300">
                        {route.companySymbols.join(', ')}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <Wind className="w-3 h-3 text-slate-400" />
                          {route.maxWindGustKmh.toFixed(0)} km/h
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-slate-200">
                        {route.mode === 'maritime' ? (
                          <span className="inline-flex items-center gap-1">
                            <Waves className="w-3 h-3 text-sky-400" />
                            {route.maxWaveHeightM.toFixed(2)} m
                          </span>
                        ) : route.mode === 'data' ? (
                          <span className="text-cyan-300">{route.capacityGbps ?? 3200} Gbps</span>
                        ) : (
                          <span className="text-slate-500">Airspace</span>
                        )}
                      </td>
                      <td className={`py-3 pr-3 text-right font-mono-tabular font-medium ${statusColor}`}>
                        {route.estimatedDelayMin > 0
                          ? `+${route.estimatedDelayMin} min`
                          : route.mode === 'data'
                            ? 'Optical Active'
                            : 'On Schedule'}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onFocusRouteOnGlobe(route.hubIds[0])}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-slate-900 border border-slate-700 rounded hover:border-sky-400 text-slate-200 cursor-pointer"
                        >
                          <Globe2 className="w-3 h-3" />
                          <span>Locate</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom 3-Column Split: PeeringDB IXPs + Live ADS-B Flights + Supply Chain News */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-8">
          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-base font-semibold text-white mb-3">
              Global Peering IXPs &amp; BGP Networks
            </h3>
            <div className="max-h-64 overflow-y-auto meridian-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 font-medium">Exchange (PeeringDB)</th>
                    <th className="py-2 font-medium">City</th>
                    <th className="py-2 font-medium text-right">Peers</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.ixps ?? []).map((ix) => (
                    <tr key={ix.id} className="border-b border-slate-800/50">
                      <td className="py-2 text-cyan-300 font-medium">{ix.name}</td>
                      <td className="py-2 text-slate-300">
                        {ix.city}, {ix.country}
                      </td>
                      <td className="py-2 text-right font-mono-tabular text-slate-100">{ix.netCount}</td>
                    </tr>
                  ))}
                  {(overview?.ixps?.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-500">
                        Polling PeeringDB IXP registry...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-base font-semibold text-white mb-3">
              Live Airborne ADS-B Radar ({overview?.flights.length ?? 0})
            </h3>
            <div className="max-h-64 overflow-y-auto meridian-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 font-medium">Callsign</th>
                    <th className="py-2 font-medium">Type</th>
                    <th className="py-2 font-medium">Hub</th>
                    <th className="py-2 font-medium text-right">Alt</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.flights ?? []).slice(0, 18).map((f) => (
                    <tr key={`${f.hex}-${f.callsign}`} className="border-b border-slate-800/50">
                      <td className="py-2 font-mono-tabular text-sky-300 font-medium">{f.callsign}</td>
                      <td className="py-2 font-mono-tabular text-slate-300">{f.aircraftType}</td>
                      <td className="py-2 text-slate-300 truncate max-w-[110px]">{f.corridorHub}</td>
                      <td className="py-2 text-right font-mono-tabular text-slate-200">
                        {f.altitudeFt.toLocaleString()} ft
                      </td>
                    </tr>
                  ))}
                  {(overview?.flights.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        Polling live ADS-B transponders...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-5">
            <h3 className="font-display text-base font-semibold text-white mb-3">
              Live Supply Chain &amp; Market Wire
            </h3>
            <div className="max-h-64 overflow-y-auto meridian-scroll divide-y divide-slate-800/70">
              {(overview?.news ?? []).map((item) => (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="block py-2.5 hover:bg-slate-900/60 px-2 rounded transition-colors"
                >
                  <div className="text-xs font-medium text-slate-100 leading-snug">{item.title}</div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {item.source} · {new Date(item.publishedAt).toLocaleDateString()}
                  </div>
                </a>
              ))}
              {(overview?.news.length ?? 0) === 0 && (
                <div className="py-6 text-center text-xs text-slate-500">
                  Fetching live logistics wire headlines...
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
