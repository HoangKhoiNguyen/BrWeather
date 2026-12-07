# Implementation Plan: 001 — Thời tiết, PM2.5, Bản đồ Trạm & Dự báo 24 giờ

- **Branch:** `001-core-weather-air-quality` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Implemented & Under QA Verification

---

## Summary

Xây dựng lõi end-to-end của brWeather từ nguồn dữ liệu thật (**OpenAQ API v3** + **Open-Meteo**) qua **Python Data Pipeline**, lưu trữ chuẩn UTC trong **PostgreSQL 16** (có migration tự động và ràng buộc toàn vẹn), phục vụ qua **Spring Boot REST API v1**, và hiển thị trên ứng dụng Android **React Native + TypeScript** tích hợp bản đồ **MapLibre + OpenStreetMap**. Toàn bộ hệ thống đóng gói bằng **Docker Compose** để chạy đồng nhất trên máy cá nhân và máy chủ chung (Oracle Cloud Always Free + Tailscale).

---

## Technical Context

| Thành phần | Công nghệ / Phiên bản |
|---|---|
| **Data Pipeline** | Python 3.11+, `psycopg 3`, `requests`, `pandas`, `scikit-learn`, `pytest` |
| **Backend API** | Java 21, Spring Boot 3.3.5, Spring JDBC (`JdbcTemplate`), Maven 3.9 |
| **Mobile App** | React Native 0.88.1, React 19.3, TypeScript 6, `@maplibre/maplibre-react-native` 11.5, `@react-native-community/geolocation` 3.4 |
| **Database** | PostgreSQL 16 (`TIMESTAMPTZ` UTC, JSONB, Views, Triggers, Functions) |
| **Container & Infra** | Docker Compose (`db`, `migrate`, `backend`, `pipeline`, `backup`), Tailscale, Oracle Cloud `VM.Standard.A1.Flex` (2 OCPU / 6 GB RAM) |
| **Testing** | `pytest` (unit + integration), `db/tests/test_storage.sql` (SQL assertions), `mvn test` (JUnit 5), Android Emulator QA (`docs/qa/`) |
| **Constraints** | OpenAQ 60 req/min & 2.000 req/h; Open-Meteo < 10.000 req/day; không chia sẻ khóa OpenAQ; không theo dõi vị trí nền; lưu UTC / hiện giờ VN |

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS (BE/Pipeline)** / **ACTION NEEDED (FE)** | Pipeline lưu `raw_payloads` + `raw_payload_id`; Backend giữ `null` (dùng `rs.wasNull()`). **Cần sửa FE:** `BUG-01` (bỏ hardcode `"Điểm sương khoảng 19°"`), `BUG-03` (hiển thị `"Không có dữ liệu"` thay vì `–` và ẩn chấm UV tại `0` khi `null`). |
| **G2 – No Fabrication** | **PASS (Map/PM2.5)** / **ACTION NEEDED (FE)** | MapLibre chỉ vẽ ghim điểm rời rạc, không nội suy; PM2.5 dùng `µg/m³` + tên thang VN_AQI. **Cần sửa FE:** `BUG-02` (sửa góc xoay la bàn gió lệch 90° và không fallback `?? 0`). |
| **G3 – Time & Immutability** | **PASS** | Toàn bộ DB dùng `TIMESTAMPTZ` UTC; `pm25_forecasts` có trigger chặn `UPDATE` (migration `005`); `vnTime`/`vnDay` quy đổi `UTC+7` độc lập đồng hồ máy. |
| **G4 – Privacy & Licensing** | **PASS** | `.env` nằm trong `.gitignore`; `LocationScreen` cấu hình `skipPermissionRequests: true`, chỉ xin quyền lúc bấm nút; bản đồ ghi nguồn OSM; VPS bind cổng theo IP Tailscale. |
| **G5 – Testability** | **PASS** / **ACTION NEEDED (Jest)** | `pytest` 58/58 đạt, `test_storage.sql` đạt, `mvn test` đạt, biên bản emulator `docs/qa/acceptance-us1.1-us2.2.md` đã lập. **Cần sửa:** `BUG-08` (thêm Jest mock cho `geolocation` và `maplibre`). |

---

## Project Structure

