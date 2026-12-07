"""Store the 7-day PM2.5 forecast accuracy for the app (T4.2-2 -> US4.2).

    python -m brweather_data.jobs.store_forecast_evaluation

Runs last in the hourly scheduler. Uses evaluate_forecasts.evaluate_db (T4.2-1: issued forecasts vs clean
observations, MAE at 1, 6 and 24 h over the last 7 days) and inserts one row per station, model version and
horizon into forecast_evaluations (migration 012). Horizons without pairs are stored with mae NULL and
sample_count 0, so the app can say "chưa đủ dữ liệu để đánh giá" instead of showing 0.
"""
import logging
from datetime import datetime, timezone

from brweather_data import db
from brweather_data.config import load_settings
from brweather_data.jobs.evaluate_forecasts import evaluate_db

log = logging.getLogger("store_forecast_evaluation")

INSERT_SQL = """
    INSERT INTO forecast_evaluations (station_id, model_version, horizon_hours, window_start, window_end, mae,
                                      sample_count, sufficient, computed_at)
    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT DO NOTHING
"""


def rows(report: dict, computed_at: datetime) -> list[tuple]:
    """Flatten an evaluate_db() report into forecast_evaluations rows. Pure, for tests."""
    out = []
    for st in report["stations"]:
        for h, m in sorted(st["horizons"].items(), key=lambda kv: int(kv[0])):
            out.append((st["station_id"], st["model_version"], int(h), report["window_start"], report["window_end"],
                        m["mae"], m["sample_count"], m["sufficient"], computed_at))
    return out


def run(now: datetime | None = None, evaluate=evaluate_db) -> int:
    settings = load_settings(require_openaq_key=False)
    now = now or datetime.now(timezone.utc)
    with db.connect(settings.db_dsn) as conn:
        run_id = db.start_run(conn, "store_forecast_evaluation")
        try:
            report = evaluate(conn, now=now)
            data = rows(report, now)
            with conn.cursor() as cur:
                cur.executemany(INSERT_SQL, data)
            conn.commit()
            db.finish_run(conn, run_id, "success", len(data))
            log.info("Stored %d evaluation rows for %d stations", len(data), len(report["stations"]))
            return len(data)
        except Exception as exc:  # noqa: BLE001
            conn.rollback()
            db.finish_run(conn, run_id, "failed", 0, f"{type(exc).__name__}: {exc}"[:500])
            raise


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    run()


if __name__ == "__main__":
    main()
