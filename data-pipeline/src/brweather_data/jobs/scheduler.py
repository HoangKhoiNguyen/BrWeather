"""Minimal scheduler: at minute 10 of every hour, ingest, flag weather thresholds, compute reliability, detect
anomalies, then issue the PM2.5 baseline forecast. Enough for the demo scale.

Each job logs its own run in ingest_runs; one failing job does not stop the other or the next hour.
"""
import logging
import time
from datetime import datetime, timedelta

from brweather_data.jobs import (
    compute_reliability, detect_anomalies, flag_weather, forecast_pm25, ingest_fires, ingest_hourly,
    store_forecast_evaluation,
)

log = logging.getLogger("scheduler")

HOURLY_JOBS = (
    ("ingest_hourly", ingest_hourly.run),
    ("flag_weather", flag_weather.run),                # T5.3-1: SP-04 weather flags of the new snapshots
    ("compute_reliability", compute_reliability.run),  # T4.1-3: after ingest, on the fresh data
    ("detect_anomalies", detect_anomalies.run),        # T5.1-1: after reliability, so flatline flags exist
    ("forecast_pm25", forecast_pm25.run),              # T3.1-3: after anomalies, so flatline hours are not used
    ("store_forecast_evaluation", store_forecast_evaluation.run),  # T4.2-2: 7-day MAE for the app (US4.2)
    ("ingest_fires", ingest_fires.run),                # T10.1-1: NASA FIRMS hotspots around Hanoi (US10.1)
)


def seconds_until_next_run(minute: int = 10) -> float:
    now = datetime.now()
    target = now.replace(minute=minute, second=0, microsecond=0)
    if target <= now:
        target += timedelta(hours=1)
    return (target - now).total_seconds()


def run_hourly_jobs(jobs=HOURLY_JOBS) -> None:
    for name, job in jobs:
        try:
            job()
        except Exception:
            log.exception("%s failed; the run is logged in ingest_runs and will retry next hour", name)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    while True:
        run_hourly_jobs()
        time.sleep(seconds_until_next_run())


if __name__ == "__main__":
    main()
