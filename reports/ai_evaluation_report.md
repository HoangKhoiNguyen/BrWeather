# C-19 Báo cáo đánh giá AI

**Trạng thái:** bản khung, ngày 07/12/2026.

- Đã điền những gì đã có bằng chứng trong repo: báo cáo offline và kết quả kiểm thử tự động.
- Các ô **[CHỜ]** là kết quả phải chạy trên dữ liệu thật hoặc cần người thật. Mỗi ô có ghi lệnh để chạy.
- Không điền số ước lượng vào ô [CHỜ].

**Phạm vi:** bốn thành phần AI của MVP:

1. Dự báo PM2.5 (F03, US3.1–3.2, US4.2).
2. Phát hiện bất thường (F04, US5.1).
3. Phân loại lỗi đo và biến động thật (US5.2).
4. Lời giải thích bằng LLM (F05, US6.1).

Phần phụ lục có thêm bộ xếp hạng khung giờ (F06), cảnh báo và khuyến cáo. Các thành phần này dùng quy tắc, nhưng có bộ ca kiểm thử dùng chung giữa Python và Java.

**Giới hạn chung, áp dụng cho mọi kết luận dưới đây:**

- Chỉ 3 trạm đạt cổng dữ liệu: 4946812, 4946813 và 6123215 (`reports/data_gate_conclusion.md`).
- Các đánh giá offline dùng **một** cảm biến cộng đồng: Dragon, AirGradient, `is_monitor=false`, 180 ngày.
- Kết quả không đại diện cho toàn Hà Nội và không thay cho số đo trạm chuẩn.

## Tóm tắt

| # | Thành phần | Chỉ tiêu (bản 1.0) | Kết quả | Đạt? |
|---|---|---|---|---|
| 1a | Dự báo: có baseline, chia tập theo thời gian, test dùng một lần | Có báo cáo MAE/RMSE mốc 1, 6, 24 giờ | Persistence được chọn trên validation; MAE test 5,95 / 16,22 / 17,03 µg/m³ (1 / 6 / 24 giờ) | Đạt |
| 1b | Mô hình ứng viên cải thiện ≥ 10% MAE mốc 6 giờ so với baseline | ≥ 10% trên test | RandomForest kém hơn persistence 0,20% ở mốc 6 giờ | **Không đạt**, nên giữ persistence |
| 1c | Dự báo đã phát hành so với số đo (US4.2) | MAE theo trạm, mốc 1, 6, 24 giờ, 7 ngày | **[CHỜ]** | **[CHỜ]** |
| 2a | Bất thường: ≥ 20 ca có người rà soát | 20 ca, tỷ lệ đồng ý | **[CHỜ]** | **[CHỜ]** |
| 2b | Bất thường: số sự kiện hợp lý | Khoảng 1–4 sự kiện mỗi trạm mỗi tuần | **[CHỜ]** | **[CHỜ]** |
| 3 | Phân loại: 10 ca giả lập có nhãn | 10/10 đúng loại | 10/10 (kiểm thử tự động) | Đạt |
| 4a | Giải thích: 30/30 ca không thêm số liệu | 30/30 với LLM thật | **[CHỜ]** | **[CHỜ]** |
| 4b | Giải thích: 100% ca thiếu dữ liệu có thông báo | 100% | Văn bản mẫu: 30/30 ca qua bước kiểm tra, kể cả ca thiếu mức nền, giá trị đỉnh, số trạm lân cận | Đạt (với văn bản mẫu) |
| 4c | Bước kiểm tra chặn câu sai | Chặn đúng mọi câu sai đã biết | 22/22 câu giả lập sai bị chặn; 26/26 câu giả lập đúng được cho qua | Đạt |

## 1. Dự báo PM2.5

### 1.1 Đánh giá offline

Nguồn: `reports/pm25_baseline_evaluation.md` và `reports/pm25_weather_tree_model_evaluation.md`.

- **Dữ liệu:** cảm biến Dragon, 4.153 giờ dùng được trên 4.320 giờ. Không nội suy giờ thiếu.
- **Chia theo thời gian:**
  - train: 15/05 đến 01/09/2026;
  - validation: 01/09 đến 27/10/2026;
  - test: 27/10 đến 11/11/2026.
- **Chọn baseline:** chỉ dựa trên validation.
  - Persistence và seasonal naive 24 giờ hòa nhau ở mốc 24 giờ (MAE 17,24). Persistence được chọn vì đơn giản hơn.
  - Tập test chỉ mở sau khi đã chọn.

| Mốc | Mẫu test | MAE | RMSE | Bias |
|---|---:|---:|---:|---:|
| 1 giờ | 357 | 5,95 | 9,04 | +0,34 |
| 6 giờ | 347 | 16,22 | 22,19 | +1,08 |
| 24 giờ | 328 | 17,03 | 22,71 | +2,82 |

