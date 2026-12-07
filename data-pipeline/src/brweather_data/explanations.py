"""Reference implementation of the anomaly explanation (US6.1): schema, fallback text, output guard.

The production endpoint POST /explanations lives in the backend (T6.1-4, Java) and calls the LLM there,
with the key kept on the server. This module defines the expected behaviour from the shared files so the
backend can reproduce it and the 30-case table can be checked automatically:

    rules/explanation_templates.json        fallback sentences, banned terms, prompt     (T6.1-3)
    rules/explanation_input.schema.json     input built by the backend from `anomalies`  (T6.1-2)
    rules/explanation_output.schema.json    what the API returns to the app              (T6.1-2)
    rules/explanation_cases.json            30 test cases                                (T6.1-6)

    explain(input)                      -> template text, fallback = True ("llm_disabled")
    explain(input, generate=call_llm)   -> LLM text if check_text() finds no issue, else template (T6.1-5)

check_text() blocks an output when it has a number that is not derived from the input, a banned term
(emission cause, weather cause, medical claim, certainty, ratio wording), or not 3-4 sentences.

Spec and rationale: docs/explanations.md.
"""
import json
import re
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

RULES_DIR = Path(__file__).resolve().parents[3] / "rules"
TEMPLATES_PATH = RULES_DIR / "explanation_templates.json"
VN = timezone(timedelta(hours=7))

INPUT_VERSION = "explanation-input/1"
OUTPUT_VERSION = "explanation-output/1"
REQUIRED = ("schema_version", "anomaly_id", "station", "direction", "start_time", "duration_hours",
            "category", "reason")
NUMBER_FIELDS = ("peak_value", "baseline_value", "change_value", "neighbour_count", "confirming_count",
                 "identical_hours", "gap_before_hours", "radius_km", "window_hours", "duration_hours")
TIME_FIELDS = ("start_time", "end_time", "peak_time")

# "PM2.5", "PM 2,5", "µg/m3": digits that are part of a unit, not a value
_UNIT_RE = re.compile(r"PM\s?2[.,]5|µg\s*/\s*m\s?[3³]|\bm[3³]\b", re.IGNORECASE)
_TIME_RE = re.compile(r"\b(\d{1,2})\s?(?:h|:)\s?(\d{2})\b")          # 14h00, 14:00 -> hour only
_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b")       # 07/12, 07/12/2026
_NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)?")
_SENTENCE_RE = re.compile(r"[^.!?]*[^.!?\s][^.!?]*[.!?]+(?=\s|$)|[^.!?]*[^.!?\s][^.!?]*$")


class QuotaExceeded(Exception):
    """Raised by a generator when the LLM budget or rate limit is used up."""


@lru_cache(maxsize=4)
def load_templates(path: str | None = None) -> dict:
    with open(path or TEMPLATES_PATH, encoding="utf-8") as f:
        return json.load(f)


# ---------- input (T6.1-2) ----------

def _parse_time(value: str, field: str) -> datetime:
    t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if t.tzinfo is None:
        raise ValueError(f"{field} must have a time zone: {value!r}")
    return t


def validate_input(data: dict) -> dict:
    """Check an explanation input and return a copy with defaults filled in. Raises ValueError."""
    rules = load_templates()
    missing = [k for k in REQUIRED if data.get(k) is None]
    if missing:
        raise ValueError(f"missing required fields: {missing}")
    if data["schema_version"] != INPUT_VERSION:
        raise ValueError(f"schema_version must be {INPUT_VERSION}")
    station = data["station"]
    if not isinstance(station, dict) or not station.get("name") or station.get("id") is None:
        raise ValueError("station needs id and name")
    if data["direction"] not in ("up", "down"):
        raise ValueError("direction must be 'up' or 'down'")
    if data["reason"] not in rules["category_by_reason"]:
        raise ValueError(f"unknown reason {data['reason']!r}")
    if rules["category_by_reason"][data["reason"]] != data["category"]:
        raise ValueError(f"reason {data['reason']!r} does not belong to category {data['category']!r}")
    for f in TIME_FIELDS:
        if data.get(f) is not None:
            _parse_time(data[f], f)
    for f in NUMBER_FIELDS:
        v = data.get(f)
        if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float))):
            raise ValueError(f"{f} must be a number or null")
        if v is not None and v < 0 and f != "change_value":
            raise ValueError(f"{f} must not be negative (out-of-range values never reach the detector)")
    if not isinstance(data["duration_hours"], int) or data["duration_hours"] < 1:
        raise ValueError("duration_hours must be an integer >= 1")
    out = dict(data)
    for k, v in rules["defaults"].items():
        if out.get(k) is None:
            out[k] = v
    return out


