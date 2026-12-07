-- T4.2-2 (US4.2): kết quả đánh giá dự báo PM2.5 đã phát hành so với số đo thật.
--
-- Job store_forecast_evaluation (pipeline, mỗi giờ) gọi evaluate_forecasts.evaluate_db() cho 7 ngày gần nhất
-- và ghi một dòng cho mỗi (trạm, phiên bản mô hình, mốc dự báo). Giữ lịch sử để xem độ chính xác thay đổi theo
-- thời gian; API đọc lần tính mới nhất qua view v_forecast_evaluation_latest.
--   mae           sai số tuyệt đối trung bình (µg/m³); NULL khi chưa có cặp nào
--   sample_count  số cặp dự báo/số đo; sufficient = sample_count >= min_samples (mặc định 6)

CREATE TABLE IF NOT EXISTS forecast_evaluations (
    station_id     BIGINT REFERENCES stations(id),
    model_version  TEXT NOT NULL,
    horizon_hours  INTEGER NOT NULL,
    window_start   TIMESTAMPTZ NOT NULL,
    window_end     TIMESTAMPTZ NOT NULL,
    mae            DOUBLE PRECISION,
    sample_count   INTEGER NOT NULL,
    sufficient     BOOLEAN NOT NULL,
    computed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (station_id, model_version, horizon_hours, computed_at)
);

CREATE OR REPLACE VIEW v_forecast_evaluation_latest AS
SELECT e.*
FROM forecast_evaluations e
JOIN (
    SELECT station_id, max(computed_at) AS computed_at FROM forecast_evaluations GROUP BY station_id
) last USING (station_id, computed_at);
