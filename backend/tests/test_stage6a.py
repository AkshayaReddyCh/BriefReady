import os

import pytest

from app.services.analysis import analyse
from app.services.journey import journey
from app.services.portal import valid_script


@pytest.mark.parametrize("source", [
    "No online orders, but include payment.",
    "మా bakery website కావాలి. Online orders వద్దు, కానీ payment కావాలి.",
    "बेकरी वेबसाइट चाहिए। ऑनलाइन ऑर्डर नहीं, लेकिन पेमेंट चाहिए।",
    "बेकरी वेबसाइट हवी. ऑनलाइन ऑर्डर नको पण पेमेंट पाहिजे.",
    "ಬೇಕರಿ website ಬೇಕು. ಆರ್ಡರ್ ಬೇಡ ಆದರೆ ಪಾವತಿ ಬೇಕು.",
    "Bakery website chahiye. Online orders nahi, but payment chahiye.",
])
def test_payment_without_ordering(source):
    a = analyse(source, None)
    facts = {f.id: f for f in a.requirements}
    assert facts["r_ordering"].status == "Excluded"
    assert facts["r_payment"].status == "Confirmed"
    assert facts["r_payment_purpose"].blocking
    assert not facts["r_payment_purpose"].evidence
    assert not a.metrics.contradictory
    assert not {"r_fulfilment", "r_checkout", "r_pickup", "r_delivery"} & facts.keys()
    for f in facts.values():
        if f.status == "Confirmed":
            assert f.evidence
            for e in f.evidence:
                assert source[e.start_offset:e.end_offset] == e.quote
    graph = journey(a.model_dump())
    assert all(n.get("requirement") != "r_ordering" for n in graph["nodes"])
    assert any(n.get("pause") and n["question_id"] == "q_payment_purpose" for n in graph["nodes"])


@pytest.mark.parametrize("source,actor", [
    ("Hospital appointment booking app. Patients book appointments.", "Patient"),
    ("Employee attendance management app with check-in.", "Employee"),
    ("Bakery website with cakes and prices.", "Customer"),
    ("E-commerce website with product catalogue and online payments.", "Customer"),
])
def test_graph_integrity(source, actor):
    a = analyse(source, None).model_dump()
    graph = journey(a)
    assert graph["actors"][0]["id"] == actor
    assert graph == journey(analyse(source, None).model_dump())
    reached = {graph["entry"]}
    for edge in graph["edges"]:
        if edge["source"] in reached:
            reached.add(edge["target"])
    assert reached == {n["id"] for n in graph["nodes"]}
    for node in graph["nodes"]:
        if node["kind"] == "confirmed":
            assert node["evidence"]
        if node.get("question_id"):
            assert node["question_id"] in {q["id"] for q in a["questions"]}
    a["requirements"][0]["evidence"][0]["quote"] = "invalid"
    assert journey(a)["nodes"][0]["kind"] == "hypothetical"


def test_language_and_proposals():
    assert not valid_script("Yes", "Yes", "kn")
    assert not valid_script("No", "१", "mr")
    a = analyse("Bakery website. Suggested online payments.", None, "kn")
    assert next(f for f in a.requirements if f.id == "r_payment").status == "Optional"
    qs = {q.id: q for q in analyse("Bakery website.", None, "kn").questions}
    assert "Yes" in qs["q_ordering"].canonical_options
    assert qs["q_payment"].canonical_when.value == "Yes"


@pytest.mark.skipif(not os.getenv("BR_LIVE_AI"), reason="Three uncached Gemini extractions")
def test_live_semantic_consistency():
    from app.core.config import get_settings
    from app.intelligence.extraction.provider import Gemini

    settings = get_settings()
    source = "మా bakery website కావాలి. Online orders వద్దు, కానీ payment కావాలి."
    signatures = []
    for _ in range(3):
        a = analyse(source, Gemini(settings.gemini_api_key, settings.gemini_model))
        statuses = {f.id: f.status for f in a.requirements}
        assert statuses["r_ordering"] == "Excluded"
        assert statuses["r_payment_purpose"] == "Missing"
        signatures.append((
            a.domain_profile,
            sorted((f.id, f.status, f.discovery_category) for f in a.requirements),
            sorted(q.id for q in a.questions),
        ))
    assert signatures[0] == signatures[1] == signatures[2]
