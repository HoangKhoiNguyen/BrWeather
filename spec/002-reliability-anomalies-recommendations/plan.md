# Implementation Plan: 002 — Độ Tin Cậy, Bất Thường, Khuyến Cáo & Lịch Sử (Sprint 2)

- **Branch:** `002-reliability-anomalies-recommendations` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Data/ML/Rules Merged (`main`); Backend & Mobile Wiring Pending

---

## Summary

Mở rộng nền tảng Sprint 1 thành hệ thống có chiều sâu minh bạch và kiểm chứng: bổ sung dự báo 7 ngày đủ trường, backfill lịch sử PM2.5 ≥ 14 ngày kèm hàm chuỗi giờ `pm25_hourly_series`, động cơ chấm điểm độ tin cậy 4 tiêu chí kèm câu giải thích tiếng Việt (`compute_reliability`), bộ phát hiện bất thường Robust Z-score chỉ nhìn quá khứ + 5 quy tắc phân loại (`detect_anomalies`), và bộ 12 quy tắc khuyến cáo chuẩn hóa trong `rules/recommendation_rules.json` dùng chung giữa Python và Java Backend.

---

## Technical Context

- **Pipeline Scheduler Flow (mỗi giờ phút 10):** `ingest_hourly` → `compute_reliability` → `detect_anomalies` (lỗi ở một job không chặn job kế tiếp).
- **Database Migrations:** `003` (daily prob + view), `006` (`pm25_hourly_series`), `007` (`reliability_scores.details` + `v_reliability_latest`), `009` (`anomalies` mở rộng + chỉ mục chống trùng).
- **Shared Rules Artifact:** `rules/recommendation_rules.json` + `rules/recommendation_cases.json` (27 ca) làm single source of truth cho cả `data-pipeline/src/brweather_data/recommendations.py` và Java Backend (`T6.2-2`).
- **CLI vận hành mới:** `jobs/backfill_pm25.py`, `jobs/anomaly_review.py` (`tune`, `export`, `summary`).

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | `pm25_hourly_series` trả `NULL` cho giờ thiếu; khuyến cáo truyền `null` khi dữ liệu thiếu hoặc PM2.5 > 3h và liệt kê `missing_topics`; mọi khuyến cáo kèm `evidence`. |
| **G2 – No Fabrication** | **PASS** | Không tính AQI (dùng trực tiếp `µg/m³` theo điểm gãy QĐ 1459); phân loại bất thường không gán nguyên nhân phát thải; nhãn `low` không dùng màu đỏ báo động; luôn có dòng *"Khuyến cáo chung, không thay thế tư vấn y tế."* |
| **G3 – Time & Immutability** | **PASS** | Robust Z-score chỉ nhìn cửa sổ 72 giờ **trước** `t` (no look-ahead); `pm25_hourly_series` độc lập múi giờ phiên làm việc; sự kiện `reviewed = true` không bị job ghi đè. |
| **G4 – Privacy & Licensing** | **PASS** | File CSV rà soát 20 ca thật giữ ngoài repo công khai nếu có thông tin người rà soát; mọi căn cứ quy tắc dẫn rõ QĐ 18/2021, QCVN 05:2023, WHO. |
| **G5 – Testability** | **PASS** | 162 pytest đạt (gồm `test_reliability`, `test_reliability_text`, `test_anomalies`, `test_anomaly_review`, `test_recommendations`); 10 ca giả lập cố định (`anomaly_synthetic_cases.json`); 27 ca khuyến cáo cố định. |

---

## Project Structure (Phần bổ sung Sprint 2)

```text
BrWeather/
├── db/migrations/
│   ├── 003_weather_daily_forecast.sql
│   ├── 006_pm25_hourly_series.sql
│   ├── 007_reliability_details.sql
│   └── 009_anomaly_events.sql
├── rules/
│   ├── recommendation_rules.json       # 12 quy tắc khuyến cáo có căn cứ
│   └── recommendation_cases.json       # 27 ca kiểm thử biên
├── data-pipeline/src/brweather_data/
│   ├── ml/anomaly.py                   # Robust Z-score 72h (|z|>4.3, >=15 µg/m³)
│   ├── quality/
│   │   ├── reliability.py              # 4 kiểm tra + so median cục bộ 10 km
│   │   ├── reliability_text.py         # Mẫu câu giải thích tiếng Việt
│   │   ├── anomaly_classifier.py       # 5 quy tắc phân loại theo thứ tự
│   │   └── synthetic_cases.py          # Bộ 10 ca lỗi giả lập có nhãn
│   ├── recommendations.py              # Bộ đánh giá tham chiếu đọc rules JSON
│   └── jobs/
│       ├── backfill_pm25.py            # Backfill chia khúc an toàn
│       ├── compute_reliability.py      # Job chấm điểm tin cậy mỗi giờ
│       ├── detect_anomalies.py         # Job phát hiện & phân loại bất thường
│       └── anomaly_review.py           # CLI tune / export / summary 20 ca
└── docs/qa/
    ├── acceptance-us1.3-us2.3.md       # Biên bản nghiệm thu US1.3 & US2.3
    ├── t4.1-7-thu-nhan-tin-cay.md      # Kịch bản thử nhãn tin cậy 5 người
    ├── t5.1-6-ra-soat-bat-thuong.md    # Hướng dẫn rà soát 20 ca bất thường
    └── c05-tuyen-uat.md                # Mẫu tuyển 5 người UAT
```

---

## Execution Phases

- **Phase 1 (Đã merge `main`):** Migrations `003`, `006`, `007`, `009`, pipeline jobs (`backfill_pm25`, `compute_reliability`, `detect_anomalies`, `anomaly_review`), `recommendations.py`, `rules/*.json`, toàn bộ 162 pytest và tài liệu QA mẫu.
- **Phase 2 (Đang triển khai — Backend & Mobile):**
  - Backend Java (`nguyenhk`): T1.3-3 (trả 7 ngày đầy đủ từ `v_weather_daily_latest`), T2.3-3 (`/stations/{id}/history?from=&to=` dùng `pm25_hourly_series`), T4.1-5 (trả object `reliability` kèm `label`/`reason` từ `v_reliability_latest`), T5.1-3 (`/anomalies` kèm `direction`, `peakValue`, `baselineValue`, `categoryLabel`), T6.2-2 (động cơ khuyến cáo Java chạy cùng 27 ca JUnit).
  - Mobile (`nguyenhk`): T1.3-4 (màn 7 ngày đủ khả năng mưa & mọc/lặn), T2.3-4 (biểu đồ 1/3/7 ngày có khoảng trống), T4.1-6 (hiển thị nhãn & câu lý do tin cậy), T5.1-4 (chi tiết bất thường), T6.2-3 (thẻ khuyến cáo).
- **Phase 3 (Vận hành & Nghiệm thu trên dữ liệu thật — sau khi VPS C-03 chạy):**
  - Chạy `backfill_pm25 --days 14` (`#72`), `anomaly_review tune --days 30` (`T5.1-2`), `anomaly_review export` + rà soát 20 ca (`T5.1-5`, `T5.1-6`), thử nhãn tin cậy với 5 người (`T4.1-7`), nghiệm thu emulator US1.3 (`#71`) và US2.3 (`T2.3-5`).
