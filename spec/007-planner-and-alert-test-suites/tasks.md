# Tasks: 007 — Bộ ca kiểm thử cố định Chọn giờ (#114) & Cảnh báo (#119)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [contracts/test-cases.md](./contracts/test-cases.md)

---

## Phase 1: Đặc tả Spec-Kit

- [x] T701 [US8.1][US7.1] Viết đặc tả, kế hoạch và hợp đồng JSON tại `spec/007-planner-and-alert-test-suites/`

## Phase 2: T8.1-6 (#114) — Bộ ca kiểm thử cố định cho Chọn giờ (`hungw05`)

- [x] T702 [P] [US8.1] Tạo `rules/planner_cases.json` (10 ca bao phủ mọi biên: tối đa 3 khung, thiếu dữ liệu bị loại, giá trị 0 hợp lệ, thời lượng đa giờ, không còn khung hợp lệ) (`#114`)
- [x] T703 [P] [US8.1] Tạo bộ đánh giá tham chiếu `data-pipeline/src/brweather_data/planner_reference.py` và kiểm thử tự động `data-pipeline/tests/test_planner_cases.py` (`#114`)

## Phase 3: T7.1-5 (#119) — Tập sự kiện kiểm thử cố định cho Cảnh báo (`hungw05`)

- [x] T704 [P] [US7.1] Tạo `rules/alert_cases.json` (11 ca chuỗi sự kiện: vượt ngưỡng, đúng biên, chống lặp 60 phút, không reset timer khi bị suppress, hết 60 phút gửi lại, dự báo bật/tắt, tắt đăng ký, dữ liệu cũ/lỗi/null, ưu tiên thực đo) (`#119`)
- [x] T705 [P] [US7.1] Tạo bộ đánh giá tham chiếu `data-pipeline/src/brweather_data/alert_reference.py` và kiểm thử tự động `data-pipeline/tests/test_alert_cases.py` (`#119`)
