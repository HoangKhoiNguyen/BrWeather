-- T5.3-1 / T5.3-2 (US5.3): cờ thời tiết vượt ngưỡng SP-04 của mỗi snapshot dự báo.
--
-- Job flag_weather (pipeline) chạy sau ingest_hourly, tính cờ bằng quality/weather_thresholds.py
-- và ghi kết quả evaluate_snapshot() vào cột này:
--   {"source", "kind", "issued_at",
--    "hourly_flagged": [{"valid_time", "flags": [{"code", "label", "threshold", "advice_note", ...}]}],
--    "daily_flagged":  [{"day", "flags": [...]}]}
-- NULL = snapshot chưa được tính cờ (backend coi như không có cờ, không phải "không vượt ngưỡng").

ALTER TABLE weather_snapshots ADD COLUMN IF NOT EXISTS threshold_flags JSONB;
