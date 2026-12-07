"""Rule "station has enough data to forecast" (T3.1-2, US3.1).

Spec: docs/forecast-eligibility.md. At issue time t (UTC, floored to the hour) look at the 48 hour slots
[t - 48h, t). A slot is usable when pm25_hourly_series() returns status 'ok' for it (a stored OpenAQ PM2.5
value that is not NULL and has quality_flag 'ok'). A station is eligible when all three hold:

    1. usable slots in the last 48 h  >= 75 %   (>= 36/48)   reason: low_coverage_48h
    2. usable slots in the last 24 h  >= 75 %   (>= 18/24)   reason: low_coverage_24h
    3. latest usable slot is at most 3 h before t             reason: stale

The denominator is always 48 (or 24): an hour with no row at all counts as missing. Starting values,
to be reviewed after one week of real data.
"""
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from brweather_data.quality.reliability import STALE_AFTER

WINDOW_HOURS = 48
RECENT_HOURS = 24
MIN_COVERAGE = 0.75
MAX_AGE = STALE_AFTER  # same 3 h as "stale" in US4.1: a station shown as stale is not forecast either

SERIES_SQL = "SELECT hour, value, status FROM pm25_hourly_series(%s, %s, %s)"


@dataclass(frozen=True)
class Eligibility:
    eligible: bool
    reasons: list[str] = field(default_factory=list)
    usable_48h: int = 0
    usable_24h: int = 0
    last_usable: datetime | None = None

    def to_dict(self) -> dict:
        return {
            "eligible": self.eligible,
            "reasons": list(self.reasons),
            "usable_48h": self.usable_48h,
            "usable_24h": self.usable_24h,
            "last_usable": self.last_usable.isoformat() if self.last_usable else None,
        }


def _utc(t: datetime) -> datetime:
    if t.tzinfo is None:
        raise ValueError(f"datetime without time zone: {t!r}; pass an aware datetime (UTC)")
    return t.astimezone(timezone.utc)


def issue_hour(t: datetime) -> datetime:
    """Issue time t floored to the hour, in UTC."""
    return _utc(t).replace(minute=0, second=0, microsecond=0)


def usable_series(rows: list[tuple], issued_at: datetime) -> list[float | None]:
    """48 hourly values for [t - 48h, t), oldest first, None where the slot is not usable.

    rows: (hour, value, status) as returned by pm25_hourly_series; extra or duplicate rows are ignored,
    hours outside the window are dropped, and an hour that is present twice is counted once.
    This is the input format of ml/baseline.persistence and seasonal_naive.
    """
    t = issue_hour(issued_at)
    start = t - timedelta(hours=WINDOW_HOURS)
    usable: dict[datetime, float] = {}
    for hour, value, status in rows:
        h = issue_hour(hour)
        if start <= h < t and status == "ok" and value is not None:
            usable.setdefault(h, float(value))
    return [usable.get(start + timedelta(hours=i)) for i in range(WINDOW_HOURS)]


def check(series: list[float | None], issued_at: datetime) -> Eligibility:
    """Apply the rule to a 48-slot series from usable_series()."""
    if len(series) != WINDOW_HOURS:
        raise ValueError(f"expected {WINDOW_HOURS} hourly slots, got {len(series)}")
    t = issue_hour(issued_at)
    usable_48 = sum(v is not None for v in series)
    usable_24 = sum(v is not None for v in series[-RECENT_HOURS:])
    last_index = max((i for i, v in enumerate(series) if v is not None), default=None)
    last_usable = t - timedelta(hours=WINDOW_HOURS - last_index) if last_index is not None else None

    reasons = []
    if usable_48 < MIN_COVERAGE * WINDOW_HOURS:
        reasons.append("low_coverage_48h")
    if usable_24 < MIN_COVERAGE * RECENT_HOURS:
        reasons.append("low_coverage_24h")
    if last_usable is None or t - last_usable > MAX_AGE:
        reasons.append("stale")
    return Eligibility(not reasons, reasons, usable_48, usable_24, last_usable)


def check_station(conn, station_id: int, issued_at: datetime) -> tuple[Eligibility, list[float | None]]:
    """Read the 48 h window of one station from the warehouse and apply the rule."""
    t = issue_hour(issued_at)
    with conn.cursor() as cur:
        cur.execute(SERIES_SQL, (station_id, t - timedelta(hours=WINDOW_HOURS), t))
        rows = cur.fetchall()
    series = usable_series(rows, t)
    return check(series, t), series
