"""Supabase client abstraction and readiness checks."""
from dataclasses import dataclass
from typing import Any

from supabase import Client, create_client

from app.core.config import Settings


class DatabaseError(Exception):
    """Base database infrastructure error."""


class DatabaseUnavailableError(DatabaseError):
    """Raised when Supabase credentials are missing or unreachable."""


class OwnershipError(DatabaseError):
    """Raised when an actor attempts to access a record they do not own."""


class ConflictError(DatabaseError):
    """Raised on duplicate submission, expired token, or immutable version mutation."""


@dataclass(frozen=True)
class DatabaseReadiness:
    configured: bool
    reachable: bool
    status: str
    detail: str


class SupabaseGateway:
    """Lazy, credential-safe wrapper around the server-side Supabase client."""

    def __init__(self, settings: Settings):
        self._settings = settings
        self._client: Client | None = None

    @property
    def is_configured(self) -> bool:
        return self._settings.supabase_configured

    def client(self) -> Client:
        if not self.is_configured:
            raise DatabaseUnavailableError("Supabase database credentials are not configured.")
        if self._client is None:
            self._client = create_client(
                self._settings.supabase_url.strip(),
                self._settings.supabase_secret_key.strip(),
            )
        return self._client

    def table(self, name: str) -> Any:
        return self.client().table(name)

    def rpc(self, fn_name: str, params: dict[str, Any]) -> Any:
        return self.client().rpc(fn_name, params)

    def check_readiness(self) -> DatabaseReadiness:
        if not self.is_configured:
            return DatabaseReadiness(
                configured=False,
                reachable=False,
                status="not_configured",
                detail="SUPABASE_URL and SUPABASE_SECRET_KEY are not configured.",
            )
        try:
            self.table("freelancer_profiles").select("id").limit(1).execute()
            return DatabaseReadiness(
                configured=True,
                reachable=True,
                status="ready",
                detail="Connected to Supabase PostgreSQL.",
            )
        except Exception as exc:
            return DatabaseReadiness(
                configured=True,
                reachable=False,
                status="unavailable",
                detail=f"Database check failed: {type(exc).__name__}",
            )
