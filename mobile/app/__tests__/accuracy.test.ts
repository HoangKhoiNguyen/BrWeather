import { accuracyText } from '../src/screens/StationDetailScreen';

const acc = (horizons: Array<{ hours: number; mae: number | null; sampleCount: number; sufficient: boolean }>) => ({
  modelVersion: 'persistence-v1',
  windowStart: '2026-11-30T09:00:00Z',
  windowEnd: '2026-12-07T09:00:00Z',
  computedAt: '2026-12-07T09:30:00Z',
  horizons,
});

describe('forecast accuracy text (US4.2)', () => {
  test('mean error per horizon, insufficient horizons named', () => {
    expect(
      accuracyText(
        acc([
          { hours: 1, mae: 6.44, sampleCount: 150, sufficient: true },
          { hours: 6, mae: 15.9, sampleCount: 140, sufficient: true },
          { hours: 24, mae: 20, sampleCount: 3, sufficient: false },
        ]),
      ),
    ).toBe(
      'Độ chính xác 7 ngày qua: lệch trung bình 6,4 µg/m³ khi đoán trước 1 giờ, 15,9 µg/m³ khi đoán trước 6 giờ. ' +
        'Mốc 24 giờ: chưa đủ dữ liệu để đánh giá.',
    );
  });

  test('no evaluation or too few samples: says so instead of showing 0', () => {
    expect(accuracyText(null)).toMatch(/chưa đủ dữ liệu để đánh giá/);
    expect(accuracyText(acc([{ hours: 1, mae: null, sampleCount: 0, sufficient: false }]))).toMatch(/chưa đủ dữ liệu/);
  });
});
