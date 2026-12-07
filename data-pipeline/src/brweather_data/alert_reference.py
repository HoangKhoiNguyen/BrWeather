"""Reference alert evaluator & 60-minute deduplication for fixed QA test suite (#119 / T7.1-5).

This module provides a pure-Python reference implementation matching the domain contract
in ``spec/007-planner-and-alert-test-suites/contracts/test-cases.md`` and ``db/schema.sql``
so that ``rules/alert_cases.json`` can be executed deterministically in pytest.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

DEDUP_WINDOW_MINUTES = 60
STALE_THRESHOLD_HOURS = 3.0
CASES_PATH = Path(__file__).resolve().parents[3] / "rules" / "alert_cases.json"


@dataclass(frozen=True)
class AlertDecision:
    emitted: bool
    suppressed: bool
    trigger_kind: str | None


def load_alert_cases(path: Path = CASES_PATH) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _parse_iso_utc(raw: str) -> datetime:
    normalized = raw.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _is_valid_observed(event: dict[str, Any]) -> bool:
    pm25 = event.get("observed_pm25")
    age_hours = event.get("observed_age_hours")
    quality_flag = event.get("observed_quality_flag")

    if pm25 is None or age_hours is None:
        return False
    if quality_flag != "ok":
        return False
    if float(age_hours) > STALE_THRESHOLD_HOURS:
        return False
    return True


def evaluate_alert_sequence(
    subscription: dict[str, Any],
    events: list[dict[str, Any]],
    *,
    dedup_window_minutes: int = DEDUP_WINDOW_MINUTES,
) -> list[AlertDecision]:
    """Evaluate a chronological sequence of alert check events for one subscription."""
    enabled = bool(subscription.get("enabled", False))
    threshold = float(subscription["pm25_threshold"])
    use_forecast = bool(subscription.get("use_forecast", False))
    dedup_delta = timedelta(minutes=dedup_window_minutes)

    last_sent_at: datetime | None = None
    decisions: list[AlertDecision] = []

    for event in events:
        if not enabled:
            decisions.append(AlertDecision(emitted=False, suppressed=False, trigger_kind=None))
            continue

        evaluated_at = _parse_iso_utc(event["evaluated_at"])
        trigger_kind: str | None = None

        if _is_valid_observed(event) and float(event["observed_pm25"]) > threshold:
            trigger_kind = "observed"
        elif (
            use_forecast
            and event.get("forecast_max_pm25") is not None
            and float(event["forecast_max_pm25"]) > threshold
        ):
            trigger_kind = "forecast"

        if trigger_kind is None:
            decisions.append(AlertDecision(emitted=False, suppressed=False, trigger_kind=None))
            continue

        if last_sent_at is not None and (evaluated_at - last_sent_at) < dedup_delta:
            decisions.append(
                AlertDecision(emitted=True, suppressed=True, trigger_kind=trigger_kind)
            )
        else:
            last_sent_at = evaluated_at
            decisions.append(
                AlertDecision(emitted=True, suppressed=False, trigger_kind=trigger_kind)
            )

    return decisions
