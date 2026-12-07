"""C-19 / T6.1-6: run the 30 explanation cases against the real LLM and write outputs.jsonl.

Sends each case of rules/explanation_cases.json to Gemini with the same prompt (explanations.build_prompt),
request body, temperature and output limit as the backend (GeminiClient), without the backend's cache or
fallback, so the raw model answers can be checked:

    python -m brweather_data.jobs.run_explanation_cases --out outputs.jsonl
    python -m brweather_data.explanations outputs.jsonl        # prints x/30 passed

Reads LLM_API_KEY and LLM_MODEL from .env (never printed). Waits --interval seconds between calls (default
6.5 s, under the backend's 10 calls/minute) so the free tier quota is respected; 30 cases take about 3.5
minutes and cost 30 of the 200 daily calls. A case whose call fails is written with "text": null and the
error, so the checker reports it as failed instead of silently skipping it.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Callable

from brweather_data import config  # noqa: F401 - loads .env
from brweather_data.explanations import RULES_DIR, build_prompt

ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_OUTPUT_TOKENS = 400  # same as ExplanationService
TEMPERATURE = 0.2        # same as GeminiClient


def request_body(prompt: dict) -> dict:
    return {
        "systemInstruction": {"parts": [{"text": prompt["system"]}]},
        "contents": [{"role": "user", "parts": [{"text": prompt["user"]}]}],
        "generationConfig": {"temperature": TEMPERATURE, "maxOutputTokens": MAX_OUTPUT_TOKENS},
    }


def answer_text(response: dict) -> str:
    parts = (((response.get("candidates") or [{}])[0].get("content") or {}).get("parts")) or []
    text = "".join(p.get("text", "") for p in parts)
    if not text:
        raise ValueError("LLM answer has no text")
    return text


def gemini(api_key: str, model: str, timeout: float = 20.0) -> Callable[[dict], str]:
    def generate(prompt: dict) -> str:
        req = urllib.request.Request(
            ENDPOINT.format(model=model), data=json.dumps(request_body(prompt)).encode(), method="POST",
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return answer_text(json.loads(res.read()))
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"HTTP {e.code}") from None  # no body: it may echo the request
    return generate


def run_cases(cases: list[dict], generate: Callable[[dict], str], interval: float = 6.5,
              sleep: Callable[[float], None] = time.sleep, log=print) -> list[dict]:
    rows = []
    for i, case in enumerate(cases):
        if i:
            sleep(interval)
        row = {"case_id": case["case_id"], "text": None}
        try:
            row["text"] = generate(build_prompt(case["input"])).strip()
        except Exception as e:  # noqa: BLE001 - recorded per case, the run continues
            row["error"] = f"{type(e).__name__}: {e}"
        log(f"{row['case_id']}: {'ok' if row['text'] else row.get('error')}")
        rows.append(row)
    return rows


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", default="outputs.jsonl")
    p.add_argument("--interval", type=float, default=6.5, help="Seconds between calls (default 6.5)")
    p.add_argument("--only", help="Comma-separated case ids, e.g. E01,E28")
    a = p.parse_args(argv)

    key = os.environ.get("LLM_API_KEY", "").strip()
    if not key:
        print("LLM_API_KEY is empty: set it in .env (docs/llm-provider-options.md)", file=sys.stderr)
        return 2
    model = os.environ.get("LLM_MODEL", "").strip() or "gemini-flash-lite-latest"
    cases = json.loads((RULES_DIR / "explanation_cases.json").read_text("utf-8"))["cases"]
    if a.only:
        wanted = {x.strip() for x in a.only.split(",")}
        cases = [c for c in cases if c["case_id"] in wanted]

    print(f"Model {model}, {len(cases)} cases, {a.interval}s between calls")
    rows = run_cases(cases, gemini(key, model), a.interval)
    with Path(a.out).open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps({**row, "model": model}, ensure_ascii=False) + "\n")
    failed = sum(1 for r in rows if not r["text"])
    print(f"Wrote {a.out}: {len(rows) - failed} answers, {failed} call errors. "
          f"Check with: python -m brweather_data.explanations {a.out}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
