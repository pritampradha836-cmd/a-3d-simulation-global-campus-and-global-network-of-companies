import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertDrawer } from './components/AlertDrawer.tsx';
import { AlertRulesView } from './components/AlertRulesView.tsx';
import { AlertToasts } from './components/AlertToasts.tsx';
import { BottomDock } from './components/BottomDock.tsx';
import { CompanyNewsTicker } from './components/CompanyNewsTicker.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { RegisterCompanyModal } from './components/RegisterCompanyModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import {
  MNC_CATALOG,
  formatCurrencyValue,
  loadRegisteredCompanies,
  saveRegisteredCompanies,
} from './data/mncCatalog.ts';
import { GlobalSceneEngine } from './three/GlobalSceneEngine.ts';
import type {
  AlertThresholds,
  CompanyDetailPayload,
  CompanyNewsPayload,
  LogisticsHub,
  MncCatalogEntry,
  NotificationPreferences,
  OverviewPayload,
  RouteMode,
  SystemAlert,
  ViewMode,
} from './types/global.ts';
import {
  evaluateLiveAlerts,
  loadAlertThresholds,
  loadNotificationPrefs,
  playProceduralAlertChime,
  saveAlertThresholds,
  saveNotificationPrefs,
  sendBrowserNotification,
} from './utils/alerts.ts';
import { exportSupplyChainRoutesCsv } from './utils/exportReport.ts';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GlobalSceneEngine | null>(null);

  const [registeredCompanies, setRegisteredCompanies] = useState<MncCatalogEntry[]>(() => loadRegisteredCompanies());
  const allCompanies = useMemo(() => [...MNC_CATALOG, ...registeredCompanies], [registeredCompanies]);
  const allCompaniesRef = useRef(allCompanies);

  useEffect(() => {
    allCompaniesRef.current = allCompanies;
    saveRegisteredCompanies(registeredCompanies);
  }, [allCompanies, registeredCompanies]);

  const [activeView, setActiveView] = useState<ViewMode>('globe');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState('GOOGL');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [routeFilter, setRouteFilter] = useState<RouteMode>('all');
  const [contextLost, setContextLost] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [companyDetail, setCompanyDetail] = useState<CompanyDetailPayload | null>(null);
  const [companyNews, setCompanyNews] = useState<CompanyNewsPayload | null>(null);
  const [companyNewsLoading, setCompanyNewsLoading] = useState(false);
  const [companyNewsError, setCompanyNewsError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [thresholds, setThresholds] = useState<AlertThresholds>(() => loadAlertThresholds());
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => loadNotificationPrefs());
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [toasts, setToasts] = useState<SystemAlert[]>([]);
  const [alertDrawerOpen, setAlertDrawerOpen] = useState(false);

  const thresholdsRef = useRef(thresholds);
  const prefsRef = useRef(prefs);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    thresholdsRef.current = thresholds;
    saveAlertThresholds(thresholds);
  }, [thresholds]);

  useEffect(() => {
    prefsRef.current = prefs;
    saveNotificationPrefs(prefs);
  }, [prefs]);

  const dispatchNewAlerts = useCallback((incoming: SystemAlert[]) => {
    if (incoming.length === 0) return;

    incoming.forEach((a) => seenAlertIdsRef.current.add(a.id));
    setAlerts((prev) => [...incoming, ...prev].slice(0, 60));

    if (prefsRef.current.inAppToasts) {
      setToasts((prev) => [...incoming, ...prev].slice(0, 3));
    }
    if (prefsRef.current.audioChime) {
      const hasCritical = incoming.some((a) => a.severity === 'critical');
      playProceduralAlertChime(hasCritical ? 'critical' : 'warning');
    }
    if (prefsRef.current.browserNotifications) {
      const first = incoming[0];
      sendBrowserNotification(first.title, first.detail);
    }
    if (prefsRef.current.autoFocusCamera) {
      const critical = incoming.find((a) => a.severity === 'critical');
      if (critical?.symbol && engineRef.current) {
        setSelectedSymbol(critical.symbol);
        setActiveView('globe');
        engineRef.current.setViewMode('globe', critical.symbol);
      }
    }
  }, []);

  const loadOverview = useCallback(
    async (force = false, customList: MncCatalogEntry[] = registeredCompanies) => {
      setIsRefreshing(true);
      setFetchError(null);
      try {
        const res = await fetch(force ? '/api/overview?refresh=1' : '/api/overview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customCompanies: customList }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as OverviewPayload;
        setOverview(data);

        if (engineRef.current) {
          engineRef.current.updateData({
            companies: allCompaniesRef.current,
            quotes: data.quotes,
            hubs: data.hubs,
            routes: data.routes,
            flights: data.flights,
            hqWeather: data.hqWeather,
          });
        }

        const freshAlerts = evaluateLiveAlerts(
          data,
          thresholdsRef.current,
          seenAlertIdsRef.current,
          allCompaniesRef.current,
        );
        dispatchNewAlerts(freshAlerts);
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : 'Unable to reach live market & logistics feeds');
      } finally {
        setIsRefreshing(false);
      }
    },
    [dispatchNewAlerts, registeredCompanies],
  );

  // Re-evaluate alert rules whenever user changes thresholds against current live snapshot
  useEffect(() => {
    if (!overview) return;
    const freshAlerts = evaluateLiveAlerts(overview, thresholds, seenAlertIdsRef.current, allCompanies);
    if (freshAlerts.length > 0) {
      dispatchNewAlerts(freshAlerts);
    }
  }, [thresholds, overview, dispatchNewAlerts, allCompanies]);

  // Mount Three.js WebGL Engine once in isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GlobalSceneEngine(mount, {
      onSelectCompany: (symbol) => {
        setSelectedSymbol(symbol);
        setSelectedHubId(null);
        engine.focusCompanyOnGlobe(symbol);
      },
      onSelectHub: (hubId) => {
        setSelectedHubId(hubId);
        engine.focusHubOnGlobe(hubId);
      },
      onContextLostChange: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Poll live public feeds on mount and every 45s
  useEffect(() => {
    loadOverview(false, registeredCompanies);
    const id = window.setInterval(() => {
      loadOverview(false, registeredCompanies);
    }, 45_000);
    return () => window.clearInterval(id);
  }, [loadOverview, registeredCompanies]);

  // Fetch selected MNC detailed profile & 5D chart
  useEffect(() => {
    let cancelled = false;
    const company = allCompanies.find((c) => c.symbol === selectedSymbol);
    const params = new URLSearchParams();
    if (company) {
      params.set('tz', company.timezone);
      params.set('wiki', company.wikiTitle);
      params.set('city', company.hqCity);
      params.set('name', company.name);
    }
    fetch(`/api/company/${encodeURIComponent(selectedSymbol)}?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CompanyDetailPayload | null) => {
        if (!cancelled && data) setCompanyDetail(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, allCompanies]);

  const newsAbortRef = useRef<AbortController | null>(null);

  const loadCompanyNews = useCallback(
    async (symbol: string, forceRefresh = false) => {
      newsAbortRef.current?.abort();
      const controller = new AbortController();
      newsAbortRef.current = controller;

      const company = allCompaniesRef.current.find((c) => c.symbol === symbol);
      const params = new URLSearchParams();
      if (company) {
        params.set('name', company.name);
        params.set('country', company.country);
      }
      if (forceRefresh) {
        params.set('refresh', '1');
      }

      setCompanyNewsLoading(true);
      setCompanyNewsError(null);
      try {
        const res = await fetch(`/api/company/${encodeURIComponent(symbol)}/news?${params.toString()}`, {
          signal: controller.signal,
        });
        const body = (await res.json().catch(() => null)) as (CompanyNewsPayload & { error?: string }) | null;
        if (!res.ok) {
          throw new Error(body?.error || `News wire returned HTTP ${res.status}`);
        }
        if (!controller.signal.aborted && body) {
          setCompanyNews(body);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setCompanyNews(null);
          setCompanyNewsError(err instanceof Error ? err.message : 'Unable to fetch grounded financial news');
        }
      } finally {
        if (!controller.signal.aborted) {
          setCompanyNewsLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    setCompanyNews(null);
    loadCompanyNews(selectedSymbol, false);
    return () => {
      newsAbortRef.current?.abort();
    };
  }, [selectedSymbol, loadCompanyNews]);

  // Keyboard shortcut 'H' to toggle bottom control dock in 3D viewports
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleChangeView = (view: ViewMode) => {
    setActiveView(view);
    if (view === 'globe' || view === 'campus') {
      engineRef.current?.setViewMode(view, selectedSymbol);
    }
  };

  const handleSelectCompany = (symbol: string) => {
    setSelectedSymbol(symbol);
    setSelectedHubId(null);
    if (activeView === 'campus') {
      engineRef.current?.setViewMode('campus', symbol);
    } else if (activeView === 'globe') {
      engineRef.current?.focusCompanyOnGlobe(symbol);
    }
  };

  const handleInspectCampus = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveView('campus');
    engineRef.current?.setViewMode('campus', symbol);
  };

  const handleFocusRouteOnGlobe = (hubId: string) => {
    setSelectedHubId(hubId);
    setActiveView('globe');
    engineRef.current?.setViewMode('globe');
    engineRef.current?.focusHubOnGlobe(hubId);
  };

  const handleChangeRouteFilter = (mode: RouteMode) => {
    setRouteFilter(mode);
    engineRef.current?.setRouteFilter(mode);
  };

  const handleRegisterCompany = (entry: MncCatalogEntry) => {
    const nextList = [...registeredCompanies, entry];
    setRegisteredCompanies(nextList);
    setThresholds((prev) => ({
      ...prev,
      watchedSymbols: prev.watchedSymbols.includes(entry.symbol)
        ? prev.watchedSymbols
        : [...prev.watchedSymbols, entry.symbol],
    }));
    setSelectedSymbol(entry.symbol);
    engineRef.current?.syncCompanyBeacons([...MNC_CATALOG, ...nextList]);
    engineRef.current?.focusCompanyOnGlobe(entry.symbol);
    loadOverview(true, nextList);
  };

  const handleInspectAlertIn3D = (alert: SystemAlert) => {
    const sym = alert.symbol ?? selectedSymbol;
    setSelectedSymbol(sym);
    setActiveView('globe');
    engineRef.current?.setViewMode('globe', sym);
    if (alert.routeId && overview) {
      const route = overview.routes.find((r) => r.id === alert.routeId);
      if (route?.hubIds[0]) {
        setSelectedHubId(route.hubIds[0]);
        engineRef.current?.focusHubOnGlobe(route.hubIds[0]);
      }
    }
  };

  const handleTestAlert = () => {
    const company = allCompanies.find((c) => c.symbol === selectedSymbol) ?? allCompanies[0];
    const quote = overview?.quotes[company.symbol];
    const testAlert: SystemAlert = {
      id: `test-${Date.now()}`,
      kind: 'market',
      severity: 'critical',
      title: `Rule Verification: ${company.shortName} (${company.symbol})`,
      detail: `Triggered using current thresholds (±${thresholds.stockMovePercent}% stock · ${thresholds.windGustKmh} km/h wind · +${thresholds.delayMinutes}m delay).`,
      symbol: company.symbol,
      timestamp: Date.now(),
      acknowledged: false,
      metricValue: quote ? formatCurrencyValue(quote.price, quote.currency) : company.symbol,
    };
    dispatchNewAlerts([testAlert]);
  };

  const selectedHub: LogisticsHub | null =
    selectedHubId && overview ? overview.hubs.find((h) => h.id === selectedHubId) ?? null : null;

  const unreadAlertsCount = alerts.filter((a) => !a.acknowledged).length;
  const is3DViewportActive = activeView === 'globe' || activeView === 'campus';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070B14] text-slate-100">
      <div ref={canvasMountRef} className="fixed inset-0 z-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 bg-[#070B14]/95 flex flex-col items-center justify-center p-6 text-center">
          <h2 className="font-display text-xl font-semibold text-white">3D Viewport Suspended</h2>
          <p className="mt-2 text-xs text-slate-400 max-w-md">
            Your browser temporarily reclaimed the WebGL graphics context. Live market and supply chain data remain
            accessible in the Markets &amp; Routes dashboard.
          </p>
          <button
            type="button"
            onClick={() => handleChangeView('dashboard')}
            className="mt-4 px-4 py-2 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg cursor-pointer"
          >
            Open Markets &amp; Routes Dashboard
          </button>
        </div>
      )}

      <TopBar
        activeView={activeView}
        onChangeView={handleChangeView}
        unreadAlertsCount={unreadAlertsCount}
        onOpenAlertDrawer={() => setAlertDrawerOpen((o) => !o)}
        onRefresh={() => loadOverview(true, registeredCompanies)}
        isRefreshing={isRefreshing}
        lastUpdatedAt={overview?.fetchedAt ?? null}
      />

      {activeView !== 'alerts' && (
        <CompanyNewsTicker
          symbol={selectedSymbol}
          companyName={
            allCompanies.find((c) => c.symbol === selectedSymbol)?.name ?? selectedSymbol
          }
          news={companyNews}
          loading={companyNewsLoading}
          error={companyNewsError}
          onRefresh={() => loadCompanyNews(selectedSymbol, true)}
        />
      )}

      <AlertToasts
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        onInspect={handleInspectAlertIn3D}
      />

      {fetchError && (
        <div className="fixed top-[102px] left-1/2 -translate-x-1/2 z-30 px-4 py-2 text-xs bg-rose-950/95 border border-rose-500/50 text-rose-200 rounded-lg">
          Live feed warning: {fetchError}
        </div>
      )}

      {is3DViewportActive && (
        <BottomDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          sceneMode={activeView === 'campus' ? 'campus' : 'globe'}
          onSwitchSceneMode={(mode) => handleChangeView(mode)}
          companies={allCompanies}
          selectedSymbol={selectedSymbol}
          onSelectCompany={handleSelectCompany}
          onOpenRegisterModal={() => setRegisterModalOpen(true)}
          routeFilter={routeFilter}
          onChangeRouteFilter={handleChangeRouteFilter}
          onCampusPreset={(preset) => engineRef.current?.setCampusPreset(preset)}
          quotes={overview?.quotes ?? {}}
          hqWeather={overview?.hqWeather ?? {}}
          asnTelemetry={overview?.asnTelemetry ?? {}}
          routes={overview?.routes ?? []}
          selectedHub={selectedHub}
          companyDetail={companyDetail}
          flightsCount={overview?.flights.length ?? 0}
          hasLiveOverview={Boolean(overview)}
          onExportRoutesCsv={() => {
            if (overview) exportSupplyChainRoutesCsv(overview, { routeFilter });
          }}
        />
      )}

      {activeView === 'dashboard' && (
        <DashboardView
          overview={overview}
          companies={allCompanies}
          selectedSymbol={selectedSymbol}
          onSelectCompany={handleSelectCompany}
          onInspectCampus={handleInspectCampus}
          onFocusRouteOnGlobe={handleFocusRouteOnGlobe}
          onOpenRegisterModal={() => setRegisterModalOpen(true)}
          companyDetail={companyDetail}
          companyNews={companyNews}
          companyNewsLoading={companyNewsLoading}
          companyNewsError={companyNewsError}
          onRefreshCompanyNews={() => loadCompanyNews(selectedSymbol, true)}
        />
      )}

      {activeView === 'alerts' && (
        <AlertRulesView
          companies={allCompanies}
          thresholds={thresholds}
          onChangeThresholds={setThresholds}
          prefs={prefs}
          onChangePrefs={setPrefs}
          alerts={alerts}
          onAcknowledgeAlert={(id) =>
            setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)))
          }
          onClearAcknowledged={() => setAlerts((prev) => prev.filter((a) => !a.acknowledged))}
          onTestAlert={handleTestAlert}
          onInspectAlertIn3D={handleInspectAlertIn3D}
        />
      )}

      <AlertDrawer
        open={alertDrawerOpen}
        onClose={() => setAlertDrawerOpen(false)}
        alerts={alerts}
        onAcknowledgeAlert={(id) =>
          setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)))
        }
        onOpenRules={() => setActiveView('alerts')}
        onInspectAlertIn3D={handleInspectAlertIn3D}
      />

      <RegisterCompanyModal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        existingSymbols={allCompanies.map((c) => c.symbol)}
        onRegister={handleRegisterCompany}
      />
    </div>
  );
}
