# Implementation Plan: 006 — Đánh giá sai số dự báo PM2.5 (T4.2-1 / #120)

- **Branch:** `feature/t4.2-1-forecast-evaluation` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Implementing

---

## Summary

Triển khai job `data-pipeline/src/brweather_data/jobs/evaluate_forecasts.py` so sánh các bản dự báo bất biến trong `pm25_forecasts` với số đo PM2.5 sạch trong `air_measurements` theo cửa sổ 7 ngày gần nhất, tính MAE tại đúng 3 mốc `1, 6, 24` giờ cho từng `(station_id, model_version)` và hỗ trợ xuất bảng đọc nhanh hoặc JSON chuẩn cho `#121` (`T4.2-2`) và `#122` (`T4.2-3`).

---

## Technical Context

- **Database Tables (Read-Only):**
  - `pm25_forecasts` (`station_id`, `issued_at`, `target_time`, `value`, `model_version` — có sẵn chỉ mục `(station_id, target_time)` từ migration `005` và trigger append-only).
  - `air_measurements` (`station_id`, `measured_at`, `value`, `kind`, `quality_flag` — lọc `parameter = 'pm25' AND kind = 'observed' AND quality_flag = 'ok' AND value IS NOT NULL`).
  - `stations` (`id`, `name`, `is_active`).
- **Lead-time Alignment:** Vì `scheduler.py` chạy vào phút 10 mỗi giờ (ví dụ `issued_at = 02:10 UTC`, `target_time = 03:00 UTC` là mốc +1h), lead-time được tính từ `date_trunc('hour', issued_at)` tới `date_trunc('hour', target_time)`: `EXTRACT(EPOCH FROM (date_trunc('hour', f.target_time) - date_trunc('hour', f.issued_at))) / 3600`.
- **Testing:** `pytest` (`data-pipeline/tests/test_evaluate_forecasts.py`) gồm cả unit tests thuần Python và integration test chạy SQL trên PostgreSQL 16 trong transaction `ROLLBACK`.

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | Mốc không có mẫu trả `mae = null` (không bao giờ trả `0.0`); chỉ đối chiếu số đo `observed` có `quality_flag = 'ok'`. |
| **G2 – No Fabrication** | **PASS** | Gắn cờ `sufficient: false` khi `sample_count < min_samples` (mặc định 6) để UI không suy diễn quá mức từ vài mẫu lẻ. |
| **G3 – Time & Immutability** | **PASS** | Đọc từ `pm25_forecasts` bất biến (append-only, migration `005`); mọi cửa sổ đánh giá tính theo UTC. |
| **G4 – Privacy & Licensing** | **PASS** | Chỉ đọc DB nội bộ (`require_openaq_key=False`), không gọi mạng hay dùng khóa bí mật. |
| **G5 – Testability** | **PASS** | Unit test + integration test SQL trên PostgreSQL 16. |
