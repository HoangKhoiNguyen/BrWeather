# Feature Specification: 006 — Đánh giá sai số dự báo PM2.5 mốc 1, 6, 24 giờ (US4.2 / T4.2-1 / #120)

- **Feature Branch:** `feature/t4.2-1-forecast-evaluation`
- **Created:** 2026-12-07
- **Status:** Implementing (T4.2-1 / #120)
- **GitHub References:** Story `#19` (US4.2), Task `#120` (`T4.2-1`), Phụ thuộc `#62` (`T3.1-3`), Hậu nối `#121` (`T4.2-2`), `#122` (`T4.2-3`), `#123` (`T4.2-4`)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Xem dự báo PM2.5 những ngày qua đã đúng đến đâu so với số đo thật (US4.2 / #19) — **Priority: P1**

Là người dân Hà Nội, tôi muốn biết dự báo PM2.5 trong 7 ngày qua tại mỗi trạm trung bình lệch bao nhiêu `µg/m³` ở các mốc dự báo **1 giờ, 6 giờ và 24 giờ** so với số đo thực tế, và biết rõ khi trạm chưa đủ dữ liệu để đánh giá.

- **Independent Test:** Nạp các cặp dự báo (`pm25_forecasts`) và số đo thật (`air_measurements`) trong 7 ngày vào PostgreSQL (hoặc mảng in-memory), chạy `evaluate_forecasts`, kiểm tra MAE chính xác tại từng mốc `1h`, `6h`, `24h`, số mẫu `n`, và trạng thái `mae = None` khi chưa đủ cặp đối chiếu.

**Acceptance Scenarios:**
1. **Given** bảng `pm25_forecasts` có các bản phát hành với `target_time` nằm trong cửa sổ 7 ngày gần nhất `[now - 7d, now)` và `air_measurements` có số đo thật (`kind = 'observed'`, `quality_flag = 'ok'`, `value IS NOT NULL`) khớp cùng `(station_id, target_time)`, **When** chạy job `evaluate_forecasts`, **Then** tính đúng `MAE = mean(|forecast - observed|)` và số cặp hợp lệ `sample_count` cho từng `(station_id, model_version, horizon_h)` với `horizon_h ∈ {1, 6, 24}`.
2. **Given** một mốc chân trời (ví dụ `24h`) không có cặp đối chiếu hợp lệ nào (`sample_count = 0`), **When** chạy `evaluate_forecasts`, **Then** trả `mae = None` (tuyệt đối **không** trả `0.0`), `sufficient = False`.
3. **Given** một bản ghi `air_measurements` bị gắn cờ lỗi (`quality_flag IN ('out_of_range', 'flatline', 'suspect')`) hoặc là dữ liệu mô hình (`kind = 'modelled'`), **When** ghép cặp đánh giá, **Then** bản ghi đó bị loại khỏi tập đối chiếu để không làm sai lệch MAE.
4. **Given** dự báo cho một giờ tương lai (`target_time >= now`) hoặc ngoài cửa sổ 7 ngày (`target_time < now - 7d`), **When** chạy đánh giá, **Then** không đưa vào MAE 7 ngày qua.

---

### Edge Cases

- **Chưa đủ mẫu thống kê:** Nếu `0 < sample_count < min_samples` (mặc định `min_samples = 6` cặp trong 7 ngày), vẫn ghi nhận `sample_count` và `mae` nhưng đánh dấu `sufficient = False` để UI (`#123` / `T4.2-4`) biết hiển thị *"chưa đủ dữ liệu"*.
- **Nhiều `model_version` cùng tồn tại (ví dụ `persistence_v1`, `seasonal_naive_v1`, `tree_v1`):** Đánh giá độc lập theo từng `(station_id, model_version)` để phục vụ trực tiếp cổng so sánh thắng baseline `≥ 10%` ở mốc 6 giờ (`T3.2-5` / `#138`).
- **Lead-time (`horizon_h`):** Tính chính xác bằng `(target_time - issued_at) / 3600s` (khớp đúng `1`, `6`, `24` giờ; cho phép làm tròn về giờ nguyên khi `issued_at` ở phút 10 như lịch chạy `scheduler.py` — cụ thể chuẩn hóa `issued_at` về đầu giờ `date_trunc('hour', issued_at)` hoặc đo `round((target_time - issued_at) / 3600)`).
- **Trạm có số đo nhưng chưa có dự báo:** Không bịa kết quả; báo cáo rõ 0 trạm có dự báo nếu `pm25_forecasts` đang trống (khi `#62` chưa chạy).

---

## Requirements *(bắt buộc)*

- **FR-601:** Triển khai job `data-pipeline/src/brweather_data/jobs/evaluate_forecasts.py` tính MAE mốc `1, 6, 24` giờ trong cửa sổ `days` ngày gần nhất (mặc định `7`) cho từng `(station_id, model_version)`.
- **FR-602:** Chỉ đối chiếu với số đo thật sạch (`source = 'openaq'`, `parameter = 'pm25'`, `kind = 'observed'`, `quality_flag = 'ok'`, `value IS NOT NULL`).
- **FR-603:** Cung cấp cả hàm thuần `compute_horizon_metrics(pairs, horizons, min_samples)` (dễ unit test) và hàm DB `evaluate_db(conn, days=7, now=None, min_samples=6)` + CLI `python -m brweather_data.jobs.evaluate_forecasts [--days 7] [--json]`.
- **FR-604:** Xuất hợp đồng JSON rõ ràng (`contracts/evaluation.md`) để `#121` (`T4.2-2` lưu bảng/view) và `#122` (`T4.2-3` API) tích hợp trực tiếp.

---

## Success Criteria *(đo lường được)*

- **SC-601:** 100% unit test trong `tests/test_evaluate_forecasts.py` đạt (chính xác MAE 1/6/24h, lọc cờ lỗi/modelled, tách `model_version`, `None` khi thiếu mẫu, kiểm tra cửa sổ 7 ngày).
- **SC-602:** Kiểm thử tích hợp SQL chạy trực tiếp trên PostgreSQL 16 (trong transaction `ROLLBACK`) khớp 100% với tính toán thuần Python.