# ---------- number guard (T6.1-5) ----------

def fmt(value: float) -> str:
    """Vietnamese number as used in the app: 48.25 -> '48,3', 42.0 -> '42'."""
    r = round(float(value), 1)
    return str(int(r)) if r == int(r) else f"{r:.1f}".replace(".", ",")


def allowed_numbers(data: dict) -> set[float]:
    """Every number a correct explanation may contain: input values, and the hour/day/month/year of the
    input times in Vietnam time (plus the hour after the event, '... đến 17 giờ'). Nothing else."""
    nums: set[float] = set()
    for f in NUMBER_FIELDS:
        v = data.get(f)
        if v is not None:
            nums.add(round(abs(float(v)), 2))  # text has no sign: "giảm 32,8" for change_value -32.8
    # A difference (peak - baseline) is allowed only when the backend sends it as change_value.
    times = [_parse_time(data[f], f) for f in TIME_FIELDS if data.get(f) is not None]
    if data.get("end_time"):
        times.append(_parse_time(data["end_time"], "end_time") + timedelta(hours=1))
    for t in times:
        local = t.astimezone(VN)
        nums.update({local.hour, local.day, local.month, local.year})
    for n in _NUMBER_RE.findall(_UNIT_RE.sub(" ", str(data["station"].get("name", "")))):
        nums.add(float(n.replace(",", ".")))
    return nums


def extract_numbers(text: str) -> list[str]:
    """Numbers written in the text, with unit digits removed and '14:00' read as hour 14."""
    text = _UNIT_RE.sub(" ", text)
    text = _TIME_RE.sub(lambda m: f" {m.group(1)} ", text)
    text = _DATE_RE.sub(lambda m: " ".join(g for g in m.groups() if g), text)
    return _NUMBER_RE.findall(text)


def _matches(token: str, allowed: set[float]) -> bool:
    """'48' may stand for 48,3 (rounded to a whole number); '48,9' may not stand for 48,3."""
    value = float(token.replace(",", "."))
    tolerance = 0.05 if re.search(r"[.,]", token) else 0.5
    return any(abs(value - a) <= tolerance + 1e-9 for a in allowed)


def count_sentences(text: str) -> int:
    return len([s for s in _SENTENCE_RE.findall(text.strip()) if s.strip()])


def check_text(text: str | None, data: dict) -> list[str]:
    """Issues that block an LLM output. Empty list = the output may be shown."""
    if not text or not text.strip():
        return ["empty"]
    rules = load_templates()
    issues = []
    n = count_sentences(text)
    if not rules["sentences"]["min"] <= n <= rules["sentences"]["max"]:
        issues.append(f"sentence_count:{n}")
    allowed = allowed_numbers(data)
    for token in extract_numbers(text):
        if not _matches(token, allowed):
            issues.append(f"number_not_in_input:{token}")
    lower = text.lower()
    for term in rules["banned_terms"]:
        pattern = re.escape(term) if not term[0].isalnum() else rf"(?<!\w){re.escape(term)}(?!\w)"
        if re.search(pattern, lower):
            issues.append(f"banned_term:{term}")
    return issues


# ---------- fallback text (T6.1-3) ----------

def render_template(data: dict) -> str:
    """The fallback explanation: 4 sentences, numbers only from the input."""
    rules = load_templates()
    data = validate_input(data)
    start = _parse_time(data["start_time"], "start_time").astimezone(VN)
    duration = data["duration_hours"]
    values = {
        "station": data["station"]["name"],
        "start_hour": start.hour,
        "start_date": start.strftime("%d/%m"),
        "duration": duration,
        "peak": fmt(data["peak_value"]) if data.get("peak_value") is not None else None,
        "baseline": fmt(data["baseline_value"]) if data.get("baseline_value") is not None else None,
        "radius_km": fmt(data["radius_km"]),
        "window_hours": fmt(data["window_hours"]),
        "neighbour_count": data.get("neighbour_count"),
        "confirming_count": data.get("confirming_count"),
        "identical_hours": data.get("identical_hours"),
        "gap_hours": data.get("gap_before_hours"),
    }
    values["when"] = rules["when"]["single" if duration == 1 else "range"].format(**values)

    if values["peak"] is None:
        opening_key = "no_values"
    elif values["baseline"] is None:
        opening_key = f"{data['direction']}_no_baseline"
    else:
        opening_key = data["direction"]
    sentences = [rules["opening"][opening_key].format(**values)]
    for sentence in rules["reasons"][data["reason"]]:
        needed = re.findall(r"{(\w+)}", sentence)
        if any(values.get(k) is None for k in needed):
            continue  # a count the classifier did not record: leave the sentence out, never write 0
        sentences.append(sentence.format(**values))
    return " ".join(sentences)


