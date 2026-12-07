# Tasks: 002 — Độ Tin Cậy, Bất Thường, Khuyến Cáo & Lịch Sử (Sprint 2)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [data-model.md](./data-model.md), [contracts/rules-and-api.md](./contracts/rules-and-api.md)

---

## Phase 1: US1.3 — Dự báo thời tiết 7 ngày (#13)

- [x] T201 [P] [US1.3] Thêm `precipitation_probability_max` trong `open_meteo.py` và kiểm tra `check_daily` (`#67` / T1.3-1 — đã merge `97bae80`)
- [x] T202 [P] [US1.3] Tạo migration `003_weather_daily_forecast.sql` (`v_weather_daily_latest`) (`#68` / T1.3-2 — đã merge)
- [ ] T203 [US1.3] Mở rộng Backend `GET /api/v1/weather` trả đủ `precipitationProbMaxPct`, `sunrise`, `sunset`, `issuedAt` từ `v_weather_daily_latest` (T1.3-3 — `nguyenhk`)
- [ ] T204 [US1.3] Hoàn thiện màn hình 7 ngày trên Mobile (T1.3-4 — `nguyenhk`)
- [ ] T205 [US1.3] Chạy kiểm thử nghiệm thu US1.3 trên emulator theo `docs/qa/acceptance-us1.3-us2.3.md` (`#71` / T1.3-5 — `hungw05`, chờ T204)

---

## Phase 2: US2.3 — Lịch sử PM2.5 nhiều ngày (#17)

- [x] T206 [P] [US2.3] Viết job `data-pipeline/src/brweather_data/jobs/backfill_pm25.py` chia khúc an toàn, idempotent (`#72` / T2.3-1 — code đã merge)
- [ ] T207 [US2.3] Chạy `backfill_pm25 --days 14` trên VPS chung và dán bảng `data_report pm25 --days 14` vào `#72` (`#72` / T2.3-1 — `hungw05`, chờ C-03)
- [x] T208 [P] [US2.3] Tạo migration `006_pm25_hourly_series.sql` (`pm25_hourly_series`) (T2.3-2 — đã merge)
- [ ] T209 [US2.3] Triển khai `GET /api/v1/stations/{id}/history?from=&to=` dùng `pm25_hourly_series` (T2.3-3 — `nguyenhk`)
- [ ] T210 [US2.3] Triển khai chọn khoảng 1/3/7 ngày trên biểu đồ `StationDetailScreen.tsx` (T2.3-4 — `nguyenhk`) & nghiệm thu (T2.3-5 — `hieund`)

---

## Phase 3: US4.1 — Độ tin cậy số liệu kèm lý do (#18)

- [x] T211 [P] [US4.1] Hoàn thiện 4 kiểm tra độ tin cậy + so trung vị cục bộ 10 km trong `quality/reliability.py` & `tests/test_reliability.py` (T4.1-1, T4.1-2 — đã merge)
- [x] T212 [P] [US4.1] Triển khai job `jobs/compute_reliability.py`, migration `007_reliability_details.sql` (`v_reliability_latest`), mẫu câu `quality/reliability_text.py` & `docs/reliability-reasons.md` (T4.1-3, T4.1-4 — đã merge)
- [ ] T213 [US4.1] Backend đọc `v_reliability_latest` trả object `reliability` đủ `label`/`reason`/`reasonCodes` và cập nhật `docs/api-contract.md` (T4.1-5 — `nguyenhk`)
- [ ] T214 [US4.1] Mobile hiển thị nhãn mức tin cậy + câu lý do (không dùng màu đỏ cho mức `low`) (T4.1-6 — `nguyenhk`)
- [ ] T215 [US4.1] Thử nhanh nhãn tin cậy với 5 người ngoài nhóm theo `docs/qa/t4.1-7-thu-nhan-tin-cay.md` (đạt ≥ 4/5) (T4.1-7 — `kiennt`)

---

## Phase 4: US5.1 & US5.2 — Phát hiện & Phân loại bất thường PM2.5 (#23, #24)

- [x] T216 [P] [US5.1] Triển khai `ml/anomaly.py`, `jobs/detect_anomalies.py`, migration `009_anomaly_events.sql`, `docs/anomaly-parameters.md`, `jobs/anomaly_review.py` (T5.1-1, T5.1-2 — đã merge)
- [x] T217 [P] [US5.2] Triển khai 5 quy tắc phân loại `quality/anomaly_classifier.py` (T5.2-1) và 10 ca giả lập có nhãn `quality/synthetic_cases.py` + `tests/fixtures/anomaly_synthetic_cases.json` (`#91` / T5.2-2 — đã đóng)
- [ ] T218 [US5.1] Backend cập nhật `/stations/{id}/anomalies` trả thêm `direction`, `peakValue`, `baselineValue`, `categoryLabel` (T5.1-3 — `nguyenhk`) và Mobile hiển thị (T5.1-4)
- [ ] T219 [US5.1] Sau backfill trên VPS, chạy `anomaly_review tune --days 30` để chốt ngưỡng và xuất 20 ca rà soát với 1 người ngoài nhóm theo `docs/qa/t5.1-6-ra-soat-bat-thuong.md` (T5.1-5, T5.1-6 — `kiennt`)

---

## Phase 5: US6.2 — Khuyến cáo quy tắc (#27) & Chuẩn bị UAT (C-05)

- [x] T220 [P] [US6.2] Hoàn thiện `rules/recommendation_rules.json`, `rules/recommendation_cases.json` (27 ca), `recommendations.py`, `docs/recommendation-rules.md` (T6.2-1, T6.2-4 — đã merge)
- [ ] T221 [US6.2] Triển khai bộ đánh giá quy tắc khuyến cáo trong Backend Java chạy qua 27 ca JUnit (T6.2-2 — `nguyenhk`) và hiển thị trên Mobile kèm câu miễn trừ y tế (T6.2-3)
- [ ] T222 Tuyển đủ 5 người tham gia UAT theo `docs/qa/c05-tuyen-uat.md` (C-05 — `kiennt`)
