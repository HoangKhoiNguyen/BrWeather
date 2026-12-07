"""Compare issued PM2.5 forecasts against clean observations (MAE at 1, 6, 24h over last 7 days — T4.2-1 / #120).

    python -m brweather_data.jobs.evaluate_forecasts
    python -m brweather_data.jobs.evaluate_forecasts --days 7 --json

Only clean observed OpenAQ measurements (kind='observed', quality_flag='ok', value IS NOT NULL)
are matched against immutable rows in pm25_forecasts. Missing horizons return mae=None (never 0.0).
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from brweather_data import db
from brweather_data.config import load_settings

DEFAULT_HORIZONS = (1, 6, 24)
DEFAULT_WINDOW_DAYS = 7
DEFAULT_MIN_SAMPLES = 6

PAIRS_SQL = """
    WITH obs AS (
        SELECT station_id,
               date_trunc('hour', measured_at AT TIME ZONE 'UTC') AS target_hour_utc,
               avg(value) AS observed_value
        FROM air_measurements
        WHERE parameter = 'pm25'
          AND kind = 'observed'
          AND quality_flag = 'ok'
          AND value IS NOT NULL
          AND measured_at >= %s
          AND measured_at <  %s
        GROUP BY station_id, date_trunc('hour', measured_at AT TIME ZONE 'UTC')
    )
    SELECT f.station_id,
           s.name AS station_name,
           f.model_version,
           (EXTRACT(EPOCH FROM (
               date_trunc('hour', f.target_time AT TIME ZONE 'UTC')
               - date_trunc('hour', f.issued_at AT TIME ZONE 'UTC')
           )) / 3600)::int AS horizon_hours,
           f.value AS forecast_value,
           o.observed_value
    FROM pm25_forecasts f
    JOIN stations s ON s.id = f.station_id
    JOIN obs o
      ON o.station_id = f.station_id
     AND o.target_hour_utc = date_trunc('hour', f.target_time AT TIME ZONE 'UTC')
    WHERE f.target_time >= %s
      AND f.target_time <  %s
      AND (EXTRACT(EPOCH FROM (
          date_trunc('hour', f.target_time AT TIME ZONE 'UTC')
          - date_trunc('hour', f.issued_at AT TIME ZONE 'UTC')
      )) / 3600)::int = ANY(%s)
    ORDER BY f.station_id, f.model_version, horizon_hours
