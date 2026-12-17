import type { MncCatalogEntry, OverviewPayload, RouteMode } from '../types/global.ts';

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function triggerFileDownload(content: string, mimeType: string, filename: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeTimestampSlug(): string {
  return new Date().toISOString().slice(0, 16).replaceAll(':', '-');
}

export function exportTelemetryAsJson(overview: OverviewPayload, companies: MncCatalogEntry[]): void {
  const report = {
    exportedAt: new Date().toISOString(),
    feedSyncedAt: new Date(overview.fetchedAt).toISOString(),
    sources: overview.sources,
    fxRates: overview.fx,
    marketQuotes: companies.map((company) => {
      const quote = overview.quotes[company.symbol];
      const weather = overview.hqWeather[company.symbol];
      const asn = overview.asnTelemetry[company.symbol];
      return {
        symbol: company.symbol,
        name: company.name,
        region: company.region,
        country: company.country,
        hqCity: company.hqCity,
        sector: company.sector,
        employeesReported: company.employeesReported,
        quote: quote
          ? {
              price: quote.price,
              previousClose: quote.previousClose,
              change: quote.change,
              changePercent: quote.changePercent,
              dayHigh: quote.dayHigh,
              dayLow: quote.dayLow,
              volume: quote.volume,
              currency: quote.currency,
              exchange: quote.exchange,
              marketState: quote.marketState,
            }
          : null,
        hqWeather: weather ?? null,
        bgpNetwork: asn ?? null,
      };
    }),
    supplyChainRoutes: overview.routes,
    logisticsHubs: overview.hubs,
    ixpNodes: overview.ixps,
    liveFlightsSampleCount: overview.flights.length,
    liveFlights: overview.flights,
  };

  triggerFileDownload(
    JSON.stringify(report, null, 2),
    'application/json;charset=utf-8;',
    `meridian-global-report-${makeTimestampSlug()}.json`,
  );
}

export function exportTelemetryAsCsv(overview: OverviewPayload, companies: MncCatalogEntry[]): void {
  const headers = [
    'record_type',
    'identifier',
    'name',
    'category',
    'location_or_corridor',
    'primary_value',
    'unit_or_currency',
    'delta_or_delay',
    'volume_or_distance',
    'wind_gusts_kmh',
    'wave_height_m',
    'network_asn_or_peers',
    'status',
    'telemetry_notes',
    'updated_at_iso',
  ];

  const rows: string[][] = [headers];
  const syncIso = new Date(overview.fetchedAt).toISOString();

  for (const company of companies) {
    const q = overview.quotes[company.symbol];
    const w = overview.hqWeather[company.symbol];
    const asn = overview.asnTelemetry[company.symbol];
    rows.push([
      'MARKET_QUOTE',
      company.symbol,
      company.name,
      `${company.region} / ${company.sector}`,
      company.hqCity,
      q ? q.price.toFixed(2) : '',
      q?.currency ?? '',
      q ? `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%` : '',
      q ? String(q.volume) : '',
      w ? w.windGustsKmh.toFixed(1) : '',
      '',
      asn ? `${asn.asn} (${asn.v4Prefixes} v4 / ${asn.visibilityPct}% RIS)` : company.asn,
      q?.marketState ?? 'UNAVAILABLE',
      w ? `${w.temperatureC.toFixed(1)}C ${w.conditionLabel}` : '',
      q ? new Date(q.updatedAt).toISOString() : syncIso,
    ]);
  }

  for (const route of overview.routes) {
    rows.push([
      'SUPPLY_ROUTE',
      route.id,
      route.name,
      route.mode.toUpperCase(),
      `${route.originName} -> ${route.destinationName}`,
      String(route.distanceKm),
      'km',
      route.estimatedDelayMin > 0 ? `+${route.estimatedDelayMin} min` : '0 min',
      route.mode === 'data' ? `${route.capacityGbps ?? 3200} Gbps` : `${route.activeFlightsNearby} flights nearby`,
      route.maxWindGustKmh.toFixed(1),
      route.mode === 'maritime' ? route.maxWaveHeightM.toFixed(2) : '',
      route.companySymbols.join(' | '),
      route.status.toUpperCase(),
      route.delayReason,
      syncIso,
    ]);
  }

  for (const hub of overview.hubs) {
    rows.push([
      'LOGISTICS_HUB',
      hub.id.toUpperCase(),
      hub.name,
      hub.kind.toUpperCase(),
      hub.country,
      hub.weather.temperatureC.toFixed(1),
      'C',
      hub.weather.precipitationMm.toFixed(1),
      '',
      hub.weather.windGustsKmh.toFixed(1),
      hub.weather.waveHeightM !== undefined ? hub.weather.waveHeightM.toFixed(2) : '',
      hub.peeringNetworks !== undefined ? `${hub.peeringNetworks} IXP peers` : '',
      hub.status.toUpperCase(),
      hub.weather.conditionLabel,
      syncIso,
    ]);
  }

  const csvContent = '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  triggerFileDownload(
    csvContent,
    'text/csv;charset=utf-8;',
    `meridian-global-telemetry-${makeTimestampSlug()}.csv`,
  );
}

