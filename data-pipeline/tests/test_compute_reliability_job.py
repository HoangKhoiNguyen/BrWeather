"""T4.1-3: the hourly job persists a result for every active station."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from brweather_data.jobs import compute_reliability, scheduler


NOW = datetime(2026, 12, 8, 2, tzinfo=timezone.utc)


def test_hourly_scheduler_runs_reliability_after_ingest():
    names = [name for name, _ in scheduler.HOURLY_JOBS]
    assert names.index("ingest_hourly") < names.index("compute_reliability")
    assert scheduler.HOURLY_JOBS[names.index("compute_reliability")][1] is compute_reliability.run


def test_job_persists_level_reasons_and_details_for_every_active_station(monkeypatch):
    stations = [(981001, 21.0, 105.8), (981002, 21.1, 105.9)]
    fresh = [(NOW - timedelta(hours=23 - h), 20.0 + h, 20.0 + h, "ok", "ok") for h in range(24)]
    missing = [(NOW - timedelta(hours=23 - h), None, None, None, "missing") for h in range(24)]

    class Cursor:
        def __init__(self, conn):
            self.conn = conn
            self.rows = []

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def execute(self, sql, params=None):
            if sql == compute_reliability.STATIONS_SQL:
                self.rows = stations
            elif sql == compute_reliability.SERIES_SQL:
                self.rows = fresh if params[0] == 981001 else missing
            elif sql.startswith("INSERT INTO reliability_scores"):
                self.conn.writes.append(params)
            else:
                raise AssertionError(f"unexpected SQL: {sql}")

        def fetchall(self):
            return self.rows

    class Conn:
        def __init__(self):
            self.writes = []
            self.commits = 0

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def cursor(self):
            return Cursor(self)

        def commit(self):
            self.commits += 1

        def rollback(self):
            raise AssertionError("no station should fail")

    conn = Conn()
    completed = []
    monkeypatch.setattr(compute_reliability, "load_settings", lambda require_openaq_key: SimpleNamespace(db_dsn="test"))
    monkeypatch.setattr(compute_reliability.db, "connect", lambda dsn: conn)
    monkeypatch.setattr(compute_reliability.db, "start_run", lambda c, name: 7)
    monkeypatch.setattr(compute_reliability.db, "finish_run", lambda *args: completed.append(args))

    assert compute_reliability.run(now=NOW) == 2
    assert [row[0] for row in conn.writes] == [981001, 981002]
    assert all(row[1] == NOW for row in conn.writes)
    assert conn.writes[0][2] == "high"
    assert conn.writes[0][3].obj == []
    assert conn.writes[0][4].obj["latest_value"] == 43.0
    assert conn.writes[1][2] == "low"
    assert conn.writes[1][3].obj == ["stale"]
    assert completed[0][2:4] == ("success", 2)
