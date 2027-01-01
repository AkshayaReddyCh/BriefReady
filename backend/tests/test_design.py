"""Real local SQL through the existing PostgREST adapter. No external delivery."""

import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.design import Preferences
from app.core.config import Settings, get_settings
from app.core.security import (
    AuthenticatedUser,
    get_current_freelancer,
    get_optional_freelancer,
)
from app.main import app
from app.services import design
from tests import test_postgres_flow

isolated = test_postgres_flow.isolated
pg = pytest.mark.skipif(not os.getenv("PGDIR"), reason="Requires isolated PGlite")


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc",
        "javascript:alert(1)",
        "https:///bad",
        "https://a:b@test.org",
        "http://",
        "https://test.org/ bad",
        "ftp://example.org",
    ],
)
def test_invalid_reference_url(url):
    with pytest.raises(ValidationError):
        Preferences(token="x" * 43, revision_id=uuid4(), choice="none", urls=[url])


def test_pending_assets():
    rows = TestClient(app).get("/api/v1/design/references").json()["references"]
    assert len({r["id"] for r in rows}) == len(rows)
    assert all(
        r["desktop"] and r["source"] and r["license"] for r in rows if r["available"]
    )
    assert all(not r["desktop"] for r in rows if not r["available"])


@pytest.mark.parametrize("choice", ["none", "undecided", "recommend", "selected"])
def test_simple_preferences(choice):
    refs = [{"id": "quiet-form", "version": 1}] if choice == "selected" else []
    response = Preferences(
        token="a" * 43, revision_id=uuid4(), choice=choice, references=refs
    )
    assert response.choice == choice and not response.liked


def test_public_contract_rejects_owner_fields():
    api = TestClient(app)
    assert (
        api.post(
            "/api/v1/portal/design/approval",
            json={
                "token": "a" * 43,
                "action": "approve",
                "revision": 1,
                "side": "freelancer",
            },
        ).status_code
        == 422
    )
    assert (
        api.post(
            "/api/v1/projects", json={"name": "New", "original_request": "Build a site"}
        ).status_code
        == 401
    )
    assert (
        api.post("/api/v1/questionnaires/translate?language=en", json={}).status_code
        == 401
    )


@pytest.fixture
def assets(monkeypatch):
    # Synthetic manifest solely for ranking and frozen-offer logic, never a live asset claim.
    rows = [
        dict(r, available=True, desktop=r["asset_id"], source="fixture", license="test")
        for r in design.CATALOGUE
    ]
    monkeypatch.setattr(design, "CATALOGUE", rows)
    monkeypatch.setattr(design, "VERIFIED_ASSETS", {r["asset_id"] for r in rows})
    return [{"id": r["id"], "version": 1} for r in rows]


@pytest.mark.parametrize(
    "profile,category",
    [
        ("bakery_website", "business"),
        ("healthcare_booking", "healthcare"),
        ("ecommerce_website", "ecommerce"),
        ("hr_enterprise", "application"),
        ("portfolio_website", "portfolio"),
    ],
)
def test_ranking(assets, profile, category):
    analysis = {"domain_profile": profile, "source": "Warm and friendly. Avoid luxury."}
    response = design.recommend(analysis)
    assert response == design.recommend(analysis)
    assert category in response["references"][0]["categories"]
    assert len({r["tags"][0] for r in response["references"]}) >= 4
    assert all("Luxury" not in r["tags"][0] for r in response["references"])
    assert design.recommend({})["fallback"]


def guest_session():
    session = TestClient(app, base_url="http://localhost", client=("192.0.2.41", 42041))
    data = session.post("/api/v1/auth/guest").json()
    session.headers.update({"X-CSRF-Token": data["csrf_token"]})
    return session


def prepare(owner, base):
    review = owner.post(base + "/reviews", json={"mode": "rules"}).json()
    assert owner.post(base + "/reviews/" + review["review_id"] + "/apply").is_success
    draft = owner.post(base + "/questionnaires", json={}).json()
    return owner.post(
        base + "/questionnaires/" + draft["id"] + "/publish",
        json={"updated_at": draft["updated_at"]},
    ).json()


