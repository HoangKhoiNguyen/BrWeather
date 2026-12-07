# Báo cáo kiểm chứng dữ liệu Sprint 2 — T1.3-1 (#67) và T2.3-1 (#72)

Người thực hiện: hungw05 (hungpvc) — Ngày kiểm: 07/12/2026.
Nhánh cơ sở: `main` (`4eaea5d`).

## 1. Kiểm thử tự động Sprint 2

| Bộ kiểm thử | Lệnh chạy | Kết quả |
|---|---|---|
| Pytest Sprint 1–2 | `pytest -q tests/test_weather_checks.py tests/test_ingest_jobs.py tests/test_reliability.py tests/test_reliability_text.py tests/test_anomalies.py tests/test_anomaly_review.py tests/test_recommendations.py` | **117 passed** (0.95s) |
| Kiểm thử lưu trữ DB | `psql -v ON_ERROR_STOP=1 -f /db/tests/test_storage.sql` | **Đạt** |

---

## 2. Kết quả T1.3-1 (#67) — Dự báo theo ngày 7 ngày đủ trường

- **Code & kiểm tra chất lượng:** `connectors/open_meteo.py` (`DAILY_WEATHER` gồm đủ 7 biến: `temperature_2m_max`, `temperature_2m_min`, `precipitation_sum`, `precipitation_probability_max`, `weather_code`, `sunrise`, `sunset`), `quality/weather_checks.py::check_daily`, migration `003_weather_daily_forecast.sql` (`v_weather_daily_latest`).
- **Kiểm chứng trên 5 payload Open-Meteo thật ngày `07/12/2026`:**
  - `check_daily(payload, days=7)` trả `ok=True, found=7/7, issues=[]` trên cả 5/5 điểm tọa độ Hà Nội.
  - Đối chiếu bảng/view `v_weather_daily_latest`:

```text
 snapshot_id |   lat   |   lon    | days | first_day  |  last_day  | null_tmax | null_tmin | null_precip | null_prob | null_code | null_sunrise | null_sunset | max_lt_min
-------------+---------+----------+------+------------+------------+-----------+-----------+-------------+-----------+-----------+--------------+-------------+------------
          22 | 21.0500 | 105.7400 |    7 | 2026-12-07 | 2026-12-13 |         0 |         0 |           0 |         0 |         0 |            0 |           0 |          0
          23 | 21.0152 | 105.7999 |    7 | 2026-12-07 | 2026-12-13 |         0 |         0 |           0 |         0 |         0 |            0 |           0 |          0
          24 | 21.0031 | 105.7947 |    7 | 2026-12-07 | 2026-12-13 |         0 |         0 |           0 |         0 |         0 |            0 |           0 |          0
          25 | 21.0052 | 105.8418 |    7 | 2026-12-07 | 2026-12-13 |         0 |         0 |           0 |         0 |         0 |            0 |           0 |          0
          26 | 20.9933 | 105.9441 |    7 | 2026-12-07 | 2026-12-13 |         0 |         0 |           0 |         0 |         0 |            0 |           0 |          0
```

- Mẫu 7 ngày của điểm `(21.0052, 105.8418)` (mặt trời mọc/lặn quy đổi sang giờ VN `Asia/Ho_Chi_Minh`):

```text
    day     | tmax | tmin | rain_mm | rain_prob_pct | wmo | sunrise_vn | sunset_vn |           issued_at
------------+------+------+---------+---------------+-----+------------+-----------+-------------------------------
 2026-12-07 | 31.4 | 23.3 |       0 |             0 |   3 | 06:20      | 17:15     | 2026-12-07 03:16:24.714203+00
 2026-12-08 | 30.2 | 23.3 |       0 |             1 |  45 | 06:21      | 17:15     | 2026-12-07 03:16:24.714203+00
 2026-12-09 | 29.4 | 18.1 |     1.1 |            57 |  53 | 06:21      | 17:15     | 2026-12-07 03:16:24.714203+00
 2026-12-10 | 20.9 |   18 |     0.4 |            59 |  51 | 06:22      | 17:15     | 2026-12-07 03:16:24.714203+00
 2026-12-11 | 21.4 | 18.1 |       0 |            10 |   3 | 06:22      | 17:16     | 2026-12-07 03:16:24.714203+00
 2026-12-12 | 23.6 |   19 |     1.4 |            16 |  51 | 06:23      | 17:16     | 2026-12-07 03:16:24.714203+00
 2026-12-13 | 24.7 | 17.3 |     0.1 |            34 |  51 | 06:24      | 17:16     | 2026-12-07 03:16:24.714203+00
```

