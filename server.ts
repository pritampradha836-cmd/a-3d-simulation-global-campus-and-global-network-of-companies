import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { MNC_CATALOG } from './src/data/mncCatalog.ts';
import type {
  AsnNetworkTelemetry,
  CompanyDetailPayload,
  CompanyNewsPayload,
  FxRates,
  GroundedCitation,
  GroundedNewsHeadline,
  IxpNode,
  LiveAircraft,
  LiveNewsAlert,
  LiveStockQuote,
  LogisticsHub,
  MncCatalogEntry,
  OverviewPayload,
  RouteHealth,
  SparkPoint,
  SupplyChainRoute,
  WeatherTelemetry,
} from './src/types/global.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

interface HubDefinition {
  id: string;
  name: string;
  kind: 'port' | 'air' | 'canal' | 'ixp';
  country: string;
  lat: number;
  lon: number;
  isMaritime: boolean;
}

const LOGISTICS_HUBS: HubDefinition[] = [
  { id: 'sha', name: 'Port of Shanghai', kind: 'port', country: 'China', lat: 31.2304, lon: 121.4737, isMaritime: true },
  { id: 'sgp', name: 'Port of Singapore & Equinix IX', kind: 'port', country: 'Singapore', lat: 1.2644, lon: 103.822, isMaritime: true },
  { id: 'lax', name: 'Port of Los Angeles', kind: 'port', country: 'United States', lat: 33.7405, lon: -118.272, isMaritime: true },
  { id: 'rtm', name: 'Port of Rotterdam', kind: 'port', country: 'Netherlands', lat: 51.9244, lon: 4.4777, isMaritime: true },
  { id: 'suez', name: 'Suez Canal Transit', kind: 'canal', country: 'Egypt', lat: 30.5852, lon: 32.2654, isMaritime: true },
  { id: 'pan', name: 'Panama Canal Locks', kind: 'canal', country: 'Panama', lat: 9.08, lon: -79.68, isMaritime: true },
  { id: 'mem', name: 'Memphis Air Cargo SuperHub', kind: 'air', country: 'United States', lat: 35.0424, lon: -89.9767, isMaritime: false },
  { id: 'fra', name: 'Frankfurt Cargo & DE-CIX', kind: 'air', country: 'Germany', lat: 50.0379, lon: 8.5622, isMaritime: false },
  { id: 'tyo', name: 'Tokyo Bay Terminal', kind: 'port', country: 'Japan', lat: 35.6162, lon: 139.7764, isMaritime: true },
  { id: 'hkg', name: 'Hong Kong Container Port', kind: 'port', country: 'Hong Kong', lat: 22.3338, lon: 114.119, isMaritime: true },
  { id: 'bom', name: 'Mumbai Nhava Sheva & NIXI IX', kind: 'ixp', country: 'India', lat: 18.9499, lon: 72.9512, isMaritime: true },
  { id: 'iad', name: 'Equinix Ashburn US-East IX', kind: 'ixp', country: 'United States', lat: 39.0438, lon: -77.4874, isMaritime: false },
  { id: 'sjc', name: 'Equinix Silicon Valley IX', kind: 'ixp', country: 'United States', lat: 37.3382, lon: -121.8863, isMaritime: false },
];

interface RouteDefinition {
  id: string;
  name: string;
  mode: 'maritime' | 'air' | 'data';
  companySymbols: string[];
  originName: string;
  originLat: number;
  originLon: number;
  destinationName: string;
  destinationLat: number;
  destinationLon: number;
  hubIds: string[];
  baselineHours: number;
  capacityGbps?: number;
}