"""


@dataclass(frozen=True)
class ForecastPair:
    station_id: int
    station_name: str
    model_version: str
    horizon_hours: int
    forecast_value: float
    observed_value: float


@dataclass(frozen=True)
class HorizonMetric:
    horizon_hours: int
    mae: float | None
    sample_count: int
    sufficient: bool

    def to_dict(self) -> dict[str, Any]:
        return {
            "horizon_hours": self.horizon_hours,
            "mae": self.mae,
            "sample_count": self.sample_count,
            "sufficient": self.sufficient,
        }


@dataclass(frozen=True)
class StationEvaluation:
    station_id: int
    station_name: str
    model_version: str
    horizons: dict[int, HorizonMetric]

    def to_dict(self) -> dict[str, Any]:
        return {
            "station_id": self.station_id,
            "station_name": self.station_name,
            "model_version": self.model_version,
            "horizons": {str(h): m.to_dict() for h, m in sorted(self.horizons.items())},
        }


def compute_horizon_metrics(
    pairs: list[ForecastPair],
    horizons: tuple[int, ...] = DEFAULT_HORIZONS,
    min_samples: int = DEFAULT_MIN_SAMPLES,
) -> list[StationEvaluation]:
    """Compute MAE and sample count per (station_id, model_version) for each requested horizon."""
    grouped: dict[tuple[int, str, str], dict[int, list[float]]] = defaultdict(lambda: defaultdict(list))
    for p in pairs:
        if p.horizon_hours not in horizons:
            continue
        key = (p.station_id, p.station_name, p.model_version)
        grouped[key][p.horizon_hours].append(abs(p.forecast_value - p.observed_value))

    evaluations: list[StationEvaluation] = []
    for (station_id, station_name, model_version), by_h in sorted(grouped.items()):
        metrics: dict[int, HorizonMetric] = {}
        for h in horizons:
            errs = by_h.get(h, [])
            n = len(errs)
            mae = round(sum(errs) / n, 2) if n > 0 else None
            metrics[h] = HorizonMetric(
                horizon_hours=h,
                mae=mae,
                sample_count=n,
                sufficient=n >= min_samples,
            )
        evaluations.append(
            StationEvaluation(
                station_id=station_id,
                station_name=station_name,
                model_version=model_version,
                horizons=metrics,
            )
        )
    return evaluations


def evaluate_db(
    conn,
    days: int = DEFAULT_WINDOW_DAYS,
    now: datetime | None = None,
    horizons: tuple[int, ...] = DEFAULT_HORIZONS,
    min_samples: int = DEFAULT_MIN_SAMPLES,
) -> dict[str, Any]:
    """Read matched forecast/observation pairs from Postgres over [now - days, now) and compute MAE."""
    if now is None:
        now = datetime.now(timezone.utc)
    elif now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    else:
        now = now.astimezone(timezone.utc)

    window_end = now.replace(minute=0, second=0, microsecond=0)
    window_start = window_end - timedelta(days=days)

    with conn.cursor() as cur:
        cur.execute(PAIRS_SQL, (window_start, window_end, window_start, window_end, list(horizons)))
        pairs = [
            ForecastPair(
                station_id=int(r[0]),
                station_name=str(r[1]),
                model_version=str(r[2]),
                horizon_hours=int(r[3]),
                forecast_value=float(r[4]),
                observed_value=float(r[5]),
            )
            for r in cur.fetchall()
        ]

    evaluations = compute_horizon_metrics(pairs, horizons=horizons, min_samples=min_samples)
    return {
        "evaluated_at": now.isoformat(),
        "window_days": days,
        "window_start": window_start.isoformat(),
        "window_end": window_end.isoformat(),
        "unit": "µg/m³",
        "min_samples": min_samples,
        "stations": [e.to_dict() for e in evaluations],
    }


def format_table(report: dict[str, Any]) -> str:
    lines = [
        f"Đánh giá dự báo PM2.5 ({report['window_days']} ngày: "
        f"{report['window_start'][:16]} → {report['window_end'][:16]} UTC, đơn vị {report['unit']})"
    ]
    stations = report["stations"]
    if not stations:
        lines.append("Chưa có cặp dự báo/số đo hợp lệ nào trong cửa sổ đánh giá.")
        return "\n".join(lines)

    lines.append(
        f"{'Trạm':>10} {'Mô hình':<20} {'MAE 1h (n)':>14} {'MAE 6h (n)':>14} {'MAE 24h (n)':>14}  Tên trạm"
    )
    for st in stations:
        cols = []
        for h in ("1", "6", "24"):
            m = st["horizons"].get(h)
            if not m or m["mae"] is None:
                cols.append(f"{'- (0)':>14}")
            else:
                suffix = "" if m["sufficient"] else "*"
                cols.append(f"{m['mae']:.2f}{suffix} ({m['sample_count']})".rjust(14))
        lines.append(
            f"{st['station_id']:>10} {st['model_version'][:20]:<20} {cols[0]} {cols[1]} {cols[2]}  {st['station_name'][:36]}"
        )
    lines.append(f"(* chưa đủ {report['min_samples']} mẫu trong {report['window_days']} ngày)")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--days", type=int, default=DEFAULT_WINDOW_DAYS, help="Evaluation window in days (default 7)")
    parser.add_argument("--min-samples", type=int, default=DEFAULT_MIN_SAMPLES)
    parser.add_argument("--json", action="store_true", dest="as_json", help="Print JSON output")
    args = parser.parse_args()

    settings = load_settings(require_openaq_key=False)
    with db.connect(settings.db_dsn) as conn:
        report = evaluate_db(conn, days=args.days, min_samples=args.min_samples)

    if args.as_json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(format_table(report))


if __name__ == "__main__":
    main()
