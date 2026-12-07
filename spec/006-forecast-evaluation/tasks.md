# Tasks: 006 — Đánh giá sai số dự báo PM2.5 (US4.2)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [contracts/evaluation.md](./contracts/evaluation.md)

---

## Phase 1: T4.2-1 (#120) — Job tính MAE 1/6/24h trong 7 ngày (`hungw05`)

- [x] T601 [US4.2] Viết đặc tả, kế hoạch kỹ thuật và hợp đồng JSON tại `spec/006-forecast-evaluation/`
- [x] T602 [US4.2] Triển khai `data-pipeline/src/brweather_data/jobs/evaluate_forecasts.py` (tính MAE 1, 6, 24h cho từng `(station_id, model_version)` từ `pm25_forecasts` + `air_measurements` sạch, CLI bảng & `--json`) (`#120`)
- [x] T603 [US4.2] Viết bộ unit test & DB integration test tại `data-pipeline/tests/test_evaluate_forecasts.py` và chạy `pytest` (`#120`)

---

## Phase 2: Hậu nối Lưu trữ, API & UI (`hieund215`, `HoangKhoiNguyen`)

- [ ] T604 [US4.2] Tạo bảng/view lưu kết quả đánh giá dự báo mới nhất mỗi trạm (`#121` / T4.2-2)
- [ ] T605 [US4.2] Endpoint độ chính xác dự báo & cập nhật `docs/api-contract.md` (`#122` / T4.2-3)
- [ ] T606 [US4.2] Hiển thị *"lệch trung bình X µg/m³"* hoặc *"chưa đủ dữ liệu"* trên app (`#123` / T4.2-4)
