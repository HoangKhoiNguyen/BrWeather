# Hợp đồng API (backend → app)

Base URL: `http://<host>:8080/api/v1`. Thời gian trả về theo ISO 8601 UTC; app tự đổi sang giờ Việt Nam. Giá trị thiếu là `null`, không bao giờ là `0`.

Mọi số liệu đều kèm `source`, `kind` (`observed` | `modelled` | `forecast`) và thời điểm.

| Phương thức | Đường dẫn | Chức năng | Mô tả |
|---|---|---|---|
| GET | `/stations?lat=&lon=` | F01 | Danh sách trạm, tọa độ, `distanceKm` tới điểm `lat`/`lon`, bản ghi PM2.5 mới nhất, độ tin cậy, trạng thái (`ok` / `stale` / `missing`); sắp xếp theo khoảng cách |
| GET | `/stations/nearest?lat=&lon=` | F01, F11 | Trạm gần nhất và `distanceKm` |
| GET | `/stations/{id}/detail` | F02–F04 | Gộp cho màn hình chi tiết: `history` 24 giờ, `forecast`, `forecastIssuedAt`, `modelVersion`, `anomalies` (14 ngày gần nhất; mỗi phần tử có `id`, `time` = giờ đầu, `endTime` = giờ cuối tính cả giờ đó, `category`, `description`). Trạm chưa đủ dữ liệu: `forecast`, `forecastIssuedAt`, `modelVersion` là `null` |
| GET | `/stations/{id}/history?from=&to=` | F02 | Chuỗi PM2.5 theo giờ; giờ thiếu trả `null` |
| GET | `/stations/{id}/forecast` | F03 | Dự báo 24 giờ, `issuedAt`, `modelVersion`, `points`. Chưa có dự báo: `available: false`, các trường còn lại `null`. Trạm không tồn tại: 404 |
| GET | `/stations/{id}/anomalies?days=14` | F04 | Danh sách bất thường, loại `data` / `environment` / `needs_review` |
| GET | `/weather?lat=&lon=` | F09 | Hiện tại, 24 giờ, 7 ngày; `source`, `kind` (luôn `modelled` với Open-Meteo), `fetchedAt`, `validTime`. App gắn nhãn "cũ" khi `fetchedAt` quá 3 giờ |
| POST | `/recommendations` | F06 | Body: `durationMinutes`, `windowStartHour`, `windowEndHour` (giờ Việt Nam, ngày mai), sau này thêm `lat`, `lon`. Trả `options` (tối đa 3 khung giờ, lý do), `explanation`, `usedFallback` |
| POST | `/explanations` | F05 | Body: loại (`current` / `forecast` / `recommendation`) + id. Trả đoạn giải thích, cờ `fallback` nếu dùng văn bản mẫu |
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
