"""Tests for SP-04 weather threshold flagging (T5.3-1 / #99)."""
from datetime import date, datetime, timedelta, timezone

from brweather_data.quality.weather_thresholds import (
    evaluate_daily,
    evaluate_hourly,
    evaluate_snapshot,
)


def _hourly_row(t: datetime, **overrides):
    base = {
        "valid_time": t,
        "temperature_c": 26.0,
        "precipitation_mm": 0.0,
        "weather_code": 2,
        "wind_speed_kmh": 12.0,
    }
    base.update(overrides)
    return base


def _daily_row(d: date, **overrides):
    base = {
        "day": d,
        "temperature_max_c": 30.0,
        "temperature_min_c": 22.0,
        "precipitation_sum_mm": 2.0,
        "weather_code": 2,
    }
    base.update(overrides)
    return base


def test_normal_weather_has_no_flags_even_at_exact_non_exceeding_boundaries():
    start = datetime(2026, 6, 1, 0, 0, tzinfo=timezone.utc)
    # 24h at exact non-exceeding boundaries: wind 38.9, 12h rain = 25.0, temp = 15.0
    hourly = [
        _hourly_row(
            start + timedelta(hours=i),
            temperature_c=15.0,
            precipitation_mm=25.0 if i == 5 else 0.0,
            wind_speed_kmh=38.9,
            weather_code=3,
        )
        for i in range(24)
    ]
    daily = [
        _daily_row(date(2026, 6, 1), temperature_max_c=35.0, precipitation_sum_mm=50.0, weather_code=3),
    ]

    h_res = evaluate_hourly(hourly)
    d_res = evaluate_daily(daily, hourly)

    assert all(not r.flagged for r in h_res)
    assert all(not r.flagged for r in d_res)


def test_hourly_flags_heavy_rain_12h_wind_thunderstorm_and_fog():
    t0 = datetime(2026, 8, 10, 0, 0, tzinfo=timezone.utc)
    hourly = [
        _hourly_row(t0 + timedelta(hours=0), precipitation_mm=15.0, weather_code=45),       # fog WMO 45
        _hourly_row(t0 + timedelta(hours=3), precipitation_mm=10.5, wind_speed_kmh=39.0), # 12h sum=25.5 > 25 + wind 39
        _hourly_row(t0 + timedelta(hours=4), wind_gusts_kmh=50.0, weather_code=95),       # gust 50 + thunderstorm
        _hourly_row(t0 + timedelta(hours=5), visibility_m=800.0, weather_code=3),         # fog by visibility < 1000 m
    ]

    res = evaluate_hourly(hourly)
    codes_by_hour = [[f.code for f in r.flags] for r in res]

    assert codes_by_hour[0] == ["fog"]
    assert set(codes_by_hour[1]) == {"heavy_rain_12h", "strong_wind"}
    assert set(codes_by_hour[2]) == {"heavy_rain_12h", "strong_wind_gust", "thunderstorm"}
    assert set(codes_by_hour[3]) == {"heavy_rain_12h", "fog"}


def test_daily_heat_levels_and_heat_wave_detection():
    d0 = date(2026, 6, 10)
    daily = [
        _daily_row(d0 + timedelta(days=0), temperature_max_c=35.5),  # heat
        _daily_row(d0 + timedelta(days=1), temperature_max_c=37.0),  # heat_severe
        _daily_row(d0 + timedelta(days=2), temperature_max_c=39.2),  # heat_extreme (+ completes 3-day wave)
        _daily_row(d0 + timedelta(days=3), temperature_max_c=34.0),  # breaks streak
        _daily_row(d0 + timedelta(days=4), temperature_max_c=36.0),  # only 2 hot days -> no heat_wave
        _daily_row(d0 + timedelta(days=5), temperature_max_c=36.5),
    ]

    res = evaluate_daily(daily)
    codes = [[f.code for f in r.flags] for r in res]

    assert set(codes[0]) == {"heat", "heat_wave"}
    assert set(codes[1]) == {"heat_severe", "heat_wave"}
    assert set(codes[2]) == {"heat_extreme", "heat_wave"}
    assert codes[3] == []
    assert codes[4] == ["heat"]
    assert codes[5] == ["heat"]


def test_daily_cold_uses_vietnam_timezone_and_rain_levels():
    # 2026-01-15 in Vietnam time = 2026-01-14 17:00 UTC .. 2026-01-15 16:00 UTC
    vn_day1_start_utc = datetime(2026, 1, 14, 17, 0, tzinfo=timezone.utc)
    vn_day2_start_utc = datetime(2026, 1, 15, 17, 0, tzinfo=timezone.utc)

    hourly = [
        _hourly_row(vn_day1_start_utc + timedelta(hours=i), temperature_c=14.5)
        for i in range(24)
    ] + [
        _hourly_row(vn_day2_start_utc + timedelta(hours=i), temperature_c=12.4)
        for i in range(24)
    ]
    daily = [
        _daily_row(date(2026, 1, 15), precipitation_sum_mm=55.0),
        _daily_row(date(2026, 1, 16), precipitation_sum_mm=105.0),
    ]

    res = evaluate_daily(daily, hourly)
    assert set(f.code for f in res[0].flags) == {"severe_cold", "heavy_rain"}
    assert set(f.code for f in res[1].flags) == {"severe_cold_harmful", "very_heavy_rain"}


def test_null_values_are_never_treated_as_zero():
    t0 = datetime(2026, 1, 19, 17, 0, tzinfo=timezone.utc)  # 2026-01-20 00:00 VN
    # Only 10 hours with temp=10.0 and 14 hours with None -> below MIN_COLD_DAY_HOURS (18), must NOT flag cold
    hourly = [
        _hourly_row(
            t0 + timedelta(hours=i),
            temperature_c=10.0 if i < 10 else None,
            precipitation_mm=None,
            wind_speed_kmh=None,
            weather_code=None,
        )
        for i in range(24)
    ]
    daily = [
        _daily_row(
            date(2026, 1, 20),
            temperature_max_c=None,
            precipitation_sum_mm=None,
            weather_code=None,
        )
    ]

    assert all(not r.flagged for r in evaluate_hourly(hourly))
    assert all(not r.flagged for r in evaluate_daily(daily, hourly))


def test_evaluate_snapshot_includes_provenance_and_open_meteo_disclaimer():
    issued = datetime(2026, 8, 10, 2, 10, tzinfo=timezone.utc)
    hourly = [_hourly_row(datetime(2026, 8, 10, 3, 0, tzinfo=timezone.utc), weather_code=96)]
    daily = [_daily_row(date(2026, 8, 10), temperature_max_c=37.5)]

    out = evaluate_snapshot(hourly, daily, issued_at=issued)

    assert out["source"] == "Open-Meteo"
    assert out["kind"] == "modelled"
    assert out["issued_at"] == "2026-08-10T02:10:00+00:00"
    assert len(out["hourly_flagged"]) == 1
    assert out["hourly_flagged"][0]["flags"][0]["code"] == "thunderstorm"
    assert "Theo dự báo của Open-Meteo, vượt ngưỡng" in out["hourly_flagged"][0]["flags"][0]["advice_note"]
    assert len(out["daily_flagged"]) == 1
    assert out["daily_flagged"][0]["flags"][0]["code"] == "heat_severe"
