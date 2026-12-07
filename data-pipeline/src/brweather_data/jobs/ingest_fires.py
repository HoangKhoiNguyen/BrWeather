"""US10.1 (T10.1-1, T10.1-2): store NASA FIRMS hotspots around Hanoi (NOAA-20 and NOAA-21 VIIRS 375 m).

    python -m brweather_data.jobs.ingest_fires

Runs in the hourly scheduler. Uses FIRMS_MAP_KEY (Area API, Hanoi box) when set, otherwise the open 48-hour
South-East Asia files. Only the hotspots inside the Hanoi box are kept in raw_payloads (the open file has
thousands of rows for the whole region) and in fire_hotspots (migration 013); re-running does not duplicate
rows. One satellite failing does not stop the other (run status 'partial').
"""
import logging
import os
from datetime import datetime, timezone

import requests
from psycopg.types.json import Jsonb

from brweather_data import db
from brweather_data.config import load_settings
from brweather_data.connectors import firms

log = logging.getLogger("ingest_fires")
SOURCE = "nasa-firms"

INSERT_SQL = """
    INSERT INTO fire_hotspots (source, satellite, acq_time, lat, lon, confidence, frp_mw, daynight, raw_payload_id)
    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT (source, satellite, acq_time, lat, lon) DO NOTHING
"""


def raw_rows(hotspots: list[dict]) -> list[dict]:
    """JSON-safe copy of the kept hotspots for raw_payloads."""
    return [{**h, "acq_time": h["acq_time"].isoformat()} for h in hotspots]


def insert_rows(hotspots: list[dict], raw_id: int) -> list[tuple]:
    return [(SOURCE, h["satellite"], h["acq_time"], h["lat"], h["lon"], h["confidence"], h["frp_mw"], h["daynight"],
             raw_id) for h in hotspots]


def run(map_key: str | None = None, session: requests.Session | None = None) -> int:
    settings = load_settings(require_openaq_key=False)
    key = (os.environ.get("FIRMS_MAP_KEY", "") if map_key is None else map_key).strip()
    http = session or requests.Session()
    stored, errors, ok = 0, [], 0
    with db.connect(settings.db_dsn) as conn:
        run_id = db.start_run(conn, "ingest_fires")
        for satellite, url, described in firms.targets(key):
            try:
                _, hotspots = firms.fetch_one(http, satellite, url, described, key)
                raw_id = db.save_raw(conn, SOURCE, described, {"box": firms.HANOI_BOX, "hotspots": raw_rows(hotspots)},
                                     run_id)
                with conn.cursor() as cur:
                    cur.executemany(INSERT_SQL, insert_rows(hotspots, raw_id))
                    stored += max(cur.rowcount, 0)
                conn.commit()
                ok += 1
                log.info("%s: %d hotspots in the Hanoi box", satellite, len(hotspots))
            except firms.SourceError as e:
                conn.rollback()
                errors.append({"station_id": None, "stage": satellite, "kind": "source", "message": str(e)})
            except Exception as e:  # noqa: BLE001 - logged per satellite
                conn.rollback()
                errors.append({"station_id": None, "stage": satellite, "kind": "internal",
                               "message": f"{type(e).__name__}: {e}"[:300].replace(key or "\0", "***")})
        status = "success" if not errors else "partial" if ok else "failed"
        db.finish_run(conn, run_id, status, stored, errors[0]["message"] if errors else None, errors)
    for e in errors:
        log.warning("%s", e["message"])
    return stored


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    run()


if __name__ == "__main__":
    main()
