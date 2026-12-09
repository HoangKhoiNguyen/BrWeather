import { departAfter, displayPm25AtPoint, pm25AtPoint } from '../src/screens/RouteScreen';
import type { RoutePoint } from '../src/api/types';

const point = (air: Partial<RoutePoint['air']>): RoutePoint => ({
  index: 0, label: 'A', lat: 21, lon: 105.8, passAt: '2026-12-08T01:00:00Z', weather: null, anomalies: [],
  air: { stationId: 1, stationName: 'S', distanceKm: 1, value: 40, measuredAt: null, status: 'ok', forecastAtPass: null, ...air },
});

describe('route screen helpers (US9.1)', () => {
  test('forecast for the passing hour wins, then a fresh reading, never a stale one', () => {
    expect(pm25AtPoint(point({ forecastAtPass: 55 }))).toBe(55);
    expect(pm25AtPoint(point({}))).toBe(40);
    expect(pm25AtPoint(point({ status: 'stale' }))).toBeNull();
  });

  test('displayPm25AtPoint falls back to stale last-known value with stale kind, null only when missing', () => {
    expect(displayPm25AtPoint(point({ forecastAtPass: 55 }))).toEqual({ value: 55, kind: 'forecast' });
    expect(displayPm25AtPoint(point({}))).toEqual({ value: 40, kind: 'observed' });
    expect(displayPm25AtPoint(point({ status: 'stale', value: 25 }))).toEqual({ value: 25, kind: 'stale' });
    expect(displayPm25AtPoint(point({ status: 'missing', value: null }))).toEqual({ value: null, kind: 'missing' });
  });

  test('departures: now, or the start of a later hour', () => {
    const now = Date.parse('2026-12-08T01:25:00Z');
    expect(departAfter(0, now)).toBe('2026-12-08T01:25:00.000Z');
    expect(departAfter(2, now)).toBe('2026-12-08T03:00:00.000Z');
  });
});
