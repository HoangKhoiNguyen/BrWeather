# API Contract: 001 — Core Weather & Air Quality REST API v1

- **Base URL:** `http://<host>:8080/api/v1` (Emulator Android dùng `http://10.0.2.2:8080/api/v1`; VPS chung dùng `http://<tailscale-ip>:8080/api/v1`)
- **Format:** JSON UTF-8; toàn bộ thời gian ISO 8601 UTC (`...Z`).
- **Quy tắc bất biến:** Trường thiếu trả `null` (tuyệt đối không trả `0`); mọi số liệu kèm `source`, `kind` (`observed` | `modelled` | `forecast`) và timestamp.

---

## 1. `GET /health`

Kiểm tra sức khỏe dịch vụ (dùng cho Docker healthcheck).

**Response `200 OK`:**
```json
{ "status": "ok" }
```

---

## 2. `GET /weather?lat={double}&lon={double}`

Trả thời tiết hiện tại, 24 giờ tới và 7 ngày từ snapshot Open-Meteo mới nhất trong bán kính cấu hình (`brweather.weather.max-distance-km`, mặc định `25 km`).

- **Errors:** `400 Bad Request` nếu tọa độ không hợp lệ; `404 Not Found` nếu không có snapshot trong 2 ngày gần nhất và bán kính 25 km.

**Response `200 OK`:**
```json
{
  "fetchedAt": "2026-12-07T02:30:33.104175Z",
  "validTime": "2026-12-07T02:00:00Z",
  "source": "Open-Meteo",
  "kind": "modelled",
  "distanceKm": 2.9,
  "current": {
    "temperatureC": 26.3,
    "apparentC": 30.5,
    "humidityPct": 84.0,
    "precipitationMm": 0.0,
    "windKmh": 11.0,
    "windDirectionDeg": 178.0,
    "uvIndex": 2.3,
    "weatherCode": 2
  },
  "hourly": [
    {
      "time": "2026-12-07T02:00:00Z",
      "temperatureC": 26.3,
      "precipitationProbPct": 10.0,
      "weatherCode": 2
    }
  ],
  "daily": [
    {
      "date": "2026-12-07",
      "minC": 24.0,
      "maxC": 31.0,
      "precipitationMm": 0.0,
      "weatherCode": 3
    }
  ]
}
```

> **Ghi chú đồng bộ (BUG-05):** `WeatherService` nên đọc khối `current` từ `v_weather_current_latest` (migration 001–002) thay vì lấy giờ gần nhất trong `weather_hourly`, và mở rộng `daily` thêm `precipitationProbMaxPct`, `sunrise`, `sunset` cho US1.3 (Sprint 2).

---

## 3. `GET /stations?lat={double}&lon={double}`

Danh sách tất cả trạm OpenAQ đang hoạt động (`stations.is_active = true`), kèm bản ghi PM2.5 mới nhất và khoảng cách Haversine tới `(lat, lon)`, sắp xếp tăng dần theo `distanceKm`.

**Response `200 OK`:**
```json
[
  {
    "id": 4946813,
    "name": "Số 1 đường Giải Phóng - phường Bạch Mai - ĐHBK",
    "lat": 21.0052,
    "lon": 105.8418,
    "distanceKm": 2.9,
    "latest": {
      "pm25": null,
      "unit": null,
      "measuredAt": null,
      "source": "OpenAQ",
      "kind": null,
      "reliability": "low",
      "status": "missing"
    }
  },
  {
    "id": 4946812,
    "name": "Công viên Nhân Chính - Khuất Duy Tiến",
    "lat": 21.0031,
    "lon": 105.7947,
    "distanceKm": 6.8,
    "latest": {
      "pm25": 31.7,
      "unit": "µg/m³",
      "measuredAt": "2026-12-07T01:00:00Z",
      "source": "OpenAQ",
      "kind": "observed",
      "reliability": "high",
      "status": "ok"
    }
  }
]
```

## 4. `GET /stations/nearest?lat={double}&lon={double}`

Trả phần tử đầu tiên (gần nhất) của `/stations?lat=&lon=`. Trả `404` nếu không có trạm nào.

---

## 5. `GET /stations/{id}/forecast`

Trả đợt phát hành dự báo PM2.5 24 giờ mới nhất cho trạm `{id}` (từ giờ hiện tại trở đi).

- **Khi có dự báo (`200 OK`):**
```json
{
  "stationId": 4946812,
  "available": true,
  "issuedAt": "2026-12-07T02:10:00Z",
  "modelVersion": "seasonal_naive_v1",
  "kind": "forecast",
  "points": [
    { "time": "2026-12-07T03:00:00Z", "value": 34.2 }
  ]
}
```
- **Khi chưa đủ lịch sử dự báo (`200 OK`):**
```json
{
  "stationId": 4946812,
  "available": false,
  "issuedAt": null,
  "modelVersion": null,
  "kind": "forecast",
  "points": null
}
```
- **Khi trạm không tồn tại:** `404 Not Found`.

---

## 6. `GET /stations/{id}/detail`

Endpoint gộp cho `StationDetailScreen`: lịch sử 24 giờ gần nhất (đủ 24 điểm theo giờ UTC, giờ thiếu `value: null`), dự báo 24 giờ tới, và danh sách bất thường trong 14 ngày gần nhất.

**Response `200 OK`:**
```json
{
  "history": [
    { "time": "2026-12-06T03:00:00Z", "value": 33.1 },
    { "time": "2026-12-07T02:00:00Z", "value": null }
  ],
  "forecast": null,
  "forecastIssuedAt": null,
  "modelVersion": null,
  "anomalies": []
}
```
