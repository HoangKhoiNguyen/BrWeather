# Research & Spikes: 003 — Planner, Alerts, Routing & Hazard Sources

Tổng hợp các tài liệu spike đã có trong repo cho Giai đoạn 3 (Sprint 3–5).

---

## 1. SP-04 — Ngưỡng thời tiết bất thường (Đã duyệt 12/11/2026)

- **Nguồn:** [docs/weather-thresholds.md](../../docs/weather-thresholds.md)
- **Tóm tắt ngưỡng chính dùng cho `T5.3-1` (`#99`):**
  - Nắng nóng: `temperature_2m_max > 35°C` (gay gắt `37–39°C`, đặc biệt gay gắt `≥ 39°C`, đợt nắng nóng ≥ 3 ngày liên tiếp > 35°C — QĐ 18/2021).
  - Rét đậm / Rét hại: trung bình 24 giờ `temperature_2m < 15°C` / `< 13°C` (TT 25/2022, QĐ 18/2021).
  - Mưa to / Mưa rất to: `> 50 mm/24h`, `> 100 mm/24h`, hoặc `> 25 mm/12h`.
  - Gió mạnh / Gió giật: `wind_speed_10m ≥ 39 km/h` (cấp 6), `wind_gusts_10m ≥ 50 km/h` (cấp 7).
  - Dông: `weather_code IN (95, 96, 99)`; Sương mù: `visibility < 1000 m` hoặc `weather_code IN (45, 48)`.

## 2. SP-03 — Khảo sát dịch vụ tính tuyến A→B (`#37` — Đã đóng)

- **Nguồn:** [reports/routing_service_survey.md](../../reports/routing_service_survey.md)
- **Mục tiêu cho `T9.1-1` (`#124`):** So sánh điều khoản, hạn mức miễn phí, chi phí và độ phủ đường phố Hà Nội giữa 2–3 dịch vụ định tuyến (ví dụ OSRM, OpenRouteService, GraphHopper) để chọn nhà cung cấp cho US9.1/US9.2.

## 3. SP-02 — Nguồn điểm cháy & Cảnh báo thiên tai (`#39` — Bản nháp chờ chốt)

- **Nguồn:** [reports/sp02_fire_disaster_sources.md](../../reports/sp02_fire_disaster_sources.md)
- **Còn cần làm:** Chạy thử API NASA FIRMS (`MAP_KEY`) cho vùng bao quanh Hà Nội trong cửa sổ 24–48 giờ và chốt đánh giá tiêu chí nguồn uy tín cho cảnh báo thiên tai chính thức trước khi triển khai `T10.1-1` (`#153`) và `T10.2-1` (`#156`).

## 4. Nghiên cứu dự báo PM2.5 (`US3.2` / `#138`)

- **Nguồn:** [reports/pm25_baseline_evaluation.md](../../reports/pm25_baseline_evaluation.md), [reports/pm25_weather_tree_model_evaluation.md](../../reports/pm25_weather_tree_model_evaluation.md), [reports/pm25_model_stability_and_prospective_plan.md](../../reports/pm25_model_stability_and_prospective_plan.md).
- **Quy tắc cổng triển khai:** Chỉ đưa mô hình cây vào job dự báo hằng giờ nếu thắng baseline `≥ 10%` MAE ở mốc 6 giờ trên dữ liệu đánh giá tiền cứu (prospective).

## 5. Ràng buộc nguồn `aqicn` (`US4.3` / `#139`)

- Theo [docs/data-sources.md](../../docs/data-sources.md), điều khoản WAQI **cấm phân phối lại dưới dạng cache/lưu trữ**. Backend hoặc Mobile chỉ truy vấn trực tiếp theo yêu cầu hiển thị đối chiếu và bắt buộc ghi nguồn World Air Quality Index Project + cơ quan quan trắc gốc.
