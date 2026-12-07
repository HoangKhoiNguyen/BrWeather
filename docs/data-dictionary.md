# C-18 Từ điển dữ liệu và mô tả kho dữ liệu

Kho dữ liệu là **một cơ sở dữ liệu PostgreSQL 16**, schema `public`, dùng chung cho pipeline Python (ghi) và backend Java (đọc, và ghi phần thiết bị và cảnh báo).

- Cấu trúc gốc nằm ở `db/schema.sql`; các thay đổi sau đó nằm ở `db/migrations/001…012`. Cả hai được áp bằng `scripts/db/migrate.sh` (service `migrate` trong Docker).
- Tài liệu này mô tả trạng thái **sau migration 013**. Đổi cấu trúc thì cập nhật tài liệu này trong cùng PR.

## Quy ước chung

- **Thời gian:** mọi cột thời gian là `TIMESTAMPTZ` lưu theo UTC. App và báo cáo đổi sang giờ Việt Nam (UTC+7) khi hiển thị. Giờ đo PM2.5 là **đầu giờ**: `measured_at = 08:00` nghĩa là trung bình 08:00–09:00.
- **Giá trị thiếu là `NULL`, không bao giờ là 0.** Không nội suy rồi lưu như số đo.
- **Đơn vị:** PM2.5 là µg/m³; nhiệt độ là °C; mưa là mm; khả năng mưa là %; gió là km/h và độ (hướng gió thổi tới, 0 = bắc).
- **Nguồn:** cột `source` ghi nguồn gốc. `kind` phân biệt `observed` (số đo), `modelled` (mô hình) và `forecast` (dự báo).
- **Không ghi đè dữ liệu dùng để đánh giá:**
  - Mỗi lần lấy thời tiết là một snapshot mới.
  - Dự báo PM2.5 chỉ được thêm: trigger chặn `UPDATE`.
  - Kết quả đánh giá dự báo giữ lịch sử.

## Sơ đồ quan hệ

```
fire_hotspots (độc lập, theo tọa độ)
stations ─┬─< air_measurements          (station_id)
          ├─< reliability_scores        (station_id)
          ├─< pm25_forecasts            (station_id)
          ├─< anomalies                 (station_id)
          ├─< forecast_evaluations      (station_id)
          └─< alert_events              (station_id)

raw_payloads ─< weather_snapshots ─┬─< weather_hourly   (snapshot_id, xóa theo snapshot)
                                   └─< weather_daily    (snapshot_id, xóa theo snapshot)

devices ─< alert_subscriptions ─< alert_events          (xóa thiết bị thì xóa theo)
ingest_runs ─< raw_payloads (run_id, không ràng buộc khóa ngoại)
```

## Luồng ghi

| Bảng | Ghi bởi | Tần suất | Đọc bởi |
|---|---|---|---|
| `stations` | `ingest_hourly`, `backfill_pm25` (upsert từ OpenAQ `/locations`) | Mỗi giờ | Backend (mọi API trạm), pipeline |
| `raw_payloads` | `ingest_hourly`, `backfill_pm25` | Mỗi lần gọi nguồn | Truy vết; không dùng trong API |
| `air_measurements` | `ingest_hourly`, `backfill_pm25`; `compute_reliability` sửa `quality_flag` thành `flatline` | Mỗi giờ | Backend, mọi job phân tích |
| `weather_snapshots`, `weather_hourly`, `weather_daily` | `ingest_hourly` (mỗi trạm một điểm, theo tọa độ trạm); `flag_weather` ghi `threshold_flags` | Mỗi giờ | Backend `/weather`, `/advice`, `/recommendations`, `/route-conditions` |
| `reliability_scores` | `compute_reliability` | Mỗi giờ | Backend (nhãn tin cậy) |
| `anomalies` | `detect_anomalies` (tạo hoặc kéo dài sự kiện); người rà soát đặt `reviewed` | Mỗi giờ | Backend `/anomalies`, `/explanations`, `/route-conditions` |
| `pm25_forecasts` | `forecast_pm25` | Mỗi giờ, 24 giờ tới | Backend `/forecast`, cảnh báo sớm, chọn giờ |
| `forecast_evaluations` | `store_forecast_evaluation` | Mỗi giờ | Backend (`forecastAccuracy` trong chi tiết trạm) |
| `fire_hotspots` | `ingest_fires` (NASA FIRMS) | Mỗi giờ | Backend `/fires` |
| `devices`, `alert_subscriptions` | Backend (`PUT /devices/{id}/subscriptions`) | Khi người dùng đổi | Backend `AlertService` |
| `alert_events` | Backend `AlertService` (phút 20 mỗi giờ, và `POST …/alerts/check`) | Mỗi giờ | Backend `GET …/alerts` |
| `ingest_runs` | Mọi job pipeline | Mỗi lượt chạy | `data_report runs`, C-06 |
| `schema_migrations` | `scripts/db/migrate.sh` | Khi có migration mới | `migrate.sh` |

