# Contract: 005 — Routing Result Schema (T9.1-1 → T9.1-2 / #125)

Đầu ra chuẩn của `fetch_route(origin, destination, profile="driving")`, làm đầu vào trực tiếp cho task `#125` (`T9.1-2` chọn 3–5 điểm trên tuyến và thời điểm đi qua từng điểm).

```json
{
  "source": "Mapbox Directions",
  "profile": "driving",
  "fetched_at": "2026-12-07T07:00:00+00:00",
  "origin": { "lat": 21.0285, "lon": 105.8542 },
  "destination": { "lat": 21.0362, "lon": 105.7906 },
  "distance_m": 7850.4,
  "distance_km": 7.85,
  "duration_s": 1120.5,
  "duration_min": 18.7,
  "coordinates": [
    [105.85421, 21.02849],
    [105.85395, 21.02881]
  ],
  "attribution": "Directions powered by Mapbox",
  "safety_notice": "Thông tin tuyến chỉ mang tính tham khảo; luôn tuân thủ biển báo, luật giao thông và điều kiện thực tế."
}
```

- `coordinates`: mảng các điểm `[lon, lat]` theo chuẩn GeoJSON LineString trả về từ Mapbox (`overview=full`).
- `profile`: một trong `"driving"`, `"driving-traffic"`, `"walking"`, `"cycling"`.
