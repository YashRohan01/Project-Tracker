import os
import sys
from pathlib import Path

# Set before the app is imported, and real environment variables win over .env.
os.environ.update(
    APP_ENV="test",
    PUBLIC_URL="http://localhost:5173",
    DATABASE_URL="sqlite://",
    JWT_SECRET_KEY="test-secret-test-secret-test-secret-test",
    ALLOWED_EMAILS="ana@example.com,ben@example.com,cy@example.com",
    SIGNUP_CODE="let-me-in-please",
    GOOGLE_CLIENT_ID="gid",
    GOOGLE_CLIENT_SECRET="gsecret",
    GITHUB_CLIENT_ID="",
    BREVO_API_KEY="",
    DEV_RELOAD="true",
)
BACKEND = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(BACKEND / "api-gateway"), str(BACKEND)]

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.pool import StaticPool

import app.common.db.session as db_session
from app.modules.auth import routes as auth_routes
from gateway import create_app

PASSWORD = "correct horse battery"


@pytest.fixture
def app():
    db_session.dispose_engine()
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    event.listen(engine, "connect", lambda conn, _: conn.execute("PRAGMA foreign_keys=ON"))
    db_session._engine = engine
    for limiter in (auth_routes._failures_by_ip, auth_routes._failures_by_email, auth_routes._signup_failures):
        limiter._hits.clear()
    application = create_app()
    with TestClient(application):
        yield application


class Browser(TestClient):
    """A separate cookie jar, with helpers that send the access token."""

    token = ""

    def auth(self, path: str, body: dict):
        res = self.post(f"/api/v1/auth/{path}", json=body)
        if res.is_success and res.json()["data"]:
            self.token = res.json()["data"]["accessToken"]
        return res

    def api(self, method: str, path: str, body: dict | None = None):
        return self.request(method, f"/api/v1{path}", json=body, headers={"Authorization": f"Bearer {self.token}"})

    def ok(self, method: str, path: str, body: dict | None = None):
        res = self.api(method, path, body)
        assert res.is_success, res.text
        return res.json()["data"]


@pytest.fixture
def anon(app):
    return Browser(app, base_url="http://localhost")


def _signed_up(app, name: str) -> Browser:
    browser = Browser(app, base_url="http://localhost")
    res = browser.auth(
        "register",
        {"name": name, "email": f"{name}@example.com", "password": PASSWORD, "signupCode": "let-me-in-please"},
    )
    assert res.status_code == 201, res.text
    browser.user_id = browser.ok("GET", "/auth/account")["userId"]
    return browser


@pytest.fixture
def ana(app):
    return _signed_up(app, "ana")


@pytest.fixture
def ben(app):
    return _signed_up(app, "ben")
