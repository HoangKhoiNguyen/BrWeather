# Tasks: 004 — Đánh dấu giờ/ngày vượt ngưỡng thời tiết (US5.3)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [contracts/threshold-flags.md](./contracts/threshold-flags.md)

---

## Phase 1: T5.3-1 (#99) — Logic đánh dấu & Kiểm thử tự động (`hungw05`)

- [x] T401 [US5.3] Viết đặc tả, kế hoạch kỹ thuật và hợp đồng JSON tại `spec/004-weather-threshold-flagging/`
- [x] T402 [US5.3] Triển khai `evaluate_hourly`, `evaluate_daily`, `evaluate_snapshot`, `flag_db_snapshot` tại `data-pipeline/src/brweather_data/quality/weather_thresholds.py` (`#99`)
- [x] T403 [US5.3] Viết bộ unit test ca vượt ngưỡng, biên không vượt ngưỡng, múi giờ VN và `None` tại `data-pipeline/tests/test_weather_thresholds.py` (`#99`)
- [x] T404 [US5.3] Chạy `pytest` (`6 passed` + `117 passed` không hồi quy) và xác minh `flag_db_snapshot` trên snapshot Open-Meteo thật trong PostgreSQL (`#99`)

---

## Phase 2: Hậu nối Backend & Mobile (`HoangKhoiNguyen`)

- [ ] T405 [US5.3] Backend trả cờ thời tiết bất thường trong `GET /api/v1/weather` theo `contracts/threshold-flags.md` (`#100` / T5.3-2)
- [ ] T406 [US5.3] Mobile hiển thị cờ thời tiết bất thường kèm dòng *"theo dự báo của nguồn, không phải cảnh báo chính thức"* (`#101` / T5.3-3)
