-- Storage contracts for T7.1-1, T4.2-2 and T10.1-2. All test data is rolled back.
BEGIN;

INSERT INTO stations (id, name, lat, lon) VALUES
    (-981001, 'Storage test A', 21.0, 105.8),
    (-981002, 'Storage test B', 21.1, 105.9);

-- T7.1-1: deleting one anonymous device removes its watched places and alerts,
-- without touching another device.
INSERT INTO devices (device_id) VALUES
    ('00000000-0000-4000-8000-000000098101'),
    ('00000000-0000-4000-8000-000000098102');
INSERT INTO alert_subscriptions (device_id, label, lat, lon, pm25_threshold) VALUES
    ('00000000-0000-4000-8000-000000098101', 'A', 21.0, 105.8, 35),
    ('00000000-0000-4000-8000-000000098102', 'B', 21.1, 105.9, 35);
INSERT INTO alert_events (subscription_id, reason)
SELECT id, 'test alert' FROM alert_subscriptions
WHERE device_id IN ('00000000-0000-4000-8000-000000098101',
                    '00000000-0000-4000-8000-000000098102');
DELETE FROM devices WHERE device_id = '00000000-0000-4000-8000-000000098101';
DO $$
BEGIN
    IF (SELECT count(*) FROM alert_subscriptions
        WHERE device_id = '00000000-0000-4000-8000-000000098101') <> 0
       OR (SELECT count(*) FROM alert_events e JOIN alert_subscriptions s ON s.id = e.subscription_id
           WHERE s.device_id = '00000000-0000-4000-8000-000000098101') <> 0
       OR (SELECT count(*) FROM alert_subscriptions
           WHERE device_id = '00000000-0000-4000-8000-000000098102') <> 1
       OR (SELECT count(*) FROM alert_events e JOIN alert_subscriptions s ON s.id = e.subscription_id
           WHERE s.device_id = '00000000-0000-4000-8000-000000098102') <> 1
       OR (SELECT count(*) FROM alert_events WHERE reason = 'test alert') <> 1 THEN
        RAISE EXCEPTION 'T7.1-1: device cascade or isolation failed';
    END IF;
END $$;

-- T4.2-2: the view returns the most recent evaluation per station and keeps
-- every horizon computed at that latest instant.
INSERT INTO forecast_evaluations
    (station_id, model_version, horizon_hours, window_start, window_end,
     mae, sample_count, sufficient, computed_at) VALUES
    (-981001, 'test-v1', 1, '2026-12-01 00:00+00', '2026-12-02 00:00+00',
     9, 8, true, '2026-12-02 01:00+00'),
    (-981001, 'test-v1', 1, '2026-12-02 00:00+00', '2026-12-03 00:00+00',
     5, 9, true, '2026-12-03 01:00+00'),
    (-981001, 'test-v1', 6, '2026-12-02 00:00+00', '2026-12-03 00:00+00',
     NULL, 0, false, '2026-12-03 01:00+00'),
    (-981002, 'test-v1', 1, '2026-12-01 00:00+00', '2026-12-02 00:00+00',
     7, 7, true, '2026-12-02 01:00+00');
DO $$
BEGIN
    IF (SELECT count(*) FROM v_forecast_evaluation_latest WHERE station_id = -981001) <> 2
       OR (SELECT mae FROM v_forecast_evaluation_latest
           WHERE station_id = -981001 AND horizon_hours = 1) <> 5
       OR (SELECT count(*) FROM v_forecast_evaluation_latest WHERE station_id = -981002) <> 1
       OR EXISTS (SELECT 1 FROM v_forecast_evaluation_latest
           WHERE station_id = -981001 AND computed_at < '2026-12-03 01:00+00') THEN
        RAISE EXCEPTION 'T4.2-2: latest evaluation per station failed';
    END IF;
END $$;

-- T10.1-2: keep the FIRMS source and query by a half-open acquisition-time range.
INSERT INTO fire_hotspots (source, satellite, acq_time, lat, lon) VALUES
    ('nasa-firms', 'NOAA-20', '2026-12-01 02:00+00', 21.0, 105.8),
    ('nasa-firms', 'NOAA-20', '2026-12-01 04:00+00', 21.1, 105.9),
    ('nasa-firms', 'NOAA-21', '2026-12-01 06:00+00', 21.2, 106.0);
INSERT INTO fire_hotspots (source, satellite, acq_time, lat, lon)
VALUES ('nasa-firms', 'NOAA-20', '2026-12-01 04:00+00', 21.1, 105.9)
ON CONFLICT DO NOTHING;
DO $$
BEGIN
    IF (SELECT count(*) FROM fire_hotspots
        WHERE acq_time >= '2026-12-01 03:00+00'
          AND acq_time < '2026-12-01 06:00+00'
          AND source = 'nasa-firms') <> 1
       OR (SELECT count(*) FROM fire_hotspots WHERE source = 'nasa-firms'
           AND acq_time >= '2026-12-01 00:00+00'
           AND acq_time < '2026-12-02 00:00+00') <> 3 THEN
        RAISE EXCEPTION 'T10.1-2: hotspot time query or de-duplication failed';
    END IF;
END $$;

ROLLBACK;
\echo 'db/tests/test_assigned_storage.sql: storage contracts passed'
