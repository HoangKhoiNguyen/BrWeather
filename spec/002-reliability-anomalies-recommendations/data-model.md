# Data Model: 002 — Reliability, Anomalies, History & Recommendations

- **Migrations áp dụng:** `003`, `006`, `007`, `009` ([db/migrations/](../../db/migrations/))
- **Rules JSON:** [rules/recommendation_rules.json](../../rules/recommendation_rules.json)

---

## 1. Dự báo thời tiết 7 ngày (`003_weather_daily_forecast.sql`)

- Bổ sung cột `weather_daily.precipitation_prob_max_pct DOUBLE PRECISION`.
- Tạo view **`v_weather_daily_latest`**: trả 7 ngày của snapshot mới nhất cho mỗi `(lat, lon)`, kèm `issued_at` (`fetched_at` của snapshot) để UI hiển thị *"Cập nhật lúc …"*.

## 2. Chuỗi PM2.5 theo giờ đủ lịch (`006_pm25_hourly_series.sql`)

- Tạo hàm SQL **`pm25_hourly_series(p_station_id BIGINT, p_from TIMESTAMPTZ, p_to TIMESTAMPTZ)`**:
  - Sinh trục thời gian đầy đủ từng giờ bằng `generate_series` ở UTC.
  - Trả các cột: `hour TIMESTAMPTZ`, `value DOUBLE PRECISION` (`NULL` khi thiếu hoặc bị gắn cờ không dùng được), `status TEXT` (`ok` | `missing` | `flagged`), `quality_flag TEXT`.
  - Đảm bảo không phụ thuộc timezone của phiên kết nối DB.

## 3. Điểm tin cậy kèm lý do (`007_reliability_details.sql`)

Bảng `reliability_scores` mở rộng cột `details JSONB NOT NULL DEFAULT '{}'` và view **`v_reliability_latest`**:

```json
{
  "level_label": "Thấp – cần kiểm tra",
  "summary": "Số đo không đổi (30 µg/m³) trong 7 giờ liên tiếp, cảm biến có thể đang bị kẹt.",
  "messages": [
    "Số đo không đổi (30 µg/m³) trong 7 giờ liên tiếp, cảm biến có thể đang bị kẹt."
  ],
  "flatline_hours": 7,
  "flatline_value": 30.0,
  "age_hours": 1.2,
  "neighbour_count": 2,
  "local_median": 42.5
}
```

> **Tương tác với `air_measurements`:** Job `compute_reliability` cập nhật `quality_flag = 'flatline'` (giữ nguyên `value`) cho các giờ cảm biến bị kẹt, giúp bộ kiểm tra đủ dữ liệu dự báo (`T3.1-2`) tự động loại giờ lỗi.

## 4. Sự kiện bất thường PM2.5 (`009_anomaly_events.sql`)

Bảng `anomalies` bổ sung các cột định lượng và truy vết:
- `direction TEXT CHECK (direction IN ('up', 'down'))`
- `peak_time TIMESTAMPTZ`, `peak_value DOUBLE PRECISION`, `baseline_value DOUBLE PRECISION`, `score DOUBLE PRECISION` (Robust Z-score)
- `details JSONB` (chứa `category_label`, `reason_code`, `neighbour_count`, `neighbour_deltas`, …)
- `updated_at TIMESTAMPTZ`
- Ràng buộc chống trùng theo `(station_id, start_time)` và bảo toàn `category` khi `reviewed = TRUE`.

## 5. Thực thể Quy tắc Khuyến cáo (`rules/recommendation_rules.json`)

Mỗi quy tắc trong mảng `rules` gồm:
- `id`: mã quy tắc (`PM_MASK`, `PM_LIMIT_OUTDOOR`, `PM_MINIMIZE_OUTDOOR`, `PM_AVOID_OUTDOOR`, `RAIN_COAT`, `RAIN_HEAVY`, `THUNDERSTORM`, `HEAT`, `HEAT_SEVERE`, `HEAT_EXTREME`, `UV_PROTECT`, `UV_AVOID_MIDDAY`).
- `group`: nhóm loại trừ (`pm25`, `rain`, `thunderstorm`, `heat`, `uv`) — chỉ giữ mức nặng nhất (`severity` cao nhất) trong mỗi nhóm.
- `metric`, `op` (`>` / `>=` / `in`), `threshold`, `text` (khuyến cáo tiếng Việt), `source` (căn cứ văn bản).