@pg
def test_guest_round(isolated, assets, monkeypatch):
    guest = guest_session()
    p = guest.post(
        "/api/v1/guest/project",
        json={"name": "Shop", "original_request": "Bakery website."},
    ).json()
    base = "/api/v1/projects/" + p["id"]
    share = prepare(guest, base)
    root = base + "/design"
    public = TestClient(app, client=("192.0.2.42", 42042))
    portal = "/api/v1/portal/design/"
    auth = {"token": share["url"].split("#token=")[1]}
    assert guest.get(root + "/recommendations").json()["category"] == "business"
    assert guest_session().get(root).status_code == 404
    for invalid in ["Bearer invalid", "Basic invalid", ""]:
        assert guest.get(root, headers={"Authorization": invalid}).status_code == 401
    assert (
        guest.post(
            root, json={"action": "skip", "version": 1}, headers={"X-CSRF-Token": "bad"}
        ).status_code
        == 403
    )
    offer = {
        "version": 1,
        "action": "offer",
        "link_id": share["link"]["id"],
        "references": assets[:2],
    }
    assert (
        guest.post(
            root, json={**offer, "references": [{"id": "unknown", "version": 1}]}
        ).status_code
        == 422
    )
    assert guest.post(root, json=offer).json()["status"] == "awaiting_preferences"
    assert guest.post(root, json=offer).status_code == 409
    data = public.post(portal + "open", json=auth).json()
    assert set(data) == {"offered", "preferences", "revision_id"}
    pref = dict(
        **auth,
        revision_id=data["revision_id"],
        choice="selected",
        references=assets[:2],
        liked=["Navigation"],
        disliked=["Small labels"],
        changes="Larger labels",
        comments="Keep the gallery",
        urls=["https://example.org/sample"],
    )
    for invalid in [[], assets[2:3], assets[:1] * 2, [dict(assets[0], version=2)]]:
        assert (
            public.post(
                portal + "preferences", json={**pref, "references": invalid}
            ).status_code
            == 422
        )
    assert public.post(portal + "preferences", json=pref).is_success
    assert public.post(portal + "preferences", json=pref).status_code == 409
    assert (
        public.post(portal + "open", json=auth).json()["preferences"]["comments"]
        == pref["comments"]
    )
    monkeypatch.setattr(design, "CATALOGUE", [])
    assert guest.get(root).json()["offered"] == data["offered"]
    proposal = dict(
        action="propose",
        version=1,
        revision=0,
        direction="Use gallery",
        references=assets[:1],
        feasibility="Private note",
    )
    assert guest.post(root, json=proposal).json()["revision"] == 1
    assert guest.post(root, json=proposal).status_code == 409
    approval = dict(action="approve", version=1, revision=1)
    assert guest.post(root, json=approval).json()["status"] == "one_approved"
    assert guest.post(root, json=approval).status_code == 409
    pending = guest.get(base + "/export").json()
    assert (
        not pending["readiness"]["ready"] and not pending["approved_visual_direction"]
    )
    assert (
        public.post(portal + "approval", json={**auth, "action": "read"}).status_code
        == 404
    )
    # Capture only the local test transport. The token, gateway and database logic are real.
    messages = []

    class Mail:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def send_message(self, msg):
            messages.append(msg)

    monkeypatch.setattr("app.api.v1.design.smtplib.SMTP_SSL", Mail)
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, smtp_host="local.invalid", smtp_sender="test@example.org"
    )

    def invite(revision):
        res = guest.post(
            root + "/invite",
            json={
                "version": 1,
                "revision": revision,
                "recipient": "client@example.org",
            },
        )
        assert res.is_success
        token = messages[-1].get_content().split("#token=")[1].strip()
        assert token not in res.text
        return {"token": token}

    try:
        client = invite(1)
        read = public.post(portal + "approval", json={**client, "action": "read"})
        assert "Private note" not in read.text and "history" not in read.json()
        assert (
            public.post(
                portal + "approval", json={**client, "action": "approve", "revision": 1}
            ).json()["status"]
            == "agreed"
        )
        export = guest.get(base + "/export").json()
        assert export["approved_visual_direction"]["direction"] == proposal["direction"]
        assert export["design"]["preferences"]["references"] == assets[:2]
        revised = guest.post(
            root, json=dict(proposal, revision=1, direction="Revise")
        ).json()
        assert (
            revised["proposal"]["votes"] == {}
            and len(revised["history"][0]["votes"]) == 2
        )
        assert not guest.get(base + "/export").json()["approved_visual_direction"]
        assert (
            public.post(
                portal + "approval", json={**client, "action": "read"}
            ).status_code
            == 404
        )
        client = invite(2)
        assert guest.post(
            root, json={"action": "revoke", "version": 1, "revision": 2}
        ).is_success
        assert (
            public.post(
                portal + "approval", json={**client, "action": "read"}
            ).status_code
            == 404
        )
        client = invite(2)
        assert (
            public.post(
                portal + "approval",
                json={
                    **client,
                    "action": "reject",
                    "revision": 2,
                    "reason": "Change layout",
                },
            ).json()["status"]
            == "rejected"
        )
        assert guest.post(root, json=dict(approval, revision=2)).status_code == 409
    finally:
        app.dependency_overrides.pop(get_settings, None)
    assert (
        isolated.query(
            "select count(*)::int n from notifications where event_type='design_preferences'",
            [],
        )[0]["n"]
        == 1
    )
    review = guest.post(
        base + "/reviews", json={"mode": "rules", "clarification": "No online orders."}
    ).json()
    assert guest.post(base + "/reviews/" + review["review_id"] + "/apply").is_success
    assert guest.get(root).json()["status"] == "review_required"
    assert guest.get(root + "?version=1").json()["status"] == "rejected"
    carried = guest.post(root, json={"action": "reuse", "version": 2}).json()
    assert carried["preferences"] == export["design"]["preferences"]
    assert carried["revision"] == 0 and carried["proposal"] is None
    assert public.post(portal + "open", json=auth).status_code == 410


