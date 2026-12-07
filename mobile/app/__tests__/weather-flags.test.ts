import type { Weather } from '../src/api/types';
import { collectFlags, fmtNum } from '../src/screens/WeatherScreen';

const heat = { code: 'heat', label: 'Nắng nóng', threshold: '> 35°C', note: 'Theo dự báo của Open-Meteo.' };
const rain = { code: 'rain_24h_heavy', label: 'Mưa to', threshold: '> 50 mm/24h', note: 'Theo dự báo.' };

function weather(hourFlags: Array<typeof heat[]>, dayFlags: Array<typeof heat[]>): Weather {
  return {
    fetchedAt: '2026-12-07T02:10:00Z',
    source: 'Open-Meteo',
    kind: 'modelled',
    current: {
      temperatureC: 30, apparentC: 33, humidityPct: 70, precipitationMm: 0,
      windKmh: 8, windDirectionDeg: 90, uvIndex: 5, weatherCode: 1,
    },
    hourly: hourFlags.map((flags, i) => ({
      time: `2026-12-07T${String(5 + i).padStart(2, '0')}:00:00Z`,
      temperatureC: 36, precipitationProbPct: 10, precipitationMm: 0, windKmh: 5,
      windDirectionDeg: 90, weatherCode: 1, flags,
    })),
    daily: dayFlags.map((flags, i) => ({
      date: `2026-12-0${8 + i}`, maxC: 36, minC: 25, precipitationMm: 60, precipitationProbMaxPct: 90,
      weatherCode: 63, sunrise: null, sunset: null, flags,
    })),
  };
}

describe('collectFlags (US5.3)', () => {
  test('one line per phenomenon for hours, starting at the first flagged hour (Vietnam time)', () => {
    const items = collectFlags(weather([[], [heat], [heat]], []));
    expect(items).toHaveLength(1);
    expect(items[0].flag.code).toBe('heat');
    expect(items[0].when).toMatch(/^từ 13:00/); // 06:00 UTC = 13:00 VN
  });

  test('daily flags are listed per day', () => {
    const items = collectFlags(weather([], [[rain], [rain]]));
    expect(items.map(i => i.flag.code)).toEqual(['rain_24h_heavy', 'rain_24h_heavy']);
  });

  test('nothing flagged gives nothing (the card is hidden)', () => {
    expect(collectFlags(weather([[], []], [[]]))).toEqual([]);
  });
});

describe('fmtNum', () => {
  test('Vietnamese decimal comma, whole numbers without decimals', () => {
    expect(fmtNum(1.25)).toBe('1,3');
    expect(fmtNum(2)).toBe('2');
    expect(fmtNum(0)).toBe('0');
  });
});
