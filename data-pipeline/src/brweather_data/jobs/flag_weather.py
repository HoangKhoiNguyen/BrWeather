"""Store SP-04 weather threshold flags for recent forecast snapshots (T5.3-1 -> US5.3).

    python -m brweather_data.jobs.flag_weather

Runs right after ingest_hourly in the scheduler. Every weather snapshot fetched in the last LOOKBACK that
has no flags yet (threshold_flags IS NULL) is evaluated with quality/weather_thresholds.flag_db_snapshot and
the summary is written to weather_snapshots.threshold_flags (migration 010). The backend reads that column
to mark hours and days in GET /weather. Logged in ingest_runs with job = 'flag_weather'.
"""
import logging
from datetime import datetime, timedelta, timezone

from psycopg.types.json import Jsonb

from brweather_data import db
from brweather_data.config import load_settings
from brweather_data.jobs.ingest_hourly import error_entry, run_status
from brweather_data.quality.weather_thresholds import flag_db_snapshot

log = logging.getLogger("flag_weather")
LOOKBACK = timedelta(hours=48)

PENDING_SQL = """
    SELECT snapshot_id FROM weather_snapshots
    WHERE threshold_flags IS NULL AND fetched_at >= %s
    ORDER BY snapshot_id
"""
UPDATE_SQL = "UPDATE weather_snapshots SET threshold_flags = %s WHERE snapshot_id = %s"


def run(now: datetime | None = None, flagger=flag_db_snapshot) -> int:
    settings = load_settings(require_openaq_key=False)
    now = now or datetime.now(timezone.utc)
    written, errors = 0, []
    with db.connect(settings.db_dsn) as conn:
        run_id = db.start_run(conn, "flag_weather")
        with conn.cursor() as cur:
            cur.execute(PENDING_SQL, (now - LOOKBACK,))
            pending = [r[0] for r in cur.fetchall()]
        conn.commit()
        for snapshot_id in pending:
            try:
                summary = flagger(conn, snapshot_id)
                with conn.cursor() as cur:
                    cur.execute(UPDATE_SQL, (Jsonb(summary), snapshot_id))
                conn.commit()
                written += 1
                log.info("Snapshot %s: %d hours, %d days flagged", snapshot_id,
                         len(summary["hourly_flagged"]), len(summary["daily_flagged"]))
            except Exception as exc:  # noqa: BLE001
                conn.rollback()
                errors.append(error_entry(snapshot_id, "flag_weather", exc))
                log.exception("Snapshot %s: flagging failed", snapshot_id)
        status = run_status(written, errors) if pending else "success"
        db.finish_run(conn, run_id, status, written,
                      "; ".join(f"{e['station_id']}/{e['stage']}" for e in errors) or None, errors)
    return written


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("Flagged %d snapshots", run())


if __name__ == "__main__":
    main()
