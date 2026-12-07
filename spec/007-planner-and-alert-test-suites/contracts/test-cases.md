# Contract: 007 — Fixed QA Case Table Schemas (`rules/planner_cases.json` & `rules/alert_cases.json`)

## 1. `rules/planner_cases.json` (`#114` / T8.1-6)

```json
{
  "case_id": "clean_morning_beats_rainy_afternoon",
  "description": "Khung sáng ít bụi, không mưa thắng khung chiều mưa to",
  "request": {
    "duration_hours": 2,
    "window_start_hour": 6,
    "window_end_hour": 18
  },
  "slots": [
    { "hour": 6, "pm25": 22.0, "rain_prob_pct": 10.0, "temperature_c": 25.0 }
  ],
  "expected_top_start_hours": [6, 7],
  "expected_max_options": 3,
  "expected_empty_reason": null
}
```

## 2. `rules/alert_cases.json` (`#119` / T7.1-5)

```json
{
  "case_id": "dedup_within_60_minutes",
  "description": "Vượt ngưỡng lần 2 sau 30 phút bị suppressed=true; sau 60 phút gửi lại",
  "subscription": {
    "id": 1,
    "pm25_threshold": 50.0,
    "use_forecast": true,
    "enabled": true
  },
  "events": [
    {
      "evaluated_at": "2026-12-07T01:00:00Z",
      "observed_pm25": 65.0,
      "observed_age_hours": 0.5,
      "observed_quality_flag": "ok",
      "forecast_max_pm25": null
    }
  ],
  "expected": [
    { "emitted": true, "suppressed": false, "trigger_kind": "observed" }
  ]
}
```
