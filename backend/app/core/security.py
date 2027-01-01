"""Modern Supabase Auth verification (JWKS ES256/RS256 + optional HS256), opaque token digests, and CSRF."""
from dataclasses import dataclass
from functools import lru_cache
import hashlib
import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException
import jwt
from jwt import PyJWKClient

from app.core.config import Settings, get_settings

GUEST_COOKIE_NAME = "briefready_guest"
GUEST_CSRF_COOKIE_NAME = "briefready_guest_csrf"


def generate_opaque_token(nbytes: int = 32) -> str:
    """Generate a high-entropy URL-safe opaque credential."""
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    """Return SHA-256 hex digest so raw tokens are never persisted."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str = ""
    role: str = "authenticated"
    session_id: str = ""


@lru_cache(maxsize=4)
def _jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=3600)


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    """Verify a Supabase Auth JWT using JWKS (ES256/RS256) or optional HS256 fallback."""
    if not token:
        raise HTTPException(401, "Missing authentication token.")
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "")
        if alg in {"ES256", "RS256", "EdDSA"}:
            url = settings.supabase_url.strip().rstrip("/")
            if not url:
                raise HTTPException(503, "Supabase URL is not configured for JWKS verification.")
            signing_key = _jwk_client(f"{url}/auth/v1/.well-known/jwks.json").get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                issuer=settings.supabase_url.rstrip("/") + "/auth/v1",
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )
        elif alg == "HS256":
            secret = settings.supabase_jwt_secret.strip()
            if not secret:
                raise HTTPException(503, "Supabase JWT verification is not configured for HS256.")
            payload = jwt.decode(
                token,
                secret,
                algorithms=["HS256"],
                issuer=settings.supabase_url.rstrip("/") + "/auth/v1",
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )
        else:
            raise HTTPException(401, "Unsupported authentication token algorithm.")
    except HTTPException:
        raise
    except jwt.PyJWTError as exc:
        raise HTTPException(401, "Invalid or expired authentication token.") from exc

    if payload.get("role") != "authenticated" or payload.get("is_anonymous") or not payload.get("email"):
        raise HTTPException(401, "Registered account required.")
    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise HTTPException(401, "Authentication token missing subject.")
    return AuthenticatedUser(
        id=sub,
        session_id=payload.get("session_id", ""),
        email=str(payload.get("email", "")),
        role=str(payload.get("role", "authenticated")),
    )


def verify_csrf_token(cookie_csrf: str | None, header_csrf: str | None) -> None:
    """Constant-time double-submit CSRF check for cookie-authenticated mutations."""
    if not cookie_csrf or not header_csrf or not secrets.compare_digest(cookie_csrf, header_csrf):
        raise HTTPException(403, "Invalid or missing CSRF token.")


def get_current_freelancer(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
) -> AuthenticatedUser:
    """Require a valid Supabase JWT; never trust a client-supplied owner ID."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Bearer authentication required.")
    token = authorization[7:].strip()
    return verify_supabase_jwt(token, settings)


def get_optional_freelancer(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
) -> AuthenticatedUser | None:
    if authorization is None:
        return None
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Invalid Authorization header format.")
    return verify_supabase_jwt(authorization[7:].strip(), settings)
