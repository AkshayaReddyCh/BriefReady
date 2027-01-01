from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


def register_exception_handlers(app: FastAPI) -> None:
    """Register structured JSON exception handlers."""

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": f"HTTP_{exc.status_code}",
                    "message": str(exc.detail),
                }
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": "Request validation failed",
                    "details": [{"loc": e["loc"], "type": e["type"], "msg": e["msg"]} for e in exc.errors()],
                }
            },
        )

    import httpx
    from postgrest.exceptions import APIError

    from app.database.client import DatabaseUnavailableError

    @app.exception_handler(DatabaseUnavailableError)
    @app.exception_handler(APIError)
    @app.exception_handler(httpx.HTTPError)
    async def unavailable(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=503, content={"error": {"code": "HTTP_503", "message": "Service unavailable."}}
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected error occurred.",
                }
            },
        )
