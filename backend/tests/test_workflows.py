from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api.v1.history import readiness
from app.core.limits import Limits
from app.main import app
from app.schemas.analysis import Question
from app.services.analysis import analyse
from app.services.journey import changes, journey
from app.services.portal import (
    OTHER,
    UNSURE,
    Answer,
    Translation,
    present,
    validate_answers,
    validate_questions,
)


def question(id="kind", kind="radio", options=None, **kw):
    return Question(
        id=id,
        requirement="r_" + id,
        label="Choose " + id,
        type=kind,
        options=["Yes", "No"] if options is None else options,
        required=True,
        priority="High",
        category="Choice",
        **kw,
    )


def answer(id="kind", values=None, text=""):
    return Answer(question_canonical_id=id, selected_option_values=values or [], custom_answer_text=text)


def test_visibility_and_replays():
    child = question("delivery", "date", [], when={"id": "kind", "value": "Yes"})
    qs = [question(), child]
    yes = answer(values=["Yes"])
    no = answer(values=["No"])
    valid = answer("delivery", text="2028-02-29")
    validate_answers(qs, [no])
    validate_answers(qs, [yes, valid])
    validate_answers(qs, [answer(values=[UNSURE])])
    validate_answers(qs, [answer(values=[OTHER], text="సమాధానం")])
    for invalid in (
        [yes],
        [yes, yes],
        [no, valid],
        [yes, answer("delivery", text="2027-02-29")],
        [answer(values=["bad"])],
        [answer(values=["Yes", "No"])],
        [answer(values=[OTHER])],
        [answer("unknown", ["Yes"])],
        [answer(values=[UNSURE], text="bad")],
    ):
        with pytest.raises(HTTPException):
            validate_answers(qs, invalid)
    with pytest.raises(HTTPException):
        validate_questions(qs[::-1])


@pytest.mark.parametrize("kind", ["text", "long", "date", "number", "checkbox", "select", "radio"])
def test_types(kind):
    choice = kind in ("checkbox", "select", "radio")
    q = question(kind=kind, options=["Yes", "No"] if choice else [])
    value = "2027-01-01" if kind == "date" else "12.50"
    validate_answers([q], [answer(values=["Yes"]) if choice else answer(text=value)])
    with pytest.raises(HTTPException):
        validate_answers([q], [answer(text="bad") if choice else answer(values=["Yes"])])


@pytest.mark.parametrize("locale", ["te", "hi", "mr", "kn"])
def test_presentation_only(locale, monkeypatch):
    marker = {"en": "", "te": "తెలుగు", "hi": "हिन्दी", "mr": "मराठी", "kn": "ಕನ್ನಡ"}[locale]
    monkeypatch.setattr(
        "app.services.portal.structured",
        lambda s, i, data, m: Translation(strings=[x.replace("|", "|" + marker, 1) for x in reversed(data)]),
    )
    q = question()
    child = question("payment", when={"id": "kind", "value": "Yes"})
    result = present({"title": "Test", "questions": [q.model_dump(), child.model_dump()]}, locale, None)
    assert result["questions"][1]["when"] == {"id": "kind", "value": "Yes"}
    assert result["questions"][0]["options"][0] == {"value": "Yes", "label": marker + "Yes"}


@pytest.mark.parametrize(
    "source,actor",
    [
        ("We want a bakery website. Maybe online ordering.", "Customer"),
        ("We need a hospital appointment application for patients to book appointments.", "Patient"),
        ("Build an employee attendance application with check-in.", "Employee"),
    ],
)
def test_projection(source, actor):
    a = analyse(source, None).model_dump()
    saved = deepcopy(a)
    graph = journey(a, choose={"r_ordering": "Yes"})
    assert graph["actors"][0]["id"] == actor
    ids = {n["id"] for n in graph["nodes"]}
    assert all(x["source"] in ids and x["target"] in ids for x in graph["edges"])
    assert all(n.get("requirement") in {f["id"] for f in a["requirements"]} for n in graph["nodes"][:-1])
    assert a == saved


def test_exclusion_and_pause():
    graph = journey(analyse("Bakery website. No online ordering.", None).model_dump())
    assert "r_ordering" in graph["excluded"]
    assert all(x.get("requirement") != "r_ordering" for x in graph["nodes"])
    a = analyse("We need a bakery website.", None).model_dump()
    graph = journey(a)
    assert any(n.get("pause") for n in graph["nodes"])
    assert changes(a["requirements"], a["requirements"]) == []


def test_readiness():
    m = dict(ready_for_development=True, blocking=0, contradictory=0)
    assert readiness(m, [dict(is_required=False)], [], [], [])["ready"]
    assert not readiness(m, [], [], [dict(id=1, decision="A")], [])["ready"]
    assert not readiness({**m, "contradictory": 1}, [], [], [], [])["ready"]


def test_limits_and_unauthorized():
    limits = Limits(None)
    assert limits.admit("a", 1) and not limits.admit("a", 1)
    c = TestClient(app)
    assert c.get("/api/v1/clients").status_code == 401
    assert c.get("/api/v1/projects/" + str(uuid4())).status_code == 401
    assert c.post("/api/v1/portal/open", json={"token": "secret"}).status_code == 422
    assert "secret" not in c.post("/api/v1/portal/open", json={"token": "secret"}).text
    assert c.post("/api/v1/analysis", content="x" * 300000).status_code == 413
    c.cookies.set("briefready_guest", "test")
    assert c.post("/api/v1/guest/project", json={"name": "X", "original_request": "Site"}).status_code == 403


def test_translation_script_contamination():
    from app.services.portal import valid_script

    assert not valid_script("Is this required?", "అవసరமா?", "te")
    assert not valid_script("Is this required?", "అవసరం ಬೇಕೆ?", "te")
    assert valid_script("Does தமிழ் Studio use UPI?", "தமிழ் Studio UPI వాడుతుందా?", "te")
    assert not valid_script("Explain how this works", "Explain how this works", "kn")