Mô hình cây đã thử RandomForest và HistGradientBoosting, mỗi loại có và không có đặc trưng thời tiết ERA5. Trên **cùng các mốc thời gian** với persistence:

| Mốc | Cấu hình chọn trên validation | Mẫu test | MAE mô hình | MAE persistence | Chênh lệch |
|---|---|---:|---:|---:|---:|
| 1 giờ | PM2.5, RandomForest | 84 | 6,84 | 6,07 | kém hơn 12,79% |
| 6 giờ | PM2.5, RandomForest | 79 | 14,85 | 14,82 | kém hơn 0,20% |
| 24 giờ | PM2.5 + thời tiết, RandomForest | 61 | 19,44 | 18,29 | kém hơn 6,31% |

**Kết luận:** chỉ tiêu cải thiện ≥ 10% ở mốc 6 giờ **không đạt**. App dùng persistence (`model_version = persistence-v1`). Đây là kết luận đúng quy trình: không chỉnh mô hình theo tập test.

Giới hạn:

- Tập test ngắn: chỉ 61–84 mẫu có đủ thời tiết.
- ERA5 là dữ liệu phân tích lại, công bố trễ khoảng 5 ngày, nên chưa phải điều kiện dự báo thời gian thực.
- Phân bố tháng 11 lệch mạnh so với validation (`reports/pm25_model_stability_and_prospective_plan.md`).

### 1.2 Dự báo đã phát hành so với số đo thật (US4.2)

Job `forecast_pm25` phát hành mỗi giờ, và bảng `pm25_forecasts` không cho sửa. Job `store_forecast_evaluation` tính MAE 7 ngày mỗi giờ.

**[CHỜ]** Chạy trên máy chủ chung sau khi pipeline đã phát hành ít nhất 3 ngày:

```bash
docker compose exec pipeline python -m brweather_data.jobs.evaluate_forecasts --days 7
```

| Trạm | MAE 1 giờ (mẫu) | MAE 6 giờ (mẫu) | MAE 24 giờ (mẫu) | Khoảng thời gian |
|---|---|---|---|---|
| 4946812 | | | | |
| 4946813 | | | | |
| 6123215 Dragon | | | | |

So với offline ở 1.1: cùng cỡ thì ghi "nhất quán". Chênh nhiều thì nêu lý do có thể, ví dụ mùa, trạm khác, số mẫu ít, nhưng không khẳng định nguyên nhân.

## 2. Phát hiện bất thường

**Phương pháp** (`docs/anomaly-parameters.md`):

- Lấy trung vị 72 giờ trước làm nền; cần ít nhất 36 giờ có dữ liệu.
- Một giờ bị gắn cờ khi robust z > 4,3 **và** lệch ít nhất 15 µg/m³.
- Các giờ liên tiếp được gộp thành một sự kiện.
- Ngưỡng chỉ chọn trên tập train của Dragon. Không bộ phát hiện nào đọc dữ liệu tương lai.

**Offline** (`reports/pm25_anomaly_detection_evaluation.md`): trên 180 ngày của Dragon có 113 ứng viên bất thường chất lượng không khí và 8 sự kiện chất lượng dữ liệu. Đây chỉ là số đếm. Không có nhãn chuẩn, nên **không** báo precision, recall hay F1.

### 2.1 Số sự kiện trên dữ liệu thật

**[CHỜ]** `docker compose exec pipeline python -m brweather_data.jobs.anomaly_review tune --days 30`

| Trạm | Sự kiện/tuần ở cặp (4,3; 15) | Nằm trong 1–4? |
|---|---|---|
| | | |

### 2.2 Rà soát 20 ca (T5.1-5, T5.1-6)

**[CHỜ]** Người rà soát ngoài nhóm làm theo `docs/qa/t5.1-6-ra-soat-bat-thuong.md`. Sau đó chạy `anomaly_review summary review_20_filled.csv`.

| Chỉ số | Kết quả |
|---|---|
| Số ca rà soát | |
| Người rà soát đồng ý "là bất thường" | x/20 |
| Đồng ý với phân loại (lỗi đo / biến động thật / cần kiểm tra) | x/20 |
| Ví dụ đúng (2 ca) và sai (2 ca) | |

## 3. Phân loại lỗi đo và biến động thật (US5.2)

Quy tắc gồm 5 bước theo thứ tự (`docs/anomaly-parameters.md` mục 4). App không gán nguyên nhân phát thải.

Kiểm thử tự động có **10 ca giả lập có nhãn** (`data-pipeline/tests/fixtures/anomaly_synthetic_cases.json`):

