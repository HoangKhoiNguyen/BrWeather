import json

from brweather_data.explanations import RULES_DIR, check_text, render_template, validate_input
from brweather_data.jobs import run_explanation_cases as job

CASES = json.loads((RULES_DIR / "explanation_cases.json").read_text("utf-8"))["cases"]


def test_request_body_matches_the_backend():
    body = job.request_body({"system": "S", "user": "U"})
    assert body["systemInstruction"]["parts"][0]["text"] == "S"
    assert body["contents"] == [{"role": "user", "parts": [{"text": "U"}]}]
    assert body["generationConfig"] == {"temperature": 0.2, "maxOutputTokens": 400}


def test_answer_text_joins_parts_and_rejects_empty():
    assert job.answer_text({"candidates": [{"content": {"parts": [{"text": "A. "}, {"text": "B."}]}}]}) == "A. B."
    for empty in ({}, {"candidates": []}, {"candidates": [{"content": {"parts": []}}]}):
        try:
            job.answer_text(empty)
        except ValueError:
            continue
        raise AssertionError(f"no error for {empty}")


def test_every_case_is_sent_and_failures_are_recorded():
    prompts, sleeps = [], []

    def generate(prompt):
        prompts.append(prompt)
        if len(prompts) == 2:
            raise RuntimeError("HTTP 429")
        return " Câu trả lời. "

    rows = job.run_cases(CASES[:3], generate, interval=6.5, sleep=sleeps.append, log=lambda *_: None)
    assert [r["case_id"] for r in rows] == [c["case_id"] for c in CASES[:3]]
    assert rows[0]["text"] == "Câu trả lời."
    assert rows[1]["text"] is None and rows[1]["error"] == "RuntimeError: HTTP 429"
    assert sleeps == [6.5, 6.5]
    assert all(set(p) == {"system", "user"} for p in prompts)


def test_a_model_that_answers_with_the_templates_passes_all_30():
    """End-to-end with a fake model: the checker accepts every template, so 30/30 is reachable."""
    by_user = {}
    for c in CASES:
        by_user[job.build_prompt(c["input"])["user"]] = render_template(validate_input(c["input"]))
    rows = job.run_cases(CASES, lambda p: by_user[p["user"]], sleep=lambda _: None, log=lambda *_: None)
    assert len(rows) == 30
    assert all(not check_text(r["text"], validate_input(c["input"])) for r, c in zip(rows, CASES))