const ROUTE_DEFINITIONS: RouteDefinition[] = [
  {
    id: 'transpacific-shanghai-lax',
    name: 'East China Sea → Los Angeles Retail Corridor',
    mode: 'maritime',
    companySymbols: ['WMT', 'BABA', 'AAPL', 'AMZN'],
    originName: 'Port of Shanghai',
    originLat: 31.2304,
    originLon: 121.4737,
    destinationName: 'Port of Los Angeles',
    destinationLat: 33.7405,
    destinationLon: -118.272,
    hubIds: ['sha', 'lax'],
    baselineHours: 312,
  },
  {
    id: 'asia-europe-suez',
    name: 'Singapore → Suez → Rotterdam Trunk',
    mode: 'maritime',
    companySymbols: ['BABA', 'SAP', 'AMZN', 'RELIANCE.NS'],
    originName: 'Port of Singapore',
    originLat: 1.2644,
    originLon: 103.822,
    destinationName: 'Port of Rotterdam',
    destinationLat: 51.9244,
    destinationLon: 4.4777,
    hubIds: ['sgp', 'suez', 'rtm'],
    baselineHours: 480,
  },
  {
    id: 'mumbai-rotterdam-sea',
    name: 'Mumbai Nhava Sheva → Suez → Rotterdam Trade Lane',
    mode: 'maritime',
    companySymbols: ['RELIANCE.NS', 'TCS.NS', 'SAP'],
    originName: 'Mumbai Nhava Sheva',
    originLat: 18.9499,
    originLon: 72.9512,
    destinationName: 'Port of Rotterdam',
    destinationLat: 51.9244,
    destinationLon: 4.4777,
    hubIds: ['bom', 'suez', 'rtm'],
    baselineHours: 390,
  },
  {
    id: 'tokyo-pacific-auto',
    name: 'Tokyo Bay → Long Beach Automotive & Tech',
    mode: 'maritime',
    companySymbols: ['TM', 'MSFT', 'GOOGL', 'NVDA'],
    originName: 'Tokyo Bay Terminal',
    originLat: 35.6162,
    originLon: 139.7764,
    destinationName: 'Port of Los Angeles',
    destinationLat: 33.7405,
    destinationLon: -118.272,
    hubIds: ['tyo', 'lax'],
    baselineHours: 264,
  },
  {
    id: 'panama-atlantic-retail',
    name: 'Panama Canal → US Gulf & Walmart Distribution',
    mode: 'maritime',
    companySymbols: ['WMT', 'ORCL', 'TM'],
    originName: 'Panama Canal Locks',
    originLat: 9.08,
    originLon: -79.68,
    destinationName: 'Bentonville Supply Depot',
    destinationLat: 36.3659,
    destinationLon: -94.2175,
    hubIds: ['pan', 'mem'],
    baselineHours: 140,
  },
  {
    id: 'mem-fra-air-express',
    name: 'Memphis FedEx SuperHub → Frankfurt Air Express',
    mode: 'air',
    companySymbols: ['FDX', 'IBM', 'AMZN', 'SAP', 'ORCL'],
    originName: 'Memphis Air Cargo SuperHub',
    originLat: 35.0424,
    originLon: -89.9767,
    destinationName: 'Frankfurt Cargo City',
    destinationLat: 50.0379,
    destinationLon: 8.5622,
    hubIds: ['mem', 'fra'],
    baselineHours: 9,
  },
  {
    id: 'sha-mem-air-freight',
    name: 'Shanghai → Memphis Silicon & Hardware Airlift',
    mode: 'air',
    companySymbols: ['FDX', 'AAPL', 'NVDA', 'GOOGL', 'MSFT', 'WMT'],
    originName: 'Port of Shanghai',
    originLat: 31.2304,
    originLon: 121.4737,
    destinationName: 'Memphis Air Cargo SuperHub',
    destinationLat: 35.0424,
    destinationLon: -89.9767,
    hubIds: ['sha', 'mem'],
    baselineHours: 15,
  },
  {
    id: 'blr-fra-air-tech',
    name: 'Bengaluru → Frankfurt Enterprise Delivery Airlink',
    mode: 'air',
    companySymbols: ['INFY', 'WIT', 'TCS.NS', 'SAP'],
    originName: 'Bengaluru Kempegowda Cargo',
    originLat: 13.1986,
    originLon: 77.7066,
    destinationName: 'Frankfurt Cargo City',
    destinationLat: 50.0379,
    destinationLon: 8.5622,
    hubIds: ['bom', 'fra'],
    baselineHours: 10,
  },
  // Global Submarine & IXP Optical Data Network Trunks
  {
    id: 'data-us-east-frankfurt',
    name: 'Transatlantic Fiber · Ashburn IX ↔ Frankfurt DE-CIX',
    mode: 'data',
    companySymbols: ['GOOGL', 'MSFT', 'IBM', 'CSCO', 'ORCL', 'SAP'],
    originName: 'Equinix Ashburn (US-East)',
    originLat: 39.0438,
    originLon: -77.4874,
    destinationName: 'DE-CIX Frankfurt',
    destinationLat: 50.1109,
    destinationLon: 8.6821,
    hubIds: ['iad', 'fra'],
    baselineHours: 1,
    capacityGbps: 4800,
  },
  {
    id: 'data-silicon-valley-tokyo',
    name: 'Transpacific Subsea Cable · Silicon Valley ↔ Tokyo',
    mode: 'data',
    companySymbols: ['NVDA', 'CSCO', 'GOOGL', 'MSFT', 'AAPL', 'TM'],
    originName: 'Equinix Silicon Valley',
    originLat: 37.3382,
    originLon: -121.8863,
    destinationName: 'Tokyo JPIX Core',
    destinationLat: 35.6762,
    destinationLon: 139.6503,
    hubIds: ['sjc', 'tyo'],
    baselineHours: 1,
    capacityGbps: 6400,
  },
  {
    id: 'data-mumbai-singapore',
    name: 'Bay of Bengal Optical Ring · Mumbai ↔ Singapore IX',
    mode: 'data',
    companySymbols: ['TCS.NS', 'RELIANCE.NS', 'INFY', 'WIT', 'HCLTECH.NS', 'BABA'],
    originName: 'Mumbai NIXI / Jio Gateway',
    originLat: 19.076,
    originLon: 72.8777,
    destinationName: 'Equinix Singapore IX',
    destinationLat: 1.2644,
    destinationLon: 103.822,
    hubIds: ['bom', 'sgp'],
    baselineHours: 1,
    capacityGbps: 3600,
  },
  {
    id: 'data-mumbai-frankfurt',
    name: 'IMEWE Subsea Fiber · Mumbai ↔ Frankfurt DE-CIX',
    mode: 'data',
    companySymbols: ['TCS.NS', 'INFY', 'WIT', 'RELIANCE.NS', 'HCLTECH.NS', 'SAP'],
    originName: 'Mumbai Subsea Landing',
    originLat: 19.076,
    originLon: 72.8777,
    destinationName: 'DE-CIX Frankfurt',
    destinationLat: 50.1109,
    destinationLon: 8.6821,
    hubIds: ['bom', 'suez', 'fra'],
    baselineHours: 1,
    capacityGbps: 3200,
  },
];

const IXP_COORDS: Record<number, { lat: number; lon: number }> = {
  1: { lat: 39.0438, lon: -77.4874 }, // Equinix Ashburn
  5: { lat: 37.3382, lon: -121.8863 }, // Equinix San Jose
  13: { lat: 1.2903, lon: 103.8519 }, // Equinix Singapore
  26: { lat: 47.6062, lon: -122.3321 }, // SIX Seattle
  31: { lat: 50.1109, lon: 8.6821 }, // DE-CIX Frankfurt
  56: { lat: 51.5074, lon: -0.1278 }, // LINX LON1
  142: { lat: 35.6762, lon: 139.6503 }, // JPIX Tokyo
  272: { lat: 19.076, lon: 72.8777 }, // Mumbai IX
};

