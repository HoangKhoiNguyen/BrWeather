# Contract: 004 — Weather Threshold Flags JSON Schema (T5.3-1 → T5.3-2 / #100)

Hợp đồng dữ liệu chuẩn đầu ra của `evaluate_snapshot()` / `flag_db_snapshot()`, dùng làm tham chiếu cho Backend (`#100` / `T5.3-2`) khi mở rộng `GET /api/v1/weather` và Mobile (`#101` / `T5.3-3`).

---

## Cấu trúc đầu ra chuẩn

```json
{
  "source": "Open-Meteo",
  "kind": "modelled",
  "issued_at": "2026-12-07T03:16:24.714203+00:00",
  "hourly_flagged": [
    {
      "valid_time": "2026-12-08T18:00:00+00:00",
      "flags": [
        {
          "code": "fog",
          "phenomenon": "fog",
          "label": "Sương mù",
          "value": 45,
          "threshold": "Tầm nhìn < 1000 m hoặc WMO 45/48",
          "unit": "WMO",
          "basis": "QĐ 18/2021/QĐ-TTg Điều 5 khoản 20",
          "advice_note": "Theo dự báo của Open-Meteo, vượt ngưỡng sương mù (tầm nhìn < 1 km hoặc WMO 45/48)."
        }
      ]
    }
  ],
  "daily_flagged": [
    {
      "day": "2026-12-08",
      "flags": [
        {
          "code": "fog",
          "phenomenon": "fog",
          "label": "Sương mù",
          "value": 45,
          "threshold": "WMO 45/48",
          "unit": "WMO",
          "basis": "QĐ 18/2021/QĐ-TTg Điều 5 khoản 20",
          "advice_note": "Theo dự báo của Open-Meteo, vượt ngưỡng sương mù (mã WMO 45/48)."
        }
      ]
    }
  ]
}
```

## Bảng mã cờ (`code`)

| Scope | `code` | `phenomenon` | Điều kiện | Căn cứ |
|---|---|---|---|---|
| Hourly | `heavy_rain_12h` | `rain` | Tổng trượt 12h `precipitation_mm > 25` | KTTV quốc gia |
| Hourly | `strong_wind` | `wind` | `wind_speed_kmh >= 39` | Phụ lục III QĐ 18/2021 |
| Hourly | `strong_wind_gust` | `wind` | `wind_gusts_kmh >= 50` (nếu có) | Phụ lục III QĐ 18/2021 |
| Hourly / Daily | `thunderstorm` | `thunderstorm` | `weather_code IN (95, 96, 99)` | TT 25/2022 Đ3 k8 |
| Hourly / Daily | `fog` | `fog` | `weather_code IN (45, 48)` hoặc `visibility_m < 1000` | QĐ 18/2021 Đ5 k20 |
| Daily | `heat` | `heat` | `35 < temperature_max_c < 37` | QĐ 18/2021 Đ5 k21 |
| Daily | `heat_severe` | `heat` | `37 <= temperature_max_c < 39` | QĐ 18/2021 Đ47 |
| Daily | `heat_extreme` | `heat` | `temperature_max_c >= 39` | QĐ 18/2021 Đ47 |
| Daily | `heat_wave` | `heat` | `>= 3` ngày liên tiếp `temperature_max_c > 35` | QĐ 18/2021 Đ47 |
| Daily | `severe_cold` | `cold` | TB ngày VN (≥ 18h) `13 <= mean < 15` | TT 25/2022 Đ3 k6 |
| Daily | `severe_cold_harmful` | `cold` | TB ngày VN (≥ 18h) `mean < 13` | QĐ 18/2021 Đ5 k18 |
| Daily | `heavy_rain` | `rain` | `50 < precipitation_sum_mm <= 100` | QĐ 18/2021 Đ5 k17 |
| Daily | `very_heavy_rain` | `rain` | `precipitation_sum_mm > 100` | QĐ 18/2021 Đ5 k17 |
