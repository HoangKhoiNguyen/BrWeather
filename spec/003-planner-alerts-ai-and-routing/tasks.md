# Tasks: 003 — Chọn Giờ, AI Giải Thích, Cảnh Báo, Tuyến Đường & Bàn Giao (Sprint 3–5)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md)

---

## Phase 1: Sprint 3 — Vận hành 7 ngày, Kiểm chứng & Tính năng Must

- [ ] T301 [C-06] Bắt đầu thử nghiệm 7 ngày pipeline chạy liên tục trên VPS chung; báo cáo tỷ lệ lượt chạy thành công ≥ 95% (`#98` — `hungw05`, phụ thuộc `#40`)
- [x] T302 [P] [US5.3] Đánh dấu giờ/ngày trong dự báo thời tiết vượt ngưỡng từ `docs/weather-thresholds.md` (`#99` / T5.3-1 — `hungw05`; xem chi tiết tại `spec/004-weather-threshold-flagging/`)
- [x] T303 [P] [US4.2] Viết job so sánh `pm25_forecasts` đã phát hành với số đo `air_measurements`, tính MAE mốc 1, 6, 24 giờ trong 7 ngày qua (`#120` / T4.2-1 — `hungw05`; xem chi tiết tại `spec/006-forecast-evaluation/`)
- [ ] T304 [P] [US8.1] Triển khai bộ xếp hạng khung giờ `POST /api/v1/recommendations`, giao diện `PlannerScreen.tsx` và bộ ca kiểm thử cố định cho chọn giờ (`#114` / T8.1-6 — `hungw05` đã xong bộ ca QA tại `spec/007-planner-and-alert-test-suites/`)
- [ ] T305 [P] [US7.1] Triển khai đánh giá cảnh báo chống lặp 60 phút (`devices`, `alert_subscriptions`, `alert_events`), giao diện `AlertsScreen.tsx` và tập sự kiện kiểm thử cố định (`#119` / T7.1-5 — `hungw05` đã xong tập sự kiện QA tại `spec/007-planner-and-alert-test-suites/`)
- [ ] T306 [P] [US6.1] Triển khai `POST /api/v1/explanations` có kiểm tra mọi con số đầu ra LLM, hạn mức chi phí, fallback tự động và 30 ca kiểm thử
- [x] T307 [P] [US9.1] Kết nối dịch vụ tính tuyến (theo kết luận `SP-03`), lấy tuyến A→B (`#124` / T9.1-1 — `hungw05`; xem chi tiết tại `spec/005-routing-directions/`)

---

## Phase 2: Sprint 4 — Kiểm thử chịu lỗi, Should & Could

- [x] T308 [C-09] Kiểm thử mất nguồn OpenAQ/Open-Meteo, dữ liệu rỗng, LLM lỗi — xác minh không sập app và không bịa số (`#133` — `hungw05`, biên bản tại `docs/qa/c09-fault-tolerance.md`)
- [x] T309 [P] [US3.2] Triển khai mô hình dự báo cây vào job dự báo hằng giờ **chỉ khi** thắng baseline ≥ 10% MAE ở mốc 6 giờ (`#138` / T3.2-5 — đã chốt giữ baseline `persistence-v1` do mô hình cây không đạt ngưỡng ≥ 10%)
- [x] T310 [P] [US4.3] Lấy giá trị `aqicn` hiển thị trực tiếp để đối chiếu, **không lưu vào DB** theo điều khoản (`#139` / T4.3-1 — đã merge PR #189 & kiểm chứng chịu lỗi thiếu `AQICN_TOKEN`)
- [ ] T311 [P] [US7.2] Tích hợp FCM push Android và kiểm thử trên thiết bị thật (`#149` / T7.2-4 — `hungw05`, code đã merge PR #189, chờ Firebase & máy thật)
- [x] T312 [P] [US10.1] Chốt `SP-02` (`#39`); kết nối NASA FIRMS lấy điểm cháy quanh Hà Nội 24–48 giờ (`#153` / T10.1-1 — đã merge PR #189 & chạy thực tế lấy 20 điểm cháy NOAA-20/NOAA-21)
- [x] T313 [P] [US10.2] Kết nối nguồn cảnh báo thiên tai theo phạm vi thu hẹp `SP-02` (liên kết trang chính thức `kttv.gov.vn`, `luquetsatlo.nchmf.gov.vn`) (`#156` / T10.2-1 — đã merge PR #189, chờ PO xác nhận phạm vi)

---

## Phase 3: Sprint 5 — UAT, Phục hồi & Bàn giao (Mốc 17/12)

- [ ] T314 Thực hiện UAT với 5 người dùng ngoài nhóm, ghi nhận và sửa lỗi ưu tiên
- [ ] T315 [C-15] Thử nghiệm sao lưu và phục hồi `scripts/env/restore.sh` trên môi trường thử, đo thời gian phục hồi
- [x] T316 [C-17] Hoàn thiện tài liệu bàn giao nguồn dữ liệu, điều khoản sử dụng và quy trình chạy lại pipeline (`#165` — đã có `docs/pipeline-rerun.md`, `docs/data-sources.md` và đã xác minh chạy đủ 7 job pipeline)
