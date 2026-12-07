import { fitView } from '../src/components/StationMap';
import { markColorAt } from '../src/components/ui';
import { dewPointC, windFrom } from '../src/screens/WeatherScreen';

describe('dewPointC (bug #178: no hard-coded dew point)', () => {
  test('follows temperature and humidity', () => {
    expect(dewPointC(28, 80)).toBeCloseTo(24.2, 1);
    expect(dewPointC(20, 50)).toBeCloseTo(9.3, 1);
    expect(dewPointC(30, 100)).toBeCloseTo(30, 5);
  });

  test('missing input gives null, never a number', () => {
    expect(dewPointC(null, 80)).toBeNull();
    expect(dewPointC(28, null)).toBeNull();
    expect(dewPointC(28, 0)).toBeNull();
  });
});

describe('windFrom (bug #178: compass)', () => {
  test('meteorological degrees to Vietnamese compass points', () => {
    expect(windFrom(0)).toBe('Bắc');
    expect(windFrom(45)).toBe('Đông Bắc');
    expect(windFrom(90)).toBe('Đông');
    expect(windFrom(180)).toBe('Nam');
    expect(windFrom(270)).toBe('Tây');
    expect(windFrom(350)).toBe('Bắc');
    expect(windFrom(-90)).toBe('Tây');
  });
});

describe('fitView (bug #179: every station inside the first view)', () => {
  // The 5 OpenAQ stations in the US2.2 acceptance test + city centre
  const points: Array<[number, number]> = [
    [105.8542, 21.0285],
    [105.8019, 21.0047],
    [105.9441, 20.9933],
    [105.8111, 21.0373],
    [105.7453, 21.0723],
    [105.8434, 21.0049],
  ];

  test('zoom out far enough that the span fits the view', () => {
    const { center, zoom } = fitView(points, 360, 280);
    expect(zoom).toBeLessThan(10.4);
    expect(zoom).toBeGreaterThanOrEqual(8);
    const lonSpanPx = ((105.9441 - 105.7453) * 512 * 2 ** zoom) / 360;
    expect(lonSpanPx).toBeLessThanOrEqual(360 - 2 * 36 + 1e-6);
    expect(center[0]).toBeCloseTo((105.7453 + 105.9441) / 2, 6);
  });

  test('a single point keeps the maximum zoom', () => {
    expect(fitView([[105.85, 21.03]], 360, 280).zoom).toBe(12.5);
  });
});

describe('markColorAt (US5.1: anomaly hours marked on the chart)', () => {
  const marks = [
    { from: '2026-12-07T03:00:00Z', to: '2026-12-07T05:00:00Z', color: 'red' },
    { from: '2026-12-07T09:00:00Z', to: '2026-12-07T09:00:00Z', color: 'grey' },
  ];

  test('every hour from start to end (inclusive) is marked', () => {
    expect(markColorAt('2026-12-07T03:00:00Z', marks)).toBe('red');
    expect(markColorAt('2026-12-07T05:00:00Z', marks)).toBe('red');
    expect(markColorAt('2026-12-07T09:00:00Z', marks)).toBe('grey');
  });

  test('hours outside every event are not marked', () => {
    expect(markColorAt('2026-12-07T02:00:00Z', marks)).toBeNull();
    expect(markColorAt('2026-12-07T06:00:00Z', marks)).toBeNull();
    expect(markColorAt('2026-12-07T06:00:00Z', [])).toBeNull();
  });
});
