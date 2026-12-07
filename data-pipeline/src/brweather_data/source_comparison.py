"""Reference: one sentence explaining why PM2.5 sources disagree (US4.3, T4.3-2 sentences in
rules/source_comparison_sentences.json). The production API is T4.3-3 (backend); it builds the same
source dicts and must return the same causes and sentence for the cases in tests/test_source_comparison.py.

A source:
    {"name": "OpenAQ", "kind": "observed" | "modelled", "scale": "ugm3" | "us_aqi" | "vn_aqi",
     "distance_km": 2.4, "measured_at": "2026-12-07T07:00:00Z", "station_key": "openaq:2161306",
     "grid_km": None}

explain(sources): sources[0] is the app's own number, the others are compared with it. Causes are found
for each pair, then the two with the highest priority are put in one sentence. Unknown fields (None) never
produce a cause, so a missing value is not read as "same" or "different".
"""
import json
from datetime import datetime
from functools import lru_cache
from pathlib import Path

RULES_PATH = Path(__file__).resolve().parents[3] / "rules" / "source_comparison_sentences.json"
MAX_CAUSES = 2


@lru_cache(maxsize=2)
def load_sentences(path: str | None = None) -> dict:
    with open(path or RULES_PATH, encoding="utf-8") as f:
        return json.load(f)


def _fmt(v: float) -> str:
    r = round(float(v), 1)
    return str(int(r)) if r == int(r) else f"{r:.1f}".replace(".", ",")


def _time(value: str | None) -> datetime | None:
    if not value:
        return None
    t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if t.tzinfo is None:
        raise ValueError(f"measured_at must have a time zone: {value!r}")
    return t


def _gap_text(minutes: float) -> str:
    if minutes < 90:
        return f"{round(minutes)} phút"
    return f"{_fmt(minutes / 60)} giờ"


def pair_causes(a: dict, b: dict, rules: dict | None = None) -> dict[str, dict]:
    """Causes for one pair -> {cause_id: values for its phrase}."""
    rules = rules or load_sentences()
    th = rules["thresholds"]
    found: dict[str, dict] = {}
    if a.get("scale") and b.get("scale") and a["scale"] != b["scale"]:
        names = rules["scale_names"]
        found["different_scale"] = {"scales": f"{names[a['scale']]} và {names[b['scale']]}"}
    for s in (a, b):
        if s.get("kind") == "modelled" and "coarse_grid" not in found:
            found["coarse_grid"] = {"modelled_source": s["name"],
                                    "grid_km": _fmt(s["grid_km"]) if s.get("grid_km") else "vài chục"}
    if a.get("kind") == b.get("kind") == "observed":
        da, db = a.get("distance_km"), b.get("distance_km")
        other_station = a.get("station_key") and b.get("station_key") and a["station_key"] != b["station_key"]
        far_apart = da is not None and db is not None and abs(da - db) >= th["different_station_km"]
        if (other_station or far_apart) and da is not None and db is not None:
            found["different_station"] = {"distances": f"{_fmt(da)} km và {_fmt(db)} km"}
    ta, tb = _time(a.get("measured_at")), _time(b.get("measured_at"))
    if ta and tb:
        minutes = abs((ta - tb).total_seconds()) / 60
        if minutes >= th["different_time_minutes"]:
            found["different_time"] = {"gap": _gap_text(minutes)}
    return found


def explain(sources: list[dict]) -> dict:
    """{"causes": [ids by priority], "sentence": str} for the comparison card."""
    rules = load_sentences()
    if len(sources) < 2 or any(not s.get("name") or not s.get("kind") for s in sources):
        return {"causes": [], "sentence": rules["missing"]}
    found: dict[str, dict] = {}
    for other in sources[1:]:
        for cause, values in pair_causes(sources[0], other, rules).items():
            found.setdefault(cause, values)
    order = {c["id"]: c["priority"] for c in rules["causes"]}
    phrases = {c["id"]: c["phrase"] for c in rules["causes"]}
    causes = sorted(found, key=order.get)
    if not causes:
        return {"causes": [], "sentence": rules["no_cause"]}
    parts = [phrases[c].format(**found[c]) for c in causes[:MAX_CAUSES]]
    return {"causes": causes, "sentence": rules["sentence"].format(causes=", và ".join(parts))}
