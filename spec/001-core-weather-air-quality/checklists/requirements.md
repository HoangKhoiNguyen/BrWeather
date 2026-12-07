# Specification & Acceptance Checklist: 001 — Core Weather & Air Quality

- **Purpose:** Kiểm tra chất lượng đặc tả và đối chiếu trạng thái nghiệm thu thực tế cho Giai đoạn 1 (Sprint 1).
- **Updated:** 2026-12-07
- **Evidence:** [docs/qa/acceptance-us1.1-us2.2.md](../../../docs/qa/acceptance-us1.1-us2.2.md), [reports/sprint1_data_verification.md](../../../reports/sprint1_data_verification.md)

---

## Content & Spec Quality

- [x] Đặc tả bám sát 5 cổng của [constitution.md](../../constitution.md) (trung thực số liệu, `null` ≠ `0`, UTC/giờ VN, quyền riêng tư, kiểm thử).
- [x] Mọi User Story (`US1.1`, `US1.2`, `US2.1`, `US2.2`, `US3.1`) đều có kịch bản `Given / When / Then` có thể kiểm chứng độc lập.
- [x] Mọi edge case chính (từ chối quyền vị trí, mất trạm, trạm > 10 km, dữ liệu cũ > 3h, giá trị `null`, ngoài vùng phủ 25 km) đều được mô tả hành vi mong đợi rõ ràng.
- [x] Schema DB (`data-model.md`) và hợp đồng API (`contracts/rest-api.md`) khớp với mã nguồn thực tế trên `main`.

## Automated Verification Gates

- [x] `db/tests/test_storage.sql` đạt trên PostgreSQL 16 sau khi áp `schema.sql` + migrations `001–009`.
- [x] `docker compose run --rm migrate` chạy lại lần 2 báo `Migration mới áp dụng: 0`.
- [x] `pytest` đạt **58/58** (`test_weather_checks`, `test_db_weather`, `test_ingest_jobs`, `test_reliability`, `test_quality_and_ml`, `test_open_meteo`).
- [x] `mvn test` (backend Java) đạt 100%.
- [x] `npx tsc --noEmit` (mobile TypeScript) đạt 100%.
- [ ] `npm test` (mobile Jest `App.test.tsx`) đạt — *hiện đang fail do thiếu Jest mock cho `geolocation` (`BUG-08`)*.

## Live Data & Emulator Acceptance Gates

- [x] **T1.2-1 (`#48`):** `data_report weather` đạt **5/5** tọa độ Open-Meteo có 24/24 giờ liên tục UTC, 0 dòng null.
- [x] **T2.1-1 (`#52`) — Phần kỹ thuật:** `ingest_hourly` chạy thật 5 trạm OpenAQ (`success`, 0 lỗi), idempotent lần 2 (`records=0`), `scheduler` tự chạy đúng phút 10 (`03:10 UTC`, `records=24`).
- [ ] **T2.1-1 (`#52`) — Phần vận hành:** Chạy đủ 24 giờ liên tục trên VPS chung (`#40` / C-03).
- [x] **T1.1-6 (`#47`):** Đã hoàn tất 12 ca kiểm thử trên Android Emulator (`Medium_Phone_API_37.0`) và lập biên bản ghi nhận `BUG-01..05`.
- [ ] **US1.1 Sign-off:** Sửa xong `BUG-01` (hardcode điểm sương), `BUG-02` (la bàn gió), `BUG-03` (`null` → `"Không có dữ liệu"` & ẩn chấm UV) và kiểm lại.
- [x] **T2.2-3 (`#59`):** Đã hoàn tất 8 ca kiểm thử bản đồ MapLibre + OSM và chạm mở chi tiết (trạm có số & trạm xám thiếu dữ liệu) trên emulator; ghi nhận `BUG-06..07`.
