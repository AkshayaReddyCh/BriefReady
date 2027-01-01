import asyncio
from contextlib import asynccontextmanager, suppress
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.auth import auth_router
from app.api.v1 import projects, sharing, history, alignment, design
from app.core.limits import Limits
from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.database.client import SupabaseGateway


async def _guest_cleanup_loop(interval_seconds: int = 3600) -> None:
    settings = get_settings()
    logger = configure_logging(settings.app_env)
    while True:
        await asyncio.sleep(interval_seconds)
        if not settings.supabase_configured:
            continue
        try:
            SupabaseGateway(settings).rpc("cleanup_expired_guest_sessions", {}).execute()
        except Exception as exc:
            logger.warning("Guest cleanup tick failed: %s", type(exc).__name__)


def create_app() -> FastAPI:
    settings = get_settings()
    logger = configure_logging(settings.app_env)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        logger.info("Starting %s in %s mode", settings.app_name, settings.app_env)
        cleanup_task: asyncio.Task[None] | None = None
        if settings.supabase_configured:
            cleanup_task = asyncio.create_task(_guest_cleanup_loop())
        try:
            yield
        finally:
            if cleanup_task is not None:
                cleanup_task.cancel()
                with suppress(asyncio.CancelledError):
                    await cleanup_task
            logger.info("Shutting down %s", settings.app_name)

    application = FastAPI(
        title="BriefReady API",
        version="0.1.0",
        description="Evidence-backed requirement intelligence and client alignment API.",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(Limits)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)
    application.include_router(api_v1_router)
    application.include_router(auth_router)
    for module in (projects, sharing, history, alignment, design):
        application.include_router(module.router)

    @application.get("/health", tags=["health"], summary="Health check")
    async def health_check() -> dict[str, str]:
        return {
            "status": "healthy",
            "application": settings.app_name,
        }

    return application


app = create_app()
