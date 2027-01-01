"""Optional API integration using real Postgres WASM, with a small PostgREST transport adapter."""

import json
import os
import subprocess
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.v1.auth import _get_gateway
from app.main import app

pytestmark = pytest.mark.skipif(not os.getenv("PGDIR"), reason="Requires isolated PGlite installation")


class Bridge:
    def __init__(self):
        self.process = subprocess.Popen(
            ["node", str(Path(__file__).with_name("postgres.cjs")), "--bridge"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            encoding="utf8",
        )
        while True:
            line = self.process.stdout.readline()
            assert line
            if line.strip() == "READY":
                break

    def query(self, sql, params):
        self.process.stdin.write(json.dumps([sql, params]) + "\n")
        self.process.stdin.flush()
        result = json.loads(self.process.stdout.readline())
        assert "error" not in result, result
        return result["rows"]

    def table(self, name):
        return Table(self, name)

    def rpc(self, name, params):
        args = [json.dumps(x) if isinstance(x, (dict, list)) else x for x in params.values()]
        placeholders = ",".join(f"{k}=>${i + 1}" for i, k in enumerate(params))
        return SimpleNamespace(
            execute=lambda: SimpleNamespace(
                data=self.query(f"select public.{name}({placeholders}) result", args)[0]["result"]
            )
        )


class Table:
    def __init__(self, db, name):
        self.db = db
        self.name = name
        self.filters = []
        self.params = []
        self.ordering = ""
        self.fields = "*"
        self.values = None

    def insert(self, values):
        self.values = values
        return self

    def select(self, fields):
        self.fields = fields
        return self

    def eq(self, key, val):
        return self.condition(key, "=", val)

    def in_(self, key, values):
        start = len(self.params) + 1
        self.params.extend(values)
        self.filters.append(
            key + " in (" + ",".join("$" + str(i) for i in range(start, start + len(values))) + ")"
        )
        return self

    def gt(self, key, val):
        return self.condition(key, ">", val)

    def condition(self, key, op, val):
        self.params.append(val)
        self.filters.append(f"{key}{op}${len(self.params)}")
        return self

    def order(self, key, desc=False):
        self.ordering = " order by " + key + (" desc" if desc else "")
        return self

    def limit(self, n):
        self.ordering += " limit " + str(n)
        return self

    def execute(self):
        if self.values:
            args = list(self.values.values())
            cols = ",".join(self.values)
            ph = ",".join(f"${i + 1}" for i in range(len(args)))
            sql = f"insert into public.{self.name} ({cols}) values ({ph}) returning *"
        else:
            args = self.params
            sql = (
                f"select {self.fields} from public.{self.name} where "
                + " and ".join(self.filters)
                + self.ordering
            )
        return SimpleNamespace(data=self.db.query(sql, args))


@pytest.fixture
def isolated():
    db = Bridge()
    app.dependency_overrides[_get_gateway] = lambda: db
    try:
        yield db
    finally:
        app.dependency_overrides.pop(_get_gateway)
        db.process.stdin.close()
        db.process.wait(timeout=10)


def test_guest_to_review(isolated):
    guest = TestClient(app, base_url="http://localhost", client=("192.0.2.1", 42000))
    other = TestClient(app, client=("192.0.2.2", 42001))

    def call(method, path, body=None):
        res = guest.request(method, "/api/v1" + path, json=body)
        assert res.is_success, (res.status_code, res.text[:250])
        return res.json()

    session = call("POST", "/auth/guest")
    guest.headers.update({"X-CSRF-Token": session["csrf_token"]})
    p = call(
        "POST",
        "/guest/project",
        {
            "name": "Shop",
            "original_request": "A bakery website. Enable online ordering. Do not accept orders.",
        },
    )
    root = "/projects/" + p["id"]

    def post(path, body):
        return call("POST", root + path, body)

    preview = post("/reviews", {"mode": "rules"})
    assert preview["analysis"]["metrics"]["contradictory"]
    v1 = post("/reviews/" + preview["review_id"] + "/apply", {})
    assert v1["version_number"] == 1
    q = post("/questionnaires", {})
    ordering = next(item for item in q["draft"] if item["requirement"] == "r_ordering")
    assert ordering["type"] == "text"
    path = "/questionnaires/" + q["id"]
    q = call("PUT", root + path, {"updated_at": q["updated_at"], "questions": [ordering]})
    share = post(path + "/publish", {"updated_at": q["updated_at"]})
    token = share["url"].split("#token=")[1]
    opened = other.post("/api/v1/portal/open", json={"token": token}).json()
    assert "project_id" not in opened
    answer = dict(question_canonical_id=ordering["id"], custom_answer_text="No online ordering.")
    request = dict(token=token, revision_id=opened["revision_id"], answers=[answer])
    receipt = other.post("/api/v1/portal/submit", json=request)
    assert receipt.status_code == 201
    assert other.post("/api/v1/portal/submit", json=request).status_code == 410
    second = post("/reviews", {"mode": "rules", "submission_id": receipt.json()["receipt_id"]})
    assert second["analysis"]["metrics"]["contradictory"] == 0
    assert second["analysis"]["exclusions"]
    route = "/reviews/" + second["review_id"] + "/apply"
    v2 = post(route, {})
    assert post(route, {})["id"] == v2["id"]
    diff = call("GET", root + "/compare?before=1&after=2")
    assert diff["metrics"]["contradictory"] == -1
    assert any(item["resolved"] for item in diff["changes"])
    from datetime import datetime

    preserved = call("GET", root + "/versions/1")
    assert datetime.fromisoformat(preserved.pop("created_at")) == datetime.fromisoformat(v1.pop("created_at"))
    assert preserved == v1
    assert "r_ordering" in post("/play", {})["excluded"]
    call("PUT", root + "/resources", dict(name="Logo", owner_role="client", is_required=True))
    call("PUT", root + "/brief", dict(acceptance=["Review menu"]))
    export = call("GET", root + "/export")
    assert export["readiness"]["pending_resources"] == ["Logo"]
    assert export["freelancer_edits"]["acceptance"] == ["Review menu"]
    assert export["suggested_acceptance"] == ["Review menu"]
    assert any(row["answers"] for row in export["traceability"])


def test_two_sided_http(isolated, monkeypatch):
    from app.api.v1 import alignment
    from app.core.config import Settings, get_settings
    from app.core.security import (
        AuthenticatedUser,
        get_current_freelancer,
        get_optional_freelancer,
    )
    from app.main import app

    uid = str(uuid4())
    isolated.query("reset role", [])
    isolated.query(
        "insert into auth.users(id,email,email_confirmed_at) values($1,'tester@example.org',now())", [uid]
    )
    isolated.query("set role service_role", [])
    actor = AuthenticatedUser(id=uid, email="tester@example.org")
    owner = TestClient(app)
    browser = TestClient(app)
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

    monkeypatch.setattr(alignment.smtplib, "SMTP_SSL", Mail)
    cfg = Settings(_env_file=None, smtp_host="test.invalid", smtp_sender="sender@example.org")
    if os.getenv("BR_LIVE_AI"):
        cfg.gemini_api_key = get_settings().gemini_api_key
        cfg.gemini_model = get_settings().gemini_model
    app.dependency_overrides[get_settings] = lambda: cfg
    app.dependency_overrides[get_current_freelancer] = lambda: actor
    app.dependency_overrides[get_optional_freelancer] = lambda: actor
    try:
        cid = owner.post("/api/v1/clients", json={"name": "Shop", "email": "client@example.org"}).json()["id"]
        p = owner.post(
            f"/api/v1/clients/{cid}/projects",
            json={"name": "Order", "original_request": "Build a bakery website."},
        ).json()
        base = "/api/v1/projects/" + p["id"]
        preview = owner.post(base + "/reviews", json={"mode": "rules"}).json()
        v = owner.post(base + "/reviews/" + preview["review_id"] + "/apply").json()
        res = owner.post(base + "/alignment/invite")
        assert res.status_code == 200
        token = messages[0].get_body(preferencelist=("plain",)).get_content().split("#token=")[1].strip()
        assert "#token=" + token in messages[0].get_body(preferencelist=("html",)).get_content()
        assert token not in res.text
        access = browser.post("/api/v1/portal/alignment/open", json={"token": token}).json()
        assert access["version"] == v["id"]
        decision = access["decisions"][0]["id"]

        def act(client, action, text="", revision=0):
            data = dict(action=action, text=text, revision=revision, decision=decision, version=v["id"])
            if client:
                return browser.post("/api/v1/portal/alignment", json=dict(data, token=token))
            return owner.post(base + "/alignment", json=data)

        assert act(False, "interpret", "Collection").json()["state"] == "waiting"
        assert "Collection" not in act(True, "read").text
        revealed = act(True, "interpret", "Delivery").json()
        assert revealed["state"] == "review"
        assert revealed["review"]["wording_matches"] is False
        assert revealed["review"]["client_evidence"] == "Delivery"
        assert revealed["review"]["requires_consent"]
        if os.getenv("BR_LIVE_AI"):
            advice = act(False, "explain").json()
            assert advice["advisory"]["comparison"] == "mismatch"
            assert advice["advisory"]["clarification"].strip()
            assert advice["state"] == "review" and advice["revision"] == 0
        assert act(True, "propose", "Pickup").json()["revision"] == 1
        assert act(False, "accept", revision=1).json()["state"] == "pending"
        assert act(True, "accept", revision=1).json()["state"] == "agreed"
        revised = act(False, "propose", "Delivery", 1).json()
        assert revised["state"] == "pending"
        assert not revised["freelancer_accepted"] and not revised["client_accepted"]
        # The local bridge surfaces SQL exceptions directly, without PostgREST.
        with pytest.raises(AssertionError, match="Invalid approval"):
            act(True, "accept", revision=1)
        assert act(True, "reject", revision=2).json()["state"] == "rejected"
        assert act(True, "propose", "Pickup at store", 2).json()["revision"] == 3
        assert act(True, "accept", revision=3).json()["state"] == "pending"
        assert act(False, "accept", revision=3).json()["state"] == "agreed"
        snap = owner.post(base + "/agreements/snapshot")
        assert snap.status_code == 200
        assert snap.json()["context"]["agreements"][decision]["text"] == "Pickup at store"
        assert act(True, "read").status_code == 410
    finally:
        for dep in (get_settings, get_current_freelancer, get_optional_freelancer):
            app.dependency_overrides.pop(dep, None)


@pytest.mark.skipif(not os.getenv("BR_LIVE_AI"), reason="Opt in to live Gemini")
def test_live_telugu_roundtrip(isolated):
    guest = TestClient(app, base_url="http://localhost", client=("192.0.2.3", 42002))
    client = TestClient(app, client=("192.0.2.4", 42003))
    session = guest.post("/api/v1/auth/guest").json()
    guest.headers.update({"X-CSRF-Token": session["csrf_token"]})
    p = guest.post(
        "/api/v1/guest/project", json={"name": "Bakery", "original_request": "నాకు బేకరీ వెబ్‌సైట్ కావాలి. బడ్జెట్ ₹50000."}
    ).json()
    root = "/api/v1/projects/" + p["id"]

    def post(path, body):
        res = guest.post(root + path, json=body)
        assert res.is_success, res.text[:180]
        return res.json()

    initial = post("/reviews", {})
    assert initial["analysis"]["mode"] == "gemini"
    post("/reviews/" + initial["review_id"] + "/apply", {})
    draft = post("/questionnaires", {})
    url = "/questionnaires/" + draft["id"]
    for lang in ["te", "hi", "mr", "kn"]:
        out = post(url + "/translate?language=" + lang, {})
        for original, translated in zip(draft["draft"], out["questions"], strict=True):
            assert original["id"] == translated["id"]
            assert original["when"] == translated["when"]
            assert original["options"] == [o["value"] for o in translated["options"]]
    link = post(url + "/publish", dict(updated_at=draft["updated_at"]))
    answers = []
    for q in draft["draft"]:
        if not q["when"]:
            answers.append(dict(question_canonical_id=q["id"], selected_option_values=["__unsure__"]))
    prompt = next(
        q
        for q in draft["draft"]
        if not q["when"] and q["type"] in ("radio", "select", "checkbox", "text", "long")
    )
    target = next(a for a in answers if a["question_canonical_id"] == prompt["id"])
    target.update(
        selected_option_values=["__other__"] if prompt["options"] else [],
        custom_answer_text="కేకుల మెనూ చూపించాలి.",
    )
    res = client.post(
        "/api/v1/portal/submit",
        json=dict(
            token=link["url"].split("#token=")[1],
            revision_id=link["link"]["revision_id"],
            language="te",
            answers=answers,
        ),
    )
    assert res.status_code == 201
    preview = post("/reviews", dict(submission_id=res.json()["receipt_id"]))
    assert target["custom_answer_text"] in preview["analysis"]["source"]
    assert post("/reviews/" + preview["review_id"] + "/apply", {})["version_number"] == 2
