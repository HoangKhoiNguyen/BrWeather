# Data Model: 001 — Core Weather, Air Quality & Forecasts

- **Database Engine:** PostgreSQL 16
- **Source of Truth:** [db/schema.sql](../../db/schema.sql) và [db/migrations/001–008](../../db/migrations/)
- **Quy ước thời gian:** Mọi cột `TIMESTAMPTZ` lưu theo **UTC**. Giá trị thiếu luôn là `NULL`.

---

## Sơ đồ quan hệ thực thể (ER Diagram)

```mermaid
erDiagram
    ingest_runs ||--o{ raw_payloads : "logs"
    stations ||--o{ air_measurements : "produces"
    stations ||--o{ pm25_forecasts : "has_forecasts"
    raw_payloads ||--o| weather_snapshots : "provenance"
    weather_snapshots ||--o{ weather_hourly : "contains_168h"
    weather_snapshots ||--o{ weather_daily : "contains_7d"

    stations {
        bigint id PK
        text name
        text provider
        double lat
        double lon
        bigint pm25_sensor_id
        boolean is_active
        timestamptz first_seen
        timestamptz last_seen
    }

    raw_payloads {
        bigserial id PK
        text source
        text request
        timestamptz fetched_at
        jsonb payload
        bigint run_id
    }

    air_measurements {
        text source PK
        bigint station_id PK,FK
        text parameter PK
        timestamptz measured_at PK
        double value
        text unit
        text kind
        text quality_flag
        timestamptz fetched_at
    }

    weather_snapshots {
        bigserial snapshot_id PK
        double lat
        double lon
        timestamptz fetched_at
        text source
        timestamptz current_valid_time
        double current_temperature_c
        double current_apparent_temperature_c
        double current_humidity_pct
        double current_precipitation_mm
        int current_weather_code
        double current_wind_speed_kmh
        double current_wind_direction_deg
        double current_uv_index
        bigint raw_payload_id FK
    }

    weather_hourly {
        bigint snapshot_id PK,FK
        timestamptz valid_time PK
        double temperature_c
        double apparent_temperature_c
        double humidity_pct
        double precipitation_mm
        double precipitation_prob_pct
        int weather_code
        double wind_speed_kmh
        double wind_direction_deg
        double uv_index
        double boundary_layer_height_m
    }

    weather_daily {
        bigint snapshot_id PK,FK
        date day PK
        double temperature_max_c
        double temperature_min_c
        double precipitation_sum_mm
        double precipitation_prob_max_pct
        int weather_code
        timestamptz sunrise
        timestamptz sunset
    }

    pm25_forecasts {
        bigint station_id PK,FK
        timestamptz issued_at PK
        timestamptz target_time PK
        double value
        text model_version
    }

    ingest_runs {
        bigserial run_id PK
        text job
        timestamptz started_at
        timestamptz finished_at
        text status
        int records
        text error
        jsonb errors
    }
```

---

## Chi tiết ràng buộc, View & Trigger (Migrations 001–008)

| Migration | Đối tượng | Quy tắc & Mục đích |
|---|---|---|
| `001_weather_snapshot_current.sql` | `weather_snapshots.current_*` | Lưu khối `current` của Open-Meteo tại thời điểm lấy (8 trường + `current_valid_time`), giữ `NULL` nếu nguồn thiếu. |
| `002_weather_current_raw_link.sql` | `raw_payload_id`, `v_weather_current_latest` | Liên kết snapshot tới JSON gốc trong `raw_payloads`; view trả bản ghi thời tiết hiện tại mới nhất cho mỗi `(lat, lon)`. |
| `003_weather_daily_forecast.sql` | `precipitation_prob_max_pct`, `v_weather_daily_latest` | Bổ sung khả năng mưa cao nhất theo ngày; view trả dự báo 7 ngày mới nhất kèm `issued_at`. |
| `004_pm25_clean_latest.sql` | `air_measurements_quality_flag_check`, `v_pm25_latest` | Ràng buộc `quality_flag IN ('ok','out_of_range','flatline','suspect')`; view trả số đo mới nhất của từng trạm đang hoạt động kèm cột `usable`. |
| `005_pm25_forecasts_append_only.sql` | Trigger chặn `UPDATE`, `idx_pm25_forecasts_station_target`, `v_pm25_forecast_latest` | Đảm bảo dự báo bất biến (kể cả `ON CONFLICT DO UPDATE` cũng bị từ chối); tăng tốc truy vấn đánh giá sai số theo `(station_id, target_time)`. |
| `008_ingest_run_errors.sql` | `ingest_runs.errors` (JSONB) | Lưu danh sách lỗi tách theo trạm và bước: `[{"station_id", "stage": "pm25"|"weather", "kind": "source"|"internal", "message"}]`. |

---

## State Transitions

### Trạng thái một lượt chạy pipeline (`ingest_runs.status`)

```text
start_run() ──► running ──┬── (0 lỗi)                       ──► success
                          ├── (stages_ok > 0 & có lỗi)       ──► partial
                          └── (stages_ok == 0 hoặc lỗi cấu hình) ──► failed
```

### Trạng thái bản ghi PM2.5 mới nhất của trạm (`StationSummary.latest.status`)

```text
measuredAt == NULL || pm25 == NULL             ──► missing  (ghim xám, "Không có dữ liệu")
now - measuredAt > brweather.stale-after-hours ──► stale    (nhãn "Dữ liệu cũ", mặc định > 3h)
ngược lại                                      ──► ok       (tô màu theo mức PM2.5)
```

### Quy tắc kiểm chứng lưu trữ (`db/tests/test_storage.sql`)
- Nạp lặp cùng lô vào `air_measurements` không tạo bản ghi trùng (`INSERT ... ON CONFLICT DO NOTHING`).
- `quality_flag` không thuộc tập cho phép bị từ chối bởi `CHECK` constraint.
- `UPDATE` trực tiếp hoặc `ON CONFLICT DO UPDATE` trên `pm25_forecasts` phải phát sinh exception từ trigger.
- `v_weather_current_latest` luôn truy ngược được `raw_payload_id` hợp lệ.