## Bảng

### `stations`: trạm đo OpenAQ

Nguồn: OpenAQ v3 `/locations/{id}`. Một dòng mỗi trạm; ghi đè tên và tọa độ mỗi lần lấy.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGINT, khóa chính | Không | Mã location của OpenAQ, ví dụ 6123215 |
| `name` | TEXT | Không | Tên trạm theo OpenAQ |
| `provider` | TEXT | Có | Nhà cung cấp, ví dụ AirGradient |
| `lat`, `lon` | DOUBLE | Không | Tọa độ WGS84 |
| `pm25_sensor_id` | BIGINT | Có | Mã sensor PM2.5 của trạm trên OpenAQ, dùng để lấy số đo |
| `is_active` | BOOLEAN | Không | Mặc định `TRUE`; pipeline không đổi cột này. Đặt `FALSE` bằng tay để ẩn một trạm khỏi app (view `v_pm25_latest` chỉ lấy trạm `TRUE`). Trạm được lấy số liệu theo `ACTIVE_STATION_IDS` trong `.env` |
| `first_seen`, `last_seen` | TIMESTAMPTZ | Có | Thời điểm số đo đầu và cuối theo OpenAQ |

### `raw_payloads`: bản ghi thô từ nguồn

Giữ nguyên JSON nhận được để truy ngược và chạy lại làm sạch.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGSERIAL, khóa chính | Không | |
| `source` | TEXT | Không | `openaq` hoặc `open-meteo` |
| `request` | TEXT | Không | Đường dẫn hoặc tham số đã gọi |
| `fetched_at` | TIMESTAMPTZ | Không | Lúc pipeline nhận |
| `payload` | JSONB | Không | Nội dung trả về |
| `run_id` | BIGINT | Có | Lượt chạy trong `ingest_runs` |

### `air_measurements`: số đo không khí sạch theo giờ

Khóa chính `(source, station_id, parameter, measured_at)` chống trùng. Nạp lại cùng lô không tạo dòng mới (`ON CONFLICT DO NOTHING`). Hiện chỉ lưu PM2.5 từ OpenAQ.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `source` | TEXT | Không | `openaq` (đã dự trù `open-meteo-aq` cho số liệu mô hình, hiện chưa ghi) |
| `station_id` | BIGINT → `stations.id` | Không (thuộc khóa) | |
| `parameter` | TEXT | Không | `pm25` |
| `measured_at` | TIMESTAMPTZ | Không | Đầu giờ đo, UTC |
| `value` | DOUBLE | Có | µg/m³; NULL khi nguồn không có giá trị |
| `unit` | TEXT | Không | `µg/m³` |
| `kind` | TEXT | Không | `observed` hoặc `modelled` |
| `quality_flag` | TEXT | Không | `ok`, `out_of_range` (ngoài 0–1000), `flatline` (không đổi nhiều giờ, do `compute_reliability` gắn) hoặc `suspect`. Chỉ `ok` được dùng cho biểu đồ, dự báo và đánh giá |
| `fetched_at` | TIMESTAMPTZ | Không | Lúc pipeline lấy, để đo độ trễ của nguồn |

