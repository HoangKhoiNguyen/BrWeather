"""US4.2 / T4.2-2: evaluation report rows for forecast_evaluations."""
from datetime import datetime, timezone

from brweather_data.jobs import store_forecast_evaluation as job
from brweather_data.jobs.evaluate_forecasts import ForecastPair, compute_horizon_metrics

NOW = datetime(2026, 12, 7, 9, 30, tzinfo=timezone.utc)


def report(pairs):
    return {"window_start": "2026-11-30T09:00:00+00:00", "window_end": "2026-12-07T09:00:00+00:00",
            "stations": [e.to_dict() for e in compute_horizon_metrics(pairs)]}


def test_one_row_per_station_model_and_horizon_with_null_mae_when_no_pairs():
    pairs = [ForecastPair(1, "A", "persistence-v1", 1, 40.0, 35.0), ForecastPair(1, "A", "persistence-v1", 1, 40.0, 50.0)]
    rows = job.rows(report(pairs), NOW)
    assert [(r[0], r[1], r[2]) for r in rows] == [(1, "persistence-v1", 1), (1, "persistence-v1", 6),
                                                  (1, "persistence-v1", 24)]
    assert rows[0][5] == 7.5 and rows[0][6] == 2 and rows[0][7] is False  # 2 < 6 samples: not sufficient
    assert rows[1][5] is None and rows[1][6] == 0
    assert rows[0][8] == NOW


def test_run_inserts_rows_and_logs(monkeypatch):
    inserted, runs = [], []

    class Cur:
        def __enter__(self):
            return self

        def __exit__(self, *e):
            return False

        def executemany(self, sql, data):
            assert "ON CONFLICT DO NOTHING" in sql
            inserted.extend(data)

    class Conn:
        def __enter__(self):
            return self

        def __exit__(self, *e):
            return False

        def cursor(self):
            return Cur()

        def commit(self):
            pass

        def rollback(self):
            pass

    class FakeDb:
        connect = staticmethod(lambda dsn: Conn())
        start_run = staticmethod(lambda c, j: 1)
        finish_run = staticmethod(lambda c, rid, status, records, error=None, errors=None: runs.append((status, records)))

    monkeypatch.setattr(job, "db", FakeDb)
    monkeypatch.setattr(job, "load_settings", lambda require_openaq_key=False: type("S", (), {"db_dsn": ""})())
    pairs = [ForecastPair(2, "B", "persistence-v1", 6, 30.0, 20.0)]
    assert job.run(now=NOW, evaluate=lambda conn, now: report(pairs)) == 3
    assert runs == [("success", 3)] and len(inserted) == 3
