# Dự báo PM2.5 baseline: quy tắc "trạm đủ dữ liệu" và job mỗi giờ

Dùng cho: US3.1 (#21). Task T3.1-2 (#61) và T3.1-3 (#62). Người làm: kiennt.

| Phần | Mã nguồn | Kiểm thử |
|---|---|---|
| Quy tắc đủ dữ liệu (T3.1-2) | `data-pipeline/src/brweather_data/ml/eligibility.py` | `data-pipeline/tests/test_forecast_eligibility.py` |
| Job dự báo mỗi giờ (T3.1-3) | `data-pipeline/src/brweather_data/jobs/forecast_pm25.py` | `data-pipeline/tests/test_forecast_pm25.py` |

## 1. Quy tắc "trạm đủ dữ liệu để dự báo" (chốt 13/11/2026)

Mỗi lần phát hành lúc `t` (UTC, làm tròn xuống đầu giờ), xét 48 ô giờ `[t − 48h, t)` lấy từ `pm25_hourly_series()`.
Một ô giờ **dùng được** khi hàm trả `status = 'ok'`: có số đo OpenAQ PM2.5 khác NULL và `quality_flag = 'ok'`.

| # | Điều kiện | Ngưỡng | Mã lý do khi không đạt |
|---|---|---|---|
| 1 | Tỷ lệ ô giờ dùng được trong 48 giờ gần nhất | ≥ 75% (≥ 36/48) | `low_coverage_48h` |
| 2 | Tỷ lệ ô giờ dùng được trong 24 giờ gần nhất | ≥ 75% (≥ 18/24) | `low_coverage_24h` |
| 3 | Giờ dùng được gần nhất cách `t` không quá 3 giờ | ≤ 3 giờ | `stale` |

Cách đếm:
- Mẫu số luôn là 48 (hoặc 24). Giờ không có bản ghi cũng tính là thiếu, nếu không thì trạm chỉ có 10 bản ghi vẫn đạt 100%.
- Giờ có giá trị NULL hoặc bị gắn cờ (`out_of_range`, `flatline`, ...) không dùng được.
- Giờ `t` (chưa kết thúc) và giờ cũ hơn 48 giờ không được tính. Giờ trùng chỉ đếm một lần.
- Thời điểm không có múi giờ bị từ chối (`ValueError`), không tự đoán múi giờ.

Vì sao:
- **48 giờ:** seasonal naive cần 24 giờ gần nhất; 24 giờ trước đó cho biết trạm có hoạt động ổn định không.
- **Điều kiện 2:** chặn trường hợp đủ 75% trên 48 giờ nhưng chỗ thiếu dồn hết vào 24 giờ gần nhất.
- **Điều kiện 3:** persistence lặp lại giá trị gần nhất; giá trị cũ thì "dự báo" chỉ là số cũ. 3 giờ lấy theo `STALE_AFTER` của US4.1, để trạm bị coi là "cũ" thì cũng không được dự báo.
- **75%:** cổng dữ liệu SP-01 dùng 80% trên 90 ngày; cửa sổ 48 giờ nhạy với vài lượt lấy dữ liệu lỗi nên hạ nhẹ. **Giá trị khởi đầu**, xem lại sau 1 tuần dữ liệu thật (đếm tỷ lệ giờ mỗi trạm đạt quy tắc từ log job).

## 2. Job dự báo mỗi giờ

- Scheduler chạy job cuối cùng trong lượt phút thứ 10 mỗi giờ (sau ingest, tin cậy, bất thường), để giờ bị gắn cờ `flatline` không lọt vào đầu vào.
- Trạm đủ dữ liệu: ghi 24 dòng `pm25_forecasts` cho `t+1h … t+24h`, `issued_at = t`, `model_version = 'persistence-v1'`.
- Trạm không đủ dữ liệu: không ghi dòng nào; log ghi mã lý do. App hiện "chưa có dự báo cho trạm này".
- Mốc dự báo `h = target_time − issued_at` (giờ nguyên), trùng định nghĩa trong `jobs/evaluate_forecasts.py`, nên MAE mốc 1, 6, 24 giờ (US4.2) dùng được ngay.
- Chạy lại trong cùng giờ an toàn: `ON CONFLICT DO NOTHING`; bảng không cho UPDATE (migration 005).
- Mỗi lượt chạy ghi `ingest_runs` với `job = 'forecast_pm25'`, trạng thái `success` / `partial` / `failed`.

### Vì sao chỉ phát hành persistence

- Khóa chính `pm25_forecasts (station_id, issued_at, target_time)` chỉ giữ được một mô hình cho mỗi lần phát hành, và backend đọc bản phát hành mới nhất.
- `reports/pm25_baseline_evaluation.md` chọn Persistence (MAE validation thấp nhất; seasonal naive ngày hòa ở mốc 24 giờ nhưng kém hơn nhiều ở mốc 1 và 6 giờ).
- Seasonal naive vẫn giữ trong `ml/baseline.py` để so sánh trong báo cáo. Muốn phát hành song song hai mô hình thì cần đổi khóa chính (thêm `model_version`, việc của phần lưu trữ) và để backend chọn mô hình.

## 3. Việc còn lại cho người khác

- **Backend (T3.1-4):** API đang lấy bản phát hành mới nhất của trạm dù đã cũ. Nếu trạm mất dữ liệu nhiều giờ, app có thể hiện dự báo cũ. Đề xuất: coi là "chưa có dự báo" khi `issuedAt` cũ hơn 2 giờ.
- **Sau 1 tuần chạy thật:** xem lại ngưỡng 75% và 3 giờ; cập nhật báo cáo T3.1-6.
