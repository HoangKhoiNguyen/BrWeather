# Feature Specification: 003 — Chọn Giờ, AI Giải Thích, Cảnh Báo, Tuyến Đường & Mở Rộng (Sprint 3–5)

- **Feature Branch:** `003-planner-alerts-ai-and-routing`
- **Created:** 2026-12-07
- **Status:** Draft / Planned (Sprint 3–5 Roadmap)
- **GitHub Epics / Stories:** `#19` (US4.2), `#20` (US4.3), `#22` (US3.2), `#25` (US5.3), `#26` (US6.1), `#28` (US6.3), `#29` (US8.1), `#30` (US7.1), `#31` (US7.2), `#32` (US9.1), `#33` (US9.2), `#34` (US10.1), `#35` (US10.2)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Chọn khung giờ phù hợp để ra ngoài (US8.1 / #29 — F06) — **Priority: P1 (Must)**

Là người dân, tôi muốn nhập địa điểm, thời lượng và khoảng giờ rảnh để nhận tối đa 3 khung giờ tốt nhất kèm lý do rõ ràng.

**Acceptance Scenarios:**
1. **Given** người dùng chọn địa điểm, thời lượng (`durationMinutes`) và khung giờ rảnh (`windowStartHour`–`windowEndHour` theo giờ VN), **When** gọi `POST /api/v1/recommendations`, **Then** hệ thống xếp hạng có trọng số theo PM2.5 dự báo, khả năng mưa và nhiệt độ trên **toàn bộ thời lượng**, trả tối đa 3 lựa chọn kèm lý do số liệu.
2. **Given** một khung giờ thiếu dữ liệu PM2.5 hoặc thời tiết, **When** xếp hạng, **Then** khung đó bị loại khỏi đề xuất (không thay bằng `0`) và thông báo rõ nếu không đủ dữ liệu cho khoảng giờ đã chọn.

---

### User Story 2 — Cảnh báo PM2.5 trong app & Push Android (US7.1 / #30 — F07a, US7.2 / #31 — F07b) — **Priority: P1 (Must) / P2 (Should)**

Là người dân, tôi muốn đặt ngưỡng PM2.5 cho địa điểm mình theo dõi để nhận cảnh báo trong app (và push FCM trên thiết bị thật) khi vượt ngưỡng mà không bị lặp spam.

**Acceptance Scenarios:**
1. **Given** thiết bị ẩn danh (`deviceId` UUID) cấu hình ngưỡng PM2.5 qua `PUT /api/v1/devices/{deviceId}/subscriptions`, **When** số đo hoặc dự báo vượt ngưỡng, **Then** sinh sự kiện trong `alert_events` kèm `reason`, hiển thị ở `GET /api/v1/devices/{deviceId}/alerts`.
2. **Given** đã có cảnh báo cùng ngưỡng trong vòng **60 phút** trước đó, **When** bộ đánh giá chạy lại, **Then** đánh dấu `suppressed = true` và không gửi lặp.
3. **Given** người dùng bật push trên thiết bị thật Android (F07b — Should), **When** đăng ký FCM token vào `devices.push_token`, **Then** nhận thông báo đẩy ngay cả khi đóng app.

---

### User Story 3 — Giải thích bằng AI tiếng Việt có kiểm chứng số liệu (US6.1 / #26 — F05, US6.3 / #28) — **Priority: P1 (Must) / P2 (Should)**

Là người dân, tôi muốn đọc đoạn giải thích ngắn dễ hiểu bằng tiếng Việt về bất thường hoặc khung giờ gợi ý mà vẫn yên tâm không bị AI bịa số liệu.

**Acceptance Scenarios:**
1. **Given** yêu cầu `POST /api/v1/explanations` với schema đầu vào chứa các con số đã xác thực, **When** gọi LLM, **Then** bộ kiểm tra hậu xử lý đối chiếu **mọi con số trong văn bản đầu ra** với đầu vào.
2. **Given** LLM lỗi mạng, timeout, vượt hạn mức chi phí, hoặc sinh ra con số không khớp đầu vào, **When** xử lý phản hồi, **Then** hệ thống tự động trả văn bản mẫu dự phòng với `usedFallback = true` / `fallback = true` và không để lộ lỗi kỹ thuật.

---

### User Story 4 — Bất thường thời tiết & Kiểm chứng sai số dự báo (US5.3 / #25, US4.2 / #19) — **Priority: P1 (Must)**

Là người dân, tôi muốn thấy đánh dấu giờ/ngày vượt ngưỡng thời tiết nguy hiểm (theo `SP-04`) và biết dự báo PM2.5 7 ngày qua đã đúng đến đâu so với số đo thật.

**Acceptance Scenarios:**
1. **Given** dự báo Open-Meteo 7 ngày và ngưỡng `docs/weather-thresholds.md` (mưa to > 25 mm/12h hoặc > 50 mm/24h, nắng nóng > 35°C, rét đậm < 15°C, gió ≥ 39 km/h, dông 95/96/99), **When** job kiểm tra chạy, **Then** gắn nhãn các giờ/ngày vượt ngưỡng và ghi rõ *"theo dự báo của Open-Meteo, vượt ngưỡng …"* (không công bố cấp độ rủi ro thiên tai).
2. **Given** bảng `pm25_forecasts` bất biến và `air_measurements` 7 ngày gần nhất, **When** job đánh giá sai số (`#120` / T4.2-1) chạy, **Then** tính đúng MAE tại các mốc **1 giờ, 6 giờ, 24 giờ** cho từng trạm.

---

### User Story 5 — Điều kiện trên tuyến đường A→B & Các hạng mục Should/Could (US9.1–9.2, US3.2, US4.3, US10.1–10.2) — **Priority: P2 (Should) / P3 (Could)**

- **Tuyến đường (`#32`, `#33`, `#124`):** Lấy tuyến A→B từ dịch vụ định tuyến đã chốt ở `SP-03`, lấy mẫu vài điểm dọc tuyến để hiển thị thời tiết, không khí và gợi ý giờ khởi hành.
- **Mô hình dự báo cải tiến (`#22`, `#138` — Should):** Chỉ triển khai mô hình cây dùng đặc trưng thời tiết (gió, mưa, độ ẩm, `boundary_layer_height`) vào job dự báo nếu **thắng baseline ≥ 10% MAE ở mốc 6 giờ**.
- **Đối chiếu aqicn (`#20`, `#139` — Should):** Gọi trực tiếp WAQI/aqicn để đối chiếu trên UI, **tuyệt đối không lưu/cache vào DB** theo điều khoản, ghi rõ nguồn World Air Quality Index Project và cơ quan gốc.
- **Điểm cháy NASA FIRMS & Cảnh báo thiên tai (`#34`, `#35`, `#153`, `#156` — Could):** Chỉ triển khai nếu `SP-02` (`#39`) xác nhận nguồn đạt tiêu chí uy tín; điểm cháy hiển thị làm bối cảnh, không gán nguyên nhân gây ô nhiễm.

---

## Requirements *(bắt buộc)*

- **FR-301:** Bộ xếp hạng khung giờ (`F06`) + bộ ca kiểm thử cố định (`#114` / T8.1-6).
- **FR-302:** Bộ đánh giá cảnh báo chống lặp 60 phút (`F07a`) + tập sự kiện kiểm thử cố định (`#119` / T7.1-5) + kiểm thử thiết bị thật (`#149` / T7.2-4).
- **FR-303:** Lớp gọi LLM có schema vào/ra, kiểm tra số liệu, hạn mức chi phí, fallback tự động và bộ 30 ca kiểm thử (`F05`).
- **FR-304:** Thử nghiệm vận hành liên tục 7 ngày trên môi trường chung (`#98` / C-06), đạt tỷ lệ lượt chạy thành công **≥ 95%**.
- **FR-305:** Kiểm thử chịu lỗi (`#133` / C-09): mất nguồn OpenAQ/Open-Meteo, dữ liệu rỗng, LLM lỗi — app không sập và hiện thông báo trung thực.
- **FR-306:** Bàn giao tài liệu nguồn dữ liệu, điều khoản và quy trình chạy lại pipeline (`#165` / C-17).

---

## Success Criteria *(đo lường được)*

- **SC-301:** Pipeline chạy liên tục **7 ngày** trên VPS chung (`C-06`) đạt **≥ 95%** lượt `success` hoặc `partial` không lỗi nội bộ.
- **SC-302:** 100% ca trong bộ kiểm thử LLM (30 ca), bộ kiểm thử chọn giờ (`T8.1-6`), bộ kiểm thử cảnh báo (`T7.1-5`), và kịch bản mất nguồn (`C-09`) đạt mà không sinh số bịa hoặc crash.
- **SC-303:** Báo cáo MAE mốc 1h / 6h / 24h (`T4.2-1`) chạy tự động trên dữ liệu thật 7 ngày; mô hình ML (`T3.2-5`) chỉ bật production khi chứng minh giảm MAE ≥ 10% ở mốc 6 giờ so với baseline.
- **SC-304:** Hoàn tất UAT với 5 người dùng ngoài nhóm (`C-05`, Sprint 5) và tài liệu bàn giao (`C-17`).
