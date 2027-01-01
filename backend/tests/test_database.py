"""Unit and mocked-database tests for Stage 4A database & security foundation.

Note: These tests use an in-memory mocked SupabaseGateway (no live Postgres
container or live Supabase RLS evaluation is performed here).
"""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
import jwt
import pytest

from app.core.config import Settings, get_settings
from app.core.security import generate_opaque_token, hash_token, verify_supabase_jwt
from app.database.client import ConflictError, DatabaseUnavailableError, OwnershipError, SupabaseGateway
from app.database.repositories import (
    GuestSessionRepository,
    ProjectRepository,
    QuestionnaireRepository,
    VersionAndAlignmentRepository,
)
from app.main import app

client = TestClient(app)


class _FakeQuery:
    def __init__(self, store: dict[str, list[dict]], table: str):
        self._store = store
        self._table = table
        self._op = "select"
        self._filters: list[tuple[str, object]] = []
        self._payload = None
        self._limit: int | None = None

    def select(self, *_args):
        self._op = "select"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def eq(self, col: str, val: object):
        self._filters.append((col, val))
        return self

    def order(self, *_args):
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def _matches(self, row: dict) -> bool:
        return all(row.get(k) == v for k, v in self._filters)

    def execute(self):
        rows = self._store.setdefault(self._table, [])
        if self._op == "select":
            matched = [dict(r) for r in rows if self._matches(r)]
            if self._limit is not None:
                matched = matched[: self._limit]
            return SimpleNamespace(data=matched)
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                row = dict(item)
                row.setdefault("id", str(uuid4()))
                rows.append(row)
                inserted.append(dict(row))
            return SimpleNamespace(data=inserted)
        if self._op == "update":
            updated = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)
        return SimpleNamespace(data=[])


class FakeGateway(SupabaseGateway):
    def __init__(self):
        super().__init__(Settings(supabase_url="https://example.supabase.co", supabase_secret_key="test-secret"))
        self.store: dict[str, list[dict]] = {}
        self.rpc_calls: list[tuple[str, dict]] = []

    def table(self, name: str):
        return _FakeQuery(self.store, name)

    def rpc(self, fn_name: str, params: dict):
        self.rpc_calls.append((fn_name, params))
        if fn_name == "submit_client_questionnaire":
            sub_id = str(uuid4())
            for link in self.store.get("questionnaire_share_links", []):
                if link["token_digest"] == params["p_token_digest"]:
                    link["status"] = "Client Updated"
            self.store.setdefault("client_submissions", []).append({"id": sub_id, **params})
            return SimpleNamespace(execute=lambda: SimpleNamespace(data=sub_id))
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=0))


# 1. Database configuration & readiness without credentials
def test_database_config_and_readiness_when_unconfigured() -> None:
    s = Settings(_env_file=None, supabase_url="", supabase_secret_key="")
    assert s.guest_ttl_hours == 72
    assert s.supabase_configured is False

    app.dependency_overrides[get_settings] = lambda: s
    try:
        res = client.get("/api/v1/db/ready")
        assert res.status_code == 503
        assert res.json()["status"] == "not_configured"
        # /health and /api/v1/analysis?mode=rules remain functional
        assert client.get("/health").status_code == 200
        assert client.post("/api/v1/analysis?mode=rules", json={"source": "We need a bakery website."}).status_code == 200
    finally:
        app.dependency_overrides.clear()

    with pytest.raises(DatabaseUnavailableError):
        SupabaseGateway(s).client()


# 2. Mocked Supabase readiness when configured
def test_mocked_database_readiness_success_and_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    s = Settings(supabase_url="https://example.supabase.co", supabase_secret_key="secret")
    gw = SupabaseGateway(s)
    monkeypatch.setattr(gw, "table", lambda _name: SimpleNamespace(select=lambda *_a: SimpleNamespace(limit=lambda _n: SimpleNamespace(execute=lambda: SimpleNamespace(data=[])))))
    ok = gw.check_readiness()
    assert ok.configured is True
    assert ok.reachable is True
    assert ok.status == "ready"

    monkeypatch.setattr(gw, "table", lambda _name: (_ for _ in ()).throw(RuntimeError("network down")))
    fail = gw.check_readiness()
    assert fail.configured is True
    assert fail.reachable is False
    assert fail.status == "unavailable"


