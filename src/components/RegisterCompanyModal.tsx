import { useState } from 'react';
import { X, PlusCircle, Loader2 } from 'lucide-react';
import type { MncCatalogEntry } from '../types/global.ts';

interface RegisterCompanyModalProps {
  open: boolean;
  onClose: () => void;
  existingSymbols: string[];
  onRegister: (company: MncCatalogEntry) => void;
}

const PRESET_QUICK_ADDS = [
  { symbol: 'TSLA', name: 'Tesla Inc.', hqCity: 'Austin', sector: 'EV & Energy Manufacturing', employees: 140473, asn: 'AS394161' },
  { symbol: 'META', name: 'Meta Platforms Inc.', hqCity: 'Menlo Park', sector: 'Social & AI Infrastructure', employees: 72404, asn: 'AS32934' },
  { symbol: 'HDB', name: 'HDFC Bank Limited', hqCity: 'Mumbai', sector: 'Banking & Financial Network', employees: 214521, asn: 'AS18101' },
  { symbol: 'TATAMOTORS.NS', name: 'Tata Motors Limited', hqCity: 'Mumbai', sector: 'Automotive & EV Supply Chain', employees: 91496, asn: 'AS45916' },
];

export function RegisterCompanyModal({
  open,
  onClose,
  existingSymbols,
  onRegister,
}: RegisterCompanyModalProps) {
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [hqCity, setHqCity] = useState('');
  const [sector, setSector] = useState('Enterprise Technology & Retail');
  const [productsText, setProductsText] = useState('Cloud Platform, Hardware Devices, Enterprise Support');
  const [employees, setEmployees] = useState('45000');
  const [asn, setAsn] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#0284C7');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleLookupAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSym = symbol.trim().toUpperCase();
    if (!cleanSym) {
      setError('Enter a valid stock ticker symbol (e.g., TSLA, META, HDB, TATAMOTORS.NS).');
      return;
    }
    if (existingSymbols.includes(cleanSym)) {
      setError(`${cleanSym} is already registered in your network.`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/companies/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: cleanSym, hqCity: hqCity.trim() }),
      });
      const json = (await res.json()) as {
        error?: string;
        quote?: { symbol: string };
        geo?: {
          hqCity: string;
          country: string;
          lat: number;
          lon: number;
          timezone: string;
          region: 'USA' | 'India' | 'Europe' | 'Asia-Pacific';
        };
      };

      if (!res.ok || !json.geo) {
        setError(json.error ?? 'Unable to verify ticker on live market feeds.');
        setLoading(false);
        return;
      }

      const displayName = name.trim() || cleanSym.replace(/\.(NS|BO)$/, '');
      const entry: MncCatalogEntry = {
        symbol: cleanSym,
        name: displayName,
        shortName: displayName.split(' ')[0],
        sector: sector.trim() || 'Global Enterprise',
        hqCity: json.geo.hqCity,
        country: json.geo.country,
        region: json.geo.region,
        timezone: json.geo.timezone,
        lat: json.geo.lat,
        lon: json.geo.lon,
        asn: asn.trim().toUpperCase() || (json.geo.region === 'India' ? 'AS45916' : 'AS15169'),
        primaryColor,
        accentColor: '#38BDF8',
        products: productsText
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean),
        retailChannel: `${displayName.split(' ')[0]} Direct & Enterprise Storefront`,
        campusTitle: `${json.geo.hqCity.split(',')[0]} Corporate Campus`,
        wikiTitle: displayName.replace(/\s+/g, '_'),
        employeesReported: Math.max(100, Number(employees) || 25000),
        primaryHubIds: json.geo.region === 'India' ? ['bom', 'sgp', 'fra'] : ['lax', 'mem', 'iad'],
        isCustomRegistered: true,
      };

      onRegister(entry);
      setSymbol('');
      setName('');
      setHqCity('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error verifying company');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-[min(540px,96vw)] bg-[#0B101C] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Register MNC to Live Network</h2>
            <p className="text-xs text-slate-400">
              Verified live via Yahoo Finance, Open-Meteo Geocoding, and RIPEstat BGP
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration dialog"
            className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleLookupAndRegister} className="p-5 space-y-4 text-xs">
          {/* Quick-fill suggestions */}
          <div>
            <div className="text-[11px] text-slate-400 mb-1.5">Quick-fill verified US &amp; Indian MNCs:</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_QUICK_ADDS.filter((p) => !existingSymbols.includes(p.symbol)).map((p) => (
                <button
                  key={p.symbol}
                  type="button"
                  onClick={() => {
                    setSymbol(p.symbol);
                    setName(p.name);
                    setHqCity(p.hqCity);
                    setSector(p.sector);
                    setEmployees(String(p.employees));
                    setAsn(p.asn);
                  }}
                  className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-md text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  {p.name.split(' ')[0]} ({p.symbol})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-slate-300 font-medium">Stock Ticker (Yahoo Finance) *</span>
              <input
                type="text"
                required
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="e.g. TSLA, HDB, TATAMOTORS.NS"
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">Company Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tata Motors Limited"
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">HQ City (for Live Weather &amp; 3D Pin)</span>
              <input
                type="text"
                value={hqCity}
                onChange={(e) => setHqCity(e.target.value)}
                placeholder="e.g. Mumbai, Bengaluru, Austin"
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">Global Workforce Headcount</span>
              <input
                type="number"
                min={100}
                value={employees}
                onChange={(e) => setEmployees(e.target.value)}
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono-tabular focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">Sector</span>
              <input
                type="text"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">Network ASN (Optional)</span>
              <input
                type="text"
                value={asn}
                onChange={(e) => setAsn(e.target.value)}
                placeholder="e.g. AS15169, AS45916"
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono-tabular focus:outline-none focus:border-sky-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="block sm:col-span-3">
              <span className="text-slate-300 font-medium">Flagship Products (comma-separated)</span>
              <input
                type="text"
                value={productsText}
                onChange={(e) => setProductsText(e.target.value)}
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-slate-300 font-medium">Campus Accent</span>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="mt-1 w-full h-9 bg-slate-900 border border-slate-700 rounded-lg cursor-pointer"
              />
            </label>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/50 text-rose-200">{error}</div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-lg hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5" />}
              <span>{loading ? 'Verifying Live Ticker...' : 'Verify & Register Company'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
