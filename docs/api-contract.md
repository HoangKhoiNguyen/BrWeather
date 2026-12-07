# Hợp đồng API (backend → app)

Base URL: `http://<host>:8080/api/v1`. Thời gian trả về theo ISO 8601 UTC; app tự đổi sang giờ Việt Nam. Giá trị thiếu là `null`, không bao giờ là `0`.

Mọi số liệu đều kèm `source`, `kind` (`observed` | `modelled` | `forecast`) và thời điểm.

| Phương thức | Đường dẫn | Chức năng | Mô tả |
|---|---|---|---|
| GET | `/stations?lat=&lon=` | F01 | Danh sách trạm, tọa độ, `distanceKm` tới điểm `lat`/`lon`, bản ghi PM2.5 mới nhất, độ tin cậy, trạng thái (`ok` / `stale` / `missing`); sắp xếp theo khoảng cách |
| GET | `/stations/nearest?lat=&lon=` | F01, F11 | Trạm gần nhất và `distanceKm` |
| GET | `/stations/{id}/detail` | F02–F04 | Gộp cho màn hình chi tiết: `history` 24 giờ, `forecast`, `forecastIssuedAt`, `modelVersion`, `anomalies` (14 ngày gần nhất; mỗi phần tử có `id`, `time` = giờ đầu, `endTime` = giờ cuối tính cả giờ đó, `category`, `description`). Trạm chưa đủ dữ liệu: `forecast`, `forecastIssuedAt`, `modelVersion` là `null` |
| GET | `/stations/{id}/history?days=1\|3\|7` | F02, US2.3 | `{stationId, days, unit, source, kind, points}`: PM2.5 theo giờ của 1, 3 hoặc 7 ngày gần nhất tới giờ hiện tại, cũ trước mới sau; giờ thiếu `value: null`. `days` khác 1/3/7: 400. Trạm không tồn tại: 404 |
| GET | `/stations/{id}/forecast` | F03 | Dự báo 24 giờ, `issuedAt`, `modelVersion`, `points`. Chưa có dự báo: `available: false`, các trường còn lại `null`. Trạm không tồn tại: 404 |
| GET | `/stations/{id}/anomalies?days=14` | F04 | Danh sách bất thường, loại `data` / `environment` / `needs_review` |
| GET | `/weather?lat=&lon=` | F09 | Hiện tại, 24 giờ, 7 ngày; `source`, `kind` (luôn `modelled` với Open-Meteo), `fetchedAt` (cũng là thời điểm phát hành dự báo), `validTime`. App gắn nhãn "cũ" khi `fetchedAt` quá 3 giờ. Chi tiết trường ở mục "Thời tiết" bên dưới |
| GET | `/advice?lat=&lon=&profile=` | US6.2, US6.3 | Khuyến cáo theo bộ quy tắc `rules/recommendation_rules.json` (+ `recommendation_rules_sensitive.json` khi có `profile` = `elderly` / `child` / `cardio_respiratory`). Trả `recommendations[]` (`id`, `topic`, `message`, `evidence` = số liệu dẫn tới, `sources`), `missingTopics`, `inputs` (đầu vào đã dùng, `null` = không có dữ liệu), `station` (trạm gần nhất dùng cho PM2.5), `weatherIssuedAt`, `disclaimer`. `profile` lạ: 400. `profile` không được lưu |
| POST | `/recommendations` | F06 | Body: `durationMinutes`, `windowStartHour`, `windowEndHour` (giờ Việt Nam, ngày mai), sau này thêm `lat`, `lon`. Trả `options` (tối đa 3 khung giờ, lý do), `explanation`, `usedFallback` |
| POST | `/explanations` | F05, US6.1 | Body `{"anomalyId": 123}`. Trả đúng `rules/explanation_output.schema.json`: `text` (3–4 câu), `fallback` (true = văn bản mẫu, app hiện nhãn `label` = "Văn bản mẫu"), `fallback_reason` (`llm_disabled` / `llm_error` / `quota_exceeded` / `validation_failed`), `model`, `issues`, `generated_at`. Bất thường không tồn tại: 404. Xem `docs/explanations.md` |
| PUT | `/devices/{deviceId}/subscriptions` | F07a | Địa điểm theo dõi và ngưỡng của thiết bị ẩn danh |
| GET | `/devices/{deviceId}/alerts` | F07a | Cảnh báo đã sinh, kèm lý do |

Ví dụ phần tử của `/stations`:

```json
{
  "id": 2161306,
  "name": "Minh Khai - Bắc Từ Liêm",
  "lat": 21.07, "lon": 105.76,
  "distanceKm": 7.3,
  "latest": {
    "pm25": 48.2, "unit": "µg/m³",
    "measuredAt": "2026-11-10T03:00:00Z",
    "source": "OpenAQ", "kind": "observed",
    "reliability": "high",
    "reliabilityReason": "Số đo mới, trong khoảng hợp lý và gần với 2 trạm lân cận.",
    "status": "ok"
  }
}
```

`reliability` (`high` / `medium` / `low`) và `reliabilityReason` lấy từ `v_reliability_latest` (`level` và `details.summary`, do job `compute_reliability` ghi sẵn, xem `docs/reliability-reasons.md`). Trạm chưa được chấm tin cậy: cả hai là `null`. App hiện `reliabilityReason` thành một dòng dưới nhãn tin cậy (US4.1).


## Thời tiết (`GET /weather`, US1.1–US1.3, US5.3)

- `current`: khối "hiện tại" của Open-Meteo lưu cùng snapshot (`v_weather_current_latest`); chỉ khi thiếu mới lấy giờ gần nhất trong `weather_hourly`.
- `hourly[]` (24 giờ từ giờ hiện tại): `time`, `temperatureC`, `precipitationProbPct` (khả năng mưa, xác suất), `precipitationMm` (lượng mưa), `windKmh`, `windDirectionDeg` (hướng gió **thổi tới từ**, độ), `weatherCode` (WMO), `flags`.
- `daily[]` (tối đa 7 ngày theo **lịch giờ Việt Nam**): `date`, `maxC`, `minC`, `precipitationMm` (tổng), `precipitationProbMaxPct` (cao nhất trong ngày), `weatherCode` (mã xấu nhất trong ngày), `sunrise`, `sunset` (ISO UTC, ghép theo ngày giờ Việt Nam), `flags`. Open-Meteo lưu `weather_daily` theo ngày UTC nên cao/thấp, tổng mưa và khả năng mưa được tính lại từ dữ liệu theo giờ; khi đối chiếu với `v_weather_daily_latest` sẽ lệch nhẹ ở mép ngày.
- `flags[]`: cờ vượt ngưỡng SP-04 (`docs/weather-thresholds.md`) do job `flag_weather` tính và lưu ở `weather_snapshots.threshold_flags` (migration 010). Mỗi cờ: `code`, `label`, `threshold`, `note`. Danh sách rỗng khi không vượt ngưỡng hoặc snapshot chưa được tính. App ghi rõ "Theo dự báo của Open-Meteo … Không phải cảnh báo thiên tai chính thức".
