# Implementation Plan: 004 — Đánh dấu giờ/ngày vượt ngưỡng thời tiết (T5.3-1 / #99)

- **Branch:** `feature/t5.3-1-weather-thresholds` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Implemented & Verified

---

## Summary

Triển khai module đánh dấu ngưỡng thời tiết SP-04 thuần Python trong `data-pipeline/src/brweather_data/quality/weather_thresholds.py` (không cần thay đổi schema DB ở bước `T5.3-1`), đọc trực tiếp từ `weather_snapshots` / `weather_hourly` / `weather_daily` hoặc dict đầu vào, và xuất hợp đồng JSON rõ ràng để Backend Java (`#100` / `T5.3-2`) và Mobile (`#101` / `T5.3-3`) nối tiếp dễ dàng.

---

## Technical Context

- **Language / Runtime:** Python 3.11+ (`dataclasses`, `datetime` chuẩn — không thêm thư viện ngoài mới).
- **Database Tables Used (Read-Only):** `weather_snapshots` (`fetched_at`), `weather_hourly` (`valid_time`, `temperature_c`, `precipitation_mm`, `weather_code`, `wind_speed_kmh`), `weather_daily` (`day`, `temperature_max_c`, `temperature_min_c`, `precipitation_sum_mm`, `weather_code`).
- **Optional Fields Supported:** `wind_gusts_kmh`, `visibility_m` (hỗ trợ sẵn nếu `open_meteo.py` / schema bổ sung sau).
- **Testing:** `pytest` (`data-pipeline/tests/test_weather_thresholds.py`) + kiểm thử chạy thật trên snapshot PostgreSQL (`flag_db_snapshot`).

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | Đầu ra luôn gắn `source: "Open-Meteo"`, `kind: "modelled"`, `issued_at` UTC và `basis` văn bản pháp quy; `None` không bao giờ biến thành `0`; ngày thiếu `< 18/24h` bỏ qua tính rét. |
| **G2 – No Fabrication** | **PASS** | Không tự công bố cấp độ rủi ro thiên tai; mọi cờ ghi rõ `"Theo dự báo của Open-Meteo, vượt ngưỡng …"`. |
| **G3 – Time & Immutability** | **PASS** | Mọi `valid_time` và `issued_at` chuẩn hóa sang UTC; gom ngày theo giờ Việt Nam (`UTC+7`) khi tính trung bình ngày và cờ ngày; chỉ đọc snapshot, không ghi đè dữ liệu. |
| **G4 – Privacy & Licensing** | **PASS** | Chỉ sử dụng dữ liệu dự báo Open-Meteo (CC BY 4.0) và ngưỡng văn bản công khai Việt Nam (QĐ 18/2021, TT 25/2022). |
| **G5 – Testability** | **PASS** | 6 bộ unit test phủ ca vượt ngưỡng, biên không vượt ngưỡng, múi giờ VN và `None`, cộng thêm chạy xác minh trên snapshot thật #25. |

---

## Project Structure

```text
BrWeather/
├── spec/004-weather-threshold-flagging/
│   ├── spec.md                         # Đặc tả yêu cầu US5.3 / T5.3-1
│   ├── plan.md                         # Kế hoạch kỹ thuật & Constitution Check
│   ├── contracts/threshold-flags.md    # Hợp đồng JSON cho Backend #100 (T5.3-2)
│   └── tasks.md                        # Danh sách task T5.3-1..3
└── data-pipeline/
    ├── src/brweather_data/quality/
    │   └── weather_thresholds.py       # Logic đánh dấu giờ/ngày & flag_db_snapshot
    └── tests/
        └── test_weather_thresholds.py  # Bộ unit test vượt & không vượt ngưỡng
```
