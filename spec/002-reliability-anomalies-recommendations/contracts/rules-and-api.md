# Contracts: 002 — Reliability, Anomalies, History & Recommendations

---

## 1. Mở rộng `reliability` trong `/api/v1/stations` (T4.1-5)

```json
"reliability": {
  "level": "low",
  "label": "Thấp – cần kiểm tra",
  "reason": "Số đo không đổi (30 µg/m³) trong 7 giờ liên tiếp, cảm biến có thể đang bị kẹt.",
  "reasonCodes": ["flatline"],
  "computedAt": "2026-12-07T03:10:00Z"
}
```

Thứ tự ưu tiên hiển thị `reason` (`details.summary`) khi đồng thời có nhiều lỗi:
`out_of_range` → `flatline` → `stale` → `neighbour_deviation`.

---

## 2. `GET /api/v1/stations/{id}/history?from={iso}&to={iso}` (T2.3-3)

Đọc trực tiếp từ `pm25_hourly_series(id, from, to)`.

```json
{
  "stationId": 4946812,
  "from": "2026-12-04T03:00:00Z",
  "to": "2026-12-07T03:00:00Z",
  "unit": "µg/m³",
  "source": "OpenAQ",
  "kind": "observed",
  "points": [
    { "time": "2026-12-07T01:00:00Z", "value": 31.7, "status": "ok" },
    { "time": "2026-12-07T02:00:00Z", "value": null, "status": "missing" }
  ]
}
```

---

## 3. `GET /api/v1/stations/{id}/anomalies?days=14` (T5.1-3)

```json
[
  {
    "id": 12,
    "stationId": 4946812,
    "startTime": "2026-12-06T12:00:00Z",
    "endTime": "2026-12-06T15:00:00Z",
    "direction": "up",
    "peakTime": "2026-12-06T14:00:00Z",
    "peakValue": 148.0,
    "baselineValue": 34.5,
    "score": 5.4,
    "category": "environment",
    "categoryLabel": "Biến động thật",
    "description": "PM2.5 tăng đột biến lên 148,0 µg/m³ (nền 72 giờ: 34,5 µg/m³); 2 trạm lân cận trong 10 km cùng tăng.",
    "reviewed": false
  }
]
```

Giá trị `category`: `data` (`Có thể do lỗi đo`), `environment` (`Biến động thật`), `needs_review` (`Cần kiểm tra`).

---

## 4. Hợp đồng Bộ quy tắc Khuyến cáo (`rules/recommendation_rules.json`)

**Đầu vào chuẩn hóa:**
```json
{
  "pm25": 65.0,
  "rain_prob_6h_max_pct": 60.0,
  "rain_sum_12h_mm": 12.0,
  "weather_codes_6h": [3, 61],
  "temp_max_today_c": 36.2,
  "uv_max_today": 8.5
}
```
*(Nếu PM2.5 cũ > 3 giờ hoặc không có dữ liệu, backend bắt buộc truyền `pm25: null`.)*

**Đầu ra chuẩn hóa:**
```json
{
  "items": [
    {
      "id": "PM_MASK",
      "group": "pm25",
      "text": "Đeo khẩu trang đạt chuẩn, đeo đúng cách khi ra ngoài.",
      "evidence": "PM2.5 hiện tại 65,0 µg/m³ (> 50 µg/m³)",
      "source": "Bộ Y tế / QCVN 05:2023"
    }
  ],
  "missing_topics": [],
  "disclaimer": "Khuyến cáo chung, không thay thế tư vấn y tế."
}
```
- **Ràng buộc đồng nhất:** Mọi triển khai (Python `recommendations.py` và Java Backend T6.2-2) phải vượt qua toàn bộ **27 ca** trong [rules/recommendation_cases.json](../../../rules/recommendation_cases.json).
