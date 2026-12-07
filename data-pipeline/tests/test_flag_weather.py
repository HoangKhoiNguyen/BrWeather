"""US5.3: flag_weather stores SP-04 flags for snapshots that have none yet."""
from datetime import datetime, timezone

from brweather_data.jobs import flag_weather

NOW = datetime(2026, 12, 7, 9, 10, tzinfo=timezone.utc)


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        if "threshold_flags IS NULL" in sql:
            assert params == (NOW - flag_weather.LOOKBACK,)
            self.rows = [(sid,) for sid in self.conn.pending]
        elif sql.startswith("UPDATE weather_snapshots"):
            payload, sid = params
            self.conn.updated[sid] = payload.obj

    def fetchall(self):
        return self.rows


class FakeConn:
    def __init__(self, pending):
        self.pending, self.updated, self.rollbacks = pending, {}, 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def cursor(self):
        return FakeCursor(self)

    def commit(self):
        pass

    def rollback(self):
        self.rollbacks += 1


def run_with(monkeypatch, conn, flagger):
    runs = []

    class FakeDb:
        connect = staticmethod(lambda dsn: conn)
        start_run = staticmethod(lambda c, job: 1)

        @staticmethod
        def finish_run(c, run_id, status, records, error=None, errors=None):
            runs.append((status, records, errors))

    monkeypatch.setattr(flag_weather, "db", FakeDb)
    monkeypatch.setattr(flag_weather, "load_settings", lambda require_openaq_key=False: type("S", (), {"db_dsn": ""})())
    written = flag_weather.run(now=NOW, flagger=flagger)
    return written, runs[-1]


def summary(n_hours):
    return {"source": "Open-Meteo", "kind": "modelled", "issued_at": None,
            "hourly_flagged": [{"valid_time": "2026-12-07T06:00:00+00:00", "flags": [{"code": "heat"}]}] * n_hours,
            "daily_flagged": []}


def test_each_pending_snapshot_gets_its_summary(monkeypatch):
    conn = FakeConn([11, 12])
    written, (status, records, _) = run_with(monkeypatch, conn, lambda c, sid: summary(sid - 10))
    assert written == 2 and status == "success" and records == 2
    assert len(conn.updated[11]["hourly_flagged"]) == 1 and len(conn.updated[12]["hourly_flagged"]) == 2


def test_failure_on_one_snapshot_is_partial(monkeypatch):
    def flagger(c, sid):
        if sid == 12:
            raise LookupError("snapshot gone")
        return summary(0)

    conn = FakeConn([11, 12])
    written, (status, _, errors) = run_with(monkeypatch, conn, flagger)
    assert written == 1 and status == "partial" and conn.rollbacks == 1
    assert errors[0]["stage"] == "flag_weather"


def test_nothing_pending_is_success(monkeypatch):
    written, (status, records, _) = run_with(monkeypatch, FakeConn([]), lambda c, sid: summary(0))
    assert (written, status, records) == (0, "success", 0)
