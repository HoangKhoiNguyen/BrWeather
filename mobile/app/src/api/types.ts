// Mirrors docs/api-contract.md. Keep both in sync when the API changes.

export type DataKind = 'observed' | 'modelled' | 'forecast';
export type Reliability = 'high' | 'medium' | 'low';
export type DataStatus = 'ok' | 'stale' | 'missing';

export interface StationSummary {
  id: number;
  name: string;
  lat: number;
  lon: number;
  distanceKm: number;
  latest: {
    pm25: number | null;
    unit: string;
    measuredAt: string | null; // ISO 8601 UTC
    source: string;
    kind: DataKind;
    reliability: Reliability | null;
    reliabilityReason: string | null; // one-line reason shown under the reliability label (US4.1)
    status: DataStatus;
  };
}

export interface SeriesPoint {
  time: string;
  value: number | null;
}

export interface Anomaly {
  id: number;
  time: string; // first flagged hour (UTC)
  endTime: string; // last flagged hour, inclusive (UTC)
  category: 'data' | 'environment' | 'needs_review';
  description: string;
}

export interface StationDetail {
  history: SeriesPoint[];
  // null when the station does not have enough history for a forecast (T3.1-5)
  forecast: SeriesPoint[] | null;
  forecastIssuedAt: string | null;
  modelVersion: string | null;
  anomalies: Anomaly[];
  // US4.2: error of the published forecasts over the last 7 days; null until evaluated
  forecastAccuracy: ForecastAccuracy | null;
}

export interface ForecastAccuracy {
  modelVersion: string;
  windowStart: string;
  windowEnd: string;
  computedAt: string;
  horizons: Array<{ hours: number; mae: number | null; sampleCount: number; sufficient: boolean }>;
}

// A forecast value above a SP-04 weather threshold (US5.3). Never an official warning.
export interface WeatherFlag {
  code: string;
  label: string;
  threshold: string;
  note: string;
}

export interface WeatherHour {
  time: string;
  temperatureC: number | null;
  precipitationProbPct: number | null;
  precipitationMm: number | null;
  windKmh: number | null;
  windDirectionDeg: number | null;
  weatherCode: number | null;
  flags: WeatherFlag[];
}

export interface WeatherDay {
  date: string; // Vietnam calendar day, YYYY-MM-DD
  maxC: number | null;
  minC: number | null;
  precipitationMm: number | null;
  precipitationProbMaxPct: number | null;
  weatherCode: number | null;
  sunrise: string | null; // ISO 8601 UTC
  sunset: string | null;
  flags: WeatherFlag[];
}

// US2.3: hourly PM2.5 of the last 1, 3 or 7 days
export interface StationHistory {
  stationId: number;
  days: number;
  unit: string;
  source: string;
  kind: DataKind;
  points: SeriesPoint[];
}

export interface Weather {
  fetchedAt: string;
  source: string;
  // Open-Meteo values come from a weather model, never from a station measurement
  kind: DataKind;
  current: {
    temperatureC: number | null;
    apparentC: number | null;
    humidityPct: number | null;
    precipitationMm: number | null;
    windKmh: number | null;
    windDirectionDeg: number | null;
    uvIndex: number | null;
    weatherCode: number | null;
  };
  hourly: WeatherHour[];
  daily: WeatherDay[];
}

// US6.1: POST /explanations (rules/explanation_output.schema.json)
export interface Explanation {
  schema_version: string;
  anomaly_id: number;
  text: string;
  fallback: boolean;
  fallback_reason: 'llm_disabled' | 'llm_error' | 'quota_exceeded' | 'validation_failed' | null;
  label: string | null; // "Văn bản mẫu" when fallback
  model: string;
  issues: string[];
  generated_at: string;
}

// US10.1: GET /fires
export interface FireHotspot {
  acqTime: string;
  lat: number;
  lon: number;
  satellite: string;
  confidence: 'low' | 'nominal' | 'high' | null;
  frpMw: number | null;
  distanceKm: number | null;
}

