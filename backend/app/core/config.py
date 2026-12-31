from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "BriefReady"
    app_env: str = Field(default="development")
    app_origin: str = Field(default="http://localhost:5173")
    allowed_origins: str = Field(default="http://localhost:5173")

    supabase_url: str = Field(default="")
    supabase_publishable_key: str = Field(default="")
    supabase_secret_key: str = Field(default="")

    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-2.5-flash")

    guest_ttl_hours: int = Field(default=24, ge=1)

    @property
    def allowed_origins_list(self) -> list[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if self.app_origin and self.app_origin not in origins:
            origins.append(self.app_origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
