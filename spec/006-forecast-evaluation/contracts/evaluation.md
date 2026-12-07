# Contract: 006 — Forecast Evaluation Output Schema (T4.2-1 → T4.2-2 / #121 & T4.2-3 / #122)

Đầu ra JSON chuẩn của `evaluate_forecasts --days 7 --json`:

```json
{
  "evaluated_at": "2026-12-07T07:10:00+00:00",
  "window_days": 7,
  "window_start": "2026-11-30T07:00:00+00:00",
  "window_end": "2026-12-07T07:00:00+00:00",
  "unit": "µg/m³",
  "min_samples": 6,
  "stations": [
    {
      "station_id": 4946812,
      "station_name": "Công viên Nhân Chính - Khuất Duy Tiến",
      "model_version": "seasonal_naive_v1",
      "horizons": {
        "1":  { "horizon_hours": 1,  "mae": 4.25, "sample_count": 140, "sufficient": true },
        "6":  { "horizon_hours": 6,  "mae": 8.90, "sample_count": 135, "sufficient": true },
        "24": { "horizon_hours": 24, "mae": 13.40, "sample_count": 120, "sufficient": true }
      }
    }
  ]
}
```

- Khi một mốc không có mẫu nào: `"mae": null, "sample_count": 0, "sufficient": false`.
- Khi `0 < sample_count < min_samples`: `"mae"` vẫn tính giá trị trung bình thực nhưng `"sufficient": false`.
