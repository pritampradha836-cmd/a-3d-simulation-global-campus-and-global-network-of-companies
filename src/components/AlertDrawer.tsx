import { X, CheckCircle2, SlidersHorizontal, Globe2 } from 'lucide-react';
import type { SystemAlert } from '../types/global.ts';

interface AlertDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: SystemAlert[];
  onAcknowledgeAlert: (id: string) => void;
  onOpenRules: () => void;
  onInspectAlertIn3D: (alert: SystemAlert) => void;
}

export function AlertDrawer({
  open,
  onClose,
  alerts,
  onAcknowledgeAlert,
  onOpenRules,
  onInspectAlertIn3D,
}: AlertDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-y-0 top-14 right-0 z-40 w-[min(420px,95vw)] bg-[#0B101C] border-l border-slate-800 shadow-2xl flex flex-col">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-white">Live Alert Feed</h3>
          <p className="text-xs text-slate-400">Market moves &amp; route advisories</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRules();
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-200 hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Rules</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts panel"
            className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto meridian-scroll p-4 flex flex-col gap-2.5">
        {alerts.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            All monitored companies and logistics corridors are within your configured thresholds.
          </div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-3 rounded-xl border ${
                alert.acknowledged
                  ? 'bg-slate-900/40 border-slate-800 opacity-65'
                  : alert.severity === 'critical'
                    ? 'bg-rose-500/10 border-rose-500/40'
                    : 'bg-amber-500/10 border-amber-500/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className={alert.severity === 'critical' ? 'text-rose-300 font-semibold' : 'text-amber-300 font-semibold'}>
                  {alert.severity === 'critical' ? 'Critical' : 'Warning'} · {alert.metricValue}
                </span>
                <span className="font-mono-tabular">{new Date(alert.timestamp).toLocaleTimeString()}</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-white">{alert.title}</div>
              <div className="mt-0.5 text-xs text-slate-300">{alert.detail}</div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onInspectAlertIn3D(alert);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-900 border border-slate-700 rounded text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  <Globe2 className="w-3 h-3" />
                  <span>Locate in 3D</span>
                </button>
                {!alert.acknowledged && (
                  <button
                    type="button"
                    onClick={() => onAcknowledgeAlert(alert.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-900 border border-slate-700 rounded text-emerald-300 hover:bg-slate-800 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Acknowledge</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
