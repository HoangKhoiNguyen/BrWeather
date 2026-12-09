import type { StationSummary, Weather } from '../src/api/types';
import { clampThreshold } from '../src/screens/AlertsScreen';
import { clampDuration, formatDuration, stepHour } from '../src/screens/PlannerScreen';
import { dewPointC } from '../src/screens/WeatherScreen';
import { buildDailyBriefing } from '../src/utils/briefing';
import { MAX_SAVED_COMMUTES, addSavedCommute } from '../src/utils/commutes';
import { coordLabel, shortPlaceLabel } from '../src/utils/geocode';
import { buildLifestyleInsights } from '../src/utils/lifestyle';
import { isInQuietHours, stepQuietHour } from '../src/utils/quietHours';

function makeWeather(overrides?: Partial<Weather['current']>, rain12h: number | null = 10, rain2d: number | null = 15): Weather {
  return {
    source: 'Open-Meteo',
    kind: 'modelled',
    fetchedAt: '2026-12-09T03:00:00Z',
    current: {
      temperatureC: 24,
      apparentC: 25,
      humidityPct: 60,
      precipitationMm: 0,
      windKmh: 10,
      windDirectionDeg: 90,
      uvIndex: 2,
      weatherCode: 1,
      ...overrides,
    },
    hourly: [
      {
        time: '2026-12-09T03:00:00Z',
        temperatureC: 24,
        precipitationProbPct: rain12h,
        precipitationMm: 0,
        windKmh: 10,
        windDirectionDeg: 90,
        weatherCode: 1,
        flags: [],
      },
    ],
    daily: [
      {
        date: '2026-12-09T00:00:00Z',
        maxC: 27,
        minC: 19,
        precipitationMm: 0,
        precipitationProbMaxPct: rain2d,
        weatherCode: 1,
        sunrise: '2026-12-08T23:20:00Z',
        sunset: '2026-12-09T10:15:00Z',
        flags: [],
      },
    ],
  };
}

describe('buildLifestyleInsights', () => {
  it('flags Hanoi nồm ẩm when humidity >= 85% and dew point is close to temperature', () => {
    const w = makeWeather({ temperatureC: 22, humidityPct: 92, uvIndex: 9 }, 70, 80);
    const dew = dewPointC(w.current.temperatureC, w.current.humidityPct);
    const insights = buildLifestyleInsights(w, dew);

    expect(insights.find(i => i.id === 'nom')?.tone).toBe('bad');
    expect(insights.find(i => i.id === 'laundry')?.tone).toBe('bad');
    expect(insights.find(i => i.id === 'car_wash')?.tone).toBe('bad');
    expect(insights.find(i => i.id === 'uv')?.tone).toBe('bad');
  });

  it('returns unknown / Chưa đủ dữ liệu when inputs are null (no fabrication)', () => {
    const w = makeWeather({ temperatureC: null, humidityPct: null, uvIndex: null }, null, null);
    const insights = buildLifestyleInsights(w, null);
    for (const item of insights) {
      expect(item.tone).toBe('unknown');
      expect(item.label).toBe('Chưa đủ dữ liệu');
    }
  });
});

describe('Planner & Alerts unlocked ranges', () => {
  it('clamps duration to backend contract 15..480 minutes and formats Vietnamese labels', () => {
    expect(clampDuration(5)).toBe(15);
    expect(clampDuration(600)).toBe(480);
    expect(clampDuration(90)).toBe(90);
    expect(formatDuration(45)).toBe('45 phút');
    expect(formatDuration(120)).toBe('2 giờ');
    expect(formatDuration(135)).toBe('2 giờ 15 phút');
  });

  it('wraps custom planner hours cleanly across midnight 0..23', () => {
    expect(stepHour(0, -1)).toBe(23);
    expect(stepHour(23, 1)).toBe(0);
    expect(stepHour(14, 2)).toBe(16);
  });

  it('clamps alert PM2.5 threshold to backend contract 5..500', () => {
    expect(clampThreshold(0)).toBe(5);
    expect(clampThreshold(550)).toBe(500);
    expect(clampThreshold(75)).toBe(75);
  });
});

