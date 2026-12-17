import { X } from 'lucide-react';
import type { SystemAlert } from '../types/global.ts';

interface AlertToastsProps {
  toasts: SystemAlert[];
  onDismiss: (id: string) => void;
  onInspect: (alert: SystemAlert) => void;
}

export function AlertToasts({ toasts, onDismiss, onInspect }: AlertToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-[102px] right-4 z-30 flex flex-col gap-2 w-[min(360px,90vw)] pointer-events-none">
      {toasts.slice(0, 3).map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto p-3.5 rounded-xl border shadow-xl bg-[#0B101C]/95 ${
            toast.severity === 'critical' ? 'border-rose-500/60' : 'border-amber-500/60'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div
                className={`text-[11px] font-semibold ${
                  toast.severity === 'critical' ? 'text-rose-300' : 'text-amber-300'
                }`}
              >
                {toast.severity === 'critical' ? 'Critical Threshold Alert' : 'Market / Route Alert'} ·{' '}
                <span className="font-mono-tabular">{toast.metricValue}</span>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-white">{toast.title}</div>
              <div className="mt-0.5 text-[11px] text-slate-300">{toast.detail}</div>
              <button
                type="button"
                onClick={() => {
                  onInspect(toast);
                  onDismiss(toast.id);
                }}
                className="mt-2 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Inspect in 3D Viewport →
              </button>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss toast"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
