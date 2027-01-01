from unittest.mock import Mock

import pytest

from app.intelligence.discovery import decision
from app.schemas.analysis import Extraction
from app.services.analysis import analyse


ORIGINAL = "I want online ordering but customers must not be able to order through the website."


@pytest.mark.parametrize("key, source", [
    ("ordering", ORIGINAL),
    ("ordering", "Online ordering is required and customers must not order through the website."),
    ("notifications", "Include email notifications. Email alerts are forbidden."),
    ("project", "Build a website. Do not build a website."),
    ("ordering", "No online orders. Customers can place orders."),
    ("ordering", "Enable online ordering. Do not accept orders."),
    ("ordering", "Customers may order via the site. Online ordering is prohibited."),
    ("ordering", "We need e-commerce. Never take orders through the website."),
    ("ordering", "ఆన్‌లైన్ ఆర్డర్లు కావాలి. ఆన్‌లైన్ ఆర్డర్లు వద్దు."),
    ("ordering", "We need online ordering. ఆన్‌లైన్ ఆర్డర్లు వద్దు."),
    ("ordering", "Online orders కావాలి కానీ online orders వద్దు."),
    ("ordering", "ऑनलाइन ऑर्डर चाहिए। ऑनलाइन ऑर्डर नहीं चाहिए।"),
    ("payment", "Customers must pay online, but online payments are forbidden."),
    ("payment", "Payments are mandatory. Disable payments. Payments are banned."),
    ("budget", "Budget $5,000. Budget $6,000."),
    ("budget", "Budget ₹15,000. Budget ₹20,000."),
    ("deadline", "Launch on January 10. Launch on February 10."),
    ("deadline", "Deadline Monday. Deadline Tuesday."),
    ("scale", "Exactly 20 users. Exactly 30 users."),
    ("pages", "We need 4 pages. We require 7 pages."),
])
def test_conflicts(key, source):
    result = analyse(source, None)
    item = next(r for r in result.requirements if r.id == "r_" + key)
    assert item.status == item.classification == "Contradictory"
    assert item.blocking and len(item.evidence) >= 2
    assert all(source[s.start_offset:s.end_offset] == s.quote for s in item.evidence)
    assert item.title not in result.deliverables
    assert item.interpretation in result.interpretation and item.interpretation in result.brief
    assert result.metrics.contradictory == 1 and not result.metrics.ready_for_development
    assert result.metrics.project_readiness <= 30 and result.metrics.scope_confidence <= 35
    assert result.metrics.metrics_breakdown
    assert any(q.requirement == item.id and q.required and q.tier == "essential" for q in result.questions)
    if source == ORIGINAL:
        assert [(s.start_offset, s.end_offset) for s in item.evidence] == [(0, 22), (27, 82)]
        assert not any(q.id in {"q_payment", "q_fulfilment", "q_checkout"} for q in result.questions)


@pytest.mark.parametrize("source", [
    "Include email alerts. No SMS alerts.",
    "If approved, customers may place orders. Otherwise no online orders.",
    "Customers can pay online, but cash payment is also allowed.",
    "Online payments are allowed. Cash payments are forbidden.",
    "Admins can place orders. Customers cannot place orders.",
    "Phase 1 excludes online ordering. Phase 2 includes online ordering.",
    "Customers can order via the app. Customers cannot order through the website.",
    "Online ordering for cakes is allowed. Online ordering for bread is forbidden.",
    "Product A supports online ordering. Product B excludes online ordering.",
    "No online ordering. Allow online ordering if approved.",
    "Online ordering is allowed except on weekends. No online orders on weekends.",
    "Deadline January 10. Launch on 10 January.",
    "Budget $10k. Budget $10,000.",
    "At least 5 pages. At most 10 pages.",
    "Online ordering is optional. No online orders.",
])
def test_compatible(source):
    result = analyse(source, None)
    assert result.metrics.contradictory == 0
    assert any(len(r.evidence) >= 2 for r in result.requirements) or "optional" in source


@pytest.mark.parametrize("source, status, count", [
    ("Initially I wanted ordering, but I changed my mind. Do not include online ordering.", "Excluded", 2),
    ("No online orders. Correction: include online ordering.", "Confirmed", 2),
    ("Online ordering is forbidden.", "Excluded", 1),
    ("ఆన్‌లైన్ ఆర్డర్లు వద్దు.", "Excluded", 1),
])
def test_current_decision(source, status, count):
    result = analyse(source, None)
    item = next(r for r in result.requirements if r.id == "r_ordering")
    assert item.status == status and len(item.evidence) == count
    assert not result.metrics.contradictory
    if count > 1:
        assert "revised" in item.explanation and item.evidence[-1].quote == item.interpretation


@pytest.mark.parametrize("mode", ["positive", "negative", "combined", "aliases", "invalid"])
def test_model_variants(mode):
    a, b = ORIGINAL[:22], ORIGINAL[27:]
    claims = {
        "positive": [decision("ordering", "Confirmed", [a], deliverable=True)],
        "negative": [decision("ordering", "Excluded", [b])],
        "combined": [decision("ordering", "Contradictory", [a, b])],
        "aliases": [decision("online_orders", "Excluded", [b]), decision("ordering", "Confirmed", [a])],
        "invalid": [decision("ordering", "Contradictory", [a, "fabricated"])],
    }[mode]
    provider = Mock(name="model")
    provider.name = "model"
    provider.extract.return_value = Extraction(language="English", domain="website", interpretation="Ordering agreed",
        claims=claims + [decision("new_idea", "Optional", [], meaning="Explore")])
    result = analyse(ORIGINAL, provider)
    assert result.metrics.contradictory == 1 and "Ordering agreed" not in result.brief
    assert result.exploratory_suggestions and "Explore" not in result.brief
    assert "Online ordering" not in result.deliverables
    assert "r_ordering" not in result.suppressed_irrelevant


def test_provider_only_synonyms_reversed_and_unsupported_claim():
    provider = Mock()
    provider.name = "test"
    source = "Allow PDF downloads. Document exports are forbidden."
    provider.extract.return_value = Extraction(
        language="English", domain="other", interpretation="Downloads agreed",
        claims=[
            decision("pdf_export", "Excluded", ["Document exports are forbidden"]),
            decision("pdf_export", "Confirmed", ["Allow PDF downloads"], deliverable=True),
            decision("pdf_export", "Excluded", ["Never export files"]),
        ],
    )
    result = analyse(source, provider)
    item = next(r for r in result.requirements if r.id == "r_pdf_export")
    assert item.status == "Contradictory"
    assert [s.quote for s in item.evidence] == ["Allow PDF downloads", "Document exports are forbidden"]
    assert item.title not in result.deliverables and "Never export" not in result.brief

