-- T10.1-2 (US10.1): điểm cháy phát hiện từ vệ tinh quanh Hà Nội (NASA FIRMS, VIIRS 375 m NOAA-20 / NOAA-21).
--
-- Job ingest_fires (pipeline, mỗi giờ) ghi. Mỗi dòng là một điểm nóng vệ tinh phát hiện (không phải đám cháy
-- đã xác nhận, và không phải nguyên nhân gây bụi).
--   acq_time     thời điểm vệ tinh quét (UTC)
--   confidence   'low' | 'nominal' | 'high' theo FIRMS; NULL khi nguồn không ghi
--   frp_mw       công suất bức xạ của đám cháy (MW)
--   daynight     'D' | 'N'
-- Khóa chống trùng (source, satellite, acq_time, lat, lon): chạy lại job không tạo dòng mới.

CREATE TABLE IF NOT EXISTS fire_hotspots (
    id              BIGSERIAL PRIMARY KEY,
    source          TEXT NOT NULL,
    satellite       TEXT NOT NULL,
    acq_time        TIMESTAMPTZ NOT NULL,
    lat             DOUBLE PRECISION NOT NULL,
    lon             DOUBLE PRECISION NOT NULL,
    confidence      TEXT CHECK (confidence IS NULL OR confidence IN ('low', 'nominal', 'high')),
    frp_mw          DOUBLE PRECISION,
    daynight        TEXT,
    fetched_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw_payload_id  BIGINT REFERENCES raw_payloads(id),
    UNIQUE (source, satellite, acq_time, lat, lon)
);

CREATE INDEX IF NOT EXISTS fire_hotspots_acq_time_idx ON fire_hotspots (acq_time DESC);
