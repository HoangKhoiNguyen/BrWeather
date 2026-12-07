"""Automated runner for rules/planner_cases.json (T8.1-6 / #114)."""
import pytest

from brweather_data.planner_reference import MAX_OPTIONS, load_planner_cases, rank_windows

CASES = load_planner_cases()["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["case_id"] for c in CASES])
def test_planner_case(case):
    out = rank_windows(case["request"], case["slots"])

    actual_starts = [o["start_hour"] for o in out["options"]]
    assert actual_starts == case["expected_top_start_hours"], case["description"]
    assert len(out["options"]) <= MAX_OPTIONS
    assert out["empty_reason"] == case["expected_empty_reason"]

    for opt in out["options"]:
        assert opt["reason"]
        assert "µg/m³" in opt["reason"]