- 3 ca lỗi đo: đứng yên, nhảy vọt một giờ, sau mất tín hiệu.
- 2 ca biến động thật: tăng và giảm cùng trạm lân cận.
- 3 ca cần kiểm tra: không có lân cận ở hai dạng, và lân cận không đồng ý.
- 2 ca không phải sự kiện: ngoài khoảng đo, và bình thường.

Kết quả: **10/10 đúng loại và đúng mã lý do** (`tests/test_anomalies.py::test_synthetic_case`).

**[CHỜ]** Phân bố loại trên dữ liệu thật:

```sql
SELECT category, details->>'reason' AS reason, count(*) FROM anomalies
WHERE start_time > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 3 DESC;
```

Cần kiểm chứng một điều đã lường trước: Dragon nằm xa hai trạm còn lại, nên sự kiện ở Dragon dễ rơi vào "cần kiểm tra" (`no_neighbour`).

## 4. Lời giải thích bằng LLM

**Thiết kế** (`docs/explanations.md`):

- Đầu vào là JSON có cấu trúc, chỉ gồm số thật lấy từ bảng `anomalies`.
- Đầu ra 3–4 câu.
- Bước kiểm tra chặn: số không có trong đầu vào, từ cấm (đoán nguồn phát thải, thời tiết, y tế, khẳng định chắc chắn, tỉ lệ), và câu sai độ dài.
- Câu bị chặn, LLM lỗi hay hết hạn mức thì dùng văn bản mẫu có nhãn.
- Hạn mức 10 lượt/phút và 200 lượt/ngày.
- Python và Java dùng chung quy tắc (`rules/explanation_*.json`) và cho cùng kết quả trên 30 ca.

**Bộ 30 ca** phủ: 7 lý do, tăng và giảm, qua nửa đêm, thiếu mức nền, thiếu giá trị đỉnh, thiếu số trạm lân cận, giá trị rất cao và rất thấp.

| Kiểm tra | Kết quả | Nguồn |
|---|---|---|
| Văn bản mẫu của 30 ca qua bước kiểm tra | 30/30 | `tests/test_explanations.py`, `ExplanationRulesTest` |
| Câu LLM giả lập sai bị chặn đúng lý do | 22/22 | Cùng tệp |
| Câu LLM giả lập đúng được cho qua | 26/26 | Cùng tệp |

### 4.1 Chạy 30 ca với LLM thật

**[CHỜ]** Cần `LLM_API_KEY` trong `.env`:

```bash
python -m brweather_data.jobs.run_explanation_cases --out outputs.jsonl   # khoảng 3,5 phút, 30 lượt gọi
python -m brweather_data.explanations outputs.jsonl                       # in "x/30 passed"
```

| Chỉ số | Kết quả |
|---|---|
| Mô hình (`LLM_MODEL`), ngày chạy | |
| Số ca qua bước kiểm tra | x/30 |
| Ca bị chặn, mã lỗi | |
| Số ca phải dùng văn bản mẫu khi chạy qua app (= số ca bị chặn + số ca LLM lỗi) | |
| Người đọc lại 30 câu qua kiểm tra: có câu nào dùng số đúng giá trị nhưng sai vai trò? | |

Phải có dòng cuối vì giới hạn đã biết (`docs/explanations.md` mục 3): bước kiểm tra chỉ biết con số *có* trong tập được phép. Ví dụ, ngày 07/12 cho phép số 7, nên câu "lúc 7 giờ" vẫn lọt dù giờ thật là 14 giờ.

**Nếu < 30/30:** không sửa bước kiểm tra để cho qua. Ghi các ca bị chặn; app đã tự dùng văn bản mẫu cho những ca đó. Có thể chỉnh prompt (`rules/explanation_templates.json`) rồi chạy lại, và báo cáo cả hai lần chạy.

## Phụ lục: các bộ quy tắc có ca kiểm thử dùng chung

Python là bản tham chiếu, Java là bản chạy trong app. Hai bản chạy cùng một tệp ca và phải cho kết quả giống nhau.

| Thành phần | Tệp ca | Số ca | Kết quả |
|---|---|---:|---|
| Xếp hạng khung giờ (F06, US8.1) | `rules/planner_cases.json` | 10 | Python và Java đạt hết |
| Cảnh báo, chống lặp 60 phút (US7.1) | `rules/alert_cases.json` | 11 | Python và Java đạt hết |
| Khuyến cáo chung (US6.2) | `rules/recommendation_cases.json` | 27 | Python và Java đạt hết |
| Khuyến cáo nhóm nhạy cảm (US6.3) | `rules/recommendation_sensitive_cases.json` | 12 | Python và Java đạt hết |

Phần Java đã chạy trên môi trường kiểm thử rút gọn của nhóm. **[CHỜ]** Đính kèm kết quả `mvn test` đầy đủ trên máy có Maven.
