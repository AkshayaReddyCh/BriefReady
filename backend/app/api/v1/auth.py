"""Authentication identity, profile management, and HttpOnly guest session endpoints."""
from uuid import UUID
from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from app.api.v1.google import google_router
from app.core.config import Settings, get_settings
from app.core.security import (
    AuthenticatedUser,
    GUEST_COOKIE_NAME,
    GUEST_CSRF_COOKIE_NAME,
    generate_opaque_token, hash_token,
    get_current_freelancer,
    verify_csrf_token,
)
from app.database.client import ConflictError, DatabaseUnavailableError, OwnershipError, SupabaseGateway
from app.database.repositories import GuestSessionRepository

auth_router = APIRouter(prefix="/api/v1", tags=["auth", "profile"])


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    full_name: str | None = Field(default=None, max_length=120)
    business_name: str | None = Field(default=None, max_length=160)
    default_language: Literal["en", "te", "hi", "mr", "kn"] | None = None


def _get_gateway(settings: Annotated[Settings, Depends(get_settings)]) -> SupabaseGateway:
    return SupabaseGateway(settings)


def _ensure_profile(db: SupabaseGateway, user: AuthenticatedUser) -> dict:
    """Idempotently initialize a freelancer_profiles row for an authenticated user."""
    existing = db.table("freelancer_profiles").select("*").eq("id", user.id).limit(1).execute().data
    if existing:
        return existing[0]
    created = (
        db.table("freelancer_profiles")
        .upsert(
            {
                "id": user.id,
                "email": user.email,
                "full_name": "",
                "business_name": "",
                "default_language": "en",
            },
            on_conflict="id", ignore_duplicates=True,
        )
        .execute()
        .data
    )
    if created:
        return created[0]
    return db.table("freelancer_profiles").select("*").eq("id", user.id).limit(1).execute().data[0]


