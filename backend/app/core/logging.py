import logging
import sys


def configure_logging(app_env: str = "development") -> logging.Logger:
    """Configure application logging without exposing sensitive credentials."""
    level = logging.DEBUG if app_env == "development" else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        stream=sys.stdout,
        force=True,
    )
    # Reduce noise from third-party HTTP/SDK loggers
    for name in ("httpx", "httpx2", "postgrest", "supabase", "google_genai", "hpack", "httpcore2"):
        logging.getLogger(name).setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    return logging.getLogger("briefready")
