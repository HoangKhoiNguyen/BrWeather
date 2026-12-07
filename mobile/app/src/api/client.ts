import { API_BASE_URL } from '../config';
import { getDeviceId } from '../storage';
import * as mock from './mock';
import type {
  Advice,
  Explanation,
  FireHotspots,
  RouteConditions,
  RouteRequest,
  SourceComparison,
  AlertEvent,
  RecommendationRequest,
  RecommendationResult,
  StationDetail,
  StationHistory,
  StationSummary,
  Subscription,
  Weather,
} from './types';

// Emulator (debug) or the team server (release APK): see src/config.ts
const BASE_URL = API_BASE_URL;

// true: use sample data in api/mock.ts (shows the sample banner). false: call the backend for everything.
export const USE_MOCK = false;

// Kept for screens that show the sample banner per feature; every feature is served by the backend now
export const SAMPLE_ONLY = { recommendations: USE_MOCK, alerts: USE_MOCK };

// Fail instead of spinning forever when the backend is down or unreachable
const TIMEOUT_MS = 10000;


async function get<T>(path: string): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const res = await fetch(`${BASE_URL}${path}`, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
  if (!res.ok) {
    throw new Error(`API ${path} failed with ${res.status}`);
  }
  return (await res.json()) as T;
}

async function send<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: ctrl.signal,
  }).finally(() => clearTimeout(timer));
  if (!res.ok) {
    throw new Error(`API ${path} failed with ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const post = <T>(path: string, body: unknown) => send<T>('POST', path, body);

// Stations come back sorted by distance from the chosen place
export const getStations = (lat: number, lon: number): Promise<StationSummary[]> =>
  USE_MOCK ? Promise.resolve(mock.mockStations(lat, lon)) : get(`/stations?lat=${lat}&lon=${lon}`);

export const getStationDetail = (id: number): Promise<StationDetail> =>
  USE_MOCK ? Promise.resolve(mock.mockStationDetail(id)) : get(`/stations/${id}/detail`);

export const getStationHistory = (id: number, days: 1 | 3 | 7): Promise<StationHistory> =>
  USE_MOCK ? Promise.resolve(mock.mockStationHistory(id, days)) : get(`/stations/${id}/history?days=${days}`);

export const getWeather = (lat: number, lon: number): Promise<Weather> =>
  USE_MOCK ? Promise.resolve(mock.mockWeather()) : get(`/weather?lat=${lat}&lon=${lon}`);

export const explainAnomaly = (anomalyId: number): Promise<Explanation> =>
  USE_MOCK ? Promise.resolve(mock.mockExplanation(anomalyId)) : post('/explanations', { anomalyId });

export const getFires = (lat: number, lon: number, hours = 48): Promise<FireHotspots> =>
  USE_MOCK ? Promise.resolve(mock.mockFires()) : get(`/fires?hours=${hours}&lat=${lat}&lon=${lon}`);

export const compareSources = (lat: number, lon: number): Promise<SourceComparison> =>
  USE_MOCK ? Promise.resolve(mock.mockSourceComparison()) : get(`/sources/compare?lat=${lat}&lon=${lon}`);

export const getRouteConditions = (req: RouteRequest): Promise<RouteConditions> =>
  USE_MOCK ? Promise.resolve(mock.mockRouteConditions(req)) : post('/route-conditions', req);

export const getAdvice = (lat: number, lon: number, profile: string | null): Promise<Advice> =>
  USE_MOCK
    ? Promise.resolve(mock.mockAdvice(profile))
    : get(`/advice?lat=${lat}&lon=${lon}${profile ? `&profile=${profile}` : ''}`);

export const getRecommendations = (req: RecommendationRequest): Promise<RecommendationResult> =>
  USE_MOCK ? Promise.resolve(mock.mockRecommendations(req)) : post('/recommendations', req);

// US7.1: everything is keyed by the anonymous device id kept on the phone (storage.ts)
export const getSubscriptions = async (): Promise<Subscription[]> =>
  USE_MOCK ? mock.mockSubscriptions() : get(`/devices/${await getDeviceId()}/subscriptions`);

export const saveSubscriptions = async (subs: Subscription[]): Promise<Subscription[]> =>
  USE_MOCK ? subs : send('PUT', `/devices/${await getDeviceId()}/subscriptions`, subs);

export const getAlerts = async (): Promise<AlertEvent[]> =>
  USE_MOCK ? mock.mockAlerts() : get(`/devices/${await getDeviceId()}/alerts?days=7`);

export const checkAlertsNow = async (): Promise<{ sent: number }> =>
  USE_MOCK ? { sent: 0 } : post(`/devices/${await getDeviceId()}/alerts/check`, {});

// US7.2: push notifications for this anonymous device
export const registerPushToken = async (token: string): Promise<{ push: boolean; serverEnabled: boolean }> =>
  USE_MOCK ? { push: true, serverEnabled: false } : send('PUT', `/devices/${await getDeviceId()}/push-token`, { token });

export const clearPushToken = async (): Promise<void> =>
  USE_MOCK ? undefined : send('DELETE', `/devices/${await getDeviceId()}/push-token`);

export const sendPushTest = async (): Promise<{ result: 'SENT' | 'INVALID_TOKEN' | 'FAILED' | 'DISABLED' }> =>
  USE_MOCK ? { result: 'DISABLED' } : post(`/devices/${await getDeviceId()}/push-test`, {});

export const deleteDeviceData = async (): Promise<void> =>
  USE_MOCK ? undefined : send('DELETE', `/devices/${await getDeviceId()}`);