const OVERVIEW_CACHE_TTL_MS = 35_000;
const AVIATION_CACHE_TTL_MS = 45_000;
const NEWS_CACHE_TTL_MS = 180_000;
const NETWORK_CACHE_TTL_MS = 300_000;

let cachedFlights: LiveAircraft[] = [];
let cachedFlightsAt = 0;
let cachedNews: LiveNewsAlert[] = [];
let cachedNewsAt = 0;
let cachedFx: FxRates | null = null;
let cachedIxps: IxpNode[] = [];
let cachedIxpsAt = 0;
const asnCache = new Map<string, { at: number; data: AsnNetworkTelemetry }>();
const quoteCache = new Map<string, { at: number; data: LiveStockQuote }>();
const companyCache = new Map<string, { at: number; data: CompanyDetailPayload }>();
const companyNewsCache = new Map<string, { at: number; data: CompanyNewsPayload }>();
const COMPANY_NEWS_TTL_MS = 240_000;

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server for live Google Search grounding.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

function sourceLabelFromUrl(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./, '');
    return host;
  } catch {
    return 'Google Search';
  }
}

async function fetchCompanyFinancialNews(
  symbol: string,
  companyName: string,
  country?: string,
  forceRefresh = false,
): Promise<CompanyNewsPayload> {
  const upper = symbol.toUpperCase();
  const cached = companyNewsCache.get(upper);
  if (!forceRefresh && cached && Date.now() - cached.at < COMPANY_NEWS_TTL_MS) {
    return cached.data;
  }

  const ai = getGeminiClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'You are a financial market newswire editor. Use Google Search to locate the 5 most recent, real-world financial, stock, earnings, or corporate news headlines for the requested company. Output ONLY 5 numbered lines (1. to 5.), one concise headline per line (max 115 characters, plain text, no markdown asterisks or bolding), ending with the publisher name in parentheses e.g. "(Reuters)".',
    input: `Latest financial, stock market, and earnings news headlines for ${companyName} (ticker ${upper}${country ? `, ${country}` : ''}) as of ${todayIso}.`,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const sourcesByUrl = new Map<string, GroundedCitation>();
  const annotatedSpans: Array<{ url: string; title?: string; textFragment: string }> = [];
  const searchQueries: string[] = [];
  const fallbackTextParts: string[] = [];

  for (const step of interaction.steps ?? []) {
    if (step.type === 'google_search_call') {
      const args = (step as { arguments?: { queries?: unknown } }).arguments;
      if (args && Array.isArray(args.queries)) {
        for (const q of args.queries) {
          if (typeof q === 'string' && q.trim()) searchQueries.push(q.trim());
        }
      }
    } else if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          const blockText = typeof block.text === 'string' ? block.text : '';
          if (blockText) fallbackTextParts.push(blockText);
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              if (!sourcesByUrl.has(ann.url)) {
                sourcesByUrl.set(ann.url, { url: ann.url, title: ann.title });
              }
              const spanAnn = ann as { start_index?: number; end_index?: number };
              const fragment =
                typeof spanAnn.start_index === 'number' &&
                typeof spanAnn.end_index === 'number' &&
                blockText
                  ? blockText.slice(spanAnn.start_index, spanAnn.end_index)
                  : '';
              annotatedSpans.push({
                url: ann.url,
                title: ann.title,
                textFragment: fragment,
              });
            }
          }
        }
      }
    }
  }

  const rawText = (interaction.output_text ?? '').trim() || fallbackTextParts.join('\n').trim();
  if (!rawText) {
    const err = new Error(`Google Search grounding returned no headlines for ${upper}.`);
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }

  const sources = Array.from(sourcesByUrl.values());
  const rawLines = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 10 && !/^(here are|latest|below are|note:)/i.test(line));

  const headlines: GroundedNewsHeadline[] = [];
  rawLines.slice(0, 6).forEach((rawLine, idx) => {
    const cleaned = rawLine
      .replace(/^\d+[\).\]]\s*/, '')
      .replace(/^[-•*]\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/\[[\d,\s]+\]/g, '')
      .trim();

    if (!cleaned) return;

    let headlineText = cleaned;
    let extractedSource = '';

    const parenMatch = /\(([^()]{2,40})\)\s*$/.exec(cleaned);
    if (parenMatch) {
      extractedSource = parenMatch[1].trim();
      headlineText = cleaned.slice(0, parenMatch.index).trim();
    } else {
      const dashMatch = /\s+[—–-]\s+([A-Za-z0-9 .&'-]{2,36})$/.exec(cleaned);
      if (dashMatch) {
        extractedSource = dashMatch[1].trim();
        headlineText = cleaned.slice(0, dashMatch.index).trim();
      }
    }

    const lowerHeadline = headlineText.toLowerCase();
    const matchedSpan =
      annotatedSpans.find(
        (sp) =>
          sp.textFragment.trim().length > 8 &&
          (lowerHeadline.includes(sp.textFragment.trim().toLowerCase()) ||
            sp.textFragment.toLowerCase().includes(lowerHeadline.slice(0, 28))),
      ) ??
      (extractedSource
        ? annotatedSpans.find(
            (sp) =>
              (sp.title ?? '').toLowerCase().includes(extractedSource.toLowerCase()) ||
              sourceLabelFromUrl(sp.url).toLowerCase().includes(extractedSource.toLowerCase()),
          )
        : undefined) ??
      (sources.length > 0 ? { url: sources[idx % sources.length].url, title: sources[idx % sources.length].title } : undefined);

    const url = matchedSpan?.url ?? '';
    const sourceName =
      extractedSource || (matchedSpan?.title ? matchedSpan.title : url ? sourceLabelFromUrl(url) : 'Google Search');

    headlines.push({
      id: `${upper}-news-${idx}-${Date.now()}`,
      headline: headlineText,
      sourceName,
      url,
    });
  });

  if (headlines.length === 0) {
    const err = new Error(`Unable to parse financial headlines for ${upper}.`);
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }

  const payload: CompanyNewsPayload = {
    symbol: upper,
    companyName,
    fetchedAt: Date.now(),
    headlines,
    sources,
    searchQueries,
  };
  companyNewsCache.set(upper, { at: Date.now(), data: payload });
  return payload;
}

function decodeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Fog / Low Visibility';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Heavy Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable Clouds';
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchYahooQuote(symbol: string, force = false): Promise<LiveStockQuote | null> {
  const cached = quoteCache.get(symbol);
  if (!force && cached && Date.now() - cached.at < OVERVIEW_CACHE_TTL_MS) {
    return cached.data;
  }

  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=1d`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MeridianGlobal/1.0)' },
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: Record<string, unknown>;
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
        };
      };
      const result = json.chart?.result?.[0];
      if (!result?.meta) continue;
      const meta = result.meta;
      const price = Number(meta.regularMarketPrice ?? 0);
      const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
      if (!Number.isFinite(price) || price <= 0) continue;

      const timestamps = result.timestamp ?? [];
      const closes = result.indicators?.quote?.[0]?.close ?? [];
      const volumes = result.indicators?.quote?.[0]?.volume ?? [];
      const sparkline: SparkPoint[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const c = closes[i];
        if (typeof c === 'number' && Number.isFinite(c)) {
          sparkline.push({
            time: timestamps[i] * 1000,
            price: Number(c.toFixed(2)),
            volume: typeof volumes[i] === 'number' && Number.isFinite(volumes[i]) ? Number(volumes[i]) : 0,
          });
        }
      }

      const change = Number((price - prevClose).toFixed(2));
      const changePercent = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;

      const quote: LiveStockQuote = {
        symbol,
        price: Number(price.toFixed(2)),
        previousClose: Number(prevClose.toFixed(2)),
        change,
        changePercent,
        dayHigh: Number(meta.regularMarketDayHigh ?? price),
        dayLow: Number(meta.regularMarketDayLow ?? price),
        volume: Number(meta.regularMarketVolume ?? 0),
        currency: String(meta.currency ?? 'USD'),
        exchange: String(meta.fullExchangeName ?? meta.exchangeName ?? 'US'),
        marketState: String(meta.marketState ?? 'REGULAR'),
        updatedAt: Date.now(),
        sparkline,
        source: 'Yahoo Finance Live',
      };
      quoteCache.set(symbol, { at: Date.now(), data: quote });
      return quote;
    } catch {
      // try next host
    }
  }
  return cached?.data ?? null;
}

async function fetchAllWeatherAndMarine(companies: MncCatalogEntry[]): Promise<{
  hqWeather: Record<string, WeatherTelemetry>;
  hubWeather: Record<string, WeatherTelemetry>;
}> {
  const allCoords = [
    ...companies.map((c) => ({ key: `hq:${c.symbol}`, lat: c.lat, lon: c.lon })),
    ...LOGISTICS_HUBS.map((h) => ({ key: `hub:${h.id}`, lat: h.lat, lon: h.lon })),
  ];
  const lats = allCoords.map((p) => p.lat.toFixed(4)).join(',');
  const lons = allCoords.map((p) => p.lon.toFixed(4)).join(',');

  const hqWeather: Record<string, WeatherTelemetry> = {};
  const hubWeather: Record<string, WeatherTelemetry> = {};

  try {
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation,weather_code`;
    const res = await fetch(weatherUrl, { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        current?: {
          temperature_2m?: number;
          wind_speed_10m?: number;
          wind_gusts_10m?: number;
          precipitation?: number;
          weather_code?: number;
        };
      }>;
      const list = Array.isArray(data) ? data : [data];
      allCoords.forEach((coord, idx) => {
        const cur = list[idx]?.current;
        const code = Number(cur?.weather_code ?? 0);
        const entry: WeatherTelemetry = {
          temperatureC: Number(cur?.temperature_2m ?? 18),
          windSpeedKmh: Number(cur?.wind_speed_10m ?? 10),
          windGustsKmh: Number(cur?.wind_gusts_10m ?? 15),
          precipitationMm: Number(cur?.precipitation ?? 0),
          weatherCode: code,
          conditionLabel: decodeWmoCode(code),
        };
        if (coord.key.startsWith('hq:')) {
          hqWeather[coord.key.slice(3)] = entry;
        } else {
          hubWeather[coord.key.slice(4)] = entry;
        }
      });
    }
  } catch {
    // non-fatal
  }

  const marineHubs = LOGISTICS_HUBS.filter((h) => h.isMaritime);
  try {
    const mLats = marineHubs.map((h) => h.lat.toFixed(4)).join(',');
    const mLons = marineHubs.map((h) => h.lon.toFixed(4)).join(',');
    const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${mLats}&longitude=${mLons}&current=wave_height,wave_period`;
    const mRes = await fetch(marineUrl, { signal: AbortSignal.timeout(7000) });
    if (mRes.ok) {
      const mData = (await mRes.json()) as Array<{
        current?: {
          wave_height?: number | null;
          wave_period?: number | null;
        };
      }>;
      const mList = Array.isArray(mData) ? mData : [mData];
      marineHubs.forEach((hub, idx) => {
        const cur = mList[idx]?.current;
        if (hubWeather[hub.id] && cur) {
          if (typeof cur.wave_height === 'number' && Number.isFinite(cur.wave_height)) {
            hubWeather[hub.id].waveHeightM = Number(cur.wave_height.toFixed(2));
          }
          if (typeof cur.wave_period === 'number' && Number.isFinite(cur.wave_period)) {
            hubWeather[hub.id].wavePeriodS = Number(cur.wave_period.toFixed(1));
          }
        }
      });
    }
  } catch {
    // non-fatal
  }

  return { hqWeather, hubWeather };
}

async function fetchFxRates(): Promise<FxRates> {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,CNY,JPY,GBP,INR', {
      headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const json = (await res.json()) as FxRates;
      if (json?.rates && Object.keys(json.rates).length > 0) {
        cachedFx = json;
        return json;
      }
    }
  } catch {
    // fallback to cached FX
  }
  return (
    cachedFx ?? {
      base: 'USD',
      date: new Date().toISOString().slice(0, 10),
      rates: {},
    }
  );
}

async function fetchAsnTelemetry(companies: MncCatalogEntry[]): Promise<Record<string, AsnNetworkTelemetry>> {
  const result: Record<string, AsnNetworkTelemetry> = {};

  await Promise.all(
    companies.map(async (c) => {
      if (!c.asn) return;
      const cached = asnCache.get(c.asn);
      if (cached && Date.now() - cached.at < NETWORK_CACHE_TTL_MS) {
        result[c.symbol] = { ...cached.data, symbol: c.symbol };
        return;
      }

      try {
        const res = await fetch(
          `https://stat.ripe.net/data/routing-status/data.json?resource=${encodeURIComponent(c.asn)}`,
          {
            headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
            signal: AbortSignal.timeout(5500),
          },
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: {
            announced_space?: {
              v4?: { prefixes?: number };
              v6?: { prefixes?: number };
            };
            visibility?: {
              v4?: { ris_peers_seeing?: number; total_ris_peers?: number };
            };
          };
        };
        const v4 = Number(json.data?.announced_space?.v4?.prefixes ?? 0);
        const v6 = Number(json.data?.announced_space?.v6?.prefixes ?? 0);
        const seeing = Number(json.data?.visibility?.v4?.ris_peers_seeing ?? 0);
        const total = Number(json.data?.visibility?.v4?.total_ris_peers ?? 0);
        const visibilityPct = total > 0 ? Number(((seeing / total) * 100).toFixed(1)) : 0;

        const entry: AsnNetworkTelemetry = {
          symbol: c.symbol,
          asn: c.asn,
          v4Prefixes: v4,
          v6Prefixes: v6,
          risPeersSeeing: seeing,
          totalRisPeers: total,
          visibilityPct,
        };
        asnCache.set(c.asn, { at: Date.now(), data: entry });
        result[c.symbol] = entry;
      } catch {
        if (cached) {
          result[c.symbol] = { ...cached.data, symbol: c.symbol };
        }
      }
    }),
  );

  return result;
}

