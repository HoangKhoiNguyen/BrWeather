"""T3.1-2: rule "station has enough data to forecast" (docs/forecast-eligibility.md)."""
from datetime import datetime, timedelta, timezone

import pytest

from brweather_data.ml.eligibility import check, issue_hour, usable_series

T = datetime(2026, 12, 7, 9, tzinfo=timezone.utc)  # issue hour


def rows_for(present_hours_ago: list[int], status: str = "ok", value: float = 30.0) -> list[tuple]:
    """pm25_hourly_series-like rows for the slots that are `h` hours before T (h = 1..48)."""
    return [(T - timedelta(hours=h), value, status) for h in present_hours_ago]


def full_window() -> list[int]:
    return list(range(1, 49))


def test_full_window_is_eligible():
    series = usable_series(rows_for(full_window()), T)
    result = check(series, T)
    assert result.eligible and result.reasons == []
    assert (result.usable_48h, result.usable_24h) == (48, 24)
    assert result.last_usable == T - timedelta(hours=1)


def test_series_is_oldest_first_and_48_slots():
    series = usable_series([(T - timedelta(hours=48), 1.0, "ok"), (T - timedelta(hours=1), 2.0, "ok")], T)
    assert len(series) == 48 and series[0] == 1.0 and series[-1] == 2.0
    assert series[1:-1] == [None] * 46


def test_denominator_is_48_not_number_of_rows():
    # Ten perfect rows are 10/48, not 100 %.
    result = check(usable_series(rows_for(list(range(1, 11))), T), T)
    assert not result.eligible and "low_coverage_48h" in result.reasons


def test_coverage_thresholds_at_the_boundary():
    # 36/48 and 18/24 pass (>= 75 %); one hour less fails.
    hours_36 = list(range(1, 19)) + list(range(25, 43))  # 18 recent + 18 older
    assert check(usable_series(rows_for(hours_36), T), T).eligible
    hours_35 = list(range(1, 19)) + list(range(25, 42))
    assert check(usable_series(rows_for(hours_35), T), T).reasons == ["low_coverage_48h"]


def test_gaps_packed_into_recent_24h_fail_condition_2():
    # 41/48 usable overall, but only 17/24 in the last day.
    hours = list(range(1, 18)) + list(range(25, 49))
    result = check(usable_series(rows_for(hours), T), T)
    assert result.usable_48h == 41 and result.usable_24h == 17
    assert result.reasons == ["low_coverage_24h"]


def test_stale_boundary_is_three_hours():
    assert check(usable_series(rows_for(list(range(3, 49))), T), T).eligible  # latest = t - 3h
    result = check(usable_series(rows_for(list(range(4, 49))), T), T)          # latest = t - 4h
    assert "stale" in result.reasons


def test_flagged_null_and_missing_hours_are_not_usable():
    rows = rows_for(full_window(), status="flagged") + [(T - timedelta(hours=1), None, "ok")]
    result = check(usable_series(rows, T), T)
    assert not result.eligible
    assert result.reasons == ["low_coverage_48h", "low_coverage_24h", "stale"]
    assert result.last_usable is None


def test_current_hour_and_older_hours_are_ignored():
    rows = rows_for(full_window()) + [(T, 999.0, "ok"), (T - timedelta(hours=49), 999.0, "ok")]
    assert 999.0 not in usable_series(rows, T)


def test_duplicate_hour_counted_once():
    rows = rows_for([1]) + rows_for([1], value=50.0)
    series = usable_series(rows, T)
    assert sum(v is not None for v in series) == 1 and series[-1] == 30.0


def test_issue_time_is_floored_and_converted_to_utc():
    hanoi = timezone(timedelta(hours=7))
    assert issue_hour(datetime(2026, 12, 7, 16, 25, tzinfo=hanoi)) == T


def test_naive_datetime_is_rejected():
    with pytest.raises(ValueError):
        usable_series([], datetime(2026, 12, 7, 9))


def test_wrong_series_length_is_rejected():
    with pytest.raises(ValueError):
        check([1.0] * 24, T)
