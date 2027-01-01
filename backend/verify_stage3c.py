"""Manual live check. Uses configured Gemini and writes only fictional analysis responses."""
import json
import logging
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

logging.disable(logging.CRITICAL)
original = "I want online ordering but customers must not be able to order through the website."
sources = [original] * 3 + [
    "ఆన్‌లైన్ ఆర్డర్లు కావాలి. ఆన్‌లైన్ ఆర్డర్లు వద్దు.",
    "We need online ordering. ఆన్‌లైన్ ఆర్డర్లు వద్దు.",
]
output = Path(__file__).resolve().parents[1] / "docs" / "stage3c"
output.mkdir(exist_ok=True)
client = TestClient(app)
for index, source in enumerate(sources):
    response = client.post("/api/v1/analysis?mode=gemini", json={"source": source})
    if response.status_code != 200:
        raise RuntimeError((index, response.status_code))
    data = response.json()
    assert response.headers["Cache-Control"] == "no-store" and data["mode"] == "gemini"
    item, = [r for r in data["requirements"] if r["id"] == "r_ordering"]
    metrics = data["metrics"]
    assert item["classification"] == item["status"] == "Contradictory" and item["blocking"]
    assert len(item["evidence"]) == 2
    assert all(source[e["start_offset"]:e["end_offset"]] == e["quote"] for e in item["evidence"])
    if source == original:
        assert [(e["start_offset"], e["end_offset"]) for e in item["evidence"]] == [(0, 22), (27, 82)]
    assert item["interpretation"] in data["interpretation"] and item["interpretation"] in data["brief"]
    assert metrics["contradictory"] == 1 and not metrics["ready_for_development"]
    assert metrics["project_readiness"] <= 30 and metrics["scope_confidence"] <= 35
    assert metrics["metrics_breakdown"] and "r_ordering" not in data["suppressed_irrelevant"]
    assert any(q["id"] == "q_ordering" and q["required"] and q["tier"] == "essential" for q in data["questions"])
    assert not any(q["id"] in {"q_payment", "q_fulfilment", "q_checkout"} for q in data["questions"])
    assert not any("order" in t.lower() for t in data["deliverables"] + data["explicit_facts"] + data["exclusions"])
    (output / f"live-{index}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
    print(index, data["metrics"]["contradictory"], data["metrics"]["project_readiness"],
          [(r["id"], r["status"]) for r in data["requirements"] if r["evidence"]], flush=True)