async function fetchGlobalIxps(): Promise<IxpNode[]> {
  if (Date.now() - cachedIxpsAt < NETWORK_CACHE_TTL_MS && cachedIxps.length > 0) {
    return cachedIxps;
  }
  try {
    const ids = Object.keys(IXP_COORDS).join(',');
    const res = await fetch(`https://www.peeringdb.com/api/ix?id__in=${ids}`, {
      headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{
          id?: number;
          name?: string;
          city?: string;
          country?: string;
          net_count?: number;
        }>;
      };
      const mapped: IxpNode[] = (json.data ?? [])
        .filter((x) => typeof x.id === 'number' && IXP_COORDS[x.id])
        .map((x) => {
          const coord = IXP_COORDS[x.id!];
          return {
            id: x.id!,
            name: String(x.name ?? 'IXP'),
            city: String(x.city ?? ''),
            country: String(x.country ?? ''),
            lat: coord.lat,
            lon: coord.lon,
            netCount: Number(x.net_count ?? 0),
          };
        });
      if (mapped.length > 0) {
        cachedIxps = mapped;
        cachedIxpsAt = Date.now();
      }
    }
  } catch {
    // retain previous cachedIxps
  }
  return cachedIxps;
}

async function fetchLiveAviation(): Promise<LiveAircraft[]> {
  if (Date.now() - cachedFlightsAt < AVIATION_CACHE_TTL_MS && cachedFlights.length > 0) {
    return cachedFlights;
  }

  const queries = [
    { name: 'Memphis Cargo', lat: 35.04, lon: -89.97, dist: 160 },
    { name: 'Frankfurt Cargo', lat: 50.03, lon: 8.56, dist: 160 },
    { name: 'Los Angeles Gateway', lat: 33.94, lon: -118.4, dist: 150 },
    { name: 'Mumbai / Bengaluru Air', lat: 19.09, lon: 72.87, dist: 200 },
  ];

  const results = await Promise.all(
    queries.map(async (q) => {
      try {
        const res = await fetch(`https://api.adsb.lol/v2/lat/${q.lat}/lon/${q.lon}/dist/${q.dist}`, {
          headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
          signal: AbortSignal.timeout(5500),
        });
        if (!res.ok) return [] as LiveAircraft[];
        const data = (await res.json()) as {
          ac?: Array<{
            hex?: string;
            flight?: string;
            t?: string;
            r?: string;
            lat?: number;
            lon?: number;
            alt_baro?: number | string;
            gs?: number;
            track?: number;
          }>;
        };
        return (data.ac ?? [])
          .filter(
            (a) =>
              typeof a.lat === 'number' &&
              typeof a.lon === 'number' &&
              typeof a.flight === 'string' &&
              a.flight.trim().length > 0 &&
              a.alt_baro !== 'ground',
          )
          .slice(0, 12)
          .map((a) => ({
            hex: String(a.hex ?? ''),
            callsign: String(a.flight ?? '').trim(),
            aircraftType: String(a.t ?? 'CARGO'),
            registration: String(a.r ?? ''),
            lat: Number(a.lat),
            lon: Number(a.lon),
            altitudeFt: typeof a.alt_baro === 'number' ? Math.round(a.alt_baro) : 32000,
            speedKnots: typeof a.gs === 'number' ? Math.round(a.gs) : 440,
            trackDeg: typeof a.track === 'number' ? Math.round(a.track) : 0,
            corridorHub: q.name,
          }));
      } catch {
        return [] as LiveAircraft[];
      }
    }),
  );

  const merged = results.flat();
  if (merged.length > 0) {
    cachedFlights = merged;
    cachedFlightsAt = Date.now();
  }
  return cachedFlights;
}

