import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Newspaper,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { CompanyNewsPayload } from '../types/global.ts';

interface CompanyNewsTickerProps {
  symbol: string;
  companyName: string;
  news: CompanyNewsPayload | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function CompanyNewsTicker({
  symbol,
  companyName,
  news,
  loading,
  error,
  onRefresh,
}: CompanyNewsTickerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const headlines = news?.headlines ?? [];
  const sources = news?.sources ?? [];

  useEffect(() => {
    setActiveIndex(0);
    setExpanded(false);
  }, [symbol, news?.fetchedAt]);

  useEffect(() => {
    if (headlines.length <= 1 || paused || hovered || expanded) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % headlines.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [headlines.length, paused, hovered, expanded]);

  const safeIndex = headlines.length > 0 ? activeIndex % headlines.length : 0;
  const activeItem = headlines[safeIndex];

  return (
    <div
      className="fixed top-14 left-0 right-0 z-20 bg-[#0B101C]/95 border-b border-slate-800 text-xs"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="h-9 px-5 flex items-center justify-between gap-4">
        {/* Left: Symbol & Feed Label */}
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <Newspaper className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-mono-tabular font-semibold text-sky-300">{symbol}</span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">Google Search Financial Wire</span>
        </div>

        {/* Center: Live Cycling Headline / Loading / Error */}
        <div className="flex-1 min-w-0 flex items-center gap-2">
          {loading && !activeItem ? (
            <span className="text-slate-400 truncate">
              Searching live financial headlines for {companyName} ({symbol})...
            </span>
          ) : error ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-amber-300 truncate">{error}</span>
              <button
                type="button"
                onClick={onRefresh}
                className="text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : activeItem ? (
            <div className="flex items-center gap-2 min-w-0 w-full">
              {activeItem.url ? (
                <a
                  href={activeItem.url}
                  target="_blank"
                  rel="noreferrer"
                  title={`${activeItem.headline} — ${activeItem.sourceName}`}
                  className="inline-flex items-center gap-1.5 min-w-0 text-slate-100 hover:text-sky-300 transition-colors"
                >
                  <span className="truncate font-medium">{activeItem.headline}</span>
                  <span className="text-slate-500 shrink-0">·</span>
                  <span className="text-cyan-300/90 text-[11px] whitespace-nowrap shrink-0">
                    {activeItem.sourceName}
                  </span>
                  <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                </a>
              ) : (
                <div className="inline-flex items-center gap-1.5 min-w-0 text-slate-100">
                  <span className="truncate font-medium">{activeItem.headline}</span>
                  <span className="text-slate-500 shrink-0">·</span>
                  <span className="text-cyan-300/90 text-[11px] whitespace-nowrap shrink-0">
                    {activeItem.sourceName}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <span className="text-slate-500 truncate">Waiting for grounded headlines...</span>
          )}
        </div>

        {/* Right: Ticker Navigation, Refresh & Expand Headlines */}
        <div className="flex items-center gap-1.5 shrink-0">
          {headlines.length > 0 && (
            <>
              <span className="hidden md:inline font-mono-tabular text-[11px] text-slate-400 mr-1">
                {safeIndex + 1}/{headlines.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + headlines.length) % headlines.length)}
                aria-label="Previous financial headline"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume ticker rotation' : 'Pause ticker rotation'}
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % headlines.length)}
                aria-label="Next financial headline"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh financial news headlines"
            className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {headlines.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-900 border border-slate-700/80 text-slate-200 hover:border-sky-400 rounded whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>All ({headlines.length})</span>
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Grounded Headlines & Citations Drawer */}
      {expanded && headlines.length > 0 && (
        <div className="border-t border-slate-800 bg-[#0B101C] px-5 py-3 shadow-2xl max-h-72 overflow-y-auto meridian-scroll">
          <div className="max-w-[1380px] mx-auto space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Grounded Google Search Headlines · {companyName} ({symbol})
              </span>
              {news?.fetchedAt && (
                <span className="font-mono-tabular">
                  Updated {new Date(news.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-800/70">
              {headlines.map((item, idx) => (
                <div
                  key={item.id}
                  className={`py-2 flex items-center justify-between gap-4 ${
                    idx === safeIndex ? 'text-white' : 'text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className="text-left text-xs hover:text-sky-300 transition-colors flex-1 min-w-0 cursor-pointer"
                  >
                    <span className="font-mono-tabular text-slate-500 mr-2">{idx + 1}.</span>
                    <span className="font-medium">{item.headline}</span>
                  </button>
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
                    >
                      <span>{item.sourceName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{item.sourceName}</span>
                  )}
                </div>
              ))}
            </div>

            {sources.length > 0 && (
              <div className="pt-2 border-t border-slate-800/70 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                <span className="text-slate-400">Grounded Sources:</span>
                {sources.slice(0, 6).map((src, idx) => {
                  let label = src.title;
                  if (!label) {
                    try {
                      label = new URL(src.url).hostname.replace(/^www\./, '');
                    } catch {
                      label = `Source ${idx + 1}`;
                    }
                  }
                  return (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                    >
                      <span>{label}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
