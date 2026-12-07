# Feature Specification: 004 — Đánh dấu giờ/ngày dự báo vượt ngưỡng thời tiết (US5.3 / T5.3-1 / #99)

- **Feature Branch:** `feature/t5.3-1-weather-thresholds`
- **Created:** 2026-12-07
- **Status:** Implemented & Verified (T5.3-1 / #99); sẵn sàng nối Backend (#100) và Mobile (#101)
- **GitHub References:** Story `#25` (US5.3), Task `#99` (`T5.3-1`), Phụ thuộc `#38` (`SP-04`), `#68` (`T1.3-2`), Hậu nối `#100` (`T5.3-2`), `#101` (`T5.3-3`)
- **Căn cứ nghiệp vụ:** [docs/weather-thresholds.md](../../docs/weather-thresholds.md) (SP-04, duyệt 12/11/2026)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Nhận biết giờ trong dự báo sắp tới có hiện tượng thời tiết vượt ngưỡng (US5.3 / #25) — **Priority: P1**

Là người dân Hà Nội, tôi muốn các giờ trong dự báo thời tiết có mưa to ngắn hạn, gió mạnh, gió giật mạnh, dông hoặc sương mù dày được đánh dấu rõ ràng để chủ động tránh di chuyển nguy hiểm.

- **Independent Test:** Chạy `evaluate_hourly()` trên chuỗi giờ vượt ngưỡng và không vượt ngưỡng (kể cả giá trị đúng biên) và xác minh mã cờ + thông điệp dẫn nguồn Open-Meteo.

**Acceptance Scenarios:**
1. **Given** chuỗi `weather_hourly` có tổng trượt 12 giờ `precipitation_mm` > `25 mm`, **When** chạy `evaluate_hourly`, **Then** gắn cờ `heavy_rain_12h` (*"Mưa to trong thời gian ngắn"*, `> 25 mm/12 giờ`). Nếu tổng trượt đúng bằng `25.0 mm` thì **không** gắn cờ.
2. **Given** giờ có `wind_speed_kmh >= 39.0` (cấp 6 trở lên), **When** chạy `evaluate_hourly`, **Then** gắn cờ `strong_wind`; nếu có thêm `wind_gusts_kmh >= 50.0` (cấp 7 trở lên) thì gắn cờ `strong_wind_gust`. Ở `38.9 km/h` thì **không** gắn cờ.
3. **Given** giờ có `weather_code` thuộc `{95, 96, 99}`, **When** chạy `evaluate_hourly`, **Then** gắn cờ `thunderstorm` (*"Có dông"*).
4. **Given** giờ có `weather_code` thuộc `{45, 48}` hoặc `visibility_m < 1000`, **When** chạy `evaluate_hourly`, **Then** gắn cờ `fog` (*"Sương mù"*).

---

### User Story 2 — Nhận biết ngày trong dự báo 7 ngày có nắng nóng, rét đậm/hại, mưa to hoặc đợt nắng nóng (US5.3 / #25) — **Priority: P1**

Là người dân, tôi muốn các ngày trong dự báo 7 ngày vượt ngưỡng nắng nóng, đợt nắng nóng, rét đậm/rét hại, mưa to/rất to, dông hoặc sương mù được đánh dấu đúng theo ngày giờ Việt Nam (`UTC+7`).

- **Independent Test:** Chạy `evaluate_daily()` với chuỗi ngày Việt Nam (kiểm tra ranh giới `17:00 UTC` = `00:00` ngày hôm sau theo giờ VN), các mức biên nóng/lạnh/mưa và chuỗi 2 ngày vs 3 ngày nắng nóng liên tiếp.

**Acceptance Scenarios:**
1. **Given** `temperature_max_c` của một ngày là `35.5°C` / `37.0°C` / `39.2°C`, **When** chạy `evaluate_daily`, **Then** gắn đúng mức cao nhất tương ứng `heat` (`> 35°C`), `heat_severe` (`37–39°C`), `heat_extreme` (`>= 39°C`). Ở `35.0°C` thì **không** gắn cờ.
2. **Given** có `>= 3` ngày liên tiếp với `temperature_max_c > 35°C`, **When** chạy `evaluate_daily`, **Then** các ngày trong chuỗi đó được gắn thêm cờ `heat_wave` (*"Đợt nắng nóng"*). Chuỗi chỉ có `2` ngày liên tiếp thì **không** gắn `heat_wave`.
3. **Given** 24 giờ của một ngày theo giờ Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`) có nhiệt độ trung bình `< 15°C` hoặc `< 13°C` (với tối thiểu 18/24 giờ có dữ liệu), **When** chạy `evaluate_daily`, **Then** gắn cờ `severe_cold` (*"Rét đậm"*) hoặc `severe_cold_harmful` (*"Rét hại"*). Ở đúng `15.0°C` thì **không** gắn cờ.
4. **Given** `precipitation_sum_mm` của một ngày là `55 mm` hoặc `105 mm`, **When** chạy `evaluate_daily`, **Then** gắn cờ `heavy_rain` (`> 50 mm/24h`) hoặc `very_heavy_rain` (`> 100 mm/24h`). Ở đúng `50.0 mm` thì **không** gắn cờ.

---

### Edge Cases

- **Dữ liệu `NULL` / thiếu cột tùy chọn (`wind_gusts_kmh`, `visibility_m`):** Tuyệt đối không chuyển `None` thành `0`; các quy tắc phụ thuộc trường bị `None` phải bỏ qua an toàn.
- **Ngày thiếu nhiều giờ khi tính nhiệt độ trung bình (rét đậm/rét hại):** Nếu một ngày VN có ít hơn `18/24` giờ có `temperature_c`, không tính trung bình ngày và không gắn cờ rét để tránh thiên lệch theo giờ ban đêm.
- **Lệch múi giờ UTC vs Việt Nam:** Một giờ lúc `2026-12-08T18:00:00Z` tương ứng `2026-12-09 01:00` giờ VN — phải được gom vào ngày `2026-12-09` khi tính trung bình nhiệt độ ngày và mã dông/sương mù theo ngày.
- **Không công bố cảnh báo thiên tai chính thức:** Mọi cờ phải ghi rõ *"Theo dự báo của Open-Meteo, vượt ngưỡng …"* kèm thời điểm phát hành (`issued_at`) và căn cứ văn bản (QĐ 18/2021, TT 25/2022, KTTV).

---

## Requirements *(bắt buộc)*

- **FR-401:** Cung cấp hàm thuần `evaluate_hourly(hourly_rows)` và `evaluate_daily(daily_rows, hourly_rows)` tại `data-pipeline/src/brweather_data/quality/weather_thresholds.py` bám sát toàn bộ bảng ngưỡng `docs/weather-thresholds.md` (SP-04).
- **FR-402:** Cung cấp hàm `evaluate_snapshot(hourly_rows, daily_rows, issued_at)` và `flag_db_snapshot(conn, snapshot_id)` trả JSON có cấu trúc chuẩn (`source`, `kind`, `issued_at`, `hourly_flagged`, `daily_flagged`) sẵn sàng cho Backend `#100` (`T5.3-2`) tích hợp vào `GET /api/v1/weather`.
- **FR-403:** Mọi cờ trả về đều chứa đủ trường truy vết: `code`, `phenomenon`, `label`, `value`, `threshold`, `unit`, `basis`, `advice_note`.
- **FR-404:** Có bộ unit test tự động tại `data-pipeline/tests/test_weather_thresholds.py` kiểm chứng cả ca **vượt ngưỡng**, ca **không vượt ngưỡng tại đúng giá trị biên**, quy đổi ngày Việt Nam và xử lý `None`.

---

## Success Criteria *(đo lường được)*

- **SC-401:** 100% unit test trong `tests/test_weather_thresholds.py` đạt (bao phủ đủ 6 nhóm hiện tượng SP-04: nắng nóng/đợt nắng nóng, rét đậm/hại, mưa 12h/24h, gió/gió giật, dông, sương mù + ca biên + ca `None`).
- **SC-402:** Toàn bộ bộ test hiện hữu của `data-pipeline` không bị hồi quy (`117+` test đạt).
- **SC-403:** Chạy `flag_db_snapshot` trên snapshot Open-Meteo thật trong PostgreSQL hoạt động ổn định, không lỗi và gắn cờ khớp dữ liệu thực tế.