@auth_router.get("/auth/me", summary="Current authenticated freelancer identity")
def auth_me(
    user: Annotated[AuthenticatedUser, Depends(get_current_freelancer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict:
    db = SupabaseGateway(settings)
    profile_initialized = False
    if db.is_configured:
        try:
            _ensure_profile(db, user)
            profile_initialized = True
        except Exception:
            profile_initialized = False
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "profile_initialized": profile_initialized,
    }


@auth_router.get("/profile", summary="Get authenticated freelancer profile")
def get_profile(
    user: Annotated[AuthenticatedUser, Depends(get_current_freelancer)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
) -> dict:
    try:
        return _ensure_profile(db, user)
    except DatabaseUnavailableError:
        raise HTTPException(503, "Database is not configured on this server.") from None
    except Exception:
        raise HTTPException(502, "Failed to retrieve freelancer profile.") from None


@auth_router.patch("/profile", summary="Update authenticated freelancer profile")
def update_profile(
    patch: ProfileUpdate,
    user: Annotated[AuthenticatedUser, Depends(get_current_freelancer)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
) -> dict:
    updates = {k: v for k, v in patch.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(422, "Provide at least one profile field to update.")
    try:
        _ensure_profile(db, user)
        updated = (
            db.table("freelancer_profiles")
            .update(updates)
            .eq("id", user.id)
            .execute()
            .data
        )
        return updated[0]
    except DatabaseUnavailableError:
        raise HTTPException(503, "Database is not configured on this server.") from None
    except Exception:
        raise HTTPException(502, "Failed to update freelancer profile.") from None


@auth_router.post("/auth/guest", summary="Create an ephemeral guest session")
def create_guest_session(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
) -> dict:
    try:
        repo = GuestSessionRepository(db, settings)
        session, raw_token = repo.create_session()
    except DatabaseUnavailableError:
        raise HTTPException(503, "Database is not configured on this server.") from None
    except Exception:
        raise HTTPException(502, "Failed to create guest session.") from None

    csrf_token = generate_opaque_token(24)
    max_age = settings.guest_ttl_hours * 3600
    secure_cookie = settings.app_env.lower() == "production"
    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(
        key=GUEST_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=secure_cookie,
        samesite="lax",
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=GUEST_CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=secure_cookie,
        samesite="lax",
        max_age=max_age,
        path="/",
    )
    return {
        "session_id": session["id"],
        "status": session["status"],
        "expires_at": session["expires_at"],
        "ttl_hours": settings.guest_ttl_hours,
        "csrf_token": csrf_token,
    }


@auth_router.get("/auth/guest", summary="Validate current guest session")
def get_guest_session(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
    briefready_guest: Annotated[str | None, Cookie(alias=GUEST_COOKIE_NAME)] = None,
    x_guest_token: Annotated[str | None, Header()] = None,
) -> dict:
    token = briefready_guest or x_guest_token
    if not token:
        raise HTTPException(401, "No active guest session.")
    response.headers["Cache-Control"] = "no-store"
    try:
        session = GuestSessionRepository(db, settings).validate_session(token)
        return {
            "session_id": session["id"],
            "status": session["status"],
            "expires_at": session["expires_at"],
        }
    except DatabaseUnavailableError:
        raise HTTPException(503, "Database is not configured on this server.") from None
    except OwnershipError:
        raise HTTPException(401, "Invalid guest session.") from None
    except ConflictError as exc:
        raise HTTPException(401, str(exc)) from None


@auth_router.delete("/auth/guest", summary="Revoke current guest session")
def revoke_guest_session(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
    briefready_guest: Annotated[str | None, Cookie(alias=GUEST_COOKIE_NAME)] = None,
    briefready_guest_csrf: Annotated[str | None, Cookie(alias=GUEST_CSRF_COOKIE_NAME)] = None,
    x_csrf_token: Annotated[str | None, Header()] = None,
    x_guest_token: Annotated[str | None, Header()] = None,
) -> dict:
    # Require CSRF validation when authenticating via HttpOnly cookie
    if briefready_guest:
        verify_csrf_token(briefready_guest_csrf, x_csrf_token)
    token = briefready_guest or x_guest_token
    if not token:
        raise HTTPException(401, "No active guest session.")
    try:
        repo = GuestSessionRepository(db, settings)
        session = repo.validate_session(token)
        db.table("guest_sessions").update({"status": "revoked"}).eq("id", session["id"]).execute()
    except DatabaseUnavailableError:
        raise HTTPException(503, "Database is not configured on this server.") from None
    except (OwnershipError, ConflictError):
        pass
    finally:
        response.delete_cookie(GUEST_COOKIE_NAME, path="/")
        response.delete_cookie(GUEST_CSRF_COOKIE_NAME, path="/")
    return {"status": "revoked"}


class GuestTransfer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    project_id: UUID
    confirm: bool = Field(strict=True)


@auth_router.post("/auth/guest/transfer")
def transfer_guest_project(
    body: GuestTransfer,
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_freelancer)],
    db: Annotated[SupabaseGateway, Depends(_get_gateway)],
    token: Annotated[str | None, Cookie(alias=GUEST_COOKIE_NAME)] = None,
    csrf: Annotated[str | None, Cookie(alias=GUEST_CSRF_COOKIE_NAME)] = None,
    x_csrf_token: Annotated[str | None, Header()] = None,
) -> dict:
    if not body.confirm:
        raise HTTPException(400, "Explicit confirmation required.")
    if not token or not user.session_id:
        raise HTTPException(401, "Active account and guest sessions required.")
    verify_csrf_token(csrf, x_csrf_token)
    try:
        moved = db.rpc("transfer_guest_project", {
            "p_project": str(body.project_id), "p_owner": user.id,
            "p_session": user.session_id, "p_digest": hash_token(token),
        }).execute().data
    except Exception:
        raise HTTPException(503, "Transfer unavailable.") from None
    if moved is not True:
        raise HTTPException(409, "Project or session unavailable.")
    response.delete_cookie(GUEST_COOKIE_NAME)
    response.delete_cookie(GUEST_CSRF_COOKIE_NAME)
    return {"project_id": body.project_id, "status": "transferred"}




auth_router.include_router(google_router)
