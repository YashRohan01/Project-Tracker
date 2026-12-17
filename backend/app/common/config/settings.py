from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[3]
ENV_FILE = BACKEND_ROOT / ".env"

# Committed to the repo, so anyone can read it: fine on your own machine, but a
# deployed server refuses to start with it.
DEV_JWT_SECRET = "dev-only-secret-change-me-before-deploying"
MIN_JWT_SECRET_LENGTH = 32
MIN_SIGNUP_CODE_LENGTH = 12


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.is_file() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Defaults to production so that forgetting to set it fails safe: the
    # relaxed local-development rules have to be asked for (see .env.example).
    app_env: Literal["development", "test", "production"] = Field(default="production", alias="APP_ENV")
    app_name: str = Field(default="Lanework", alias="APP_NAME")
    port: int = Field(default=8000, alias="PORT")
    host: str = Field(default="127.0.0.1", alias="HOST")
    dev_reload: bool = Field(default=False, alias="DEV_RELOAD")

    database_url: str = Field(default="sqlite:///./lanework_dev.db", alias="DATABASE_URL")

    # Where people open the app. The site and the API share this one origin.
    # Render provides RENDER_EXTERNAL_URL by itself, so PUBLIC_URL is only
    # needed there for a custom domain.
    public_url: str = Field(default="", alias="PUBLIC_URL")
    render_external_url: str = Field(default="", alias="RENDER_EXTERNAL_URL")

    # --- Sign-in ---
    jwt_secret_key: str = Field(default=DEV_JWT_SECRET, alias="JWT_SECRET_KEY")
    # Short-lived: the browser keeps it in memory only and renews it with the
    # httpOnly session cookie.
    access_token_expire_minutes: int = Field(default=15, alias="ACCESS_TOKEN_EXPIRE_MINUTES")
    # A session lapses after this long without use.
    session_expire_days: int = Field(default=30, alias="SESSION_EXPIRE_DAYS")

    # Comma-separated. Only these addresses can have an account; taking one off
    # the list also locks out the account it belongs to.
    allowed_emails: str = Field(default="", alias="ALLOWED_EMAILS")
    # Secret needed to create an email + password account. Without it, anyone
    # who knows an allowed address could claim that account first. Blank turns
    # password sign-up off outside local development.
    signup_code: str = Field(default="", alias="SIGNUP_CODE")

    google_client_id: str = Field(default="", alias="GOOGLE_CLIENT_ID")
    google_client_secret: str = Field(default="", alias="GOOGLE_CLIENT_SECRET")
    github_client_id: str = Field(default="", alias="GITHUB_CLIENT_ID")
    github_client_secret: str = Field(default="", alias="GITHUB_CLIENT_SECRET")

    # --- Email notifications (optional, off while the key is blank) ---
    brevo_api_key: str = Field(default="", alias="BREVO_API_KEY")
    email_sender: str = Field(default="", alias="EMAIL_SENDER")

    @property
    def is_local_dev(self) -> bool:
        return self.app_env in {"development", "test"} and urlparse(self.site_url).hostname in {
            "localhost",
            "127.0.0.1",
            "::1",
        }

    @property
    def site_url(self) -> str:
        return (self.public_url or self.render_external_url or "http://localhost:5173").rstrip("/")

    @property
    def allowed_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.allowed_emails.split(",") if e.strip()}

    def is_email_allowed(self, email: str) -> bool:
        allowed = self.allowed_email_set
        if not allowed and self.is_local_dev:
            return True
        return email.strip().lower() in allowed

    @property
    def password_signup_enabled(self) -> bool:
        return bool(self.signup_code) or self.is_local_dev

    def insecure_config_errors(self) -> list[str]:
        """Settings that would leave a deployed server open or losing data. The
        app refuses to start with any of these unless it's running locally."""
        if self.is_local_dev:
            return []
        errors = []
        if self.jwt_secret_key == DEV_JWT_SECRET or len(self.jwt_secret_key) < MIN_JWT_SECRET_LENGTH:
            errors.append(
                f"JWT_SECRET_KEY must be a private random value of at least {MIN_JWT_SECRET_LENGTH} characters. "
                'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
            )
        if not self.allowed_email_set:
            errors.append("ALLOWED_EMAILS is empty. List the email addresses that may have an account.")
        if self.signup_code and len(self.signup_code) < MIN_SIGNUP_CODE_LENGTH:
            errors.append(f"SIGNUP_CODE must be at least {MIN_SIGNUP_CODE_LENGTH} characters, or blank.")
        if not self.site_url.startswith("https://"):
            errors.append("PUBLIC_URL must be the https:// address people open the app at.")
        if self.database_url.startswith("sqlite"):
            errors.append(
                "DATABASE_URL points at a SQLite file, which free hosts wipe on every restart. Use a Postgres URL."
            )
        return errors

    @property
    def sqlalchemy_database_url(self) -> str:
        """Hosts hand out postgres:// or postgresql:// URLs; SQLAlchemy needs the driver named."""
        for prefix in ("postgresql://", "postgres://"):
            if self.database_url.startswith(prefix):
                return "postgresql+psycopg://" + self.database_url[len(prefix) :]
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
