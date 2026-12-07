"""US6.1 anomaly explanations: schema (T6.1-2), fallback text (T6.1-3), output guard (T6.1-5), 30 cases (T6.1-6)."""
import copy
import json
from datetime import datetime, timezone

import pytest

from brweather_data.explanations import (
    RULES_DIR, QuotaExceeded, build_prompt, check_text, explain, extract_numbers, load_templates, main,
    render_template, validate_input,
)

CASES = json.loads((RULES_DIR / "explanation_cases.json").read_text("utf-8"))["cases"]
NOW = datetime(2026, 12, 7, 9, 5, tzinfo=timezone.utc)


def case(case_id: str) -> dict:
    return copy.deepcopy(next(c for c in CASES if c["case_id"] == case_id))


def test_there_are_30_cases_covering_every_reason_and_direction():
    assert len(CASES) == 30 and len({c["case_id"] for c in CASES}) == 30
    reasons = {c["input"]["reason"] for c in CASES}
    assert reasons == set(load_templates()["category_by_reason"])
    assert {c["input"]["direction"] for c in CASES} == {"up", "down"}
    assert any(s["expect"] == "block" for c in CASES for s in c["llm_samples"])


@pytest.mark.parametrize("c", CASES, ids=[c["case_id"] for c in CASES])
def test_case_template_is_stable_and_has_no_number_outside_input(c):
    """30/30: the fallback text passes the guard (no invented number, no banned term, 3-4 sentences)."""
    text = render_template(c["input"])
    assert text == c["expected_template"]
    assert check_text(text, validate_input(c["input"])) == []


@pytest.mark.parametrize("c", CASES, ids=[c["case_id"] for c in CASES])
def test_case_llm_samples_are_passed_or_blocked_as_expected(c):
    data = validate_input(c["input"])
    for sample in c["llm_samples"]:
        issues = check_text(sample["text"], data)
        if sample["expect"] == "pass":
            assert issues == [], sample["text"]
        else:
            assert sample["blocked_by"] in issues, (sample["text"], issues)


@pytest.mark.parametrize("c", CASES, ids=[c["case_id"] for c in CASES])
def test_case_input_matches_json_schema(c):
    jsonschema = pytest.importorskip("jsonschema")
    schema = json.loads((RULES_DIR / "explanation_input.schema.json").read_text("utf-8"))
    jsonschema.validate(c["input"], schema)


def test_units_dates_and_clock_times_are_read_correctly():
    assert extract_numbers("PM2.5 lên 48,3 µg/m³ (PM 2,5; µg/m3)") == ["48,3"]
    assert extract_numbers("từ 14:00 ngày 07/12/2026") == ["14", "07", "12", "2026"]
    assert extract_numbers("lúc 9h30") == ["9"]


def test_rounding_to_whole_number_is_allowed_but_wrong_decimal_is_not():
    data = validate_input(case("E12")["input"])  # peak 48.25
    assert check_text("PM2.5 lên 48 µg/m³ lúc 14 giờ. Trạm lân cận cũng tăng. Nhiều khả năng là biến động thật.", data) == []
    assert "number_not_in_input:48,9" in check_text(
        "PM2.5 lên 48,9 µg/m³ lúc 14 giờ. Trạm lân cận cũng tăng. Nhiều khả năng là biến động thật.", data)


def test_banned_terms_match_whole_words_only():
    data = validate_input(case("E01")["input"])
    # "gió" is banned, but "giờ" must not be caught by it
    ok = "PM2.5 lên 92,4 µg/m³ trong 3 giờ. Cả 2 trạm lân cận cũng tăng. Nhiều khả năng là biến động thật."
    assert check_text(ok, data) == []
    assert "banned_term:gió" in check_text(ok.replace("trong 3 giờ", "do gió yếu"), data)


