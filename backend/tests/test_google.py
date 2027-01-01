from urllib.parse import parse_qs, urlsplit

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.auth import auth_router
from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedUser, get_current_freelancer


def test_google_start_and_cancellation():
    app = FastAPI()
    app.include_router(auth_router)
    settings = Settings(_env_file=None, supabase_url="https://example.supabase.co",
                        supabase_publishable_key="public")
    app.dependency_overrides[get_settings] = lambda: settings
    client = TestClient(app)
    path = "/api/v1/auth/google"
    assert client.post(path + "/start").status_code == 403
    client.headers["Origin"] = settings.app_origin
    start = client.post(path + "/start?redirect_to=https://evil.example")
    query = parse_qs(urlsplit(start.json()["url"]).query)
    assert query["redirect_to"] == [settings.app_origin + "/auth/callback"]
    assert query["provider"] == ["google"]
    assert query["code_challenge_method"] == ["s256"]
    assert "HttpOnly" in start.headers["set-cookie"]
    assert client.cookies["briefready_pkce"] not in start.text
    cancel = client.post(path + "/callback", json={"error": "access_denied", "code": "ignored"})
    assert cancel.json() == {"error": "cancelled"}
    assert "briefready_pkce" not in client.cookies
    assert client.post(path + "/callback", json={"code": "orphan"}).status_code == 400


def test_transfer_requires_confirmation_and_csrf():
    app = FastAPI()
    app.include_router(auth_router)
    app.dependency_overrides[get_current_freelancer] = lambda: AuthenticatedUser("a", session_id="b")
    client = TestClient(app)
    path = "/api/v1/auth/guest/transfer"
    body = {"project_id": "00000000-0000-0000-0000-000000000001", "confirm": False}
    assert client.post(path, json=body).status_code == 400
    body["confirm"] = 1
    assert client.post(path, json=body).status_code == 422
    body["confirm"] = True
    assert client.post(path, json=body).status_code == 401
    client.cookies.set("briefready_guest", "guest")
    assert client.post(path, json=body, headers={"X-Guest-Token": "bypass"}).status_code == 403
