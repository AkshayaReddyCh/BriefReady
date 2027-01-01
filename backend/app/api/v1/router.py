from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from google.genai import errors

from app.core.config import Settings, get_settings
from app.database.client import SupabaseGateway
from app.intelligence.extraction.provider import Gemini
from app.schemas.analysis import Analysis, Request
from app.services.analysis import analyse

api_v1_router = APIRouter(prefix="/api/v1", tags=["v1"])


@api_v1_router.get("/status", summary="API v1 status")
async def v1_status() -> dict[str, str]:
    """Minimal v1 status endpoint confirming router mounting."""
    return {"version": "v1", "status": "ready"}


@api_v1_router.get("/db/ready", summary="Database readiness check")
def database_readiness(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Verify Supabase PostgreSQL connectivity without affecting /health or AI endpoints."""
    readiness = SupabaseGateway(settings).check_readiness()
    if not readiness.reachable:
        response.status_code = 503
    return {
        "status": readiness.status,
        "configured": readiness.configured,
        "reachable": readiness.reachable,
        "detail": readiness.detail,
    }


@api_v1_router.post("/analysis", response_model=Analysis, response_model_exclude_none=True)
def guest_analysis(
    request: Request, response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    mode: Literal["gemini", "rules"] = "gemini",
) -> Analysis:
    """Analyse a guest request without persistence. Rules mode never calls Google."""
    response.headers["Cache-Control"] = "no-store"
    if mode == "rules":
        try:
            return analyse(request.source, None, request.questionnaire_language)
        except ValueError:
            raise HTTPException(422, "Provide a request with identifiable decisions.") from None
    key = settings.gemini_api_key.strip()
    if not key:
        raise HTTPException(503, "Gemini is not configured on this server.")
    try:
        return analyse(request.source, Gemini(key, settings.gemini_model), request.questionnaire_language)
    except errors.APIError as exc:
        if exc.code == 429:
            raise HTTPException(429, "Gemini quota or rate limit reached.") from None
        raise HTTPException(502, "Gemini request failed. Check model availability and credentials.") from None
    except (httpx.TimeoutException, TimeoutError):
        raise HTTPException(504, "Gemini request timed out.") from None
    except (httpx.HTTPError, ValueError, TypeError):
        raise HTTPException(502, "Gemini response unavailable or failed validation.") from None
