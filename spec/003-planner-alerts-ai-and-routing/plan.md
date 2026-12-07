# Implementation Plan: 003 — Chọn Giờ, AI Giải Thích, Cảnh Báo, Tuyến Đường & Bàn Giao (Sprint 3–5)

- **Branch:** `003-planner-alerts-ai-and-routing` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Planned

---

## Summary

Hoàn thiện các tính năng ra quyết định cho người dùng cuối (chọn giờ ra ngoài `F06`, cảnh báo `F07a/b`, giải thích AI có guardrail `F05`, bất thường thời tiết `US5.3`, kiểm chứng dự báo `US4.2`, tuyến đường `E9`), vận hành ổn định 7 ngày liên tục (`C-06`), kiểm thử chịu lỗi (`C-09`), các mở rộng Should/Could khi đủ điều kiện (`US3.2`, `US4.3`, `US10.1–10.2`), và đóng gói bàn giao UAT Sprint 5 (`C-17`).

---

## Technical Context

- **AI Guardrail (`F05`):** Backend Java gọi LLM qua API với `LLM_API_KEY` (có spending limit phía provider), trích xuất số từ phản hồi so sánh với payload đầu vào, fallback về mẫu câu deterministic nếu lệch số hoặc lỗi.
- **Alerts (`F07a/b`):** Dùng các bảng đã tạo sẵn trong `db/schema.sql`: `devices`, `alert_subscriptions`, `alert_events` (`suppressed` cho chống lặp 60 phút); FCM tích hợp ở Sprint 4 (`Should`).
- **Evaluation & ML (`US4.2`, `US3.2`):** Job đối chiếu `pm25_forecasts` (bất biến) với `air_measurements` theo mốc lead-time `1h / 6h / 24h`; mô hình cây (LightGBM / HistGradientBoosting trong `scikit-learn`) sử dụng đặc trưng khí tượng `weather_hourly` (`wind_speed_kmh`, `precipitation_mm`, `humidity_pct`, `boundary_layer_height_m`).
- **External Integrations:** Routing API theo `reports/routing_service_survey.md` (`SP-03`); `aqicn` proxy trực tiếp không lưu DB (`US4.3`); NASA FIRMS theo `reports/sp02_fire_disaster_sources.md` (`SP-02`).

---

## Constitution Check

| Cổng | Trạng thái | Ghi chú kiểm soát |
|---|---|---|
| **G1 – Provenance & Null** | **PASS (Thiết kế)** | Chọn giờ loại khung thiếu dữ liệu thay vì coi là `0`; đánh dấu bất thường thời tiết ghi rõ `"theo dự báo Open-Meteo"`. |
| **G2 – No Fabrication** | **PASS (Thiết kế)** | LLM bắt buộc qua numeric verifier + fallback; điểm cháy FIRMS không gán nguyên nhân; không tự công bố cấp rủi ro thiên tai. |
| **G3 – Time & Immutability** | **PASS (Thiết kế)** | MAE 1/6/24h tính từ `pm25_forecasts` append-only; khung giờ chọn ra ngoài nhận giờ VN và đối chiếu đúng mốc UTC. |
| **G4 – Privacy & Licensing** | **PASS (Thiết kế)** | Cảnh báo theo `device_id` ẩn danh; `aqicn` tuyệt đối không lưu DB/cache; `LLM_API_KEY` và `AQICN_TOKEN` chỉ nằm trong `.env` có giới hạn chi phí. |
| **G5 – Testability** | **PASS (Thiết kế)** | Bắt buộc bộ ca cố định cho chọn giờ (`#114`), cảnh báo (`#119`), LLM (30 ca), kiểm thử mất nguồn (`#133`), kiểm thử thiết bị thật (`#149`). |

---

## Execution Phases

- **Sprint 3 (Must — Quyết định & Kiểm chứng):**
  1. `C-06` (`#98`): Bắt đầu thử nghiệm 7 ngày pipeline chạy liên tục trên VPS chung.
  2. `T5.3-1` (`#99`) + `T4.2-1` (`#120`): Đánh dấu giờ/ngày vượt ngưỡng thời tiết (`SP-04`) và job tính MAE 1/6/24h trong 7 ngày.
  3. `F06` (US8.1): API `POST /recommendations` + UI chọn giờ + bộ ca kiểm thử cố định (`#114`).
  4. `F07a` (US7.1): API subscriptions/alerts chống lặp 60 phút + UI cảnh báo + tập sự kiện kiểm thử cố định (`#119`).
  5. `F05` (US6.1): API `POST /explanations` có kiểm tra số liệu & fallback + 30 ca test.
  6. `T9.1-1` (`#124`): Connector tính tuyến A→B theo kết luận `SP-03`.
- **Sprint 4 (Hoàn thiện, Should/Could & Chuẩn bị UAT):**
  1. `C-09` (`#133`): Kiểm thử mất nguồn, dữ liệu rỗng, LLM lỗi.
  2. `T3.2-5` (`#138`), `T4.3-1` (`#139`), `T7.2-4` (`#149`): Mô hình ML (nếu thắng baseline ≥ 10% ở mốc 6h), hiển thị trực tiếp `aqicn` không lưu, kiểm thử thiết bị thật.
  3. `T10.1-1` (`#153`), `T10.2-1` (`#156`): NASA FIRMS & cảnh báo thiên tai (chỉ làm khi Must đã xong và `SP-02` đạt).
- **Sprint 5 (UAT & Bàn giao — mốc 17/12):**
  1. Thực hiện UAT với 5 người, tổng hợp phản hồi và sửa lỗi ưu tiên.
  2. `C-17` (`#165`): Hoàn thiện tài liệu nguồn dữ liệu, điều khoản và quy trình chạy lại pipeline; kiểm thử phục hồi `C-15` (`scripts/env/restore.sh`).
