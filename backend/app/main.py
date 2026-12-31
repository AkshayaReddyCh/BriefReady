from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging


def create_app() -> FastAPI:
    settings = get_settings()
    logger = configure_logging(settings.app_env)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        logger.info("Starting %s in %s mode", settings.app_name, settings.app_env)
        yield
        logger.info("Shutting down %s", settings.app_name)

    application = FastAPI(
        title="BriefReady API",
        version="0.1.0",
        description="Evidence-backed requirement intelligence and client alignment API.",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)
    application.include_router(api_v1_router)

    @application.get("/health", tags=["health"], summary="Health check")
    async def health_check() -> dict[str, str]:
        return {
            "status": "healthy",
            "application": settings.app_name,
        }

    return application


app = create_app()