def test_template_never_writes_a_missing_count_as_zero():
    text = render_template(case("E17")["input"])  # neighbour counts unknown
    assert "0" not in extract_numbers(text) and "trên" not in text
    assert 3 <= len([s for s in text.split(". ") if s]) <= 4


def test_input_validation_rejects_bad_inputs():
    good = case("E01")["input"]
    for change, message in [
        ({"category": "data"}, "does not belong"),
        ({"reason": "weather"}, "unknown reason"),
        ({"direction": "sideways"}, "direction"),
        ({"start_time": "2026-12-07T07:00:00"}, "time zone"),
        ({"peak_value": -5.0}, "negative"),
        ({"peak_value": "92"}, "number or null"),
        ({"duration_hours": 0}, "duration_hours"),
        ({"schema_version": "x"}, "schema_version"),
    ]:
        with pytest.raises(ValueError, match=message):
            validate_input({**good, **change})
    with pytest.raises(ValueError, match="missing"):
        validate_input({k: v for k, v in good.items() if k != "station"})


def test_explain_uses_llm_text_when_it_passes_the_guard():
    c = case("E01")
    good = c["llm_samples"][0]["text"]
    out = explain(c["input"], generate=lambda prompt: good, model="test-llm", now=NOW)
    assert out["text"] == good and out["fallback"] is False and out["label"] is None
    assert out["model"] == "test-llm" and out["fallback_reason"] is None and out["issues"] == []


@pytest.mark.parametrize("generate, reason", [
    (None, "llm_disabled"),
    (lambda p: (_ for _ in ()).throw(TimeoutError("slow")), "llm_error"),
    (lambda p: (_ for _ in ()).throw(QuotaExceeded()), "quota_exceeded"),
    (lambda p: "PM2.5 tăng do giao thông. Trạm lân cận cũng tăng. Cần chú ý.", "validation_failed"),
])
def test_explain_falls_back_to_labelled_template(generate, reason):
    c = case("E01")
    out = explain(c["input"], generate=generate, now=NOW)
    assert out["fallback"] is True and out["fallback_reason"] == reason
    assert out["label"] == "Văn bản mẫu" and out["model"] == "template-v1"
    assert out["text"] == c["expected_template"]
    assert (out["issues"] != []) == (reason == "validation_failed")


def test_explain_output_matches_json_schema():
    jsonschema = pytest.importorskip("jsonschema")
    schema = json.loads((RULES_DIR / "explanation_output.schema.json").read_text("utf-8"))
    jsonschema.validate(explain(case("E05")["input"], now=NOW), schema)


def test_prompt_contains_only_structured_input_and_vietnam_time():
    prompt = build_prompt(case("E11")["input"])  # 17:00 UTC = 0 giờ 08/12
    user = json.loads(prompt["user"])
    assert user["bắt_đầu_giờ_việt_nam"] == "00 giờ ngày 08/12"
    assert "chênh_lệch_µg_m3" in user and "Không nêu hay đoán nguồn gây ô nhiễm" in prompt["system"]
    assert "chênh_lệch_µg_m3" not in json.loads(build_prompt(case("E13")["input"])["user"])


def test_output_checker_reports_30_of_30(tmp_path, capsys):
    path = tmp_path / "outputs.jsonl"
    path.write_text("\n".join(json.dumps({"case_id": c["case_id"], "text": c["expected_template"]},
                                         ensure_ascii=False) for c in CASES), encoding="utf-8")
    assert main([str(path)]) == 0
    assert "30/30 passed" in capsys.readouterr().out


def test_output_checker_fails_on_missing_or_bad_case(tmp_path, capsys):
    path = tmp_path / "outputs.jsonl"
    path.write_text(json.dumps({"case_id": "E01", "text": "PM2.5 lên 999. Sai. Sai."}), encoding="utf-8")
    assert main([str(path)]) == 1
    out = capsys.readouterr().out
    assert "E01: FAIL" in out and "E02: FAIL no output" in out and "0/30 passed" in out