- **Kết luận T1.3-1 (#67):** **Đạt 100%** tiêu chí `"Payload đủ 7 ngày"`.

---

## 3. Kết quả T2.3-1 (#72) — Backfill lịch sử PM2.5 cho 5 trạm (14 ngày + mở rộng 90 ngày cho trạm đạt cổng dữ liệu)

### 3.1. Backfill 14 ngày gần nhất cho cả 5 trạm (`2026-11-23 04:00 → 2026-12-07 04:00 UTC`)

- Lượt 1 (`run 11`): `success`, nạp thêm `1.080` bản ghi giờ mới, `0` lỗi.
- Lượt 2 chạy lặp kiểm tra chống trùng (`run 12`): `success`, `records=0`, `0` lỗi (idempotent 100%).

```text
$ docker compose exec -T pipeline python -m brweather_data.jobs.data_report pm25 --days 14
PM2.5 2026-11-23 04:00 → 2026-12-07 04:00 UTC (14 ngày)
      Trạm Tên                                         Có  Dùng được   Cần      %  Giờ đầu / cuối dùng được
   2161292 Số 46, phố Lưu Quang Vũ                    283        283   336  84.2%  23/11 04h / 07/12 01h
   2161306 Minh Khai - Bắc Từ Liêm                    317        317   336  94.3%  23/11 04h / 07/12 01h
   4946812 Công viên Nhân Chính - Khuất Duy Tiến      336        336   336 100.0%  23/11 04h / 07/12 03h
   4946813 Số 1 đường Giải Phóng - phường Bạch Mai      0          0   336   0.0%  -
   6123215 Dragon                                     333        333   336  99.1%  23/11 04h / 07/12 02h
```

### 3.2. Backfill mở rộng 90 ngày cho 3 trạm đạt cổng dữ liệu SP-01 (`4946812, 4946813, 6123215`)

```text
Backfill 2026-09-08 04:00 → 2026-12-07 04:00 UTC (90 ngày), run 13: success
      Trạm  Giờ cần  Có bản ghi  Dùng được  % dùng được
   4946812     2160        2158       2158        99.9%
   4946813     2160        1623       1623        75.1%
   6123215     2160        2122       2122        98.2%
```

### 3.3. Phát hiện thực tế về trạm `4946813` & trạng thái đóng task `#72`

- Kiểm tra metadata trực tiếp từ OpenAQ (`/v3/locations/4946813`) cho thấy `datetimeLast = 2026-11-19T00:15:00Z` — tức cảm biến gốc tại Số 1 Giải Phóng (ĐHBK) **ngừng đẩy dữ liệu lên OpenAQ từ ngày 19/11/2026** (không phải lỗi của job `backfill_pm25`, vì trong 90 ngày lùi về `08/09/2026` job vẫn lấy đủ `1.623` giờ hợp lệ cho trạm này đến đúng ngày `19/11/2026`).
- 4 trạm còn lại đạt độ phủ 14 ngày rất cao (**84,2% → 100,0%**).
- **Bước cuối trên môi trường chung:** Khi VPS chung (`#40` / C-03) lên, chạy lại lệnh `docker compose exec pipeline python -m brweather_data.jobs.backfill_pm25 --days 14` (và `--days 90 --chunk-days 30 --stations 4946812,4946813,6123215`) để nạp dữ liệu lên DB chung của nhóm rồi đóng `#72`.
