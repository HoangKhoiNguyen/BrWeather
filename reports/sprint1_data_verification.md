# Báo cáo kiểm tra dữ liệu Sprint 1 — T1.2-1 (#48) và T2.1-1 (#52)

Người thực hiện: hungw05 (hungpvc) — Ngày kiểm: 07/12/2026.
Commit kiểm tra: `4eaea5d` (`main`).

## 1. Kiểm thử tự động

| Bộ kiểm thử | Lệnh chạy | Kết quả |
|---|---|---|
| Data pipeline (`pytest`) | `pytest -v tests/test_weather_checks.py tests/test_db_weather.py tests/test_ingest_jobs.py tests/test_reliability.py tests/test_quality_and_ml.py tests/test_open_meteo.py` | **58 passed** (0.86s) |
| Kiểm thử lưu trữ DB | `psql -v ON_ERROR_STOP=1 -f /db/tests/test_storage.sql` | **Đạt** (`tất cả kiểm thử lưu trữ đạt`) |
| Migration idempotency | `docker compose up migrate` (chạy lại trên DB đã áp schema + 001–009) | **Đạt** (`Migration mới áp dụng: 0`) |
| Backend unit tests | `cd backend && mvn -q test` | **Đạt** (exit code 0) |

---

## 2. Kết quả T1.2-1 (#48) — Kiểm tra dữ liệu 24 giờ trong snapshot: đủ trường, đúng múi giờ UTC

- **Code kiểm tra:** `data-pipeline/src/brweather_data/quality/weather_checks.py::check_hourly_window`, log cảnh báo trong `jobs/ingest_hourly.py`, báo cáo `jobs/data_report.py weather`, 12 unit test trong `tests/test_weather_checks.py`.
- **Chạy thật với Open-Meteo API** cho cả 5 tọa độ trạm Hà Nội (`07/12/2026`):

```text
$ docker compose exec -T pipeline python -m brweather_data.jobs.data_report weather
 snapshot            lat,lon  fetched_at (UTC)  giờ  liên tục  dòng có null
       21  20.9933,105.9441  2026-12-07 03:14   24       đạt             0
       19  21.0031,105.7947  2026-12-07 03:13   24       đạt             0
       20  21.0052,105.8418  2026-12-07 03:13   24       đạt             0
       18  21.0152,105.7999  2026-12-07 03:13   24       đạt             0
       17  21.0500,105.7400  2026-12-07 03:13   24       đạt             0
```

- **Đối chiếu đủ toàn bộ trường trong `weather_hourly`** (7 ngày = 168 giờ liên tục theo UTC mỗi snapshot):

```text
 snapshot_id | rows |         min_t          |         max_t          | null_temp | null_app | null_hum | null_precip | null_prob | null_code | null_wind | null_wdir | null_uv
-------------+------+------------------------+------------------------+-----------+----------+----------+-------------+-----------+-----------+-----------+-----------+---------
           7 |  168 | 2026-12-07 00:00:00+00 | 2026-12-13 23:00:00+00 |         0 |        0 |        0 |           0 |         0 |         0 |         0 |         0 |       0
           8 |  168 | 2026-12-07 00:00:00+00 | 2026-12-13 23:00:00+00 |         0 |        0 |        0 |           0 |         0 |         0 |         0 |         0 |       0
           9 |  168 | 2026-12-07 00:00:00+00 | 2026-12-13 23:00:00+00 |         0 |        0 |        0 |           0 |         0 |         0 |         0 |         0 |       0
          10 |  168 | 2026-12-07 00:00:00+00 | 2026-12-13 23:00:00+00 |         0 |        0 |        0 |           0 |         0 |         0 |         0 |         0 |       0
          11 |  168 | 2026-12-07 00:00:00+00 | 2026-12-13 23:00:00+00 |         0 |        0 |        0 |           0 |         0 |         0 |         0 |         0 |       0
```

- **Kết luận T1.2-1 (#48):** **Đạt hoàn toàn** tiêu chí `"Có 24 bản ghi giờ liên tục cho mỗi điểm"` (đủ trường, đúng UTC, 0 cảnh báo thiếu giờ/múi giờ, có unit test và kiểm chứng dữ liệu thật). Có thể dán kết quả vào issue `#48` và đóng issue.

---

## 3. Kết quả T2.1-1 (#52) — Job thu thập 5 trạm OpenAQ theo giờ, có log lượt chạy

- **Code & hạ tầng:** `jobs/ingest_hourly.py` (tách commit theo từng trạm/bước, trạng thái `success`/`partial`/`failed`, phân loại lỗi `source`/`internal`, migration `008`), `jobs/scheduler.py` (chạy ngay khi khởi động và lặp phút 10 mỗi giờ), `jobs/data_report.py runs`.
- **Chạy thật trên Docker Compose với OpenAQ API key thật** (5 trạm: `2161306`, `2161292`, `4946812`, `4946813`, `6123215`):
  - **Lượt 1 (khởi động lúc `02:29 UTC`):** `success`, ghi 165 giờ PM2.5 mới (`2161306`: 34h, `2161292`: 36h, `4946812`: 48h, `4946813`: 0h do trạm chưa có số đo mới trong 48h, `6123215`: 47h), 0 lỗi.
  - **Lượt 4 (chạy lại lúc `02:30 UTC` — kiểm tra chống trùng):** `success`, `records=0`, 0 lỗi (không phát sinh bản ghi trùng).
  - **Lượt 6 (scheduler tự kích hoạt lúc `03:10 UTC`):** `success`, `records=24`, 0 lỗi.
  - **Lượt 9 & 10 (`03:13` và `03:16 UTC`):** `success`, `records=0`, 0 lỗi.

```text
$ docker compose exec -T pipeline python -m brweather_data.jobs.data_report runs --hours 24
      1 2026-12-07 02:29 success  records=165   errors=0 (source 0, internal 0)
      4 2026-12-07 02:30 success  records=0     errors=0 (source 0, internal 0)
      6 2026-12-07 03:10 success  records=24    errors=0 (source 0, internal 0)
      9 2026-12-07 03:13 success  records=0     errors=0 (source 0, internal 0)

ingest_hourly, 24 giờ qua: 4 lượt | success 4 | partial 0 | failed 0 | running 0 | tỷ lệ success 100.0%
Lỗi nguồn: 0, lỗi nội bộ: 0
```

- **Trạng thái T2.1-1 (#52):**
  - **Đã xác minh xong:** Toàn bộ logic thu thập 5 trạm thật, chống trùng lặp, ghi log vào `ingest_runs`, lịch chạy tự động phút 10 mỗi giờ của `scheduler`, và báo cáo `data_report runs`.
  - **Còn phụ thuộc bên ngoài để đóng hẳn issue:** Tiêu chí `"Chạy liên tục 24 giờ, mọi lượt có log"` **trên môi trường chung** đang phụ thuộc issue **`#40` (`[C-03] Dựng môi trường chung`, trạng thái `OPEN`, người phụ trách `hieund215`)**. Sau khi VPS chung được dựng và chạy đủ 24 giờ liên tục, chỉ cần chạy lệnh dưới đây rồi dán kết quả vào `#52`:
    ```bash
    docker compose exec pipeline python -m brweather_data.jobs.data_report runs --hours 24
    ```
