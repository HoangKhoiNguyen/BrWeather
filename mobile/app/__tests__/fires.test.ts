import { fireSummaryText } from '../src/components/FireSummary';
import type { FireHotspots } from '../src/api/types';

const base: FireHotspots = {
  hours: 48, source: 'NASA FIRMS', attribution: 'NASA FIRMS / LANCE / ESDIS', note: '', latestFetchedAt: null, hotspots: [],
};

describe('fire hotspots summary (US10.1)', () => {
  test('says "phát hiện từ vệ tinh" with the count and the nearest one', () => {
    const t = fireSummaryText({
      ...base,
      hotspots: [
        { acqTime: '2026-12-06T00:58:00Z', lat: 21.19, lon: 105.76, satellite: 'NOAA-21', confidence: 'nominal', frpMw: 4, distanceKm: 20.4 },
        { acqTime: '2026-12-06T00:58:00Z', lat: 20.71, lon: 105.55, satellite: 'NOAA-21', confidence: 'high', frpMw: 7, distanceKm: 47.3 },
      ],
    });
    expect(t).toMatch(/^🔥 2 điểm cháy phát hiện từ vệ tinh trong 48 giờ qua, gần nhất cách 20,4 km \(07:58 /);
  });

  test('no hotspot is said plainly', () => {
    expect(fireSummaryText({ ...base, hours: 24 })).toBe(
      'Không có điểm cháy nào được vệ tinh phát hiện quanh Hà Nội trong 24 giờ qua.',
    );
  });
});
