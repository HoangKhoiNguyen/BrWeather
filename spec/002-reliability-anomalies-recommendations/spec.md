# Feature Specification: 002 — Độ Tin Cậy, Bất Thường PM2.5, Khuyến Cáo Quy Tắc & Lịch Sử (Sprint 2)

- **Feature Branch:** `002-reliability-anomalies-recommendations` (phần Data/ML/Rules đã merge trên `main` qua PR #174, #175; phần Backend/Mobile nối API đang triển khai)
- **Created:** 2026-11-20 (đồng bộ trạng thái thực tế: 2026-12-07)
- **Status:** Pipeline/Rules Implemented; Backend & Mobile Integration Pending
- **GitHub Epics / Stories:** `#13` (US1.3), `#17` (US2.3), `#18` (US4.1), `#23` (US5.1), `#24` (US5.2), `#27` (US6.2)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Xem dự báo thời tiết 7 ngày tới (US1.3 / #13) — **Priority: P1**

Là người dân, tôi muốn xem dự báo thời tiết 7 ngày tới để chủ động kế hoạch đi lại và công việc trong tuần.

- **Independent Test:** Chạy `check_daily` trên payload Open-Meteo thật, đối chiếu DB `v_weather_daily_latest` với màn 7 ngày trên emulator theo biên bản `docs/qa/acceptance-us1.3-us2.3.md`.

**Acceptance Scenarios:**
1. **Given** snapshot Open-Meteo mới nhất, **When** mở màn dự báo 7 ngày, **Then** hiển thị đủ 7 ngày liên tiếp (ngày đầu là hôm nay theo giờ VN), mỗi ngày gồm nhiệt độ cao/thấp (`°C`), tổng mưa (`mm`), **khả năng mưa cao nhất (`%`)**, trạng thái WMO, giờ mặt trời mọc/lặn (giờ VN) và thời điểm phát hành (`issued_at`).
2. **Given** một trường ngày bị `NULL` (ví dụ `precipitation_prob_max_pct = NULL`), **When** hiển thị trên app, **Then** hiện `"Không có dữ liệu"`, không hiển thị `0%`.

---

### User Story 2 — Xem diễn biến PM2.5 nhiều ngày tại một trạm (US2.3 / #17) — **Priority: P1**

Là người dân, tôi muốn xem diễn biến PM2.5 theo giờ trong 1, 3 hoặc 7 ngày qua để biết không khí đang tăng hay giảm.

- **Independent Test:** Chạy `backfill_pm25 --days 14`, gọi `pm25_hourly_series(station, from, to)` xác nhận giờ thiếu trả `NULL`, kiểm thử chuyển đổi 1/3/7 ngày trên app.

**Acceptance Scenarios:**
1. **Given** dữ liệu lịch sử PM2.5 đã backfill ≥ 14 ngày cho 5 trạm, **When** người dùng chọn khoảng `1 ngày`, `3 ngày`, hoặc `7 ngày`, **Then** biểu đồ vẽ đúng 24 / 72 / 168 mốc giờ theo giờ VN mà không treo UI.
2. **Given** có giờ bị mất tín hiệu (`status <> 'ok'`), **When** vẽ biểu đồ, **Then** giờ thiếu **để trống** (không nối đường qua, không vẽ điểm `0`).
3. **Given** cùng biểu đồ có cả số đo thật và dự báo/mô hình, **When** hiển thị, **Then** phải vẽ khác nét và có chú giải rõ ràng.

---

### User Story 3 — Biết mức tin cậy của số liệu PM2.5 kèm lý do dễ hiểu (US4.1 / #18) — **Priority: P1**

Là người dân, tôi muốn biết con số PM2.5 tại một trạm tin cậy đến đâu và vì sao để không bị đánh lừa bởi cảm biến kẹt hoặc số liệu quá cũ.

- **Independent Test:** Chạy `compute_reliability` trên các ca biên (khỏe, ngoài khoảng, đứng yên 6h, cũ > 3h, lệch trạm lân cận trong 10 km) và thử nhanh câu hiển thị với 5 người ngoài nhóm (`docs/qa/t4.1-7-thu-nhan-tin-cay.md`).

**Acceptance Scenarios:**
1. **Given** trạm có số đo mới (≤ 3h), nằm trong `0–1000 µg/m³`, không đứng yên và gần trung vị trạm lân cận trong 10 km, **When** job `compute_reliability` chạy, **Then** gắn mức `high` (`Cao`) kèm câu giải thích tiếng Việt tự nhiên.
2. **Given** trạm bị lỗi phạm vi (`< 0` hoặc `> 1000`), đứng yên ≥ 6 giờ liên tiếp (`flatline`), cũ > 3 giờ (`stale`), mất số đo > 24 giờ, hoặc lệch trung vị cục bộ trong 10 km (≥ 50% **và** ≥ 15 µg/m³), **When** đánh giá độ tin cậy, **Then** gán `medium` hoặc `low` (`Thấp – cần kiểm tra`), gắn cờ `flatline` vào `air_measurements` cho giờ cảm biến kẹt, và ghi câu lý do có số liệu cụ thể (ví dụ *"Số đo không đổi (30 µg/m³) trong 7 giờ liên tiếp, cảm biến có thể đang bị kẹt."*).
3. **Given** nhãn `low`, **When** hiển thị trên app, **Then** **không dùng màu đỏ hay ngôn từ báo động** gây nhầm thành "ô nhiễm cực kỳ nguy hiểm".

---

### User Story 4 — Phát hiện và phân loại bất thường PM2.5 (US5.1 / #23 & US5.2 / #24) — **Priority: P1**

Là người dân, tôi muốn biết khi PM2.5 tại trạm tăng/giảm bất thường và phân biệt đó là biến động môi trường thật, có thể do lỗi đo, hay cần kiểm tra.

- **Independent Test:** Nạp 10 ca giả lập có nhãn (`tests/fixtures/anomaly_synthetic_cases.json`), chạy `detect_anomalies` 2 lần xác minh phân loại đúng 10/10, không sinh trùng, và trích 20 ca thật rà soát với 1 người ngoài nhóm (`docs/qa/t5.1-6-ra-soat-bat-thuong.md`).

**Acceptance Scenarios:**
1. **Given** chuỗi PM2.5 theo giờ của trạm, **When** `detect_anomalies` đánh giá giờ `t` chỉ dựa trên 72 giờ quá khứ (tối thiểu 36 giờ hợp lệ), **Then** gắn cờ bất thường khi `|z| > 4.3` **và** `|value - median| ≥ 15 µg/m³`, gộp các giờ liên tiếp cùng hướng (cho phép hở tối đa 1 giờ) thành một sự kiện trong bảng `anomalies`.
2. **Given** sự kiện bất thường vừa phát hiện, **When** áp dụng 5 quy tắc phân loại theo thứ tự (`anomaly_classifier.py`), **Then** gán chính xác 1 trong 3 loại: `data` (`Có thể do lỗi đo`), `environment` (`Biến động thật`), hoặc `needs_review` (`Cần kiểm tra`) — tuyệt đối **không tự gán nguyên nhân phát thải**.
3. **Given** sự kiện đã được người đánh dấu `reviewed = true`, **When** job chạy lại, **Then** không ghi đè phân loại đã rà soát và không tạo bản ghi trùng.

---

### User Story 5 — Nhận khuyến cáo hành động theo tình hình hiện tại và sắp tới (US6.2 / #27) — **Priority: P1**

Là người dân, tôi muốn nhận khuyến cáo cụ thể (đeo khẩu trang, mang áo mưa, che nắng, hạn chế ra ngoài) dựa trên số liệu thực tế và có căn cứ rõ ràng.

- **Independent Test:** Chạy 27 ca kiểm thử biên trong `rules/recommendation_cases.json` trên cả Python (`test_recommendations.py`) và Java Backend (JUnit), đối chiếu đầu ra trùng khớp 100%.

**Acceptance Scenarios:**
1. **Given** các đầu vào PM2.5, khả năng mưa 6h, tổng mưa 12h, mã dông, nhiệt độ tối đa ngày, UV tối đa ngày, **When** bộ máy quy tắc đọc `rules/recommendation_rules.json` đánh giá, **Then** trả về các khuyến cáo mức nặng nhất trong từng nhóm, mỗi khuyến cáo có trường `evidence` nêu rõ con số dẫn tới và luôn kèm câu `"Khuyến cáo chung, không thay thế tư vấn y tế."`.
2. **Given** dữ liệu đầu vào thiếu hoặc PM2.5 cũ quá 3 giờ, **When** backend gọi bộ quy tắc, **Then** truyền `null`, bỏ qua quy tắc tương ứng và đưa chủ đề vào `missing_topics` để app hiện `"Không đủ dữ liệu"`.

---

## Requirements *(bắt buộc)*

- **FR-201:** Backfill lịch sử PM2.5 ≥ 14 ngày cho 5 trạm (`jobs/backfill_pm25.py`) chia khúc an toàn, idempotent, in độ phủ từng trạm.
- **FR-202:** Cung cấp hàm DB `pm25_hourly_series(station, from, to)` (migration `006`) trả chuỗi đủ lịch theo giờ UTC, giờ thiếu `NULL`, không phụ thuộc timezone phiên làm việc.
- **FR-203:** Chạy job `compute_reliability` mỗi giờ sau `ingest_hourly`, lưu `level`, `reasons`, `details` (gồm `level_label`, `summary`, `messages`) trong `reliability_scores` (migration `007`).
- **FR-204:** Chạy job `detect_anomalies` mỗi giờ sau `compute_reliability`, lưu sự kiện đầy đủ (`direction`, `peak_time`, `peak_value`, `baseline_value`, `score`, `details`) vào `anomalies` (migration `009`), không dùng dữ liệu tương lai.
- **FR-205:** Lưu bộ 12 quy tắc khuyến cáo ở định dạng máy đọc được duy nhất `rules/recommendation_rules.json` kèm bộ 27 ca kiểm thử `rules/recommendation_cases.json`.
- **FR-206:** Backend Java phơi bày các trường `reliability` (từ `v_reliability_latest`), `anomalies` (kèm `direction`, `peakValue`, `baselineValue`, `categoryLabel`), `weather.daily` đủ 7 trường, và endpoint đánh giá khuyến cáo dùng chung `rules/recommendation_rules.json`.

---

## Success Criteria *(đo lường được)*

- **SC-201:** Toàn bộ kiểm thử tự động Sprint 2 đạt (`162 passed, 0 failed` trên `pytest`, `db/tests/test_storage.sql` đạt cả kiểm thử `anomalies` & `pm25_hourly_series`). *(Đã đạt ở commit `348d107`)*.
- **SC-202:** Tỷ lệ hiểu đúng nhãn tin cậy đạt **≥ 4/5 người** ngoài nhóm khi thử nghiệm (`T4.1-7`).
- **SC-203:** Ngưỡng bất thường sau khi chạy `anomaly_review tune` trên dữ liệu thật cho mật độ hợp lý (**1–4 sự kiện/trạm/tuần**), và rà soát 20 ca thật với người ngoài nhóm (`T5.1-6`) có báo cáo tỷ lệ đồng thuận.
- **SC-204:** 27/27 ca kiểm thử quy tắc khuyến cáo đạt giống nhau 100% ở cả Python và Java Backend.
