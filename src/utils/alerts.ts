import { DEFAULT_ALERT_THRESHOLDS, DEFAULT_NOTIFICATION_PREFS, MNC_CATALOG } from '../data/mncCatalog.ts';
import type {
  AlertThresholds,
  NotificationPreferences,
  OverviewPayload,
  SystemAlert,
} from '../types/global.ts';

const THRESHOLDS_KEY = 'meridian_alert_thresholds_v1';
const PREFS_KEY = 'meridian_notification_prefs_v1';

export function loadAlertThresholds(): AlertThresholds {
  try {
    const raw = localStorage.getItem(THRESHOLDS_KEY);
    if (!raw) return DEFAULT_ALERT_THRESHOLDS;
    const parsed = JSON.parse(raw) as Partial<AlertThresholds>;
    return {
      stockMovePercent: Number(parsed.stockMovePercent ?? DEFAULT_ALERT_THRESHOLDS.stockMovePercent),
      windGustKmh: Number(parsed.windGustKmh ?? DEFAULT_ALERT_THRESHOLDS.windGustKmh),
      waveHeightM: Number(parsed.waveHeightM ?? DEFAULT_ALERT_THRESHOLDS.waveHeightM),
      delayMinutes: Number(parsed.delayMinutes ?? DEFAULT_ALERT_THRESHOLDS.delayMinutes),
      watchedSymbols: Array.isArray(parsed.watchedSymbols)
        ? parsed.watchedSymbols
        : DEFAULT_ALERT_THRESHOLDS.watchedSymbols,
    };
  } catch {
    return DEFAULT_ALERT_THRESHOLDS;
  }
}

export function saveAlertThresholds(thresholds: AlertThresholds): void {
  try {
    localStorage.setItem(THRESHOLDS_KEY, JSON.stringify(thresholds));
  } catch {
    // ignore storage quota errors
  }
}

export function loadNotificationPrefs(): NotificationPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      inAppToasts: Boolean(parsed.inAppToasts ?? DEFAULT_NOTIFICATION_PREFS.inAppToasts),
      browserNotifications: Boolean(parsed.browserNotifications ?? DEFAULT_NOTIFICATION_PREFS.browserNotifications),
      audioChime: Boolean(parsed.audioChime ?? DEFAULT_NOTIFICATION_PREFS.audioChime),
      autoFocusCamera: Boolean(parsed.autoFocusCamera ?? DEFAULT_NOTIFICATION_PREFS.autoFocusCamera),
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function playProceduralAlertChime(severity: 'warning' | 'critical'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs = severity === 'critical' ? [660, 880, 1046.5] : [523.25, 659.25];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);

      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.25);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // audio blocked before user gesture
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

export function evaluateLiveAlerts(
  overview: OverviewPayload,
  thresholds: AlertThresholds,
  existingIds: Set<string>,
  companies: typeof MNC_CATALOG = MNC_CATALOG,
): SystemAlert[] {
  const newAlerts: SystemAlert[] = [];
  const companyMap = new Map(companies.map((c) => [c.symbol, c]));

  // 1. Market fluctuation alerts against user threshold
  for (const sym of thresholds.watchedSymbols) {
    const quote = overview.quotes[sym];
    const company = companyMap.get(sym);
    if (!quote || !company) continue;

    const ccyPrefix = quote.currency === 'INR' ? '₹' : '$';
    if (Math.abs(quote.changePercent) >= thresholds.stockMovePercent) {
      const direction = quote.changePercent >= 0 ? 'Surge' : 'Drop';
      const severity = Math.abs(quote.changePercent) >= thresholds.stockMovePercent * 1.8 ? 'critical' : 'warning';
      const id = `mkt-${sym}-${quote.price.toFixed(1)}-${direction}`;
      if (!existingIds.has(id)) {
        newAlerts.push({
          id,
          kind: 'market',
          severity,
          title: `${company.shortName} (${sym}) Market ${direction}`,
          detail: `${sym} moved ${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}% to ${ccyPrefix}${quote.price.toFixed(2)} (threshold ±${thresholds.stockMovePercent}%).`,
          symbol: sym,
          timestamp: Date.now(),
          acknowledged: false,
          metricValue: `${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}%`,
        });
      }
    }
  }

  // 2. Supply chain route delay & marine/weather threshold alerts
  for (const route of overview.routes) {
    const touchesWatched = route.companySymbols.some((s) => thresholds.watchedSymbols.includes(s));
    if (!touchesWatched) continue;

    const delayTriggered = route.estimatedDelayMin >= thresholds.delayMinutes;
    const windTriggered = route.maxWindGustKmh >= thresholds.windGustKmh;
    const waveTriggered = route.mode === 'maritime' && route.maxWaveHeightM >= thresholds.waveHeightM;

    if (delayTriggered || windTriggered || waveTriggered) {
      const reasons: string[] = [];
      if (delayTriggered) reasons.push(`est. delay +${route.estimatedDelayMin}m`);
      if (windTriggered) reasons.push(`gusts ${route.maxWindGustKmh} km/h`);
      if (waveTriggered) reasons.push(`waves ${route.maxWaveHeightM}m`);

      const severity =
        route.estimatedDelayMin >= thresholds.delayMinutes * 1.4 ||
        route.maxWindGustKmh >= thresholds.windGustKmh * 1.3
          ? 'critical'
          : 'warning';
      const id = `route-${route.id}-${route.estimatedDelayMin}-${Math.round(route.maxWindGustKmh)}`;
      if (!existingIds.has(id)) {
        newAlerts.push({
          id,
          kind: delayTriggered ? 'logistics' : 'weather',
          severity,
          title: `Supply Corridor Alert: ${route.originName} → ${route.destinationName}`,
          detail: `${reasons.join(' · ')}. Impacts ${route.companySymbols.join(', ')}.`,
          routeId: route.id,
          symbol: route.companySymbols[0],
          timestamp: Date.now(),
          acknowledged: false,
          metricValue: delayTriggered ? `+${route.estimatedDelayMin}m` : `${route.maxWindGustKmh} km/h`,
        });
      }
    }
  }

  return newAlerts;
}
