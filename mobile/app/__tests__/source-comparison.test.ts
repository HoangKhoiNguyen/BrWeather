import { sourceLine } from '../src/components/SourceComparisonCard';
import type { ComparedSource } from '../src/api/types';

const base: ComparedSource = {
  name: 'OpenAQ', kind: 'observed', scale: 'ugm3', value: 41.6, unit: 'µg/m³', distanceKm: 2.4,
  measuredAt: '2026-12-07T07:00:00Z', stationKey: 'openaq:1', stationName: 'A', gridKm: null, attribution: 'OpenAQ', status: 'ok',
};

describe('source comparison lines (US4.3)', () => {
  test('each source shows value with its scale, kind, distance and Vietnam time', () => {
    expect(sourceLine(base)).toMatch(/^42 µg\/m³ · số đo tại trạm · cách 2.4 km · 14:00/);
    expect(sourceLine({ ...base, name: 'aqicn', scale: 'us_aqi', value: 158, distanceKm: 5.7 })).toContain('158 chỉ số AQI (thang Mỹ)');
    expect(sourceLine({ ...base, kind: 'modelled', distanceKm: null, gridKm: 45 })).toContain('dữ liệu mô hình · ô lưới khoảng 45 km');
  });

  test('sources without a number say why, never show 0', () => {
    expect(sourceLine({ ...base, value: null, status: 'unavailable' })).toBe('Không lấy được số liệu lúc này.');
    expect(sourceLine({ ...base, value: null, status: 'not_configured' })).toBe('Chưa bật nguồn này trên máy chủ.');
    expect(sourceLine({ ...base, status: 'stale' })).toContain('dữ liệu cũ');
  });
});