### `weather_snapshots`: một lần lấy dự báo thời tiết

Nguồn: Open-Meteo Forecast API, dữ liệu mô hình theo lưới. Mỗi lần lấy ở một điểm là một dòng, không ghi đè.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `snapshot_id` | BIGSERIAL, khóa chính | Không | |
| `lat`, `lon` | DOUBLE | Không | Điểm được hỏi (tọa độ trạm) |
| `fetched_at` | TIMESTAMPTZ | Không | Lúc lấy. App hiển thị đây là **thời điểm phát hành**, vì Open-Meteo không trả giờ chạy mô hình |
| `source` | TEXT | Không | `open-meteo` |
| `current_valid_time` | TIMESTAMPTZ | Có | Thời điểm mà khối "current" có hiệu lực |
| `current_temperature_c`, `current_apparent_temperature_c` | DOUBLE | Có | Nhiệt độ và nhiệt độ cảm nhận, °C |
| `current_humidity_pct` | DOUBLE | Có | Độ ẩm, % |
| `current_precipitation_mm` | DOUBLE | Có | Mưa, mm |
| `current_weather_code` | INTEGER | Có | Mã thời tiết WMO (0 trời quang … 95–99 dông) |
| `current_wind_speed_kmh`, `current_wind_direction_deg` | DOUBLE | Có | Gió |
| `current_uv_index` | DOUBLE | Có | Chỉ số UV |
| `raw_payload_id` | BIGINT → `raw_payloads.id` | Có | JSON gốc của đúng lần lấy này |
| `threshold_flags` | JSONB | Có | Cờ vượt ngưỡng SP-04 (`docs/weather-thresholds.md`), do `flag_weather` ghi. NULL = **chưa tính**, khác với "không vượt ngưỡng" |

### `weather_hourly`: dự báo theo giờ của một snapshot

Khóa chính `(snapshot_id, valid_time)`.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `snapshot_id` | BIGINT → `weather_snapshots` | Không | Xóa snapshot thì xóa theo |
| `valid_time` | TIMESTAMPTZ | Không | Giờ dự báo, UTC |
| `temperature_c`, `apparent_temperature_c` | DOUBLE | Có | °C |
| `humidity_pct` | DOUBLE | Có | % |
| `precipitation_mm` | DOUBLE | Có | mm trong giờ |
| `precipitation_prob_pct` | DOUBLE | Có | Khả năng mưa, % |
| `weather_code` | INTEGER | Có | Mã WMO |
| `wind_speed_kmh`, `wind_direction_deg` | DOUBLE | Có | Gió |
| `uv_index` | DOUBLE | Có | UV |
| `boundary_layer_height_m` | DOUBLE | Có | Độ cao lớp biên (m); đặc trưng tiềm năng cho mô hình PM2.5, chưa dùng trong API |

### `weather_daily`: dự báo theo ngày của một snapshot

Khóa chính `(snapshot_id, day)`. `day` là **ngày UTC** theo Open-Meteo. Vì vậy backend tính lại giá trị theo ngày Việt Nam từ `weather_hourly` (nhiệt độ cao và thấp nhất, mưa, UV) và chỉ lấy `sunrise`, `sunset`, `weather_code` từ bảng này.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `snapshot_id` | BIGINT → `weather_snapshots` | Không | |
| `day` | DATE | Không | Ngày theo UTC |
| `temperature_max_c`, `temperature_min_c` | DOUBLE | Có | °C |
| `precipitation_sum_mm` | DOUBLE | Có | Tổng mưa ngày, mm |
| `precipitation_prob_max_pct` | DOUBLE | Có | Khả năng mưa cao nhất trong ngày, % |
| `weather_code` | INTEGER | Có | Mã WMO đại diện ngày |
| `sunrise`, `sunset` | TIMESTAMPTZ | Có | Mặt trời mọc, lặn |

### `reliability_scores`: mức tin cậy của trạm

