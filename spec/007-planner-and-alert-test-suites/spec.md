# Feature Specification: 007 — Bộ ca kiểm thử cố định cho Chọn giờ (#114) và Cảnh báo (#119)

- **Feature Branch:** `feature/t8.1-6-t7.1-5-qa-case-suites`
- **Created:** 2026-12-07
- **Status:** Implementing (T8.1-6 / #114 & T7.1-5 / #119)
- **GitHub References:** Stories `#29` (US8.1), `#30` (US7.1); Tasks `#114` (`T8.1-6`), `#119` (`T7.1-5`); Phụ thuộc tích hợp `#109`/`#110` (chọn giờ) và `#117` (cảnh báo)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Bộ ca kiểm thử cố định cho Chọn giờ ra ngoài (US8.1 / T8.1-6 / #114) — **Priority: P1**

Là nhóm phát triển & QA, tôi muốn có một bộ ca kiểm thử cố định dạng JSON (`rules/planner_cases.json`) kèm bộ đánh giá tham chiếu chạy tự động trong `pytest` (và dùng lại được trong JUnit của Backend `#110`/`#111`) để đảm bảo hàm xếp hạng khung giờ luôn nhất quán, không bao giờ coi dữ liệu thiếu là `0`, chọn tối đa 3 khung tốt nhất và trả rỗng kèm lý do khi không còn khung hợp lệ.

**Acceptance Scenarios:**
1. **Given** cửa sổ rảnh có nhiều hơn 3 khung giờ đủ dữ liệu, **When** chạy bộ xếp hạng, **Then** chỉ trả tối đa `3` khung tốt nhất theo thứ tự điểm tăng dần mức độ thuận lợi (PM2.5 thấp, khả năng mưa thấp, nhiệt độ dễ chịu) và mỗi khung có lý do nêu số liệu.
2. **Given** một khung giờ kéo dài `duration_hours` (ví dụ 2 giờ) mà chỉ cần **1 giờ** bên trong bị thiếu `pm25`, `rain_prob_pct` hoặc `temperature_c` (`null`), **When** chạy bộ xếp hạng, **Then** toàn bộ khung đó bị **loại** (không bao giờ thay `null` bằng `0`).
3. **Given** mọi khung giờ trong khoảng rảnh đều thiếu dữ liệu hoặc thời lượng yêu cầu lớn hơn khoảng rảnh, **When** chạy bộ xếp hạng, **Then** trả `options = []` kèm lý do rõ ràng (`empty_reason`).
4. **Given** một khung có `pm25 = 0` hoặc `rain_prob_pct = 0` (dữ liệu thật bằng 0), **When** chạy bộ xếp hạng, **Then** vẫn được tính hợp lệ và xếp hạng bình thường.

---

### User Story 2 — Tập sự kiện kiểm thử cố định cho Cảnh báo PM2.5 (US7.1 / T7.1-5 / #119) — **Priority: P1**

Là nhóm phát triển & QA, tôi muốn có một tập sự kiện kiểm thử cố định dạng JSON (`rules/alert_cases.json`) kèm bộ đánh giá tham chiếu chạy tự động trong `pytest` (và dùng lại được trong JUnit của Backend `#117`) để kiểm chứng chính xác logic vượt ngưỡng, chống lặp 60 phút (`suppressed = true`), phân biệt số đo vs dự báo và không cảnh báo sai khi dữ liệu lỗi/cũ/thiếu.

**Acceptance Scenarios:**
1. **Given** đăng ký theo dõi (`enabled = true`, `pm25_threshold = 50`) và số đo sạch `pm25 = 65` (`quality_flag = 'ok'`, tuổi ≤ 3 giờ), **When** đánh giá cảnh báo, **Then** sinh sự kiện cảnh báo (`suppressed = false`) kèm `reason` nêu giá trị và ngưỡng.
2. **Given** giá trị đúng bằng ngưỡng (`pm25 = 50.0` với ngưỡng `> 50`), **When** đánh giá cảnh báo, **Then** không sinh cảnh báo.
3. **Given** đã có cảnh báo gửi thành công cho cùng `subscription_id` cách đây `< 60` phút (ví dụ 30 phút hoặc 59 phút), **When** tiếp tục vượt ngưỡng, **Then** ghi nhận sự kiện với `suppressed = true` (không gửi lặp). Khi đã qua `>= 60` phút thì gửi lại bình thường (`suppressed = false`).
4. **Given** đăng ký đặt `use_forecast = false` và chỉ có dự báo vượt ngưỡng (số đo hiện tại bình thường), **When** đánh giá, **Then** không sinh cảnh báo; khi `use_forecast = true` thì sinh cảnh báo ghi rõ nguồn là dự báo.
5. **Given** số đo bị `null`, cũ hơn 3 giờ (`stale`), hoặc bị cờ lỗi (`flatline` / `out_of_range`), **When** đánh giá, **Then** tuyệt đối không phát cảnh báo giả.

---

## Requirements *(bắt buộc)*

- **FR-701:** Tạo bảng ca kiểm thử cố định `rules/planner_cases.json` (≥ 10 ca bao phủ mọi biên) + bộ đánh giá tham chiếu `data-pipeline/src/brweather_data/planner_reference.py` + test tự động `data-pipeline/tests/test_planner_cases.py`.
- **FR-702:** Tạo tập sự kiện kiểm thử cố định `rules/alert_cases.json` (≥ 10 ca chuỗi sự kiện) + bộ đánh giá tham chiếu `data-pipeline/src/brweather_data/alert_reference.py` + test tự động `data-pipeline/tests/test_alert_cases.py`.
- **FR-703:** Cả 2 file JSON đều độc lập ngôn ngữ để Backend Java (`#110`, `#117`) nạp trực tiếp vào JUnit giống `rules/recommendation_cases.json`.

---

## Success Criteria *(đo lường được)*

- **SC-701:** 100% ca trong `rules/planner_cases.json` chạy tự động và đạt qua `pytest tests/test_planner_cases.py`.
- **SC-702:** 100% chuỗi sự kiện trong `rules/alert_cases.json` chạy tự động và đạt qua `pytest tests/test_alert_cases.py`.
