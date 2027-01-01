"""Browser-bound Supabase Google PKCE flow. Session storage belongs to Supabase JS."""
import base64
import hashlib
import secrets
from urllib.parse import urlencode, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.core.config import Settings, get_settings
from app.core.security import verify_supabase_jwt

google_router = APIRouter(prefix="/auth/google")
COOKIE = "briefready_pkce"
PATH = "/api/v1/auth/google"
HEADERS = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}


def browser(request: Request, settings: Settings = Depends(get_settings)) -> Settings:
    origin = settings.app_origin
    if not origin or request.headers.get("origin") != origin:
        raise HTTPException(403, "Unexpected origin.")
    for url in (origin, settings.supabase_url):
        parts = urlsplit(url)
        local = settings.app_env == "development" and parts.hostname in {"localhost", "127.0.0.1"}
        if (not parts.hostname or parts.username or parts.path or parts.query or parts.fragment
                or not (parts.scheme == "https" or local and parts.scheme == "http")):
            raise HTTPException(503, "Invalid authentication configuration.")
    if not settings.supabase_publishable_key:
        raise HTTPException(503, "Supabase Auth unavailable.")
    return settings


@google_router.post("/start")
def start(settings: Settings = Depends(browser)):
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    params = urlencode({
        "provider": "google", "redirect_to": settings.app_origin + "/auth/callback",
        "code_challenge": challenge, "code_challenge_method": "s256",
    })
    result = JSONResponse({"url": settings.supabase_url + "/auth/v1/authorize?" + params}, headers=HEADERS)
    result.set_cookie(COOKIE, verifier, max_age=600, path=PATH, httponly=True,
                      secure=settings.app_origin.startswith("https://"), samesite="strict")
    return result


class Callback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str | None = Field(None, max_length=1024)
    error: str | None = Field(None, max_length=128)


@google_router.post("/callback")
async def callback(body: Callback, request: Request, settings: Settings = Depends(browser)):
    def finish(payload, status):
        result = JSONResponse(payload, status_code=status, headers=HEADERS)
        result.delete_cookie(COOKIE, path=PATH)
        return result

    verifier = request.cookies.get(COOKIE)
    if body.error is not None or not body.code or not verifier:
        return finish({"error": "cancelled" if body.error == "access_denied" else "invalid_flow"}, 400)
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                settings.supabase_url + "/auth/v1/token?grant_type=pkce",
                headers={"apikey": settings.supabase_publishable_key},
                json={"auth_code": body.code, "code_verifier": verifier},
            )
        if response.is_client_error:
            return finish({"error": "exchange_rejected"}, 400)
        response.raise_for_status()
        data = response.json()
        user = verify_supabase_jwt(data["access_token"], settings)
        if (data["user"]["id"] != user.id or not data["user"].get("email_confirmed_at")
                or not any(i["provider"] == "google" for i in data["user"]["identities"]) or not data["refresh_token"]):
            return finish({"error": "identity_rejected"}, 401)
        return finish({k: data[k] for k in ("access_token", "refresh_token")}, 200)
    except (httpx.HTTPError, ValueError, KeyError, TypeError, HTTPException):
        return finish({"error": "authentication_unavailable"}, 502)