# ---------- prompt and end-to-end (used by T6.1-4 as reference) ----------

def build_prompt(data: dict) -> dict:
    """System and user messages for the LLM. The user message is the structured input only."""
    rules = load_templates()
    data = validate_input(data)
    start = _parse_time(data["start_time"], "start_time").astimezone(VN)
    payload = {
        "trạm": data["station"]["name"],
        "hướng": "tăng" if data["direction"] == "up" else "giảm",
        "bắt_đầu_giờ_việt_nam": start.strftime("%H giờ ngày %d/%m"),
        "số_giờ_kéo_dài": data["duration_hours"],
        "giá_trị_đỉnh_µg_m3": data.get("peak_value"),
        "trung_vị_nền_µg_m3": data.get("baseline_value"),
        "chênh_lệch_µg_m3": data.get("change_value"),
        "cửa_sổ_nền_giờ": data["window_hours"],
        "phân_loại": data["category"],
        "lý_do": data["reason"],
        "gợi_ý_lý_do": rules["prompt"]["reason_hints"][data["reason"]],
        "số_trạm_lân_cận_có_dữ_liệu": data.get("neighbour_count"),
        "số_trạm_lân_cận_xác_nhận": data.get("confirming_count"),
        "bán_kính_km": data["radius_km"],
        "số_giờ_cùng_một_giá_trị": data.get("identical_hours"),
        "số_giờ_mất_tín_hiệu_trước_đó": data.get("gap_before_hours"),
    }
    payload = {k: v for k, v in payload.items() if v is not None}
    return {"system": rules["prompt"]["system"], "user": json.dumps(payload, ensure_ascii=False)}


def explain(data: dict, generate: Callable[[dict], str] | None = None, model: str | None = None,
            now: datetime | None = None) -> dict:
    """Output of POST /explanations for one anomaly (schema rules/explanation_output.schema.json)."""
    rules = load_templates()
    data = validate_input(data)
    text, reason, issues = None, None, []
    if generate is None:
        reason = "llm_disabled"
    else:
        try:
            text = generate(build_prompt(data))
        except QuotaExceeded:
            reason = "quota_exceeded"
        except Exception:  # noqa: BLE001 - any LLM failure falls back to the template
            reason = "llm_error"
        if reason is None:
            issues = check_text(text, data)
            if issues:
                reason = "validation_failed"
    fallback = reason is not None
    return {
        "schema_version": OUTPUT_VERSION,
        "anomaly_id": data["anomaly_id"],
        "text": render_template(data) if fallback else text.strip(),
        "fallback": fallback,
        "fallback_reason": reason,
        "label": rules["fallback_label"] if fallback else None,
        "model": rules["template_model"] if fallback else (model or "llm"),
        "issues": issues,
        "generated_at": (now or datetime.now(timezone.utc)).isoformat(),
    }


def main(argv: list[str] | None = None) -> int:
    """Check LLM outputs collected from the real endpoint against the 30 cases (T6.1-6):

        python -m brweather_data.explanations outputs.jsonl

    outputs.jsonl: one {"case_id": ..., "text": ...} per line. Prints one line per case, exits 1 if any fails.
    """
    import sys
    args = argv if argv is not None else sys.argv[1:]
    cases = {c["case_id"]: c for c in json.loads((RULES_DIR / "explanation_cases.json").read_text("utf-8"))["cases"]}
    seen, passed = set(), 0
    with open(args[0], encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            row = json.loads(line)
            seen.add(row["case_id"])
            issues = check_text(row.get("text"), validate_input(cases[row["case_id"]]["input"]))
            passed += not issues
            print(f"{row['case_id']}: {'OK' if not issues else 'FAIL ' + ', '.join(issues)}")
    for case_id in sorted(set(cases) - seen):
        print(f"{case_id}: FAIL no output")
    print(f"{passed}/{len(cases)} passed")
    return 0 if passed == len(cases) else 1

if __name__ == "__main__":
    raise SystemExit(main())
