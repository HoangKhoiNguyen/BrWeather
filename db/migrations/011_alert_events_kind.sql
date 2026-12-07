-- T7.1-1 / T7.1-3 (US7.1): loại cảnh báo và thời điểm số liệu dẫn tới cảnh báo.
--   kind        'observed' = số đo vượt ngưỡng | 'forecast' = dự báo 6 giờ tới vượt ngưỡng
--   data_time   giờ đo (observed) hoặc giờ dự báo vượt ngưỡng (forecast)
-- Chỉ mục phục vụ GET /devices/{id}/alerts và việc chống lặp 60 phút theo từng đăng ký.

ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS kind TEXT;
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS data_time TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS alert_events_subscription_created_idx ON alert_events (subscription_id, created_at DESC);
CREATE INDEX IF NOT EXISTS alert_subscriptions_device_idx ON alert_subscriptions (device_id);