describe('Saved commutes & Quiet hours (Stage 2)', () => {
  const from = { label: 'Cầu Giấy', lat: 21.0362, lon: 105.7906 };
  const to = { label: 'Hoàn Kiếm', lat: 21.0285, lon: 105.8542 };

  it('adds, renames duplicate, enforces max 5, and rejects identical from/to', () => {
    expect(() => addSavedCommute([], { name: '', from, to, profile: 'driving' })).toThrow();
    expect(() => addSavedCommute([], { name: 'Trùng', from, to: from, profile: 'driving' })).toThrow();

    let list = addSavedCommute([], { name: 'Đi làm', from, to, profile: 'driving' });
    expect(list).toHaveLength(1);
    list = addSavedCommute(list, { name: 'Đi làm sáng', from, to, profile: 'driving' });
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Đi làm sáng');

    for (let i = 1; i < MAX_SAVED_COMMUTES; i++) {
      list = addSavedCommute(list, {
        name: `Tuyến ${i}`,
        from,
        to: { label: `Điểm ${i}`, lat: 21.0 + i * 0.01, lon: 105.8 + i * 0.01 },
        profile: 'driving',
      });
    }
    expect(list).toHaveLength(MAX_SAVED_COMMUTES);
    expect(() =>
      addSavedCommute(list, {
        name: 'Quá giới hạn',
        from,
        to: { label: 'Xa', lat: 21.2, lon: 105.9 },
        profile: 'walking',
      }),
    ).toThrow();
  });

  it('evaluates overnight and daytime quiet hours correctly', () => {
    const overnight = { enabled: true, startHour: 22, endHour: 6 };
    expect(isInQuietHours(23, overnight)).toBe(true);
    expect(isInQuietHours(2, overnight)).toBe(true);
    expect(isInQuietHours(6, overnight)).toBe(false);
    expect(isInQuietHours(14, overnight)).toBe(false);
    expect(isInQuietHours(23, { ...overnight, enabled: false })).toBe(false);

    const daytime = { enabled: true, startHour: 12, endHour: 14 };
    expect(isInQuietHours(12, daytime)).toBe(true);
    expect(isInQuietHours(13, daytime)).toBe(true);
    expect(isInQuietHours(14, daytime)).toBe(false);

    expect(stepQuietHour(0, -1)).toBe(23);
    expect(stepQuietHour(23, 1)).toBe(0);
  });

  it('formats short Vietnamese geocoded labels and coordinate fallbacks cleanly', () => {
    expect(shortPlaceLabel('Hồ Hoàn Kiếm, Phường Hàng Trống, Quận Hoàn Kiếm, Hà Nội, Việt Nam')).toBe(
      'Hồ Hoàn Kiếm, Phường Hàng Trống',
    );
    expect(shortPlaceLabel('')).toBe('Vị trí đã chọn');
    expect(coordLabel('Điểm A', 21.03621, 105.79064)).toBe('Điểm A (21.036, 105.791)');
  });
});

describe('DailyBriefing (5-second summary)', () => {
  const station: StationSummary = {
    id: 1,
    name: 'Minh Khai',
    lat: 21.07,
    lon: 105.76,
    distanceKm: 3.2,
    latest: {
      pm25: 62,
      unit: 'µg/m³',
      measuredAt: '2026-12-09T03:00:00Z',
      source: 'OpenAQ',
      kind: 'observed',
      reliability: 'high',
      reliabilityReason: null,
      status: 'ok',
    },
  };

  it('produces actionable mask, rain, nồm ẩm, and best-window summary from real inputs', () => {
    const w = makeWeather({ temperatureC: 22, humidityPct: 90 }, 65, 20);
    const out = buildDailyBriefing({
      station,
      weather: w,
      bestSlot: {
        start: '2026-12-09T08:00:00Z',
        end: '2026-12-09T09:00:00Z',
        pm25: 38,
        rainPct: 10,
        temperatureC: 24,
        reason: 'Ít bụi',
      },
      profile: 'child',
    });
    expect(out).not.toBeNull();
    expect(out?.badges.some(b => b.id === 'air' && b.text.includes('khẩu trang'))).toBe(true);
    expect(out?.badges.some(b => b.id === 'rain' && b.text.includes('áo mưa'))).toBe(true);
    expect(out?.badges.some(b => b.id === 'nom')).toBe(true);
    expect(out?.bestWindow).toBe('15:00 – 16:00');
  });

  it('returns null when all inputs are missing (no fabrication)', () => {
    expect(buildDailyBriefing({ station: null, weather: null, bestSlot: null, profile: null })).toBeNull();
  });
});
