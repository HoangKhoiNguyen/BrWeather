"""Tests for PM2.5 forecast evaluation at 1h, 6h, 24h horizons over 7 days (T4.2-1 / #120)."""
from datetime import datetime, timedelta, timezone

import pytest

from brweather_data.jobs.evaluate_forecasts import (
    ForecastPair,
    compute_horizon_metrics,
    evaluate_db,
    format_table,
)


def test_compute_horizon_metrics_mae_and_missing_horizon_returns_none():
    pairs = [
        # Station 4946812, persistence_v1: 1h errors = [2.0, 4.0] -> MAE 3.0; 6h errors = [10.0] -> MAE 10.0; 24h missing
        ForecastPair(4946812, "Nhan Chinh", "persistence_v1", 1, 32.0, 30.0),
        ForecastPair(4946812, "Nhan Chinh", "persistence_v1", 1, 26.0, 30.0),
        ForecastPair(4946812, "Nhan Chinh", "persistence_v1", 6, 40.0, 30.0),
        # Non-target horizon (3h) must be ignored
        ForecastPair(4946812, "Nhan Chinh", "persistence_v1", 3, 99.0, 10.0),
    ]

    res = compute_horizon_metrics(pairs, min_samples=2)
    assert len(res) == 1
    st = res[0]
    assert st.station_id == 4946812
    assert st.model_version == "persistence_v1"

    assert st.horizons[1].mae == 3.0
    assert st.horizons[1].sample_count == 2
    assert st.horizons[1].sufficient is True

    assert st.horizons[6].mae == 10.0
    assert st.horizons[6].sample_count == 1
    assert st.horizons[6].sufficient is False

    # Missing horizon must be None, never 0.0
    assert st.horizons[24].mae is None
    assert st.horizons[24].sample_count == 0
    assert st.horizons[24].sufficient is False


def test_compute_horizon_metrics_separates_stations_and_model_versions():
    pairs = [
        ForecastPair(4946812, "Nhan Chinh", "persistence_v1", 6, 50.0, 40.0),
        ForecastPair(4946812, "Nhan Chinh", "tree_v1", 6, 44.0, 40.0),
        ForecastPair(6123215, "Dragon", "persistence_v1", 24, 35.0, 20.0),
    ]

    res = compute_horizon_metrics(pairs, min_samples=1)
    by_key = {(r.station_id, r.model_version): r for r in res}

    assert by_key[(4946812, "persistence_v1")].horizons[6].mae == 10.0
    assert by_key[(4946812, "tree_v1")].horizons[6].mae == 4.0
    assert by_key[(6123215, "persistence_v1")].horizons[24].mae == 15.0
    assert by_key[(6123215, "persistence_v1")].horizons[1].mae is None


def test_format_table_handles_empty_and_populated_reports():
    empty = {
        "evaluated_at": "2026-12-07T07:00:00+00:00",
        "window_days": 7,
        "window_start": "2026-11-30T07:00:00+00:00",
        "window_end": "2026-12-07T07:00:00+00:00",
        "unit": "µg/m³",
        "min_samples": 6,
        "stations": [],
    }
    assert "Chưa có cặp dự báo/số đo hợp lệ" in format_table(empty)

    populated = {
        **empty,
        "stations": [
            {
                "station_id": 4946812,
                "station_name": "Cong vien Nhan Chinh",
                "model_version": "seasonal_naive_v1",
                "horizons": {
                    "1": {"horizon_hours": 1, "mae": 4.25, "sample_count": 10, "sufficient": True},
                    "6": {"horizon_hours": 6, "mae": 8.5, "sample_count": 3, "sufficient": False},
                    "24": {"horizon_hours": 24, "mae": None, "sample_count": 0, "sufficient": False},
                },
            }
        ],
    }
    table = format_table(populated)
    assert "4.25 (10)" in table
    assert "8.50* (3)" in table
    assert "- (0)" in table


def test_evaluate_db_rejects_naive_now():
    with pytest.raises(ValueError, match="timezone-aware"):
        evaluate_db(None, now=datetime(2026, 12, 7, 7, 0))