export interface FireHotspots {
  hours: number;
  source: string;
  attribution: string;
  note: string;
  latestFetchedAt: string | null;
  hotspots: FireHotspot[];
}

// US4.3: GET /sources/compare
export interface ComparedSource {
  name: string;
  kind: 'observed' | 'modelled';
  scale: 'ugm3' | 'us_aqi' | 'vn_aqi';
  value: number | null;
  unit: string | null;
  distanceKm: number | null;
  measuredAt: string | null;
  stationKey: string | null;
  stationName: string | null;
  gridKm: number | null;
  attribution: string;
  status: 'ok' | 'stale' | 'unavailable' | 'not_configured';
}

export interface SourceComparison {
  sources: ComparedSource[];
  causes: string[];
  sentence: string;
  note: string;
}

// US9.1 / US9.2: POST /route-conditions
export interface RoutePlace {
  lat: number;
  lon: number;
  label: string;
}

export interface RouteRequest {
  from: RoutePlace;
  to: RoutePlace;
  departAt: string; // ISO UTC
  profile: 'driving' | 'cycling' | 'walking';
  windowStartHour?: number | null; // US9.2: suggest departures within this window (Vietnam time)
  windowEndHour?: number | null;
}

export interface RoutePoint {
  index: number;
  label: string;
  lat: number;
  lon: number;
  passAt: string;
  weather: WeatherHour | null;
  air: {
    stationId: number | null;
    stationName: string | null;
    distanceKm: number | null;
    value: number | null;
    measuredAt: string | null;
    status: DataStatus;
    forecastAtPass: number | null;
  };
  anomalies: Array<{ id: number; time: string; category: Anomaly['category']; description: string }>;
}

export interface RouteConditions {
  route: {
    source: string;
    profile: string;
    distanceKm: number;
    durationMin: number;
    estimated: boolean;
    attribution: string | null;
    safetyNotice: string;
  };
  departAt: string;
  points: RoutePoint[];
  summary: { text: string; recommendations: AdviceItem[]; missingTopics: string[]; disclaimer: string };
  departures: Array<{ departAt: string; arriveAt: string; score: number; reason: string }>;
  note: string;
}

// US6.2 / US6.3: GET /advice
export interface AdviceItem {
  id: string;
  topic: 'air' | 'rain' | 'heat' | 'uv';
  message: string;
  evidence: string; // the number that led to it
  sources: string[];
}

export interface Advice {
  profile: string | null;
  inputs: Record<string, number | boolean | null>;
  station: { id: number; name: string; distanceKm: number; measuredAt: string | null; status: DataStatus } | null;
  weatherIssuedAt: string | null;
  recommendations: AdviceItem[];
  missingTopics: Array<'air' | 'rain' | 'heat' | 'uv'>;
  disclaimer: string;
}

export interface RecommendationRequest {
  lat: number;
  lon: number;
  durationMinutes: number;
  windowStartHour: number; // Vietnam time, the window lies within the next 24 hours
  windowEndHour: number;
}

export interface Recommendation {
  start: string;
  end: string;
  pm25: number;
  rainPct: number;
  temperatureC: number;
  reason: string;
}

export interface RecommendationResult {
  options: Recommendation[];
  explanation: string;
  usedFallback: boolean;
  // set when there is no option: duration_exceeds_window | no_complete_window, with the reason to show
  emptyReason?: string | null;
  message?: string | null;
  stationName?: string | null;
  stationDistanceKm?: number | null;
  pm25IssuedAt?: string | null;
  weatherIssuedAt?: string | null;
}

// US7.1: a watched place of this (anonymous) device; id is null until saved
export interface Subscription {
  id: number | null;
  label: string;
  lat: number;
  lon: number;
  pm25Threshold: number;
  useForecast: boolean;
  enabled: boolean;
}

export interface AlertEvent {
  id: number;
  subscriptionId?: number;
  time: string;
  label: string;
  kind?: 'observed' | 'forecast' | null;
  value: number;
  threshold?: number | null;
  dataTime?: string | null;
  stationName?: string | null;
  reason: string;
}