function decodeXmlEntities(text: string): string {
  return text
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'");
}

async function fetchLiveNews(): Promise<LiveNewsAlert[]> {
  if (Date.now() - cachedNewsAt < NEWS_CACHE_TTL_MS && cachedNews.length > 0) {
    return cachedNews;
  }

  try {
    const url =
      'https://news.google.com/rss/search?q=(supply+chain+OR+shipping+port+OR+semiconductor+OR+subsea+cable+OR+freight)+when:3d&hl=en-US&gl=US&ceid=US:en';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return cachedNews;
    const xml = await res.text();
    const items: LiveNewsAlert[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null && items.length < 10) {
      const block = match[1];
      const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(block);
      const linkMatch = /<link>([\s\S]*?)<\/link>/.exec(block);
      const pubMatch = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block);
      const sourceMatch = /<source[^>]*>([\s\S]*?)<\/source>/.exec(block);
      if (titleMatch?.[1]) {
        const cleanTitle = decodeXmlEntities(titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim());
        const source = sourceMatch?.[1] ? decodeXmlEntities(sourceMatch[1].trim()) : 'Global Wire';
        items.push({
          id: `news-${items.length}-${Date.now()}`,
          title: cleanTitle,
          source,
          publishedAt: pubMatch?.[1]?.trim() ?? new Date().toUTCString(),
          link: linkMatch?.[1]?.trim() ?? '',
          category: /stock|market|earnings|nasdaq|nyse|nse/i.test(cleanTitle) ? 'market' : 'supply-chain',
        });
      }
    }
    if (items.length > 0) {
      cachedNews = items;
      cachedNewsAt = Date.now();
    }
  } catch {
    // keep cached
  }
  return cachedNews;
}

function evaluateHubHealth(weather: WeatherTelemetry): RouteHealth {
  if (
    weather.windGustsKmh >= 50 ||
    weather.weatherCode >= 80 ||
    (weather.waveHeightM !== undefined && weather.waveHeightM >= 2.8)
  ) {
    return 'delayed';
  }
  if (
    weather.windGustsKmh >= 34 ||
    weather.precipitationMm >= 1.5 ||
    weather.weatherCode >= 51 ||
    (weather.waveHeightM !== undefined && weather.waveHeightM >= 1.8)
  ) {
    return 'caution';
  }
  return 'nominal';
}

function buildRoutes(hubMap: Map<string, LogisticsHub>, flights: LiveAircraft[]): SupplyChainRoute[] {
  return ROUTE_DEFINITIONS.map((def) => {
    const linkedHubs = def.hubIds.map((id) => hubMap.get(id)).filter((h): h is LogisticsHub => Boolean(h));
    let maxWind = 0;
    let maxWave = 0;
    const reasons: string[] = [];

    for (const hub of linkedHubs) {
      maxWind = Math.max(maxWind, hub.weather.windGustsKmh);
      if (hub.weather.waveHeightM !== undefined) {
        maxWave = Math.max(maxWave, hub.weather.waveHeightM);
      }
      if (hub.status === 'delayed') {
        reasons.push(`${hub.name}: ${hub.weather.conditionLabel} (${hub.weather.windGustsKmh.toFixed(0)} km/h gusts)`);
      } else if (hub.status === 'caution') {
        reasons.push(`${hub.name}: ${hub.weather.conditionLabel}`);
      }
    }

    let delayMin = 0;
    if (def.mode === 'maritime') {
      if (maxWave >= 2.8) delayMin += Math.round((maxWave - 1.5) * 45);
      else if (maxWave >= 1.8) delayMin += Math.round((maxWave - 1.4) * 20);
      if (maxWind >= 45) delayMin += Math.round((maxWind - 30) * 1.6);
      else if (maxWind >= 32) delayMin += Math.round((maxWind - 28) * 1.1);
    } else if (def.mode === 'air') {
      if (maxWind >= 48) delayMin += Math.round((maxWind - 35) * 2.2);
      else if (maxWind >= 34) delayMin += Math.round((maxWind - 30) * 1.1);
    } else {
      // Subsea/IXP data trunks are storm-resistant unless severe coastal hurricane gusts
      if (maxWind >= 65) delayMin += 8;
    }

    const stormHub = linkedHubs.find((h) => h.weather.weatherCode >= 61);
    if (stormHub && def.mode !== 'data') {
      delayMin += def.mode === 'air' ? 22 : 35;
    }

    const status: RouteHealth = delayMin >= 45 ? 'delayed' : delayMin >= 15 ? 'caution' : 'nominal';
    const nearbyFlights = flights.filter((f) => {
      const dOrigin = haversineKm(f.lat, f.lon, def.originLat, def.originLon);
      const dDest = haversineKm(f.lat, f.lon, def.destinationLat, def.destinationLon);
      return dOrigin < 450 || dDest < 450;
    }).length;

    return {
      id: def.id,
      name: def.name,
      mode: def.mode,
      companySymbols: def.companySymbols,
      originName: def.originName,
      originLat: def.originLat,
      originLon: def.originLon,
      destinationName: def.destinationName,
      destinationLat: def.destinationLat,
      destinationLon: def.destinationLon,
      hubIds: def.hubIds,
      distanceKm: haversineKm(def.originLat, def.originLon, def.destinationLat, def.destinationLon),
      baselineHours: def.baselineHours,
      estimatedDelayMin: delayMin,
      status,
      delayReason:
        def.mode === 'data'
          ? `${def.capacityGbps ?? 3200} Gbps optical trunk · BGP active`
          : reasons.length > 0
            ? reasons.join(' · ')
            : 'Clear corridor telemetry',
      maxWindGustKmh: Number(maxWind.toFixed(1)),
      maxWaveHeightM: Number(maxWave.toFixed(2)),
      activeFlightsNearby: nearbyFlights,
      capacityGbps: def.capacityGbps,
    };
  });
}

