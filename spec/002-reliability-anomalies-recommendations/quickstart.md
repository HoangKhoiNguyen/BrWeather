# Quickstart & Verification Guide: 002 — Reliability, Anomalies & Recommendations

---

## 1. Backfill lịch sử PM2.5 ≥ 14 ngày (T2.3-1 / #72)

```bash
docker compose exec pipeline python -m brweather_data.jobs.backfill_pm25 --days 14
docker compose exec pipeline python -m brweather_data.jobs.data_report pm25 --days 14
```

## 2. Chạy tính độ tin cậy & phát hiện bất thường

```bash
docker compose exec pipeline python -m brweather_data.jobs.compute_reliability
docker compose exec pipeline python -m brweather_data.jobs.detect_anomalies
```

Kiểm tra nhanh trong PostgreSQL:

```sql
SELECT * FROM v_reliability_latest ORDER BY station_id;
SELECT id, station_id, start_time, direction, peak_value, baseline_value, score, category
FROM anomalies ORDER BY start_time DESC LIMIT 20;
SELECT * FROM pm25_hourly_series(4946812, now() - interval '3 days', now()) LIMIT 24;
SELECT * FROM v_weather_daily_latest ORDER BY lat, lon, day;
```

## 3. Hiệu chỉnh ngưỡng & Xuất 20 ca bất thường rà soát (T5.1-2, T5.1-5, T5.1-6)

```bash
# Kiểm tra mật độ sự kiện theo từng cặp ngưỡng (mục tiêu 1–4 sự kiện/trạm/tuần)
docker compose exec pipeline python -m brweather_data.jobs.anomaly_review tune --days 30

# Xuất 20 ca rải đều loại & trạm ra CSV (UTF-8 BOM mở trực tiếp bằng Excel/Sheets)
docker compose exec pipeline python -m brweather_data.jobs.anomaly_review export --days 14 --n 20 --out /tmp/review_20.csv
docker compose cp pipeline:/tmp/review_20.csv ./review_20.csv

# Tổng hợp kết quả sau khi người ngoài nhóm điền xong
python -m brweather_data.jobs.anomaly_review summary review_20_filled.csv
```

## 4. Chạy bộ kiểm thử tự động Sprint 2

```powershell
# Chạy toàn bộ pytest Sprint 2 (reliability, anomalies, recommendations, weather_checks...)
docker compose run --rm -T -v "${PWD}\data-pipeline\tests:/app/tests:ro" -v "${PWD}\rules:/rules:ro" --entrypoint bash pipeline -c "pip install -q pytest && pytest -v tests/test_reliability.py tests/test_reliability_text.py tests/test_anomalies.py tests/test_anomaly_review.py tests/test_recommendations.py"
```
