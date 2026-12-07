"""Reference evaluator for rules/planner_cases.json (T8.1-6 / #114).

Defines expected behaviour for outdoor time-slot ranking (US8.1):
  * Every hour in [start, start + duration_hours) must be present with non-null pm25,
    rain_prob_pct and temperature_c; any missing hour disqualifies the candidate window.
  * Lower penalty score is better (weighted across the entire duration: PM2.5, rain probability,
    and thermal discomfort away from 24°C).
  * Returns at most 3 best windows with Vietnamese reason strings citing actual figures.
  * When no valid window exists, returns options=[] with an explicit empty_reason code.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CASES_PATH = Path(__file__).resolve().parents[3] / "rules" / "planner_cases.json"
MAX_OPTIONS = 3
COMFORT_TEMP_C = 24.0


def load_planner_cases(path: str | None = None) -> dict[str, Any]:
    with open(path or CASES_PATH, encoding="utf-8") as f:
        return json.load(f)


def _slot_penalty(slot: dict[str, Any]) -> float:
    pm25_score = float(slot["pm25"]) / 150.0
    rain_score = float(slot["rain_prob_pct"]) / 100.0
    temp_score = abs(float(slot["temperature_c"]) - COMFORT_TEMP_C) / 15.0
    return 0.50 * pm25_score + 0.30 * rain_score + 0.20 * temp_score


def rank_windows(request: dict[str, Any], slots: list[dict[str, Any]], max_options: int = MAX_OPTIONS) -> dict[str, Any]:
    duration = int(request["duration_hours"])
    win_start = int(request["window_start_hour"])
    win_end = int(request["window_end_hour"])

    if duration <= 0 or (win_end - win_start) < duration:
        return {
            "options": [],
            "empty_reason": "duration_exceeds_window",
            "message": "Thời lượng mong muốn dài hơn khoảng giờ rảnh đã chọn.",
        }

    by_hour = {int(s["hour"]): s for s in slots}
    candidates: list[dict[str, Any]] = []

    for start_h in range(win_start, win_end - duration + 1):
        hours = [by_hour.get(start_h + offset) for offset in range(duration)]
        if any(
            h is None
            or h.get("pm25") is None
            or h.get("rain_prob_pct") is None
            or h.get("temperature_c") is None
            for h in hours
        ):
            continue

        avg_penalty = sum(_slot_penalty(h) for h in hours) / duration
        avg_pm25 = round(sum(float(h["pm25"]) for h in hours) / duration, 1)
        max_rain = round(max(float(h["rain_prob_pct"]) for h in hours), 0)
        avg_temp = round(sum(float(h["temperature_c"]) for h in hours) / duration, 1)

        candidates.append(
            {
                "start_hour": start_h,
                "end_hour": start_h + duration,
                "score": round(avg_penalty, 4),
                "avg_pm25": avg_pm25,
                "max_rain_prob_pct": max_rain,
                "avg_temperature_c": avg_temp,
                "reason": (
                    f"PM2.5 TB {avg_pm25} µg/m³, khả năng mưa cao nhất {int(max_rain)}%, "
                    f"nhiệt độ TB {avg_temp}°C."
                ),
            }
        )

    if not candidates:
        return {
            "options": [],
            "empty_reason": "no_complete_window",
            "message": "Không còn khung giờ nào đủ dữ liệu PM2.5 và thời tiết trong khoảng đã chọn.",
        }

    candidates.sort(key=lambda c: (c["score"], c["start_hour"]))
    return {
        "options": candidates[:max_options],
        "empty_reason": None,
        "message": None,
    }