Một dòng mỗi trạm mỗi lần tính; khóa chính `(station_id, computed_at)`. Quy tắc nằm ở `docs/reliability-reasons.md`.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `station_id` | BIGINT → `stations` | Không | |
| `computed_at` | TIMESTAMPTZ | Không | Lúc tính |
| `level` | TEXT | Không | `high` (không có lỗi), `medium` (chỉ `stale` hoặc chỉ `neighbour_deviation`) hoặc `low` (các trường hợp khác) |
| `reasons` | JSONB (mảng) | Không | Mã lý do: `out_of_range`, `flatline`, `stale`, `neighbour_deviation` |
| `details` | JSONB | Không | Số liệu dẫn tới kết luận và câu giải thích hiển thị trên app; ví dụ `latest_value`, `hours_since_last`, `neighbour_count`, `local_median` |

### `pm25_forecasts`: dự báo PM2.5 đã phát hành

Khóa chính `(station_id, issued_at, target_time)`. **Chỉ được thêm:** trigger `pm25_forecasts_no_update` chặn mọi `UPDATE`, để so đúng con số đã phát hành với số đo (US4.2). `DELETE` vẫn được phép.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `station_id` | BIGINT → `stations` | Không | |
| `issued_at` | TIMESTAMPTZ | Không | Thời điểm phát hành (đầu giờ chạy job) |
| `target_time` | TIMESTAMPTZ | Không | Giờ được dự báo, từ `issued_at + 1h` đến `+24h` |
| `value` | DOUBLE | Không | µg/m³ |
| `model_version` | TEXT | Không | Ví dụ `persistence-v1` (`docs/forecast-eligibility.md`) |

### `anomalies`: sự kiện PM2.5 bất thường

Một sự kiện gộp các giờ liên tiếp bị gắn cờ. Chỉ mục duy nhất `(station_id, detected_by, start_time)` giúp chạy lại job không tạo bản trùng. Tham số phát hiện nằm ở `docs/anomaly-parameters.md`.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGSERIAL, khóa chính | Không | Dùng trong `POST /explanations` |
| `station_id` | BIGINT → `stations` | Có | |
| `start_time`, `end_time` | TIMESTAMPTZ | Không | Giờ đầu và giờ cuối của sự kiện; sự kiện đang diễn ra được kéo dài mỗi giờ |
| `category` | TEXT | Không | `data` (có thể do lỗi đo), `environment` (biến động thật) hoặc `needs_review` (cần kiểm tra) |
| `description` | TEXT | Không | Câu mô tả ngắn |
| `detected_by` | TEXT | Không | Tên bộ phát hiện và phiên bản |
| `reviewed` | BOOLEAN | Không | Đã có người rà soát; job không ghi đè phân loại của sự kiện đã rà soát |
| `direction` | TEXT | Có | `up` hoặc `down` |
| `peak_time`, `peak_value` | TIMESTAMPTZ, DOUBLE | Có | Giờ lệch lớn nhất và giá trị tại giờ đó |
| `baseline_value` | DOUBLE | Có | Trung vị 72 giờ trước, µg/m³ |
| `score` | DOUBLE | Có | Robust z-score |
| `details` | JSONB | Không | Số liệu và mã lý do phân loại; lời giải thích AI chỉ được dùng số có ở đây |
| `updated_at` | TIMESTAMPTZ | Không | Lần cuối job cập nhật |

### `forecast_evaluations`: độ chính xác của dự báo đã phát hành

Khóa chính `(station_id, model_version, horizon_hours, computed_at)`. Mỗi giờ tính lại trên 7 ngày gần nhất và giữ lịch sử.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `station_id` | BIGINT → `stations` | Không | |
| `model_version` | TEXT | Không | |
| `horizon_hours` | INTEGER | Không | 1, 6 hoặc 24 |
| `window_start`, `window_end` | TIMESTAMPTZ | Không | Cửa sổ đánh giá |
| `mae` | DOUBLE | Có | Sai số tuyệt đối trung bình, µg/m³; NULL khi chưa có cặp nào |
| `sample_count` | INTEGER | Không | Số cặp dự báo và số đo (chỉ số đo `quality_flag = 'ok'`) |
| `sufficient` | BOOLEAN | Không | `sample_count` đạt ngưỡng tối thiểu (mặc định 6); app chỉ hiện MAE khi `TRUE` |
| `computed_at` | TIMESTAMPTZ | Không | |

