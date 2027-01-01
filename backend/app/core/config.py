from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import Field, model_validator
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
    supabase_secret_key: str = Field(default="", repr=False)
    supabase_jwt_secret: str = Field(default="", repr=False)

    smtp_host: str = ""
    smtp_port: int = 465
    smtp_sender: str = ""
    smtp_username: str = ""
    smtp_password: str = Field(default="", repr=False)
    gemini_api_key: str = Field(default="", repr=False)
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    guest_ttl_hours: int = Field(default=72, ge=1)

    @model_validator(mode="after")
    def production_origins(self):
        if self.app_env.lower() == "production":
            for origin in [self.app_origin, self.supabase_url, *self.allowed_origins_list]:
                url = urlsplit(origin)
                if (
                    url.scheme != "https"
                    or not url.hostname
                    or url.hostname in {"localhost", "127.0.0.1", "::1"}
                    or ("*" in origin or url.username or url.path or url.query or url.fragment)
                ):
                    raise ValueError("Production requires exact HTTPS origins.")
        return self

    @property
    def allowed_origins_list(self) -> list[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if self.app_origin and self.app_origin not in origins:
            origins.append(self.app_origin)
        return origins

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_secret_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
