from fastapi import APIRouter

api_v1_router = APIRouter(prefix="/api/v1", tags=["v1"])


@api_v1_router.get("/status", summary="API v1 status")
async def v1_status() -> dict[str, str]:
    """Minimal v1 status endpoint confirming router mounting."""
    return {"version": "v1", "status": "ready"}
