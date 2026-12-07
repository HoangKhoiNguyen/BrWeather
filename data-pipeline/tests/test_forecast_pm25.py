"""T3.1-3: hourly baseline forecast job (jobs/forecast_pm25.py), with a fake database."""
from datetime import datetime, timedelta, timezone

import pytest

from brweather_data.jobs import forecast_pm25

T = datetime(2026, 12, 7, 9, tzinfo=timezone.utc)
NOW = T + timedelta(minutes=10)  # the scheduler runs at minute 10


def test_build_forecast_targets_t_plus_1_to_24_with_last_value():
    series = [None] * 46 + [40.0, 42.5]
    points = forecast_pm25.build_forecast(series, NOW)
    assert [p[0] for p in points] == [T + timedelta(hours=h) for h in range(1, 25)]
    assert {p[1] for p in points} == {42.5}


def test_build_forecast_without_values_writes_nothing():
    assert forecast_pm25.build_forecast([None] * 48, NOW) == []


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn
        self.result = []

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        if "FROM stations" in sql:
            self.result = [(sid,) for sid in self.conn.series]
        elif "pm25_hourly_series" in sql:
            sid, start, end = params
            assert end == T and start == T - timedelta(hours=48)
            if sid in self.conn.broken:
                raise RuntimeError("database went away")
            self.result = self.conn.series[sid]

    def executemany(self, sql, rows):
        assert "ON CONFLICT" in sql  # append-only table: never update an issued forecast
        self.conn.inserted.extend(rows)

    def fetchall(self):
        return self.result


class FakeConn:
    def __init__(self, series, broken=()):
        self.series, self.broken, self.inserted = series, set(broken), []
        self.commits = self.rollbacks = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


def hourly_rows(hours_ago, value=30.0):
    return [(T - timedelta(hours=h), value, "ok") for h in hours_ago]


@pytest.fixture
def run_with(monkeypatch):
    runs = []

    def _run(conn):
        class FakeDb:
            @staticmethod
            def connect(dsn):
                return conn

            @staticmethod
            def start_run(c, job):
                assert job == "forecast_pm25"
                return 1

            @staticmethod
            def finish_run(c, run_id, status, records, error=None, errors=None):
                runs.append({"status": status, "records": records, "errors": errors})

        monkeypatch.setattr(forecast_pm25, "db", FakeDb)
        monkeypatch.setattr(forecast_pm25, "load_settings", lambda require_openaq_key=False: type(
            "S", (), {"db_dsn": "fake"})())
        written = forecast_pm25.run(now=NOW)
        return written, runs[-1]

    return _run


def test_only_eligible_stations_get_a_forecast(run_with):
    conn = FakeConn({
        1: hourly_rows(range(1, 49), value=55.0),  # full window
        2: hourly_rows(range(1, 11)),              # 10/48: not enough data
        3: hourly_rows(range(5, 49)),              # latest is 5 h old: stale
    })
    written, run = run_with(conn)
    assert written == 24 and run["status"] == "success" and run["records"] == 24
    assert {r[0] for r in conn.inserted} == {1}
    sid, issued_at, target, value, version = conn.inserted[0]
    assert issued_at == T and target == T + timedelta(hours=1) and value == 55.0
    assert version == forecast_pm25.MODEL_VERSION


def test_one_failing_station_is_partial_and_others_still_forecast(run_with):
    conn = FakeConn({1: hourly_rows(range(1, 49)), 2: hourly_rows(range(1, 49))}, broken={2})
    written, run = run_with(conn)
    assert written == 24 and run["status"] == "partial"
    assert run["errors"][0]["station_id"] == 2 and run["errors"][0]["stage"] == "forecast"
    assert conn.rollbacks == 1


def test_all_stations_failing_is_failed(run_with):
    conn = FakeConn({1: hourly_rows(range(1, 49))}, broken={1})
    written, run = run_with(conn)
    assert written == 0 and run["status"] == "failed"
