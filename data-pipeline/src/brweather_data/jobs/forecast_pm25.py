"""Hourly PM2.5 baseline forecast (T3.1-3, US3.1).

    python -m brweather_data.jobs.forecast_pm25

For every active station: read the 48 h before the issue hour t, apply the eligibility rule (T3.1-2,
ml/eligibility.py) and, for eligible stations only, write 24 hourly values for t+1h .. t+24h into
pm25_forecasts with model_version = MODEL_VERSION.

Why persistence only: pm25_forecasts has primary key (station_id, issued_at, target_time), so one issue
holds one model, and reports/pm25_baseline_evaluation.md selected Persistence (lowest validation MAE;
daily seasonal naive ties at 24 h but is worse at 1 h and 6 h). Seasonal naive stays in ml/baseline.py
for evaluation reports.

Horizon h = target_time - issued_at in whole hours, the same definition as jobs/evaluate_forecasts.py,
so the 1 / 6 / 24 h MAE of US4.2 works on these rows directly. The current hour t is not finished, so it
is neither an input nor a target.

Re-running in the same hour is safe: rows are inserted with ON CONFLICT DO NOTHING (the table is
append-only, migration 005). Ineligible stations get no rows; the app then shows "chưa có dự báo cho trạm
này". Logged in ingest_runs with job = 'forecast_pm25'; the eligibility result per station is logged.
"""
import logging
from datetime import datetime, timedelta, timezone

from brweather_data import db
from brweather_data.config import load_settings
from brweather_data.jobs.ingest_hourly import error_entry, run_status
from brweather_data.ml.baseline import persistence
from brweather_data.ml.eligibility import check_station, issue_hour

log = logging.getLogger("forecast_pm25")

MODEL_VERSION = "persistence-v1"
HORIZON_HOURS = 24

STATIONS_SQL = "SELECT id FROM stations WHERE is_active ORDER BY id"
INSERT_SQL = """
    INSERT INTO pm25_forecasts (station_id, issued_at, target_time, value, model_version)
    VALUES (%s, %s, %s, %s, %s)
    ON CONFLICT (station_id, issued_at, target_time) DO NOTHING
"""


def build_forecast(series: list[float | None], issued_at: datetime,
                   horizon: int = HORIZON_HOURS) -> list[tuple[datetime, float]]:
    """(target_time, value) for t+1h .. t+horizon. Hours without a value are left out, never written as 0
    (pm25_forecasts.value is NOT NULL)."""
    t = issue_hour(issued_at)
    values = persistence(series, horizon)
    return [(t + timedelta(hours=h), round(v, 2)) for h, v in zip(range(1, horizon + 1), values) if v is not None]


def run(now: datetime | None = None) -> int:
    settings = load_settings(require_openaq_key=False)
    issued_at = issue_hour(now or datetime.now(timezone.utc))
    written, stages_ok, errors = 0, 0, []

    with db.connect(settings.db_dsn) as conn:
        run_id = db.start_run(conn, "forecast_pm25")
        with conn.cursor() as cur:
            cur.execute(STATIONS_SQL)
            stations = [r[0] for r in cur.fetchall()]

        for sid in stations:
            try:
                result, series = check_station(conn, sid, issued_at)
                if not result.eligible:
                    log.info("Station %s: no forecast at %s %s", sid, issued_at.isoformat(), result.to_dict())
                    conn.commit()
                    stages_ok += 1
                    continue
                points = build_forecast(series, issued_at)
                with conn.cursor() as cur:
                    cur.executemany(INSERT_SQL, [(sid, issued_at, t, v, MODEL_VERSION) for t, v in points])
                conn.commit()
                written += len(points)
                stages_ok += 1
                log.info("Station %s: %d forecast hours issued at %s (%s)",
                         sid, len(points), issued_at.isoformat(), MODEL_VERSION)
            except Exception as exc:  # noqa: BLE001
                conn.rollback()
                errors.append(error_entry(sid, "forecast", exc))
                log.exception("Station %s: forecast failed", sid)

        status = run_status(stages_ok, errors) if stations else "success"
        db.finish_run(conn, run_id, status, written,
                      "; ".join(f"{e['station_id']}/{e['stage']}" for e in errors) or None, errors)
    return written


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("Wrote %d forecast rows", run())


if __name__ == "__main__":
    main()
