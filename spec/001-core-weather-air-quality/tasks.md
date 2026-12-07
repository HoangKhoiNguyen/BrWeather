# Tasks: 001 — Thời tiết, PM2.5, Bản đồ Trạm & Dự báo 24 giờ (Sprint 1)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md)
- **Format:** `- [ ] [TaskID] [P?] [Story] Mô tả kèm đường dẫn file (GitHub Issue)`
  - `[P]`: Có thể thực hiện song song (khác file, không xung đột phụ thuộc).
  - `[USx]`: Gắn với User Story tương ứng trong `spec.md`.

---

## Phase 1: Setup & Shared Infrastructure (SP-01, C-03)

- [x] T001 [P] Chạy cổng dữ liệu OpenAQ cho 5 trạm hoạt động & trạm `7441`, ghi kết luận trong `reports/data_gate_conclusion.md` (`#36` / SP-01)
- [x] T002 [P] Thiết lập Docker Compose stack chung (`docker-compose.yml`, `compose.shared.yml`, `scripts/db/migrate.sh`, `scripts/env/*.sh`, `docs/shared-environment.md`) (`#40` / C-03 — code đã merge PR #171)
- [ ] T003 Dựng VPS Oracle Cloud Always Free + Tailscale + khóa OpenAQ chung và kiểm chứng `scripts/env/check-persistence.sh` (`#40` / C-03 — phụ trách `hieund215`)

---

## Phase 2: Foundational Storage & Migrations (Blocking Prerequisites)

- [x] T004 [P] Tạo schema nền `db/schema.sql` và migration `001_weather_snapshot_current.sql`, `002_weather_current_raw_link.sql` (`v_weather_current_latest`) (`#43` / T1.1-2)
- [x] T005 [P] Tạo migration `004_pm25_clean_latest.sql` (ràng buộc `quality_flag`, `v_pm25_latest`) (`#53` / T2.1-2)
- [x] T006 [P] Tạo migration `005_pm25_forecasts_append_only.sql` (trigger chặn `UPDATE`, chỉ mục `(station_id, target_time)`) (`#60` / T3.1-1)
- [x] T007 [P] Tạo migration `008_ingest_run_errors.sql` (`ingest_runs.errors` JSONB) và bộ kiểm thử `db/tests/test_storage.sql` (đã tích hợp CI)

---

## Phase 3: User Story 1 — Xem thời tiết hiện tại (US1.1 / #11) 🎯 MVP

- [x] T008 [P] [US1] Bổ sung connector `data-pipeline/src/brweather_data/connectors/open_meteo.py` lấy đủ 8 trường hiện tại + `tests/test_open_meteo.py` (`#42` / T1.1-1)
- [x] T009 [US1] Triển khai API `GET /api/v1/weather` phần hiện tại tại `backend/src/main/java/vn/brweather/controller/WeatherController.java` và `service/WeatherService.java` (`#44` / T1.1-3)
- [x] T010 [P] [US1] Triển khai màn chọn địa điểm `mobile/app/src/screens/LocationScreen.tsx` & `src/location.tsx` (xin quyền đúng lúc, chọn tay 15 quận/huyện) (`#45` / T1.1-4)
- [x] T011 [US1] Triển khai thẻ thời tiết hiện tại `mobile/app/src/screens/WeatherScreen.tsx` (đơn vị, nhãn Open-Meteo, giờ cập nhật, nhãn cũ) (`#46` / T1.1-5)
- [x] T012 [US1] Chạy kiểm thử nghiệm thu US1.1 trên Android emulator nối backend thật và lập biên bản tại `docs/qa/acceptance-us1.1-us2.2.md` (`#47` / T1.1-6)
- [ ] T013 [US1] Khắc phục lỗi QA US1.1: bỏ hardcode điểm sương (`BUG-01`), sửa góc la bàn gió & xử lý `null` (`BUG-02`, `BUG-03`), thêm đơn vị `°C` & nút đổi địa điểm (`BUG-04`), đọc `v_weather_current_latest` ở backend (`BUG-05`)

---

## Phase 4: User Story 2 — Dự báo thời tiết 24 giờ (US1.2 / #12)

- [x] T014 [US2] Triển khai `data-pipeline/src/brweather_data/quality/weather_checks.py::check_hourly_window`, `jobs/data_report.py weather`, `tests/test_weather_checks.py` và xác minh 5/5 điểm dữ liệu thật (`reports/sprint1_data_verification.md`) (`#48` / T1.2-1)
- [x] T015 [US2] Triển khai phần `hourly` 24 giờ trong `WeatherService.java` & `WeatherAggregator.java` (`#49` / T1.2-2)
- [x] T016 [US2] Hiển thị dải 24 giờ qua nửa đêm và chú thích xác suất mưa tại `mobile/app/src/screens/WeatherScreen.tsx` (`#50` / T1.2-3)
- [ ] T017 [P] [US2] Bổ sung bộ kiểm thử payload cố định trên mobile (qua nửa đêm, `null`, API lỗi) và cấu hình Jest mock (`BUG-08`) tại `mobile/app/__tests__/` (`#51` / T1.2-4)

---

## Phase 5: User Story 3 — PM2.5 hiện tại ở trạm gần nhất (US2.1 / #15)

- [x] T018 [US3] Hoàn thiện job `data-pipeline/src/brweather_data/jobs/ingest_hourly.py` & `scheduler.py` tách lỗi `source`/`internal`, kiểm chứng chạy thật 5 trạm + idempotency + lịch phút 10 (`reports/sprint1_data_verification.md`) (`#52` / T2.1-1)
- [ ] T019 [US3] Chạy liên tục 24 giờ trên VPS chung (sau T003) và dán `data_report runs --hours 24` vào issue `#52` (`#52` / T2.1-1)
- [x] T020 [US3] Triển khai `GET /api/v1/stations` và `/stations/nearest` trong `StationController.java`, `StationService.java`, `StationRepository.java` (`#54` / T2.1-3)
- [x] T021 [US3] Triển khai thẻ PM2.5 gần nhất kèm cảnh báo > 10 km trong `mobile/app/src/screens/OverviewScreen.tsx` & `components/ui.tsx` (`#55` / T2.1-4)
- [ ] T022 [US3] Kiểm thử nghiệm thu US2.1 (`#56` / T2.1-5 — phụ trách `hieund215`)

---

## Phase 6: User Story 4 — Bản đồ trạm đo Hà Nội (US2.2 / #16)

- [x] T023 [US4] Triển khai bản đồ MapLibre + OpenStreetMap tại `mobile/app/src/components/StationMap.tsx` (`#57` / T2.2-1)
- [x] T024 [US4] Nối sự kiện chạm ghim trạm mở `mobile/app/src/screens/StationDetailScreen.tsx` (`#58` / T2.2-2)
- [x] T025 [US4] Chạy kiểm thử nghiệm thu US2.2 trên emulator (ghim màu, ghim xám thiếu dữ liệu, không nội suy, chạm mở chi tiết) và lập biên bản tại `docs/qa/acceptance-us1.1-us2.2.md` (`#59` / T2.2-3)
- [ ] T026 [US4] Chốt màu ghim trạm `stale` với PO, mở rộng khung zoom mặc định cho đủ 5 trạm (`BUG-06`), guard mảng rỗng trong `BarChart` (`BUG-07`)

---

## Phase 7: User Story 5 — Dự báo PM2.5 24 giờ & Demo Sprint 1 (US3.1 / #21, C-04)

- [x] T027 [P] [US5] Triển khai `GET /api/v1/stations/{id}/forecast` và `/detail` trong `StationService.java` (`#63` / T3.1-4)
- [x] T028 [P] [US5] Hiển thị biểu đồ dự báo nét đứt & thông báo `"Chưa có dự báo"` trong `StationDetailScreen.tsx` & `ui.tsx` (`#64` / T3.1-5)
- [ ] T029 [US5] Hoàn thiện job phát hành dự báo baseline mỗi giờ (`persistence`, `seasonal_naive`) vào `pm25_forecasts` + quy tắc đủ dữ liệu 48h + báo cáo MAE mốc 1/6/24h (`#61`, `#62`, `#65`)
- [ ] T030 Hoàn thiện kịch bản demo Sprint Review (`#41` / C-04)

---

## Dependencies & Execution Order

- **Phase 1 & 2** mở đường cho toàn bộ các story; riêng `T003` (dựng VPS thật) chỉ chặn `T019` (chạy 24h liên tục), không chặn việc phát triển và kiểm thử cục bộ bằng Docker.
- **US1, US2, US3, US4, US5** có thể kiểm thử độc lập từng lát cắt dọc ngay khi Backend và DB cục bộ sẵn sàng.
- **Ưu tiên ngay lập tức:** Xử lý `T013` (`BUG-01..05`) và `T026` (`BUG-06..07`) để đóng trọn vẹn US1.1 và US2.2; hoàn tất `T003 → T019` để đóng `#52`.