# 3. JWT authentication verification (HS256 + modern ES256 JWKS + exp required)
def test_supabase_jwt_verification(monkeypatch: pytest.MonkeyPatch) -> None:
    from cryptography.hazmat.primitives.asymmetric import ec
    import app.core.security as sec

    s = Settings(_env_file=None, supabase_url="https://example.supabase.co", supabase_jwt_secret="super-secret-jwt-key-32-bytes-long")
    valid_token = jwt.encode(
        {
            "sub": "user-123",
            "email": "dev@example.com",
            "iss": "https://example.supabase.co/auth/v1", "role": "authenticated", "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        s.supabase_jwt_secret,
        algorithm="HS256",
    )
    user = verify_supabase_jwt(valid_token, s)
    assert user.id == "user-123"
    assert user.email == "dev@example.com"

    # Modern asymmetric ES256 (matching live Supabase project JWKS)
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    es_token = jwt.encode(
        {
            "sub": "es-user-456",
            "email": "es@example.com",
            "iss": "https://example.supabase.co/auth/v1", "role": "authenticated", "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        private_key,
        algorithm="ES256",
    )
    s_jwks = Settings(_env_file=None, supabase_url="https://example.supabase.co", supabase_jwt_secret="")
    monkeypatch.setattr(
        sec,
        "_jwk_client",
        lambda _url: SimpleNamespace(get_signing_key_from_jwt=lambda _t: SimpleNamespace(key=public_key)),
    )
    es_user = verify_supabase_jwt(es_token, s_jwks)
    assert es_user.id == "es-user-456"

    with pytest.raises(Exception):
        verify_supabase_jwt("bad.token.here", s)


# 3b. Auth/me, profile endpoints, and HttpOnly guest session cookie + CSRF
def test_auth_profile_and_guest_cookie_endpoints(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.v1.auth as auth_mod

    db = FakeGateway()
    db.store["freelancer_profiles"] = []
    # Support upsert in FakeQuery
    orig_table = db.table

    def _table_with_upsert(name: str):
        q = orig_table(name)

        def _upsert(payload, **_kw):
            q._op = "insert"
            q._payload = payload
            return q

        q.upsert = _upsert  # type: ignore[attr-defined]
        return q

    monkeypatch.setattr(db, "table", _table_with_upsert)
    s = Settings(_env_file=None, supabase_url="https://example.supabase.co", supabase_secret_key="sec", supabase_jwt_secret="super-secret-jwt-key-32-bytes-long")
    token = jwt.encode(
        {"sub": "freelancer-1", "email": "f1@example.com", "iss": "https://example.supabase.co/auth/v1", "role": "authenticated", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=15)},
        s.supabase_jwt_secret,
        algorithm="HS256",
    )

    app.dependency_overrides[get_settings] = lambda: s
    app.dependency_overrides[auth_mod._get_gateway] = lambda: db
    try:
        # Unauthenticated profile access rejected
        assert client.get("/api/v1/profile").status_code == 401

        # GET /auth/me + idempotent profile bootstrap + PATCH /profile
        headers = {"Authorization": f"Bearer {token}"}
        me = client.get("/api/v1/auth/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["id"] == "freelancer-1"

        patched = client.patch("/api/v1/profile", headers=headers, json={"full_name": "Akshaya", "default_language": "te"})
        assert patched.status_code == 200
        assert patched.json()["full_name"] == "Akshaya"

        # Client-supplied owner id rejected (extra="forbid")
        assert client.patch("/api/v1/profile", headers=headers, json={"id": "other-user"}).status_code == 422

        # Guest cookie creation, validation, CSRF check, and revocation
        g_create = client.post("/api/v1/auth/guest")
        assert g_create.status_code == 200
        csrf = g_create.json()["csrf_token"]
        assert "HttpOnly" in g_create.headers.get("set-cookie", "")

        assert client.get("/api/v1/auth/guest").status_code == 200
        # Missing CSRF token on cookie-authenticated DELETE must fail with 403
        assert client.delete("/api/v1/auth/guest").status_code == 403
        # Valid CSRF token revokes session cleanly
        assert client.delete("/api/v1/auth/guest", headers={"X-CSRF-Token": csrf}).status_code == 200
    finally:
        app.dependency_overrides.clear()


# 4. Ownership validation & cross-user access denial
def test_ownership_validation_and_cross_user_denial() -> None:
    db = FakeGateway()
    db.store["clients"] = [{"id": "c1", "freelancer_id": "f1", "name": "Acme"}]
    repo = ProjectRepository(db)

    project = repo.create_freelancer_project("f1", "c1", "Bakery Site", "Build a bakery website.")
    assert project["freelancer_id"] == "f1"

    # Cross-user project creation under another freelancer's client is denied
    with pytest.raises(OwnershipError):
        repo.create_freelancer_project("f2", "c1", "Stolen", "Steal client")

    # Cross-user project read is denied
    with pytest.raises(OwnershipError):
        repo.get_for_freelancer(project["id"], "f2")

    # Archive, restore, complete lifecycle
    archived = repo.transition_status(project["id"], "f1", "Archived")
    assert archived["status"] == "Archived"
    assert archived["archived_at"] is not None
    restored = repo.transition_status(project["id"], "f1", "Active")
    assert restored["status"] == "Active"
    assert restored["archived_at"] is None


# 5. Guest session expiry & digest-only storage
def test_guest_session_expiry_and_isolation() -> None:
    db = FakeGateway()
    settings = Settings(guest_ttl_hours=72)
    guests = GuestSessionRepository(db, settings)
    session, raw_token = guests.create_session()

    assert session["token_digest"] == hash_token(raw_token)
    assert raw_token not in str(session)
    assert guests.validate_session(raw_token)["id"] == session["id"]

    # Expire session
    db.store["guest_sessions"][0]["expires_at"] = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    with pytest.raises(ConflictError, match="expired"):
        guests.validate_session(raw_token)

    # Cross-guest project isolation
    proj_repo = ProjectRepository(db)
    db.store["projects"] = [{"id": "p_guest", "guest_session_id": "g1", "freelancer_id": None}]
    with pytest.raises(OwnershipError):
        proj_repo.get_for_guest("p_guest", "g2")


# 6. Share link expiration, revocation, duplicate submission, and invalid question refs
def test_share_link_security_and_submission_guards() -> None:
    db = FakeGateway()
    db.store["questionnaires"] = [{"id": "qn1", "project_id": "p1", "current_revision_number": 0}]
    db.store["questionnaire_questions"] = [
        {"id": "qq1", "questionnaire_id": "qn1", "canonical_id": "q_ordering", "display_order": 0}
    ]
    q_repo = QuestionnaireRepository(db)

    guest_exp = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
    rev, link, raw_token = q_repo.publish_revision(
        "qn1", "p1", guest_session_id="g1", ttl_hours=72, guest_expires_at=guest_exp
    )
    assert rev["revision_number"] == 1
    # Guest share link cannot outlive guest session
    assert link["expires_at"] == guest_exp

    # Invalid question reference rejected
    with pytest.raises(ConflictError, match="Invalid question reference"):
        q_repo.submit_by_token(raw_token, "en", [{"question_canonical_id": "q_nonexistent", "selected_option_values": ["Yes"]}])

    # Valid submission succeeds once
    sub_id = q_repo.submit_by_token(raw_token, "en", [{"question_canonical_id": "q_ordering", "selected_option_values": ["Yes"]}])
    assert sub_id

    # Duplicate submission rejected
    with pytest.raises(ConflictError, match="Duplicate submission"):
        q_repo.submit_by_token(raw_token, "en", [{"question_canonical_id": "q_ordering", "selected_option_values": ["No"]}])

    # Revoked link rejected
    _, link2, raw_token2 = q_repo.publish_revision("qn1", "p1", freelancer_id="f1")
    q_repo.revoke_link(link2["id"], "p1")
    with pytest.raises(ConflictError, match="revoked"):
        q_repo.submit_by_token(raw_token2, "en", [])


# 7. Version immutability & mutual approval integrity
def test_version_and_approval_integrity() -> None:
    db = FakeGateway()
    db.store["project_versions"] = [
        {"id": "v1", "project_id": "p1", "version_number": 1, "approval_status": "Approved", "label": "V1"}
    ]
    db.store["proposed_resolutions"] = [
        {
            "id": "res1",
            "project_id": "p1",
            "revision_number": 1,
            "proposal_text": "Deliver 5 pages in 2 weeks",
            "freelancer_accepted": False,
            "client_accepted": False,
        }
    ]
    va_repo = VersionAndAlignmentRepository(db)

    # Approved historical version cannot be mutated
    with pytest.raises(ConflictError, match="immutable"):
        va_repo.update_version_snapshot("v1", "p1", {"label": "Tampered"})

    # Single-party acceptance is NOT mutual approval
    after_f = va_repo.record_acceptance("res1", "p1", "freelancer")
    assert after_f["freelancer_accepted"] is True
    assert after_f["is_mutually_approved"] is False

    # Both parties accepting achieves mutual approval
    after_c = va_repo.record_acceptance("res1", "p1", "client")
    assert after_c["is_mutually_approved"] is True

    # Editing proposal invalidates previous approvals and bumps revision
    revised = va_repo.update_proposal_text("res1", "p1", "Deliver 6 pages in 3 weeks")
    assert revised["revision_number"] == 2
    assert revised["freelancer_accepted"] is False
    assert revised["client_accepted"] is False
