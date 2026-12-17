export type ViewMode = 'globe' | 'campus' | 'dashboard' | 'alerts';

export type RouteMode = 'all' | 'maritime' | 'air' | 'data' | 'delayed';

export type RouteHealth = 'nominal' | 'caution' | 'delayed';

export interface CampusDepartmentNode {
  id: string;
  department: string;
  buildingZone: 'HQ Tower' | 'Data Center Annex' | 'Retail & Fulfillment';
  networkSegment: string;
  activeRole: string;
  headcountSharePct: number;
}

export interface MncCatalogEntry {
  symbol: string;
  name: string;
  shortName: string;
  sector: string;
  hqCity: string;
  country: string;
  region: 'USA' | 'India' | 'Europe' | 'Asia-Pacific';
  timezone: string;
  lat: number;
  lon: number;
  asn: string;
  primaryColor: string;
  accentColor: string;
  products: string[];
  retailChannel: string;
  campusTitle: string;
  wikiTitle: string;
  employeesReported: number;
  primaryHubIds: string[];
  campusNodes?: CampusDepartmentNode[];
  isCustomRegistered?: boolean;
}

export interface SparkPoint {
  time: number;
  price: number;
  volume: number;
}

export interface LiveStockQuote {
  symbol: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  currency: string;
  exchange: string;
  marketState: string;
  updatedAt: number;
  sparkline: SparkPoint[];
  source: string;
}

export interface WeatherTelemetry {
  temperatureC: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  precipitationMm: number;
  weatherCode: number;
  conditionLabel: string;
  waveHeightM?: number;
  wavePeriodS?: number;
}

export interface LogisticsHub {
  id: string;
  name: string;
  kind: 'port' | 'air' | 'canal' | 'ixp';
  country: string;
  lat: number;
  lon: number;
  weather: WeatherTelemetry;
  status: RouteHealth;
  peeringNetworks?: number;
}

export interface SupplyChainRoute {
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
  distanceKm: number;
  baselineHours: number;
  estimatedDelayMin: number;
  status: RouteHealth;
  delayReason: string;
  maxWindGustKmh: number;
  maxWaveHeightM: number;
  activeFlightsNearby: number;
  capacityGbps?: number;
}

export interface AsnNetworkTelemetry {
  symbol: string;
  asn: string;
  v4Prefixes: number;
  v6Prefixes: number;
  risPeersSeeing: number;
  totalRisPeers: number;
  visibilityPct: number;
}

export interface IxpNode {
  id: number;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  netCount: number;
}

export interface LiveAircraft {
  hex: string;
  callsign: string;
  aircraftType: string;
  registration: string;
  lat: number;
  lon: number;
  altitudeFt: number;
  speedKnots: number;
  trackDeg: number;
  corridorHub: string;
}

export interface LiveNewsAlert {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  link: string;
  category: 'supply-chain' | 'market';
}

export interface FxRates {
  base: string;
  date: string;
  rates: Record<string, number>;
}

export interface OverviewPayload {
  fetchedAt: number;
  quotes: Record<string, LiveStockQuote>;
  fx: FxRates;
  hqWeather: Record<string, WeatherTelemetry>;
  hubs: LogisticsHub[];
  routes: SupplyChainRoute[];
  flights: LiveAircraft[];
  news: LiveNewsAlert[];
  asnTelemetry: Record<string, AsnNetworkTelemetry>;
  ixps: IxpNode[];
  sources: {
    markets: string;
    weather: string;
    marine: string;
    aviation: string;
    fx: string;
    news: string;
    network: string;
  };
}

export interface CompanyDetailPayload {
  symbol: string;
  summary: string;
  wikiUrl: string;
  chart5d: SparkPoint[];
  localTimeFormatted: string;
  localHour: number;
  workforcePhase: 'Core Shift' | 'Commute Arrival' | 'Commute Departure' | 'Night Operations';
  retailPhase: 'Peak Shopping' | 'Steady Footfall' | 'After-Hours Fulfillment';
}

export interface AlertThresholds {
  stockMovePercent: number;
  windGustKmh: number;
  waveHeightM: number;
  delayMinutes: number;
  watchedSymbols: string[];
}

export interface NotificationPreferences {
  inAppToasts: boolean;
  browserNotifications: boolean;
  audioChime: boolean;
  autoFocusCamera: boolean;
}

export interface SystemAlert {
  id: string;
  kind: 'market' | 'logistics' | 'weather';
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  symbol?: string;
  routeId?: string;
  timestamp: number;
  acknowledged: boolean;
  metricValue: string;
}

export interface GroundedCitation {
  url: string;
  title?: string;
}

export interface GroundedNewsHeadline {
  id: string;
  headline: string;
  sourceName: string;
  url: string;
}

export interface CompanyNewsPayload {
  symbol: string;
  companyName: string;
  fetchedAt: number;
  headlines: GroundedNewsHeadline[];
  sources: GroundedCitation[];
  searchQueries: string[];
}
