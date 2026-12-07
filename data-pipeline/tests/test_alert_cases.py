"""Pytest runner for fixed US7.1 alert & deduplication QA cases (#119 / T7.1-5)."""

from __future__ import annotations

import pytest

from brweather_data.alert_reference import (
    AlertDecision,
    evaluate_alert_sequence,
    load_alert_cases,
)

_SUITE = load_alert_cases()
_CASES = _SUITE["cases"]


def test_alert_cases_file_has_minimum_coverage():
    assert _SUITE["version"] == 1
    assert _SUITE["dedup_window_minutes"] == 60
    assert len(_CASES) >= 10
    ids = [c["case_id"] for c in _CASES]
    assert len(ids) == len(set(ids)), "case_id values must be unique"


@pytest.mark.parametrize("case", _CASES, ids=lambda c: c["case_id"])
def test_alert_fixed_case(case: dict):
    actual = evaluate_alert_sequence(
        case["subscription"],
        case["events"],
        dedup_window_minutes=int(_SUITE["dedup_window_minutes"]),
    )
    expected = [
        AlertDecision(
            emitted=bool(item["emitted"]),
            suppressed=bool(item["suppressed"]),
            trigger_kind=item["trigger_kind"],
        )
        for item in case["expected"]
    ]
    assert actual == expected, f"Mismatch in case {case['case_id']}: {case['description']}"