### `fire_hotspots`: điểm cháy phát hiện từ vệ tinh

Nguồn: NASA FIRMS, VIIRS 375 m của NOAA-20 và NOAA-21, chỉ giữ khung Hà Nội và lân cận khoảng 50 km (kinh độ 105,3–106,3, vĩ độ 20,5–21,5). Mỗi dòng là một điểm nóng vệ tinh ghi nhận, **không** phải đám cháy đã xác nhận và không phải nguyên nhân gây bụi. Khóa duy nhất `(source, satellite, acq_time, lat, lon)` chống trùng.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGSERIAL, khóa chính | Không | |
| `source` | TEXT | Không | `nasa-firms` |
| `satellite` | TEXT | Không | `NOAA-20` hoặc `NOAA-21` |
| `acq_time` | TIMESTAMPTZ | Không | Lúc vệ tinh quét qua, UTC |
| `lat`, `lon` | DOUBLE | Không | Tâm điểm ảnh 375 m |
| `confidence` | TEXT | Có | `low`, `nominal` hoặc `high` theo FIRMS |
| `frp_mw` | DOUBLE | Có | Công suất bức xạ của đám cháy, MW |
| `daynight` | TEXT | Có | `D` (ngày) hoặc `N` (đêm) |
| `fetched_at` | TIMESTAMPTZ | Không | Lúc pipeline lấy |
| `raw_payload_id` | BIGINT → `raw_payloads.id` | Có | Bản thô (chỉ các điểm trong khung Hà Nội) |

### `devices`: thiết bị ẩn danh

Không có tài khoản, tên, email hay số điện thoại. Mã thiết bị là UUID do app tự sinh và lưu trên máy. Người dùng xóa được toàn bộ bằng `DELETE /devices/{id}` (nút trong Cài đặt).

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `device_id` | UUID, khóa chính | Không | |
| `created_at` | TIMESTAMPTZ | Không | |
| `push_token` | TEXT | Có | Mã nhận thông báo đẩy FCM (US7.2). NULL = thông báo đẩy tắt. Backend xóa khi FCM báo mã đã chết |

### `alert_subscriptions`: địa điểm theo dõi

Tối đa 5 dòng mỗi thiết bị.

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGSERIAL, khóa chính | Không | |
| `device_id` | UUID → `devices` | Có | Xóa thiết bị thì xóa theo |
| `label` | TEXT | Có | Tên địa điểm người dùng chọn |
| `lat`, `lon` | DOUBLE | Không | Tọa độ; cảnh báo dùng trạm gần nhất |
| `pm25_threshold` | DOUBLE | Không | Ngưỡng PM2.5, µg/m³ |
| `use_forecast` | BOOLEAN | Không | Có cảnh báo sớm khi dự báo 6 giờ tới vượt ngưỡng không |
| `enabled` | BOOLEAN | Không | Tắt thì không tạo cảnh báo mới |

### `alert_events`: cảnh báo đã tạo

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `id` | BIGSERIAL, khóa chính | Không | |
| `subscription_id` | BIGINT → `alert_subscriptions` | Có | |
| `created_at` | TIMESTAMPTZ | Không | |
| `station_id` | BIGINT → `stations` | Có | Trạm có số liệu vượt ngưỡng |
| `value` | DOUBLE | Có | Giá trị vượt ngưỡng, µg/m³ |
| `reason` | TEXT | Không | Câu lý do hiển thị cho người dùng |
| `suppressed` | BOOLEAN | Không | `TRUE` = trùng trong 60 phút nên không hiển thị (chống lặp) |
| `kind` | TEXT | Có | `observed` (số đo) hoặc `forecast` (dự báo) |
| `data_time` | TIMESTAMPTZ | Có | Giờ đo, hoặc giờ dự báo vượt ngưỡng |