async function buildOverview(customCompanies: MncCatalogEntry[] = [], forceRefresh = false): Promise<OverviewPayload> {
  const mergedMap = new Map<string, MncCatalogEntry>();
  for (const c of MNC_CATALOG) mergedMap.set(c.symbol, c);
  for (const c of customCompanies) {
    if (c && typeof c.symbol === 'string' && c.symbol.trim()) {
      mergedMap.set(c.symbol.toUpperCase(), { ...c, symbol: c.symbol.toUpperCase() });
    }
  }
  const allCompanies = Array.from(mergedMap.values());

  const [quoteList, weatherBundle, fx, flights, news, asnTelemetry, ixps] = await Promise.all([
    Promise.all(allCompanies.map((c) => fetchYahooQuote(c.symbol, forceRefresh))),
    fetchAllWeatherAndMarine(allCompanies),
    fetchFxRates(),
    fetchLiveAviation(),
    fetchLiveNews(),
    fetchAsnTelemetry(allCompanies),
    fetchGlobalIxps(),
  ]);

  const quotes: Record<string, LiveStockQuote> = {};
  quoteList.forEach((q, i) => {
    const sym = allCompanies[i].symbol;
    if (q) quotes[sym] = q;
  });

  const hubs: LogisticsHub[] = LOGISTICS_HUBS.map((def) => {
    const weather: WeatherTelemetry = weatherBundle.hubWeather[def.id] ?? {
      temperatureC: 18,
      windSpeedKmh: 12,
      windGustsKmh: 18,
      precipitationMm: 0,
      weatherCode: 0,
      conditionLabel: 'Clear Sky',
    };
    const matchingIxp = ixps.find((ix) => haversineKm(ix.lat, ix.lon, def.lat, def.lon) < 80);
    return {
      id: def.id,
      name: def.name,
      kind: def.kind,
      country: def.country,
      lat: def.lat,
      lon: def.lon,
      weather,
      status: evaluateHubHealth(weather),
      peeringNetworks: matchingIxp?.netCount,
    };
  });

  const hubMap = new Map(hubs.map((h) => [h.id, h]));
  const routes = buildRoutes(hubMap, flights);

  return {
    fetchedAt: Date.now(),
    quotes,
    fx,
    hqWeather: weatherBundle.hqWeather,
    hubs,
    routes,
    flights,
    news,
    asnTelemetry,
    ixps,
    sources: {
      markets: 'Yahoo Finance v8 Live Chart',
      weather: 'Open-Meteo Meteorological Forecast',
      marine: 'Open-Meteo Marine Wave API',
      aviation: 'ADSB.lol Live ADS-B Radar',
      fx: 'Frankfurter ECB Exchange Rates',
      news: 'Google News Supply Chain RSS',
      network: 'RIPEstat BGP & PeeringDB IXPs',
    },
  };
}

function getLocalWorkforceAndRetailPhase(timezone: string): {
  localTimeFormatted: string;
  localHour: number;
  workforcePhase: CompanyDetailPayload['workforcePhase'];
  retailPhase: CompanyDetailPayload['retailPhase'];
} {
  const now = new Date();
  let formatted = '';
  let localHour = 12;
  try {
    formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      hour12: false,
    }).format(now);
    localHour = Number(hourStr) % 24;
  } catch {
    formatted = now.toUTCString().slice(0, 22);
  }

  let workforcePhase: CompanyDetailPayload['workforcePhase'] = 'Night Operations';
  if (localHour >= 7 && localHour < 10) workforcePhase = 'Commute Arrival';
  else if (localHour >= 10 && localHour < 17) workforcePhase = 'Core Shift';
  else if (localHour >= 17 && localHour < 20) workforcePhase = 'Commute Departure';

  let retailPhase: CompanyDetailPayload['retailPhase'] = 'After-Hours Fulfillment';
  if (localHour >= 11 && localHour < 20) retailPhase = 'Peak Shopping';
  else if (localHour >= 8 && localHour < 22) retailPhase = 'Steady Footfall';

  return {
    localTimeFormatted: formatted,
    localHour,
    workforcePhase,
    retailPhase,
  };
}