@pg
def test_account_without_guest(isolated):
    uid, other = str(uuid4()), str(uuid4())
    isolated.query("reset role", [])
    for key in (uid, other):
        isolated.query(
            "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
            [key, key + "@example.org"],
        )
    isolated.query("set role service_role", [])
    account = TestClient(app, client=("192.0.2.43", 42043))
    assert account.get("/api/v1/guest/project?optional=true").json() is None
    actor = AuthenticatedUser(id=uid, email=uid + "@example.org")
    app.dependency_overrides[get_current_freelancer] = lambda: actor
    app.dependency_overrides[get_optional_freelancer] = lambda: actor
    try:
        p = account.post(
            "/api/v1/projects",
            json={"name": "Account", "original_request": "Bakery website."},
        ).json()
        base = "/api/v1/projects/" + p["id"]
        assert not p["guest_session_id"] and not p["client_id"]
        share = prepare(account, base)
        account.cookies.set("briefready_guest", "expired")
        assert account.post(base + "/play", json={}).json()["version"] == 1
        draft = account.post(base + "/questionnaires", json={}).json()
        assert account.post(
            "/api/v1/questionnaires/translate?language=en",
            json={"questions": draft["draft"]},
        ).is_success
        root = base + "/design"
        assert account.put(
            base + "/brief", json={"acceptance": ["Readable menu"]}
        ).is_success
        assert account.put(base + "/brief", json={"summary": "New text"}).json()[
            "acceptance"
        ] == ["Readable menu"]
        assert account.post(
            root, json={"action": "offer", "version": 1, "link_id": share["link"]["id"]}
        ).is_success
        dashboard = account.get("/api/v1/dashboard").json()
        assert dashboard["visual_pending"] == 1
        assert dashboard["recent"][0]["visual_status"] == "awaiting_preferences"
        token = share["url"].split("#token=")[1]
        assert account.delete(base + "/links/" + share["link"]["id"]).is_success
        assert (
            TestClient(app)
            .post("/api/v1/portal/design/open", json={"token": token})
            .status_code
            == 410
        )
        renewed = account.post(
            base + "/questionnaires/" + draft["id"] + "/publish",
            json={"updated_at": draft["updated_at"]},
        ).json()
        assert account.post(
            root,
            json={"action": "offer", "version": 1, "link_id": renewed["link"]["id"]},
        ).is_success
        token = renewed["url"].split("#token=")[1]
        assert (
            TestClient(app)
            .post(
                "/api/v1/portal/design/preferences",
                json={
                    "token": token,
                    "revision_id": renewed["link"]["revision_id"],
                    "choice": "undecided",
                },
            )
            .is_success
        )
        new = account.post(
            base + "/reviews", json={"mode": "rules", "clarification": "No ordering."}
        ).json()
        assert account.post(base + "/reviews/" + new["review_id"] + "/apply").is_success
        assert (
            account.post(root, json={"action": "skip", "version": 2}).json()["status"]
            == "not_applicable"
        )
        actor = AuthenticatedUser(id=other, email=other + "@example.org")
        assert account.get("/api/v1/dashboard").json()["visual_pending"] == 0
        assert account.get(root).status_code == 404
        assert account.get(base + "/export").status_code == 404
    finally:
        for dep in (get_current_freelancer, get_optional_freelancer):
            app.dependency_overrides.pop(dep, None)
