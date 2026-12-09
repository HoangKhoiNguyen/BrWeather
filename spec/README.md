# brWeather — Thư mục Đặc tả theo mô hình GitHub Spec-Kit (SDD)

Thư mục `spec/` tổ chức toàn bộ tài liệu kỹ thuật của dự án **brWeather** theo phương pháp **Spec-Driven Development (SDD)** của [github/spec-kit](https://github.com/github/spec-kit): đặc tả là nguồn chân lý (*single source of truth*) dẫn dắt quy trình `Constitution → Specify → Plan → Tasks → Implement`.

## Cấu trúc thư mục

```text
spec/
├── README.md                                  # Bản đồ đặc tả & quy trình SDD
├── constitution.md                            # Hiến pháp dự án: nguyên tắc bất biến, dữ liệu, kiến trúc, kiểm thử, bảo mật
├── 001-core-weather-air-quality/              # Giai đoạn 1 (Sprint 1): Thời tiết, PM2.5, Bản đồ trạm, Dự báo 24h, Môi trường chung
│   ├── spec.md                                # Yêu cầu chức năng, User Stories (Given/When/Then), Edge Cases, Success Criteria
│   ├── plan.md                                # Kế hoạch kỹ thuật, Technical Context & Constitution Check
│   ├── data-model.md                          # Mô hình dữ liệu PostgreSQL, View, Trigger, Ràng buộc
│   ├── contracts/rest-api.md                  # Hợp đồng REST API v1 (backend → mobile)
│   ├── research.md                            # Tổng hợp Spike & Quyết định kỹ thuật (SP-01, C-03, OpenAQ, Open-Meteo, MapLibre)
│   ├── quickstart.md                          # Hướng dẫn dựng môi trường, chạy pipeline và xác minh nhanh
│   ├── tasks.md                               # Danh sách task chi tiết theo Phase & User Story (đồng bộ GitHub Issues)
│   └── checklists/requirements.md             # Checklist chất lượng đặc tả & kết quả nghiệm thu thực tế Sprint 1
├── 002-reliability-anomalies-recommendations/ # Giai đoạn 2 (Sprint 2): Độ tin cậy, Bất thường PM2.5, Khuyến cáo quy tắc, Lịch sử
│   ├── spec.md                                # Đặc tả US1.3, US2.3, US4.1, US5.1, US5.2, US6.2
│   ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check
│   ├── data-model.md                          # Thực thể mở rộng (reliability details, anomalies 009, recommendation rules)
│   ├── contracts/rules-and-api.md             # Hợp đồng JSON cho reliability, anomalies và 12 quy tắc khuyến cáo
│   ├── research.md                            # Căn cứ thuật toán Robust Z-score, 5 quy tắc phân loại, QĐ 18/2021, QCVN 05:2023, WHO
│   ├── quickstart.md                          # Hướng dẫn backfill, tính độ tin cậy, phát hiện bất thường và chạy pytest
│   └── tasks.md                               # Danh sách task Sprint 2 theo Phase
├── 003-planner-alerts-ai-and-routing/         # Giai đoạn 3 (Sprint 3–5): Chọn giờ ra ngoài, AI giải thích, Cảnh báo/Push, Tuyến đường, Điểm cháy
│   ├── spec.md                                # Đặc tả US4.2, US4.3, US5.3, US6.1, US6.3, US7.1–7.2, US8.1, US9.1–9.2, US10.1–10.2
│   ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check (LLM guardrails, FCM, Routing, aqicn)
│   ├── research.md                            # Tổng hợp SP-02 (FIRMS/Thiên tai), SP-03 (Routing), SP-04 (Ngưỡng thời tiết)
│   └── tasks.md                               # Danh sách task Sprint 3–5 theo Phase
├── 004-weather-threshold-flagging/            # Sprint 3 (US5.3 / #99): Đánh dấu giờ/ngày dự báo vượt ngưỡng thời tiết SP-04
│   ├── spec.md                                # Yêu cầu & Acceptance Scenarios (Given/When/Then) theo ngưỡng SP-04
│   ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check
│   ├── contracts/threshold-flags.md           # Hợp đồng JSON đầu ra cho Backend (#100) & Mobile (#101)
│   └── tasks.md                               # Danh sách task T5.3-1..3
├── 005-routing-directions/                    # Sprint 3 (US9.1 / #124): Kết nối Mapbox Directions API lấy tuyến A→B
│   ├── spec.md                                # Yêu cầu & Acceptance Scenarios cho dịch vụ tính tuyến A→B
│   ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check (ẩn token, attribution Mapbox)
│   ├── contracts/routing.md                   # Hợp đồng JSON RouteResult đầu vào cho T9.1-2 (#125)
│   └── tasks.md                               # Danh sách task T9.1-1..2
├── 006-forecast-evaluation/                   # Sprint 3 (US4.2 / #120): Job đánh giá MAE dự báo PM2.5 mốc 1, 6, 24h trong 7 ngày
│   ├── spec.md                                # Yêu cầu & Acceptance Scenarios cho đánh giá MAE 1/6/24h
│   ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check (chỉ đối chiếu observed/ok)
│   ├── contracts/evaluation.md                # Hợp đồng JSON đầu ra cho T4.2-2 (#121) & T4.2-3 (#122)
│   └── tasks.md                               # Danh sách task T4.2-1..4
└── 007-planner-and-alert-test-suites/         # Sprint 3 (US8.1 #114 & US7.1 #119): Bộ ca kiểm thử cố định Chọn giờ & Cảnh báo
    ├── spec.md                                # Yêu cầu & Acceptance Scenarios cho bộ ca QA cố định
    ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check (JSON trung lập ngôn ngữ + pytest)
    ├── contracts/test-cases.md                # Hợp đồng JSON cho rules/planner_cases.json & rules/alert_cases.json
    └── tasks.md                               # Danh sách task T701–T705 (#114 & #119)
└── 008-mobile-ux-and-capabilities/            # Nâng cấp UX Mobile & Mở khóa năng lực Backend: Briefing 5s, Onboarding, Map Picker, RouteMap, Nồm ẩm, Quiet Hours
    ├── spec.md                                # Đặc tả User Stories (Given/When/Then), Edge Cases & Success Criteria
    ├── plan.md                                # Kế hoạch kỹ thuật & Constitution Check (G1–G5 PASS)
    └── tasks.md                               # Danh sách task T801–T815 đã hoàn thành & kiểm thử
```

## Quy trình làm việc theo Spec-Kit

1. **Constitution (`constitution.md`)**: Kiểm tra mọi ý tưởng/thay đổi mới có vi phạm các nguyên tắc bất biến của dự án hay không (đặc biệt: trung thực dữ liệu, không nội suy bịa số, `null` không bao giờ thành `0`, lưu UTC/hiện giờ VN, không lộ khóa API).
2. **Specify (`*/spec.md`)**: Định nghĩa *cái gì* (*what*) và *tại sao* (*why*) — User Stories có mức ưu tiên (`P1`, `P2`, `P3`), kịch bản nghiệm thu `Given / When / Then`, ca biên (*edge cases*) và tiêu chí thành công đo lường được (`SC-xxx`).
3. **Plan (`*/plan.md`, `data-model.md`, `contracts/`, `research.md`)**: Chuyển đặc tả thành thiết kế kỹ thuật (*how*), bắt buộc đi qua bảng **Constitution Check**.
4. **Tasks (`*/tasks.md`)**: Chia nhỏ thành các task độc lập có mã `[Txxx]`, đánh dấu song song `[P]`, gắn User Story `[USx]` và đường dẫn file cụ thể.
5. **Implement & Verify (`quickstart.md`, `checklists/`)**: Triển khai từng bước, chạy bộ kiểm thử tự động và cập nhật biên bản nghiệm thu trong `docs/qa/`.

## Tài liệu tham chiếu liên kết trong repo

- [README.md](../README.md) — Hướng dẫn tổng quan và quy ước repo.
- [docs/features.md](../docs/features.md) — Bảng mã tính năng `F00–F11` và sơ đồ phụ thuộc.
- [docs/api-contract.md](../docs/api-contract.md) — Tóm tắt hợp đồng API v1.
- [docs/data-sources.md](../docs/data-sources.md) — Nguồn dữ liệu và giới hạn điều khoản sử dụng.
- [docs/shared-environment.md](../docs/shared-environment.md) — Môi trường chung C-03 (Oracle Cloud + Tailscale + Docker Compose).
- [docs/qa/acceptance-us1.1-us2.2.md](../docs/qa/acceptance-us1.1-us2.2.md) & [reports/sprint1_data_verification.md](../reports/sprint1_data_verification.md) — Bằng chứng kiểm thử thực tế Sprint 1.
