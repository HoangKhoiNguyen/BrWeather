# Hợp đồng API (backend → app)

Base URL: `http://<host>:8080/api/v1`. Thời gian trả về theo ISO 8601 UTC; app tự đổi sang giờ Việt Nam. Giá trị thiếu là `null`, không bao giờ là `0`.

Mọi số liệu đều kèm `source`, `kind` (`observed` | `modelled` | `forecast`) và thời điểm.

| Phương thức | Đường dẫn | Chức năng | Mô tả |
|---|---|---|---|
| GET | `/stations?lat=&lon=` | F01 | Danh sách trạm, tọa độ, `distanceKm` tới điểm `lat`/`lon`, bản ghi PM2.5 mới nhất, độ tin cậy, trạng thái (`ok` / `stale` / `missing`); sắp xếp theo khoảng cách |
| GET | `/stations/nearest?lat=&lon=` | F01, F11 | Trạm gần nhất và `distanceKm` |
| GET | `/stations/{id}/detail` | F02–F04 | Gộp cho màn hình chi tiết: `history` 24 giờ, `forecast`, `forecastIssuedAt`, `modelVersion`, `anomalies` (14 ngày gần nhất; mỗi phần tử có `id`, `time` = giờ đầu, `endTime` = giờ cuối tính cả giờ đó, `category`, `description`). `forecastAccuracy` (US4.2): `modelVersion`, `windowStart`, `windowEnd`, `computedAt`, `horizons[]` = `{hours, mae, sampleCount, sufficient}` của các mốc 1, 6, 24 giờ trong 7 ngày qua; `null` khi chưa đánh giá lần nào. App ghi "chưa đủ dữ liệu để đánh giá" cho mốc `sufficient = false`. Trạm chưa đủ dữ liệu: `forecast`, `forecastIssuedAt`, `modelVersion` là `null` |
| GET | `/stations/{id}/history?days=1\|3\|7` | F02, US2.3 | `{stationId, days, unit, source, kind, points}`: PM2.5 theo giờ của 1, 3 hoặc 7 ngày gần nhất tới giờ hiện tại, cũ trước mới sau; giờ thiếu `value: null`. `days` khác 1/3/7: 400. Trạm không tồn tại: 404 |
| GET | `/stations/{id}/forecast` | F03 | Dự báo 24 giờ, `issuedAt`, `modelVersion`, `points`. Chưa có dự báo: `available: false`, các trường còn lại `null`. Trạm không tồn tại: 404 |
| GET | `/stations/{id}/anomalies?days=14` | F04 | Danh sách bất thường, loại `data` / `environment` / `needs_review` |
| GET | `/weather?lat=&lon=` | F09 | Hiện tại, 24 giờ, 7 ngày; `source`, `kind` (luôn `modelled` với Open-Meteo), `fetchedAt` (cũng là thời điểm phát hành dự báo), `validTime`. App gắn nhãn "cũ" khi `fetchedAt` quá 3 giờ. Chi tiết trường ở mục "Thời tiết" bên dưới |
| GET | `/advice?lat=&lon=&profile=` | US6.2, US6.3 | Khuyến cáo theo bộ quy tắc `rules/recommendation_rules.json` (+ `recommendation_rules_sensitive.json` khi có `profile` = `elderly` / `child` / `cardio_respiratory`). Trả `recommendations[]` (`id`, `topic`, `message`, `evidence` = số liệu dẫn tới, `sources`), `missingTopics`, `inputs` (đầu vào đã dùng, `null` = không có dữ liệu), `station` (trạm gần nhất dùng cho PM2.5), `weatherIssuedAt`, `disclaimer`. `profile` lạ: 400. `profile` không được lưu |
| POST | `/recommendations` | F06, US8.1 | Body: `lat`, `lon`, `durationMinutes` (15–480), `windowStartHour`, `windowEndHour` (giờ Việt Nam; khung nằm trong 24 giờ tới: hôm nay nếu chưa hết, đang diễn ra thì tính từ giờ hiện tại, không thì ngày mai; qua nửa đêm được). Trả `options` (tối đa 3: `start`, `end`, `pm25`, `rainPct`, `temperatureC`, `reason`), `explanation`, `usedFallback`, `emptyReason` + `message` khi không có khung hợp lệ, `stationName`, `stationDistanceKm`, `pm25IssuedAt`, `weatherIssuedAt`. Cách chấm điểm: `rules/planner_cases.json`, `planner/PlannerEngine.java` |
| POST | `/explanations` | F05, US6.1 | Body `{"anomalyId": 123}`. Trả đúng `rules/explanation_output.schema.json`: `text` (3–4 câu), `fallback` (true = văn bản mẫu, app hiện nhãn `label` = "Văn bản mẫu"), `fallback_reason` (`llm_disabled` / `llm_error` / `quota_exceeded` / `validation_failed`), `model`, `issues`, `generated_at`. Bất thường không tồn tại: 404. Xem `docs/explanations.md` |
| GET | `/fires?hours=24\|48&lat=&lon=` | US10.1 | Điểm cháy phát hiện từ vệ tinh quanh Hà Nội (NASA FIRMS, job `ingest_fires`). Trả `hours`, `source`, `attribution`, `note` (câu "phát hiện từ vệ tinh, không phải nguyên nhân chắc chắn của bụi" phải hiển thị), `latestFetchedAt`, `hotspots[]` (`acqTime`, `lat`, `lon`, `satellite`, `confidence`, `frpMw`, `distanceKm` khi gửi `lat`/`lon`, gần nhất trước). Tối đa 200 điểm |
| GET | `/sources/compare?lat=&lon=` | US4.3 | Số PM2.5 của app (trạm OpenAQ gần nhất) cạnh aqicn và Open-Meteo Air Quality, lấy trực tiếp lúc gọi, không lưu. `sources[]`: `name`, `kind` (`observed`/`modelled`), `scale` (`ugm3`/`us_aqi`/`vn_aqi`), `value`, `unit`, `distanceKm`, `measuredAt`, `stationKey`, `stationName`, `gridKm`, `attribution`, `status` (`ok`/`stale`/`unavailable`/`not_configured`: chưa đặt `AQICN_TOKEN`). `causes[]` theo `rules/source_comparison_sentences.json`, `sentence` (một câu), `note`. Chỉ nguồn `ok` được so; số của app không `ok` thì trả câu "chưa đủ thông tin" |
| POST | `/route-conditions` | US9.1, US9.2 | Body: `from`, `to` (`lat`, `lon`, `label`), `departAt` (ISO, trong 20 giờ tới), `profile` (`driving` / `cycling` / `walking`), tùy chọn `windowStartHour`, `windowEndHour` để gợi ý giờ khởi hành. Trả `route` (nguồn, quãng đường, thời gian, `estimated` = true khi chưa có `MAPBOX_ACCESS_TOKEN` và tuyến chỉ ước lượng theo đường thẳng), `points[]` (3–5 điểm gồm đầu và cuối: giờ đi qua, thời tiết giờ đó, PM2.5 trạm gần nhất kèm khoảng cách và dự báo lúc đi qua, bất thường đang có), `summary` (câu tóm tắt + khuyến cáo theo bộ quy tắc US6.2), `departures[]` (tối đa 3 giờ khởi hành kèm lý do), `note` |
| GET | `/devices/{deviceId}/subscriptions` | F07a, US7.1 | Địa điểm theo dõi của thiết bị ẩn danh (`deviceId` = UUID do app tạo, lưu trên máy) |
| PUT | `/devices/{deviceId}/subscriptions` | F07a, US7.1 | Body: danh sách `{id?, label, lat, lon, pm25Threshold (5–500), useForecast, enabled}`, tối đa 5. Phần tử có `id` được cập nhật, không có `id` được thêm, địa điểm không còn trong danh sách bị xóa cùng cảnh báo của nó. Trả danh sách đã lưu |
| GET | `/devices/{deviceId}/alerts?days=7` | F07a, US7.1 | Cảnh báo đã gửi (không gồm lần bị chống lặp): `time`, `label`, `kind` (`observed` / `forecast`), `value`, `threshold`, `dataTime`, `stationName`, `reason` |
| POST | `/devices/{deviceId}/alerts/check` | US7.1 | Kiểm tra ngay các địa điểm của thiết bị (bình thường máy chủ kiểm tra mỗi giờ, phút 20). Trả `{sent}` |
| PUT | `/devices/{deviceId}/push-token` | US7.2 | Body `{"token": "<FCM token>"}`: bật thông báo đẩy cho thiết bị. Trả `{push: true, serverEnabled}` (`serverEnabled = false` khi máy chủ chưa cấu hình FCM) |
| DELETE | `/devices/{deviceId}/push-token` | US7.2 | Tắt thông báo đẩy (204) |
| POST | `/devices/{deviceId}/push-test` | US7.2 | Gửi một thông báo thử có nhãn. Trả `{result}`: `SENT`, `INVALID_TOKEN` (chưa có hoặc mã đã chết), `FAILED`, `DISABLED` |
| DELETE | `/devices/{deviceId}` | US7.1 | Xóa thiết bị cùng địa điểm theo dõi và cảnh báo. 204 |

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

## Cảnh báo (US7.1)

- Máy chủ kiểm tra mỗi giờ (phút 20, sau lượt pipeline phút 10) mọi địa điểm đang bật: trạm gần nhất, số đo mới nhất (chất lượng `ok`, không cũ quá 3 giờ) **lớn hơn hẳn** ngưỡng thì báo loại `observed`; nếu không và bật cảnh báo sớm thì xét giá trị dự báo cao nhất trong 6 giờ tới (`forecast`).
- Chống lặp: lần vượt ngưỡng cách lần đã gửi gần nhất của cùng địa điểm dưới 60 phút được lưu với `suppressed = true` và không hiện trong app. Logic và bảng ca: `alerts/AlertEvaluator.java`, `rules/alert_cases.json`.
- Mỗi cảnh báo có câu lý do nêu trạm, khoảng cách, giá trị, giờ và ngưỡng; cảnh báo theo dự báo ghi rõ "Đây là dự báo, có thể sai".