export interface RouteCsvExportOptions {
  routeFilter?: RouteMode;
}

export function exportSupplyChainRoutesCsv(
  overview: OverviewPayload,
  options: RouteCsvExportOptions = {},
): number {
  const filter = options.routeFilter ?? 'all';
  const activeRoutes = overview.routes.filter((r) => {
    if (filter === 'maritime') return r.mode === 'maritime';
    if (filter === 'air') return r.mode === 'air';
    if (filter === 'data') return r.mode === 'data';
    if (filter === 'delayed') return r.status !== 'nominal';
    return true;
  });

  const hubMap = new Map(overview.hubs.map((h) => [h.id, h]));
  const referencedHubIds = new Set<string>();
  for (const r of activeRoutes) {
    for (const hid of r.hubIds) referencedHubIds.add(hid);
  }
  const activeHubs =
    referencedHubIds.size > 0
      ? overview.hubs.filter((h) => referencedHubIds.has(h.id))
      : overview.hubs;

  const exportedAtIso = new Date().toISOString();
  const syncedAtIso = new Date(overview.fetchedAt).toISOString();

  const lines: string[][] = [
    ['MERIDIAN GLOBAL — LIVE SUPPLY CHAIN TELEMETRY & ACTIVE ROUTE PATHS REPORT'],
    ['Generated At (UTC)', exportedAtIso, 'Feed Synced At (UTC)', syncedAtIso],
    [
      'Active Corridor Filter',
      filter.toUpperCase(),
      'Exported Routes',
      String(activeRoutes.length),
      'Tracked Hubs',
      String(activeHubs.length),
      'Live ADS-B Flights',
      String(overview.flights.length),
    ],
    [
      'Telemetry Sources',
      `${overview.sources.weather} | ${overview.sources.marine} | ${overview.sources.aviation} | ${overview.sources.network}`,
    ],
    [],
    ['SECTION 1: ACTIVE SUPPLY CHAIN ROUTE PATHS'],
    [
      'route_id',
      'route_name',
      'transport_mode',
      'operational_status',
      'origin_name',
      'origin_lat',
      'origin_lon',
      'destination_name',
      'destination_lat',
      'destination_lon',
      'hub_waypoint_ids',
      'waypoint_path_coordinates',
      'distance_km',
      'baseline_transit_hours',
      'estimated_delay_min',
      'max_wind_gust_kmh',
      'max_wave_height_m',
      'active_flights_nearby',
      'fiber_capacity_gbps',
      'mncs_served',
      'live_corridor_telemetry',
    ],
  ];

  for (const route of activeRoutes) {
    const waypointCoords: string[] = [
      `${route.originName} (${route.originLat.toFixed(4)}, ${route.originLon.toFixed(4)})`,
    ];
    for (const hid of route.hubIds) {
      const hub = hubMap.get(hid);
      if (hub) {
        waypointCoords.push(`${hub.name} (${hub.lat.toFixed(4)}, ${hub.lon.toFixed(4)})`);
      }
    }
    waypointCoords.push(
      `${route.destinationName} (${route.destinationLat.toFixed(4)}, ${route.destinationLon.toFixed(4)})`,
    );

    lines.push([
      route.id,
      route.name,
      route.mode.toUpperCase(),
      route.status.toUpperCase(),
      route.originName,
      route.originLat.toFixed(4),
      route.originLon.toFixed(4),
      route.destinationName,
      route.destinationLat.toFixed(4),
      route.destinationLon.toFixed(4),
      route.hubIds.join(' -> '),
      waypointCoords.join(' -> '),
      String(route.distanceKm),
      String(route.baselineHours),
      String(route.estimatedDelayMin),
      route.maxWindGustKmh.toFixed(1),
      route.mode === 'maritime' ? route.maxWaveHeightM.toFixed(2) : '',
      String(route.activeFlightsNearby),
      route.capacityGbps !== undefined ? String(route.capacityGbps) : '',
      route.companySymbols.join(' | '),
      route.delayReason,
    ]);
  }

  lines.push(
    [],
    ['SECTION 2: LOGISTICS HUB METEOROLOGICAL, MARINE & IXP TELEMETRY'],
    [
      'hub_id',
      'hub_name',
      'hub_type',
      'country',
      'lat',
      'lon',
      'operational_status',
      'weather_condition',
      'temperature_c',
      'wind_speed_kmh',
      'wind_gusts_kmh',
      'precipitation_mm',
      'wave_height_m',
      'wave_period_s',
      'ixp_peering_networks',
    ],
  );

  for (const hub of activeHubs) {
    lines.push([
      hub.id.toUpperCase(),
      hub.name,
      hub.kind.toUpperCase(),
      hub.country,
      hub.lat.toFixed(4),
      hub.lon.toFixed(4),
      hub.status.toUpperCase(),
      hub.weather.conditionLabel,
      hub.weather.temperatureC.toFixed(1),
      hub.weather.windSpeedKmh.toFixed(1),
      hub.weather.windGustsKmh.toFixed(1),
      hub.weather.precipitationMm.toFixed(1),
      hub.weather.waveHeightM !== undefined ? hub.weather.waveHeightM.toFixed(2) : '',
      hub.weather.wavePeriodS !== undefined ? hub.weather.wavePeriodS.toFixed(1) : '',
      hub.peeringNetworks !== undefined ? String(hub.peeringNetworks) : '',
    ]);
  }

  lines.push(
    [],
    ['SECTION 3: LIVE AIRBORNE ADS-B FLIGHT TELEMETRY ALONG CORRIDORS'],
    [
      'callsign',
      'icao_hex',
      'aircraft_type',
      'registration',
      'corridor_hub',
      'lat',
      'lon',
      'altitude_ft',
      'ground_speed_knots',
      'heading_deg',
    ],
  );

  for (const flight of overview.flights) {
    lines.push([
      flight.callsign,
      flight.hex,
      flight.aircraftType,
      flight.registration,
      flight.corridorHub,
      flight.lat.toFixed(4),
      flight.lon.toFixed(4),
      String(flight.altitudeFt),
      String(flight.speedKnots),
      String(flight.trackDeg),
    ]);
  }

  const csvContent = '\uFEFF' + lines.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  triggerFileDownload(
    csvContent,
    'text/csv;charset=utf-8;',
    `meridian-supply-chain-routes-${filter}-${makeTimestampSlug()}.csv`,
  );

  return activeRoutes.length;
}
