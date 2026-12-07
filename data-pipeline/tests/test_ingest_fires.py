"""US10.1 / T10.1-1, T10.1-2: NASA FIRMS hotspots around Hanoi."""
from datetime import datetime, timezone

import pytest

from brweather_data.connectors import firms
from brweather_data.jobs import ingest_fires as job

CSV = """latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight
21.2521,105.6460,330.1,0.4,0.37,2026-12-04,1758,N20,VIIRS,n,2.0NRT,290.2,13.46,N
20.9364,106.0249,301.0,0.4,0.37,2026-12-06,58,N20,VIIRS,h,2.0NRT,288.0,0.45,D
10.7700,106.7000,340.0,0.4,0.37,2026-12-06,0631,N20,VIIRS,n,2.0NRT,295.0,5.0,D
21.1,105.8,300.0,0.4,0.37,bad-date,0631,N20,VIIRS,l,2.0NRT,295.0,,D
"""


def test_only_hotspots_in_the_hanoi_box_with_utc_time():
    rows = firms.parse_csv(CSV, "NOAA-20")
    assert [(r["lat"], r["lon"]) for r in rows] == [(21.2521, 105.646), (20.9364, 106.0249)]
    assert rows[0]["acq_time"] == datetime(2026, 12, 4, 17, 58, tzinfo=timezone.utc)
    assert rows[1]["acq_time"] == datetime(2026, 12, 6, 0, 58, tzinfo=timezone.utc)  # "58" = 00:58
    assert [r["confidence"] for r in rows] == ["nominal", "high"]
    assert rows[0]["frp_mw"] == 13.46 and rows[0]["daynight"] == "N"


def test_open_text_files_spell_confidence_out():
    text = CSV.replace(",n,2.0NRT", ",nominal,2.0NRT").replace(",h,2.0NRT", ",high,2.0NRT")
    assert [r["confidence"] for r in firms.parse_csv(text, "NOAA-21")] == ["nominal", "high"]


def test_targets_use_the_area_api_only_with_a_key_and_noaa20_noaa21():
    assert [t[0] for t in firms.targets("")] == ["NOAA-20", "NOAA-21"]
    assert all("data/active_fire" in t[1] for t in firms.targets(""))
    keyed = firms.targets("SECRETKEY")
    assert all("/api/area/csv/SECRETKEY/" in t[1] and "105.3,20.5,106.3,21.5/2" in t[1] for t in keyed)
    assert all("SECRETKEY" not in t[2] for t in keyed)


class Resp:
    def __init__(self, status, text):
        self.status_code, self.text = status, text


class Http:
    def __init__(self, *answers):
        self.answers = list(answers)

    def get(self, url, timeout):
        a = self.answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return a


def test_errors_never_contain_the_key():
    t = firms.targets("SECRETKEY")[0]
    with pytest.raises(firms.SourceError) as e:
        firms.fetch_one(Http(Resp(200, "Invalid MAP_KEY SECRETKEY.")), *t, map_key="SECRETKEY")
    assert "SECRETKEY" not in str(e.value) and "***" in str(e.value)
    with pytest.raises(firms.SourceError) as e:
        firms.fetch_one(Http(Resp(500, "")), *t, map_key="SECRETKEY")
    assert str(e.value) == "FIRMS area VIIRS_NOAA20_NRT 2d: HTTP 500"


def test_one_satellite_failing_gives_a_partial_run(monkeypatch):
    inserted, runs, raws = [], [], []

    class Cur:
        rowcount = 0

        def __enter__(self):
            return self

        def __exit__(self, *e):
            return False

        def executemany(self, sql, data):
            assert "ON CONFLICT (source, satellite, acq_time, lat, lon) DO NOTHING" in sql
            inserted.extend(data)
            self.rowcount = len(data)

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
        start_run = staticmethod(lambda c, j: 7)
        save_raw = staticmethod(lambda c, source, request, payload, run_id: raws.append((source, request, payload)) or 99)
        finish_run = staticmethod(lambda c, rid, status, records, error=None, errors=None: runs.append((status, records, errors)))

    monkeypatch.setattr(job, "db", FakeDb)
    stored = job.run(map_key="", session=Http(Resp(200, CSV), Resp(503, "")))
    assert stored == 2
    assert [r[1] for r in inserted] == ["NOAA-20", "NOAA-20"] and inserted[0][8] == 99
    assert raws[0][0] == "nasa-firms" and len(raws[0][2]["hotspots"]) == 2
    status, records, errors = runs[0]
    assert (status, records) == ("partial", 2)
    assert errors[0]["stage"] == "NOAA-21" and errors[0]["kind"] == "source"
