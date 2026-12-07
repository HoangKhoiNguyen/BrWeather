"""T4.3-2: sentences explaining why sources disagree (rules/source_comparison_sentences.json)."""
import json

import pytest

from brweather_data.source_comparison import RULES_PATH, explain, load_sentences

OPENAQ = {"name": "OpenAQ", "kind": "observed", "scale": "ugm3", "distance_km": 2.4,
          "measured_at": "2026-12-07T07:00:00Z", "station_key": "openaq:2161306"}
AQICN_SAME = {"name": "aqicn", "kind": "observed", "scale": "ugm3", "distance_km": 2.6,
              "measured_at": "2026-12-07T07:20:00Z", "station_key": "openaq:2161306"}
AQICN_AQI = {**AQICN_SAME, "scale": "us_aqi"}
AQICN_OTHER = {"name": "aqicn", "kind": "observed", "scale": "ugm3", "distance_km": 6.1,
               "measured_at": "2026-12-07T09:00:00Z", "station_key": "aqicn:8641"}
OPEN_METEO = {"name": "Open-Meteo", "kind": "modelled", "scale": "ugm3", "distance_km": None,
              "measured_at": "2026-12-07T07:00:00Z", "station_key": None, "grid_km": 45}


def test_every_cause_has_a_sentence_and_is_reachable():
    ids = {c["id"] for c in load_sentences()["causes"]}
    assert ids == {"different_scale", "coarse_grid", "different_station", "different_time"}
    reached = set(explain([OPENAQ, AQICN_AQI])["causes"]) | set(explain([OPENAQ, AQICN_OTHER, OPEN_METEO])["causes"])
    assert reached == ids


def test_same_station_same_time_same_scale_has_no_cause():
    out = explain([OPENAQ, AQICN_SAME])
    assert out["causes"] == [] and "sai số của thiết bị" in out["sentence"]


def test_different_scale_comes_first():
    out = explain([OPENAQ, AQICN_AQI])
    assert out["causes"] == ["different_scale"]
    assert out["sentence"] == ("Số liệu khác nhau chủ yếu vì hai nguồn dùng thang khác nhau (nồng độ PM2.5 tính bằng µg/m³ "
                               "và chỉ số AQI theo thang của Mỹ), nên cùng một mức bụi sẽ ra hai con số khác nhau.")


def test_model_grid():
    out = explain([OPENAQ, OPEN_METEO])
    assert out["causes"] == ["coarse_grid"]
    assert "Open-Meteo là dữ liệu mô hình tính trên ô lưới rộng khoảng 45 km" in out["sentence"]


def test_other_station_and_time_are_combined_in_one_sentence():
    out = explain([OPENAQ, AQICN_OTHER])
    assert out["causes"] == ["different_station", "different_time"]
    assert out["sentence"].count(".") == 1
    assert "cách điểm bạn chọn 2,4 km và 6,1 km" in out["sentence"]
    assert "cách nhau khoảng 2 giờ" in out["sentence"]


def test_three_sources_keep_the_two_most_important_causes():
    out = explain([OPENAQ, AQICN_OTHER, OPEN_METEO])
    assert out["causes"] == ["coarse_grid", "different_station", "different_time"]
    assert "ô lưới" in out["sentence"] and "hai trạm khác nhau" in out["sentence"]
    assert "thời điểm" not in out["sentence"]


def test_short_time_gap_is_not_a_cause_and_minutes_are_written():
    assert "different_time" not in explain([OPENAQ, {**AQICN_SAME, "measured_at": "2026-12-07T07:59:00Z"}])["causes"]
    out = explain([OPENAQ, {**AQICN_SAME, "measured_at": "2026-12-07T08:15:00Z"}])
    assert "cách nhau khoảng 75 phút" in out["sentence"]


def test_unknown_fields_never_produce_a_cause():
    unknown = {"name": "aqicn", "kind": "observed", "scale": None, "distance_km": None, "measured_at": None,
               "station_key": "aqicn:1"}
    assert explain([OPENAQ, unknown])["causes"] == []


def test_missing_comparison_source():
    sentence = load_sentences()["missing"]
    assert explain([OPENAQ])["sentence"] == sentence
    assert explain([OPENAQ, {"name": "aqicn"}])["sentence"] == sentence


def test_naive_time_is_rejected():
    with pytest.raises(ValueError):
        explain([OPENAQ, {**AQICN_SAME, "measured_at": "2026-12-07T07:00:00"}])


CASES = json.loads((RULES_PATH.parent / "source_comparison_cases.json").read_text("utf-8"))["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["case_id"] for c in CASES])
def test_shared_case_table(case):
    """The backend runs the same table (SourceComparisonTest), so both give the same sentence."""
    assert explain(case["sources"]) == case["expected"]