async function buildCompanyDetail(
  symbol: string,
  overrideCompany?: Partial<MncCatalogEntry>,
): Promise<CompanyDetailPayload | null> {
  const upper = symbol.toUpperCase();
  const baseCompany = MNC_CATALOG.find((c) => c.symbol === upper);
  const timezone = overrideCompany?.timezone ?? baseCompany?.timezone ?? 'UTC';
  const wikiTitle = overrideCompany?.wikiTitle ?? baseCompany?.wikiTitle ?? upper;
  const hqCity = overrideCompany?.hqCity ?? baseCompany?.hqCity ?? 'Global HQ';
  const name = overrideCompany?.name ?? baseCompany?.name ?? upper;

  const existing = companyCache.get(upper);
  if (existing && Date.now() - existing.at < 120_000) {
    return {
      ...existing.data,
      ...getLocalWorkforceAndRetailPhase(timezone),
    };
  }

  let summary = `${name} operates enterprise and customer campuses headquartered in ${hqCity}.`;
  let wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`;
  const chart5d: SparkPoint[] = [];

  await Promise.all([
    (async () => {
      try {
        const res = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
          {
            headers: { 'User-Agent': 'MeridianGlobalMonitor/1.0' },
            signal: AbortSignal.timeout(4500),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
          };
          if (json.extract) summary = json.extract;
          if (json.content_urls?.desktop?.page) wikiUrl = json.content_urls.desktop.page;
        }
      } catch {
        // non-fatal
      }
    })(),
    (async () => {
      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(upper)}?interval=1h&range=5d`,
          {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5500),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            chart?: {
              result?: Array<{
                timestamp?: number[];
                indicators?: {
                  quote?: Array<{
                    close?: Array<number | null>;
                    volume?: Array<number | null>;
                  }>;
                };
              }>;
            };
          };
          const r = json.chart?.result?.[0];
          const ts = r?.timestamp ?? [];
          const closes = r?.indicators?.quote?.[0]?.close ?? [];
          const vols = r?.indicators?.quote?.[0]?.volume ?? [];
          for (let i = 0; i < ts.length; i++) {
            const c = closes[i];
            if (typeof c === 'number' && Number.isFinite(c)) {
              chart5d.push({
                time: ts[i] * 1000,
                price: Number(c.toFixed(2)),
                volume: typeof vols[i] === 'number' && Number.isFinite(vols[i]) ? Number(vols[i]) : 0,
              });
            }
          }
        }
      } catch {
        // non-fatal
      }
    })(),
  ]);

  const phase = getLocalWorkforceAndRetailPhase(timezone);
  const payload: CompanyDetailPayload = {
    symbol: upper,
    summary,
    wikiUrl,
    chart5d,
    ...phase,
  };
  companyCache.set(upper, { at: Date.now(), data: payload });
  return payload;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/overview', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const data = await buildOverview([], force);
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch live overview data',
      });
    }
  });

  app.post('/api/overview', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const customCompanies = Array.isArray(req.body?.customCompanies)
        ? (req.body.customCompanies as MncCatalogEntry[])
        : [];
      const data = await buildOverview(customCompanies, force);
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch live overview data',
      });
    }
  });

  app.post('/api/companies/lookup', async (req, res) => {
    try {
      const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
      const hqCityInput = String(req.body?.hqCity ?? '').trim();
      if (!symbol) {
        res.status(400).json({ error: 'Ticker symbol is required' });
        return;
      }

      const quote = await fetchYahooQuote(symbol, true);
      if (!quote) {
        res.status(404).json({
          error: `Live market ticker "${symbol}" was not found on Yahoo Finance (try e.g. TSLA, META, HDB, TATAMOTORS.NS, WIPRO.NS).`,
        });
        return;
      }

      // Resolve HQ coordinates & timezone via Open-Meteo Geocoding API
      const geoQuery = hqCityInput || (symbol.endsWith('.NS') || symbol.endsWith('.BO') ? 'Mumbai' : 'New York');
      let lat = 40.7128;
      let lon = -74.006;
      let resolvedCity = geoQuery;
      let country = symbol.endsWith('.NS') || symbol.endsWith('.BO') ? 'India' : 'United States';
      let timezone = symbol.endsWith('.NS') || symbol.endsWith('.BO') ? 'Asia/Kolkata' : 'America/New_York';

      try {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(geoQuery)}&count=1&language=en&format=json`,
          { signal: AbortSignal.timeout(4500) },
        );
        if (geoRes.ok) {
          const geoJson = (await geoRes.json()) as {
            results?: Array<{
              name?: string;
              country?: string;
              latitude?: number;
              longitude?: number;
              timezone?: string;
            }>;
          };
          const top = geoJson.results?.[0];
          if (top && typeof top.latitude === 'number' && typeof top.longitude === 'number') {
            lat = top.latitude;
            lon = top.longitude;
            resolvedCity = top.country ? `${top.name}, ${top.country}` : String(top.name ?? geoQuery);
            country = String(top.country ?? country);
            timezone = String(top.timezone ?? timezone);
          }
        }
      } catch {
        // use defaults
      }

      res.json({
        quote,
        geo: {
          hqCity: resolvedCity,
          country,
          lat,
          lon,
          timezone,
          region: country.toLowerCase().includes('india')
            ? 'India'
            : country.toLowerCase().includes('united states')
              ? 'USA'
              : 'Asia-Pacific',
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Company lookup failed',
      });
    }
  });

  app.get('/api/company/:symbol/news', async (req, res) => {
    try {
      const symbol = String(req.params.symbol ?? '').trim().toUpperCase();
      if (!symbol) {
        res.status(400).json({ error: 'Company symbol is required' });
        return;
      }
      const catalogMatch = MNC_CATALOG.find((c) => c.symbol === symbol);
      const companyName =
        (typeof req.query.name === 'string' && req.query.name.trim()) ||
        catalogMatch?.name ||
        symbol;
      const country =
        (typeof req.query.country === 'string' && req.query.country.trim()) ||
        catalogMatch?.country;
      const force = req.query.refresh === '1';

      const news = await fetchCompanyFinancialNews(symbol, companyName, country, force);
      res.json(news);
    } catch (err) {
      const statusCandidate =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : 500;
      const status = Number.isFinite(statusCandidate) && statusCandidate >= 400 && statusCandidate < 600
        ? statusCandidate
        : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Failed to fetch grounded financial news',
      });
    }
  });

  app.get('/api/company/:symbol', async (req, res) => {
    try {
      const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
      const wiki = typeof req.query.wiki === 'string' ? req.query.wiki : undefined;
      const city = typeof req.query.city === 'string' ? req.query.city : undefined;
      const name = typeof req.query.name === 'string' ? req.query.name : undefined;
      const detail = await buildCompanyDetail(req.params.symbol, {
        timezone: tz,
        wikiTitle: wiki,
        hqCity: city,
        name,
      });
      if (!detail) {
        res.status(404).json({ error: 'Company symbol not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load company detail',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Global server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
