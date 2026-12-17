import { Bell, Volume2, RotateCcw, Send, CheckCircle2, Globe2 } from 'lucide-react';
import { DEFAULT_ALERT_THRESHOLDS, DEFAULT_NOTIFICATION_PREFS, MNC_CATALOG } from '../data/mncCatalog.ts';
import type { AlertThresholds, MncCatalogEntry, NotificationPreferences, SystemAlert } from '../types/global.ts';

interface AlertRulesViewProps {
  companies: MncCatalogEntry[];
  thresholds: AlertThresholds;
  onChangeThresholds: (next: AlertThresholds) => void;
  prefs: NotificationPreferences;
  onChangePrefs: (next: NotificationPreferences) => void;
  alerts: SystemAlert[];
  onAcknowledgeAlert: (id: string) => void;
  onClearAcknowledged: () => void;
  onTestAlert: () => void;
  onInspectAlertIn3D: (alert: SystemAlert) => void;
}

export function AlertRulesView({
  companies,
  thresholds,
  onChangeThresholds,
  prefs,
  onChangePrefs,
  alerts,
  onAcknowledgeAlert,
  onClearAcknowledged,
  onTestAlert,
  onInspectAlertIn3D,
}: AlertRulesViewProps) {
  const toggleWatchedSymbol = (symbol: string) => {
    const exists = thresholds.watchedSymbols.includes(symbol);
    const next = exists
      ? thresholds.watchedSymbols.filter((s) => s !== symbol)
      : [...thresholds.watchedSymbols, symbol];
    onChangeThresholds({ ...thresholds, watchedSymbols: next });
  };

  const handleToggleBrowserPush = async () => {
    if (!prefs.browserNotifications && typeof Notification !== 'undefined') {
      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    }
    onChangePrefs({ ...prefs, browserNotifications: !prefs.browserNotifications });
  };

  return (
    <div className="fixed inset-0 top-14 z-20 bg-[#070B14]/96 overflow-y-auto meridian-scroll">
      <div className="max-w-[1280px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 Cols: Custom Thresholds & Notification Preferences */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Alert Threshold Rules</h2>
              <button
                type="button"
                onClick={() => {
                  onChangeThresholds({
                    ...DEFAULT_ALERT_THRESHOLDS,
                    watchedSymbols: companies.map((c) => c.symbol),
                  });
                  onChangePrefs(DEFAULT_NOTIFICATION_PREFS);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-300 font-medium">Stock Price Fluctuation Trigger</span>
                  <span className="font-mono-tabular text-sky-300 font-semibold">
                    ±{thresholds.stockMovePercent.toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={thresholds.stockMovePercent}
                  onChange={(e) =>
                    onChangeThresholds({ ...thresholds, stockMovePercent: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-300 font-medium">Logistics Corridor Wind Gust Trigger</span>
                  <span className="font-mono-tabular text-amber-300 font-semibold">
                    {thresholds.windGustKmh} km/h
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={80}
                  step={2}
                  value={thresholds.windGustKmh}
                  onChange={(e) =>
                    onChangeThresholds({ ...thresholds, windGustKmh: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-300 font-medium">Maritime Sea Swell Height Trigger</span>
                  <span className="font-mono-tabular text-sky-300 font-semibold">
                    {thresholds.waveHeightM.toFixed(1)} m
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={5.0}
                  step={0.2}
                  value={thresholds.waveHeightM}
                  onChange={(e) =>
                    onChangeThresholds({ ...thresholds, waveHeightM: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-300 font-medium">Shipment Delay Threshold</span>
                  <span className="font-mono-tabular text-rose-300 font-semibold">
                    +{thresholds.delayMinutes} min
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={120}
                  step={5}
                  value={thresholds.delayMinutes}
                  onChange={(e) =>
                    onChangeThresholds({ ...thresholds, delayMinutes: Number(e.target.value) })
                  }
                  className="w-full accent-rose-400 cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800">
              <div className="text-xs font-medium text-slate-300 mb-2.5">Watched Companies</div>
              <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto meridian-scroll pr-1">
                {companies.map((c) => {
                  const watched = thresholds.watchedSymbols.includes(c.symbol);
                  return (
                    <button
                      key={c.symbol}
                      type="button"
                      onClick={() => toggleWatchedSymbol(c.symbol)}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                        watched
                          ? 'bg-sky-500/15 border-sky-500/60 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>{c.shortName}</span>
                      <span className="font-mono-tabular text-[11px]">{c.symbol}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-3.5">
            <h3 className="font-display text-base font-semibold text-white">Notification Preferences</h3>

            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-sky-400" />
                In-App Alert Toasts
              </span>
              <input
                type="checkbox"
                checked={prefs.inAppToasts}
                onChange={(e) => onChangePrefs({ ...prefs, inAppToasts: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-amber-400" />
                Audio Alert Chime
              </span>
              <input
                type="checkbox"
                checked={prefs.audioChime}
                onChange={(e) => onChangePrefs({ ...prefs, audioChime: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span className="flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-400" />
                Desktop Browser Notifications
              </span>
              <input
                type="checkbox"
                checked={prefs.browserNotifications}
                onChange={handleToggleBrowserPush}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-sky-300" />
                Auto-Focus 3D Camera on Critical Alert
              </span>
              <input
                type="checkbox"
                checked={prefs.autoFocusCamera}
                onChange={(e) => onChangePrefs({ ...prefs, autoFocusCamera: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <button
              type="button"
              onClick={onTestAlert}
              className="mt-2 w-full py-2 px-4 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 transition-colors cursor-pointer"
            >
              Test Alert Notification & Sound
            </button>
          </div>
        </div>

        {/* Right 7 Cols: Live Alert Stream */}
        <div className="lg:col-span-7 bg-[#0B101C] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">Real-Time Triggered Alerts</h3>
              <p className="text-xs text-slate-400">
                Evaluated automatically against live market quotes and meteorological route conditions
              </p>
            </div>
            <button
              type="button"
              onClick={onClearAcknowledged}
              className="px-3 py-1.5 text-xs text-slate-300 bg-slate-900 border border-slate-700 rounded-lg hover:text-white cursor-pointer"
            >
              Clear Read
            </button>
          </div>

          <div className="flex flex-col gap-2.5 max-h-[640px] overflow-y-auto meridian-scroll">
            {alerts.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No active threshold breaches detected in the current live feed. Adjust thresholds on the left or click
                &ldquo;Test Alert Notification &amp; Sound&rdquo; to preview delivery.
              </div>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    alert.acknowledged
                      ? 'bg-slate-900/40 border-slate-800/70 opacity-70'
                      : alert.severity === 'critical'
                        ? 'bg-rose-500/10 border-rose-500/40'
                        : 'bg-amber-500/10 border-amber-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            alert.severity === 'critical' ? 'text-rose-300' : 'text-amber-300'
                          }`}
                        >
                          {alert.severity === 'critical' ? 'Critical' : 'Warning'}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="font-mono-tabular text-slate-300">{alert.metricValue}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400 font-mono-tabular">
                          {new Date(alert.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-medium text-white">{alert.title}</div>
                      <div className="mt-0.5 text-xs text-slate-300">{alert.detail}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectAlertIn3D(alert)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 border border-slate-700 rounded-md text-slate-200 hover:border-sky-400 cursor-pointer"
                      >
                        Locate 3D
                      </button>
                      {!alert.acknowledged && (
                        <button
                          type="button"
                          onClick={() => onAcknowledgeAlert(alert.id)}
                          aria-label="Acknowledge alert"
                          className="p-1.5 bg-slate-900 border border-slate-700 rounded-md text-emerald-400 hover:bg-slate-800 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