```text
BrWeather/
├── docker-compose.yml                  # Stack máy cá nhân & lõi chung (db, migrate, backend, pipeline)
├── compose.shared.yml                  # Override VPS chung (external volume + backup container)
├── db/
│   ├── schema.sql                      # Schema nền
│   ├── migrations/001..008_*.sql       # Migration idempotent (current weather, views, trigger, errors)
│   └── tests/test_storage.sql          # Kiểm thử ràng buộc DB chạy trong CI
├── data-pipeline/
│   └── src/brweather_data/
│       ├── connectors/                 # openaq.py, open_meteo.py
│       ├── quality/                    # weather_checks.py, reliability.py
│       ├── jobs/                       # ingest_hourly.py, scheduler.py, data_report.py
│       └── db.py                       # Thao tác DB (save_raw, insert_pm25, insert_weather_snapshot)
├── backend/
│   └── src/main/java/vn/brweather/
│       ├── controller/                 # HealthController, StationController, WeatherController
│       ├── service/                    # StationService, WeatherService, WeatherAggregator
│       └── repository/                 # StationRepository, WeatherRepository
├── mobile/app/src/
│   ├── api/                            # client.ts, types.ts, mock.ts
│   ├── components/                     # StationMap.tsx, ui.tsx, sky.tsx, anim.tsx
│   ├── screens/                        # OverviewScreen.tsx, WeatherScreen.tsx, LocationScreen.tsx, StationDetailScreen.tsx
│   ├── location.tsx                    # LocationContext + danh sách quận/huyện Hà Nội
│   └── theme.ts                        # Thang màu PM2.5, STALE_HOURS=3, FAR_STATION_KM=10
└── scripts/
    ├── db/migrate.sh                   # Trình áp schema + migration idempotent
    └── env/                            # up.sh, status.sh, backup.sh, restore.sh, check-persistence.sh
```

---

## Execution Phases

### Phase 0 — Research & Data Gate
- Hoàn thành `SP-01` (kiểm tra cổng dữ liệu 5 trạm OpenAQ hoạt động + trạm lịch sử `7441`) → tài liệu [research.md](./research.md).
- Chốt lựa chọn hạ tầng VPS chung `C-03` (Oracle Cloud Always Free + Tailscale + Docker Compose).

### Phase 1 — Data Model, Migrations & API Contract
- Hoàn thiện schema PostgreSQL + migration `001–008` (chi tiết tại [data-model.md](./data-model.md)).
- Chốt hợp đồng REST API v1 (chi tiết tại [contracts/rest-api.md](./contracts/rest-api.md)).

### Phase 2 — Vertical Implementation (Pipeline → Backend → Mobile)
- **Pipeline:** `open_meteo.py` (đủ 8 trường `current` + 10 trường `hourly` + 7 trường `daily`), `openaq.py` (lưu từng trang raw), `weather_checks.py`, `ingest_hourly.py` (commit độc lập theo trạm/bước), `scheduler.py`, `data_report.py`.
- **Backend:** `WeatherController` / `WeatherService` (tìm snapshot gần nhất trong 25 km, 24h tiếp theo, 7 ngày), `StationController` / `StationService` (sắp xếp theo khoảng cách Haversine, phân loại `ok`/`stale`/`missing`, trả `detail` gồm 24h history lấp `null` và `forecast`).
- **Mobile:** `LocationScreen` (GPS đúng lúc + chọn tay 15 quận/huyện), `OverviewScreen` + `StationMap` (MapLibre + OpenFreeMap), `WeatherScreen`, `StationDetailScreen`.

### Phase 3 — Verification, QA Bug Remediation & Shared VPS Rollout
- Chạy xác minh dữ liệu thật và kiểm thử tự động (hoàn tất cục bộ, xem [quickstart.md](./quickstart.md)).
- Thực hiện kiểm thử nghiệm thu emulator cho US1.1 (`#47`) và US2.2 (`#59`) (hoàn tất, ghi nhận `BUG-01..08`).
- **Bước kế tiếp để đóng hoàn toàn Milestone 001:**
  1. Khắc phục `BUG-01..05` (US1.1), chốt/xử lý `BUG-06..07` (US2.2), thêm Jest mock (`BUG-08`) và cập nhật `WeatherService` đọc `v_weather_current_latest`.
  2. Hoàn tất dựng VPS chung `C-03` (`#40`) và chạy liên tục 24h để đóng `#52` (`T2.1-1`).

---

## Complexity Tracking

| Lựa chọn có chi phí phụ | Lý do chấp nhận | Phương án đơn giản hơn bị loại bỏ |
|---|---|---|
| Lưu `weather_snapshots` riêng cho từng lượt lấy (không ghi đè) | Cần đánh giá sai số dự báo và giữ lịch sử phát hành trung thực (Hiến pháp III) | Một bảng `weather_current` ghi đè — mất toàn bộ khả năng kiểm chứng dự báo |
| Tách `compose.shared.yml` với external volume `brweather_shared_pgdata` | Ngăn `docker compose down -v` vô tình xóa toàn bộ dữ liệu lịch sử trên VPS chung | Dùng chung volume mặc định của `docker-compose.yml` — rủi ro mất dữ liệu cao |
| Commit độc lập từng trạm & từng bước (`pm25`, `weather`) trong `ingest_hourly` | Một trạm OpenAQ lỗi/timeout không làm mất dữ liệu các trạm khỏe trong cùng giờ | Một transaction chung cho cả 5 trạm — một lỗi nhỏ làm rollback toàn bộ lượt |