def test_evaluate_db_matches_only_clean_observed_pairs_in_7d_window():
    """Verify SQL query on real PostgreSQL if reachable, using a rolled-back transaction."""
    from brweather_data import db
    from brweather_data.config import load_settings

    settings = load_settings(require_openaq_key=False)
    try:
        conn = db.connect(settings.db_dsn)
    except Exception:  # noqa: BLE001
        pytest.skip("PostgreSQL not reachable for integration test")

    now = datetime(2026, 12, 7, 7, 15, tzinfo=timezone.utc)
    # Station id reserved for rolled-back test
    sid = 999888
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO stations (id, name, lat, lon, is_active) VALUES (%s, %s, 21.0, 105.8, TRUE)",
                (sid, "Test Eval Station"),
            )
            # Clean observed values at target hours inside [now-7d, now)
            t_target_1 = datetime(2026, 12, 6, 10, 0, tzinfo=timezone.utc)
            t_target_2 = datetime(2026, 12, 6, 15, 0, tzinfo=timezone.utc)
            t_target_3 = datetime(2026, 12, 7, 6, 0, tzinfo=timezone.utc)
            t_flagged = datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc)
            t_too_old = datetime(2026, 11, 25, 10, 0, tzinfo=timezone.utc)

            for ts, val, kind, flag in [
                (t_target_1, 30.0, "observed", "ok"),
                (t_target_2, 40.0, "observed", "ok"),
                (t_target_3, 50.0, "observed", "ok"),
                (t_flagged, 100.0, "observed", "flatline"),   # must be excluded
                (t_target_1, 99.0, "modelled", "ok"),         # must be excluded (source=open-meteo-aq)
                (t_too_old, 20.0, "observed", "ok"),          # outside 7d window
            ]:
                src = "openaq" if kind == "observed" else "open-meteo-aq"
                cur.execute(
                    """
                    INSERT INTO air_measurements (source, station_id, parameter, measured_at, value, unit, kind, quality_flag)
                    VALUES (%s, %s, 'pm25', %s, %s, 'µg/m³', %s, %s)
                    """,
                    (src, sid, ts, val, kind, flag),
                )

            # Forecasts issued at :10 past the hour (like scheduler.py)
            forecasts = [
                # +1h -> |34 - 30| = 4.0
                (t_target_1 - timedelta(hours=1) + timedelta(minutes=10), t_target_1, 34.0, "persistence_v1"),
                # +6h -> |48 - 40| = 8.0
                (t_target_2 - timedelta(hours=6) + timedelta(minutes=10), t_target_2, 48.0, "persistence_v1"),
                # +24h -> |62 - 50| = 12.0
                (t_target_3 - timedelta(hours=24) + timedelta(minutes=10), t_target_3, 62.0, "persistence_v1"),
                # Matches flatline observation -> must NOT be included
                (t_flagged - timedelta(hours=1) + timedelta(minutes=10), t_flagged, 10.0, "persistence_v1"),
                # Outside 7d window -> must NOT be included
                (t_too_old - timedelta(hours=1) + timedelta(minutes=10), t_too_old, 99.0, "persistence_v1"),
            ]
            for issued, target, val, mv in forecasts:
                cur.execute(
                    """
                    INSERT INTO pm25_forecasts (station_id, issued_at, target_time, value, model_version)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (sid, issued, target, val, mv),
                )

        report = evaluate_db(conn, days=7, now=now, min_samples=1)
        matching = [s for s in report["stations"] if s["station_id"] == sid]
        assert len(matching) == 1
        h = matching[0]["horizons"]
        assert h["1"] == {"horizon_hours": 1, "mae": 4.0, "sample_count": 1, "sufficient": True}
        assert h["6"] == {"horizon_hours": 6, "mae": 8.0, "sample_count": 1, "sufficient": True}
        assert h["24"] == {"horizon_hours": 24, "mae": 12.0, "sample_count": 1, "sufficient": True}
    finally:
        conn.rollback()
        conn.close()