### `ingest_runs`: nhật ký lượt chạy pipeline

| Cột | Kiểu | Null | Ý nghĩa |
|---|---|---|---|
| `run_id` | BIGSERIAL, khóa chính | Không | |
| `job` | TEXT | Không | Tên job, ví dụ `ingest_hourly` |
| `started_at`, `finished_at` | TIMESTAMPTZ | `finished_at` có | |
| `status` | TEXT | Không | `running`, `success`, `partial` (có trạm hoặc bước lỗi) hoặc `failed` |
| `records` | INTEGER | Không | Số bản ghi đã ghi |
| `error` | TEXT | Có | Lỗi tổng của lượt |
| `errors` | JSONB (mảng) | Không | Lỗi từng trạm hoặc bước: `station_id`, `stage`, `kind` (`source` = lỗi nguồn; `internal` = lỗi pipeline), `message` |

### `schema_migrations`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| `version` | TEXT, khóa chính | Tên file migration đã áp, ví dụ `012_forecast_evaluations` |
| `applied_at` | TIMESTAMPTZ | |

## View và hàm

| Tên | Loại | Trả về | Dùng ở |
|---|---|---|---|
| `v_pm25_latest` | View | Số đo PM2.5 mới nhất mỗi trạm đang hoạt động; trạm chưa có số thì cột số đo là NULL; `usable` = có giá trị và cờ `ok` | API trạm |
| `pm25_hourly_series(station, from, to)` | Hàm | Đúng một dòng mỗi giờ trong khoảng; `value` NULL khi thiếu hoặc bị gắn cờ; `raw_value`, `quality_flag`, `status` (`ok`, `flagged`, `missing`) | Biểu đồ lịch sử (giờ thiếu không vẽ 0) |
| `v_weather_current_latest` | View | Thời tiết hiện tại của snapshot mới nhất mỗi điểm | `/weather` |
| `v_weather_daily_latest` | View | Dự báo theo ngày của snapshot mới nhất mỗi điểm, kèm `issued_at` | `/weather` |
| `v_reliability_latest` | View | Mức tin cậy mới nhất mỗi trạm | API trạm |
| `v_pm25_forecast_latest` | View | Bản dự báo mới nhất mỗi trạm | `/forecast`, cảnh báo, chọn giờ |
| `v_forecast_evaluation_latest` | View | Lần đánh giá dự báo mới nhất mỗi trạm | Chi tiết trạm |
| `pm25_forecasts_no_update` | Hàm và trigger | Chặn `UPDATE` trên `pm25_forecasts` | |

## Dữ liệu ngoài kho

| Dữ liệu | Ở đâu | Ghi chú |
|---|---|---|
| Quy tắc khuyến cáo, ngưỡng nhạy cảm, mẫu giải thích, 30 ca kiểm thử | `rules/*.json` | Pipeline (bản tham chiếu Python) và backend Java đọc chung |
| Địa điểm đã lưu, nhóm nhạy cảm, mã thiết bị | Bộ nhớ trên điện thoại (AsyncStorage) | Không lưu trên máy chủ. Nhóm nhạy cảm chỉ gửi kèm từng lần gọi `/advice`; mã thiết bị chỉ lưu khi dùng cảnh báo |
| Lời giải thích AI | Bộ nhớ đệm trong backend theo `anomaly id` và `updated_at` | Mất khi khởi động lại backend |
| Tuyến đường Mapbox, dữ liệu aqicn | Không lưu | Điều khoản nguồn (`docs/data-sources.md`) |
| Bộ dữ liệu huấn luyện và đánh giá offline | `data/` (không đưa vào git), báo cáo trong `reports/` | |
| Bản sao lưu | `backups/` trên máy chủ | `docs/ops/c15-sao-luu-phuc-hoi.md` |
