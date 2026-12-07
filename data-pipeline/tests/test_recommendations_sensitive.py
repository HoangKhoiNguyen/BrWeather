"""T6.3-1: sensitive-group recommendations (US6.3) on top of the general rules (T6.2-1)."""
import json

import pytest

from brweather_data.recommendations import SENSITIVE_RULES_PATH, evaluate, load_rules, load_sensitive_rules

CASES = json.loads((SENSITIVE_RULES_PATH.parent / "recommendation_sensitive_cases.json").read_text("utf-8"))["cases"]
PROFILES = list(load_sensitive_rules()["profiles"])


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["case_id"])
def test_case_table(case):
    out = evaluate(case["inputs"], profile=case["profile"])
    assert [r["id"] for r in out["recommendations"]] == case["expected_ids"], case["description"]
    assert out["missing_topics"] == case["expected_missing_topics"], case["description"]
    assert out["profile"] == case["profile"]


def test_every_sensitive_rule_has_a_case_a_boundary_and_known_sources():
    sensitive = load_sensitive_rules()
    sources = {**load_rules()["sources"], **sensitive["sources"]}
    covered = {i for c in CASES for i in c["expected_ids"]}
    for rule in sensitive["rules"]:
        assert rule["id"] in covered, rule["id"]
        assert any(c["profile"] and c["inputs"].get(rule["when"]["input"]) == rule["when"]["value"] for c in CASES), \
            f"no boundary case for {rule['id']}"
        assert rule["sources"] and all(s in sources for s in rule["sources"]), rule["id"]


def test_sensitive_thresholds_are_lower_than_general_ones():
    general = {r["group"]: min(x["when"]["value"] for x in load_rules()["rules"] if x["group"] == r["group"])
               for r in load_rules()["rules"] if r["topic"] == "air"}
    for rule in load_sensitive_rules()["rules"]:
        assert rule["when"]["value"] < general[rule["group"]] or rule["group"] == "pm_activity", rule["id"]
    lowest = {g: min(r["when"]["value"] for r in load_sensitive_rules()["rules"] if r["group"] == g)
              for g in ("pm_mask", "pm_activity")}
    assert lowest["pm_mask"] < general["pm_mask"] and lowest["pm_activity"] < general["pm_activity"]


@pytest.mark.parametrize("profile", PROFILES)
def test_every_profile_gets_different_content_than_general(profile):
    inputs = {"pm25_now": 60}
    general = {r["message"] for r in evaluate(inputs)["recommendations"]}
    sensitive = {r["message"] for r in evaluate(inputs, profile=profile)["recommendations"]}
    assert sensitive and sensitive.isdisjoint(general)


def test_without_profile_the_general_result_is_unchanged():
    inputs = {"pm25_now": 95, "uv_max_today": 4}
    assert [r["id"] for r in evaluate(inputs)["recommendations"]] == ["PM_MASK", "PM_LIMIT_OUTDOOR", "UV_PROTECT"]


def test_unknown_profile_is_rejected():
    with pytest.raises(ValueError):
        evaluate({"pm25_now": 60}, profile="pregnant")


def test_evidence_states_the_sensitive_threshold_and_disclaimer_stays():
    out = evaluate({"pm25_now": 30.3}, profile="child")
    assert out["recommendations"][0]["evidence"] == \
        "PM2.5 hiện tại 30,3 µg/m³, trên mức 25 µg/m³ (ngưỡng cho nhóm nhạy cảm)."
    assert out["disclaimer"] == "Khuyến cáo chung, không thay thế tư vấn y tế."
