"""Flag hourly and daily Open-Meteo forecast rows that exceed SP-04 weather thresholds (T5.3-1).

All threshold values and legal references come from docs/weather-thresholds.md (SP-04):
  - Heat: > 35°C (Nắng nóng), 37–39°C (gay gắt), >= 39°C (đặc biệt gay gắt), >= 3 consecutive days > 35°C (đợt nắng nóng)
  - Cold (VN-day 24h mean): < 15°C (Rét đậm), < 13°C (Rét hại)
  - Rain: > 50..100 mm/24h (Mưa to), > 100 mm/24h (Mưa rất to), > 25 mm/12h rolling (Mưa to thời gian ngắn)
  - Wind: >= 39 km/h (Gió mạnh cấp 6), gusts >= 50 km/h (Gió giật mạnh cấp 7, when available)
  - Thunderstorm: WMO weather_code in {95, 96, 99}
  - Fog: weather_code in {45, 48} or visibility < 1000 m (when available)

Days are grouped in Vietnam time (Asia/Ho_Chi_Minh, UTC+7). Missing/NULL values are never treated as 0.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any

VN_TZ = timezone(timedelta(hours=7))

THUNDERSTORM_CODES = frozenset({95, 96, 99})
FOG_CODES = frozenset({45, 48})

HEAT_THRESHOLD_C = 35.0
HEAT_SEVERE_THRESHOLD_C = 37.0
HEAT_EXTREME_THRESHOLD_C = 39.0
HEAT_WAVE_MIN_DAYS = 3

COLD_SEVERE_THRESHOLD_C = 15.0
COLD_HARMFUL_THRESHOLD_C = 13.0
MIN_COLD_DAY_HOURS = 18

RAIN_24H_HEAVY_MM = 50.0
RAIN_24H_VERY_HEAVY_MM = 100.0
RAIN_12H_HEAVY_MM = 25.0

WIND_STRONG_KMH = 39.0
WIND_GUST_STRONG_KMH = 50.0
FOG_VISIBILITY_M = 1000.0


@dataclass(frozen=True)
class ThresholdFlag:
    code: str
    phenomenon: str
    label: str
    value: float | int | None
    threshold: str
    unit: str
    basis: str
    advice_note: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "phenomenon": self.phenomenon,
            "label": self.label,
            "value": self.value,
            "threshold": self.threshold,
            "unit": self.unit,
            "basis": self.basis,
            "advice_note": self.advice_note,
        }


@dataclass
class HourlyFlagResult:
    valid_time: datetime
    flags: list[ThresholdFlag] = field(default_factory=list)

    @property
    def flagged(self) -> bool:
        return bool(self.flags)


@dataclass
class DailyFlagResult:
    day: date
    flags: list[ThresholdFlag] = field(default_factory=list)

    @property
    def flagged(self) -> bool:
        return bool(self.flags)


def _as_utc(t: datetime | str) -> datetime:
    if isinstance(t, str):
        dt = datetime.fromisoformat(t)
    else:
        dt = t
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _as_date(d: date | datetime | str) -> date:
    if isinstance(d, datetime):
        return d.date()
    if isinstance(d, date):
        return d
    return date.fromisoformat(d)


def _flag_note(label: str, threshold: str) -> str:
    return f"Theo dự báo của Open-Meteo, vượt ngưỡng {label.lower()} ({threshold})."


def evaluate_hourly(hourly_rows: list[dict[str, Any]]) -> list[HourlyFlagResult]:
    """Evaluate SP-04 thresholds for each hourly row (sorted chronologically by valid_time)."""
    if not hourly_rows:
        return []

    rows = sorted(hourly_rows, key=lambda r: _as_utc(r["valid_time"]))
    times = [_as_utc(r["valid_time"]) for r in rows]
    results: list[HourlyFlagResult] = []

    for i, row in enumerate(rows):
        t = times[i]
        flags: list[ThresholdFlag] = []

        # 1) Rolling 12h rainfall > 25 mm (only summing actual non-null values in [t - 11h, t])
        window_start = t - timedelta(hours=11)
        precip_vals = [
            rows[j].get("precipitation_mm")
            for j in range(i + 1)
            if window_start <= times[j] <= t and rows[j].get("precipitation_mm") is not None
        ]
        if precip_vals:
            rain_12h = round(sum(precip_vals), 2)
            if rain_12h > RAIN_12H_HEAVY_MM:
                flags.append(
                    ThresholdFlag(
                        code="heavy_rain_12h",
                        phenomenon="rain",
                        label="Mưa to trong thời gian ngắn",
                        value=rain_12h,
                        threshold="> 25 mm/12 giờ",
                        unit="mm",
                        basis="Phân cấp mưa Trung tâm KTTV quốc gia",
                        advice_note=_flag_note("Mưa to trong thời gian ngắn", "> 25 mm/12 giờ"),
                    )
                )

        # 2) Strong wind >= 39 km/h (Beaufort >= 6)
        wind = row.get("wind_speed_kmh")
        if wind is not None and wind >= WIND_STRONG_KMH:
            flags.append(
                ThresholdFlag(
                    code="strong_wind",
                    phenomenon="wind",
                    label="Gió mạnh",
                    value=round(float(wind), 1),
                    threshold=">= 39 km/h",
                    unit="km/h",
                    basis="Phụ lục III QĐ 18/2021/QĐ-TTg (ngưỡng đất liền)",
                    advice_note=_flag_note("Gió mạnh", ">= 39 km/h"),
                )
            )

        # 3) Strong wind gust >= 50 km/h (Beaufort >= 7, optional field)
        gust = row.get("wind_gusts_kmh")
        if gust is not None and gust >= WIND_GUST_STRONG_KMH:
            flags.append(
                ThresholdFlag(
                    code="strong_wind_gust",
                    phenomenon="wind",
                    label="Gió giật mạnh",
                    value=round(float(gust), 1),
                    threshold=">= 50 km/h",
                    unit="km/h",
                    basis="Phụ lục III QĐ 18/2021/QĐ-TTg",
                    advice_note=_flag_note("Gió giật mạnh", ">= 50 km/h"),
                )
            )

        # 4) Thunderstorm WMO code 95, 96, 99
        wmo = row.get("weather_code")
        if wmo is not None and int(wmo) in THUNDERSTORM_CODES:
            flags.append(
                ThresholdFlag(
                    code="thunderstorm",
                    phenomenon="thunderstorm",
                    label="Có dông",
                    value=int(wmo),
                    threshold="WMO 95/96/99",
                    unit="WMO",
                    basis="TT 25/2022/TT-BTNMT Điều 3 khoản 8",
                    advice_note=_flag_note("Có dông", "mã WMO 95/96/99"),
                )
            )

        # 5) Fog (WMO 45/48 or visibility < 1000 m)
        vis = row.get("visibility_m")
        if (wmo is not None and int(wmo) in FOG_CODES) or (vis is not None and vis < FOG_VISIBILITY_M):
            fog_val = round(float(vis), 0) if (vis is not None and vis < FOG_VISIBILITY_M) else int(wmo)
            fog_unit = "m" if (vis is not None and vis < FOG_VISIBILITY_M) else "WMO"
            flags.append(
                ThresholdFlag(
                    code="fog",
                    phenomenon="fog",
                    label="Sương mù",
                    value=fog_val,
                    threshold="Tầm nhìn < 1000 m hoặc WMO 45/48",
                    unit=fog_unit,
                    basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 20",
                    advice_note=_flag_note("Sương mù", "tầm nhìn < 1 km hoặc WMO 45/48"),
                )
            )

        results.append(HourlyFlagResult(valid_time=t, flags=flags))

    return results


def _heat_wave_days(days_sorted: list[date], max_temps: dict[date, float | None]) -> set[date]:
    """Return dates belonging to any run of >= 3 consecutive days with temperature_max_c > 35°C."""
    hot_runs: list[list[date]] = []
    current_run: list[date] = []
    for d in days_sorted:
        tmax = max_temps.get(d)
        is_hot = tmax is not None and tmax > HEAT_THRESHOLD_C
        if is_hot and (not current_run or (d - current_run[-1]) == timedelta(days=1)):
            current_run.append(d)
        else:
            if len(current_run) >= HEAT_WAVE_MIN_DAYS:
                hot_runs.append(current_run)
            current_run = [d] if is_hot else []
    if len(current_run) >= HEAT_WAVE_MIN_DAYS:
        hot_runs.append(current_run)
    return {d for run in hot_runs for d in run}


def evaluate_daily(
    daily_rows: list[dict[str, Any]],
    hourly_rows: list[dict[str, Any]] | None = None,
) -> list[DailyFlagResult]:
    """Evaluate SP-04 thresholds per Vietnam calendar day using daily + hourly rows."""
    if not daily_rows:
        return []

    by_day = {_as_date(r["day"]): r for r in daily_rows}
    days_sorted = sorted(by_day)

    # Group hourly temperatures and weather codes by Vietnam local calendar date
    hourly_temps_by_day: dict[date, list[float]] = defaultdict(list)
    hourly_codes_by_day: dict[date, set[int]] = defaultdict(set)
    for h in hourly_rows or []:
        vn_day = _as_utc(h["valid_time"]).astimezone(VN_TZ).date()
        if h.get("temperature_c") is not None:
            hourly_temps_by_day[vn_day].append(float(h["temperature_c"]))
        if h.get("weather_code") is not None:
            hourly_codes_by_day[vn_day].add(int(h["weather_code"]))

    max_temps = {d: by_day[d].get("temperature_max_c") for d in days_sorted}
    heat_wave_dates = _heat_wave_days(days_sorted, max_temps)

    results: list[DailyFlagResult] = []
    for d in days_sorted:
        row = by_day[d]
        flags: list[ThresholdFlag] = []

        # 1) Heat thresholds (>35, >=37, >=39)
        tmax = row.get("temperature_max_c")
        if tmax is not None:
            tmax_f = round(float(tmax), 1)
            if tmax_f >= HEAT_EXTREME_THRESHOLD_C:
                flags.append(
                    ThresholdFlag(
                        code="heat_extreme",
                        phenomenon="heat",
                        label="Nắng nóng đặc biệt gay gắt",
                        value=tmax_f,
                        threshold=">= 39°C",
                        unit="°C",
                        basis="QĐ 18/2021/QĐ-TTg Điều 47",
                        advice_note=_flag_note("Nắng nóng đặc biệt gay gắt", ">= 39°C"),
                    )
                )
            elif tmax_f >= HEAT_SEVERE_THRESHOLD_C:
                flags.append(
                    ThresholdFlag(
                        code="heat_severe",
                        phenomenon="heat",
                        label="Nắng nóng gay gắt",
                        value=tmax_f,
                        threshold="37–39°C",
                        unit="°C",
                        basis="QĐ 18/2021/QĐ-TTg Điều 47",
                        advice_note=_flag_note("Nắng nóng gay gắt", ">= 37°C"),
                    )
                )
            elif tmax_f > HEAT_THRESHOLD_C:
                flags.append(
                    ThresholdFlag(
                        code="heat",
                        phenomenon="heat",
                        label="Nắng nóng",
                        value=tmax_f,
                        threshold="> 35°C",
                        unit="°C",
                        basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 21",
                        advice_note=_flag_note("Nắng nóng", "> 35°C"),
                    )
                )

        if d in heat_wave_dates:
            flags.append(
                ThresholdFlag(
                    code="heat_wave",
                    phenomenon="heat",
                    label="Đợt nắng nóng",
                    value=round(float(tmax), 1) if tmax is not None else None,
                    threshold="> 35°C liên tiếp >= 3 ngày",
                    unit="°C",
                    basis="QĐ 18/2021/QĐ-TTg Điều 47",
                    advice_note=_flag_note("Đợt nắng nóng", "> 35°C từ 3 ngày liên tiếp"),
                )
            )

        # 2) Cold thresholds from Vietnam-day hourly mean (< 15°C Rét đậm, < 13°C Rét hại)
        day_temps = hourly_temps_by_day.get(d, [])
        if len(day_temps) >= MIN_COLD_DAY_HOURS:
            mean_temp = round(sum(day_temps) / len(day_temps), 1)
            if mean_temp < COLD_HARMFUL_THRESHOLD_C:
                flags.append(
                    ThresholdFlag(
                        code="severe_cold_harmful",
                        phenomenon="cold",
                        label="Rét hại",
                        value=mean_temp,
                        threshold="< 13°C (TB ngày)",
                        unit="°C",
                        basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 18",
                        advice_note=_flag_note("Rét hại", "TB ngày < 13°C"),
                    )
                )
            elif mean_temp < COLD_SEVERE_THRESHOLD_C:
                flags.append(
                    ThresholdFlag(
                        code="severe_cold",
                        phenomenon="cold",
                        label="Rét đậm",
                        value=mean_temp,
                        threshold="< 15°C (TB ngày)",
                        unit="°C",
                        basis="TT 25/2022/TT-BTNMT Điều 3 khoản 6",
                        advice_note=_flag_note("Rét đậm", "TB ngày < 15°C"),
                    )
                )

        # 3) 24h daily rainfall (> 50 mm Mưa to, > 100 mm Mưa rất to)
        rain_sum = row.get("precipitation_sum_mm")
        if rain_sum is not None:
            rain_f = round(float(rain_sum), 1)
            if rain_f > RAIN_24H_VERY_HEAVY_MM:
                flags.append(
                    ThresholdFlag(
                        code="very_heavy_rain",
                        phenomenon="rain",
                        label="Mưa rất to",
                        value=rain_f,
                        threshold="> 100 mm/24 giờ",
                        unit="mm",
                        basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 17",
                        advice_note=_flag_note("Mưa rất to", "> 100 mm/24 giờ"),
                    )
                )
            elif rain_f > RAIN_24H_HEAVY_MM:
                flags.append(
                    ThresholdFlag(
                        code="heavy_rain",
                        phenomenon="rain",
                        label="Mưa to",
                        value=rain_f,
                        threshold="> 50 mm/24 giờ",
                        unit="mm",
                        basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 17",
                        advice_note=_flag_note("Mưa to", "> 50 mm/24 giờ"),
                    )
                )

        # 4) Daily thunderstorm / fog (from daily WMO code or any hour in that VN day)
        wmo = row.get("weather_code")
        day_codes = hourly_codes_by_day.get(d, set())
        if wmo is not None:
            day_codes = day_codes | {int(wmo)}
        thunder_matches = sorted(day_codes & THUNDERSTORM_CODES)
        if thunder_matches:
            flags.append(
                ThresholdFlag(
                    code="thunderstorm",
                    phenomenon="thunderstorm",
                    label="Có dông",
                    value=thunder_matches[0],
                    threshold="WMO 95/96/99",
                    unit="WMO",
                    basis="TT 25/2022/TT-BTNMT Điều 3 khoản 8",
                    advice_note=_flag_note("Có dông", "mã WMO 95/96/99"),
                )
            )
        fog_matches = sorted(day_codes & FOG_CODES)
        if fog_matches:
            flags.append(
                ThresholdFlag(
                    code="fog",
                    phenomenon="fog",
                    label="Sương mù",
                    value=fog_matches[0],
                    threshold="WMO 45/48",
                    unit="WMO",
                    basis="QĐ 18/2021/QĐ-TTg Điều 5 khoản 20",
                    advice_note=_flag_note("Sương mù", "mã WMO 45/48"),
                )
            )

        results.append(DailyFlagResult(day=d, flags=flags))

    return results


def evaluate_snapshot(
    hourly_rows: list[dict[str, Any]],
    daily_rows: list[dict[str, Any]],
    issued_at: datetime | None = None,
) -> dict[str, Any]:
    """Return a structured summary of exceeded hourly & daily SP-04 flags for a weather snapshot."""
    hourly_results = evaluate_hourly(hourly_rows)
    daily_results = evaluate_daily(daily_rows, hourly_rows)
    return {
        "source": "Open-Meteo",
        "kind": "modelled",
        "issued_at": _as_utc(issued_at).isoformat() if issued_at else None,
        "hourly_flagged": [
            {"valid_time": r.valid_time.isoformat(), "flags": [f.to_dict() for f in r.flags]}
            for r in hourly_results
            if r.flagged
        ],
        "daily_flagged": [
            {"day": r.day.isoformat(), "flags": [f.to_dict() for f in r.flags]}
            for r in daily_results
            if r.flagged
        ],
    }


def flag_db_snapshot(conn, snapshot_id: int) -> dict[str, Any]:
    """Load one snapshot from PostgreSQL and return its SP-04 threshold flags."""
    with conn.cursor() as cur:
        cur.execute("SELECT fetched_at FROM weather_snapshots WHERE snapshot_id = %s", (snapshot_id,))
        snap = cur.fetchone()
        if not snap:
            raise LookupError(f"weather_snapshots.snapshot_id={snapshot_id} not found")
        issued_at = snap[0]

        cur.execute(
            """
            SELECT valid_time, temperature_c, precipitation_mm, weather_code, wind_speed_kmh
            FROM weather_hourly WHERE snapshot_id = %s ORDER BY valid_time
            """,
            (snapshot_id,),
        )
        hourly_rows = [
            {
                "valid_time": r[0],
                "temperature_c": r[1],
                "precipitation_mm": r[2],
                "weather_code": r[3],
                "wind_speed_kmh": r[4],
            }
            for r in cur.fetchall()
        ]

        cur.execute(
            """
            SELECT day, temperature_max_c, temperature_min_c, precipitation_sum_mm, weather_code
            FROM weather_daily WHERE snapshot_id = %s ORDER BY day
            """,
            (snapshot_id,),
        )
        daily_rows = [
            {
                "day": r[0],
                "temperature_max_c": r[1],
                "temperature_min_c": r[2],
                "precipitation_sum_mm": r[3],
                "weather_code": r[4],
            }
            for r in cur.fetchall()
        ]

    return evaluate_snapshot(hourly_rows, daily_rows, issued_at=issued_at)
