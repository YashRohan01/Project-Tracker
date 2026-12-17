from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import pytest

from app.common.config.settings import Settings
from app.common.db.session import get_session_factory
from app.modules.auth import routes as auth_routes
from app.modules.auth.models import AuthSession
from app.modules.auth.oauth import OAuthProfile
from app.modules.users.models import User
from conftest import PASSWORD, Browser

CODE = "let-me-in-please"
CALLBACK = "/api/v1/auth/oauth/google/callback"


def register(browser, **overrides):
    body = {"name": "Cy", "email": "cy@example.com", "password": PASSWORD, "signupCode": CODE}
    return browser.auth("register", body | overrides)


def test_every_route_but_sign_in_needs_a_token(app, anon):
    """Walks the real route table, so a new unprotected endpoint fails here."""
    public = {
        "/api/v1/auth/options",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/auth/oauth/{provider_name}/login",
        "/api/v1/auth/oauth/{provider_name}/callback",
    }
    checked = 0
    for path, operations in app.openapi()["paths"].items():
        if not path.startswith("/api/") or path in public:
            continue
        for method in operations:
            res = anon.request(method.upper(), path.replace("{", "").replace("}", ""), json={})
            assert res.status_code == 401, f"{method} {path} -> {res.status_code}"
            checked += 1
    assert checked > 30


def test_signup_needs_invited_email_and_code(anon):
    assert register(anon, email="stranger@example.com").status_code == 403
    assert register(anon, signupCode="wrong").status_code == 403
    assert register(anon, password="short").status_code == 422
    assert register(anon).status_code == 201
    assert register(anon).status_code == 409


def test_login_and_password_is_never_returned(app, ana, anon):
    assert anon.auth("login", {"email": "ana@example.com", "password": "wrong"}).status_code == 401
    assert anon.auth("login", {"email": "ANA@example.com", "password": PASSWORD}).status_code == 200
    assert "assword" not in anon.api("GET", "/users").text
    # A rejected request must not echo the password back.
    echoed = anon.post("/api/v1/auth/login", json={"email": 5, "password": "super-secret-value"})
    assert echoed.status_code == 422 and "super-secret-value" not in echoed.text


def test_repeated_failures_are_throttled_per_account(ana, anon):
    for _ in range(10):
        assert anon.auth("login", {"email": "ana@example.com", "password": "nope"}).status_code == 401
    assert anon.auth("login", {"email": "ana@example.com", "password": PASSWORD}).status_code == 429


def test_logout_ends_the_access_token_at_once(ana):
    assert ana.api("GET", "/projects").status_code == 200
    old = ana.token
    ana.post("/api/v1/auth/logout")
    ana.token = old
    assert ana.api("GET", "/projects").status_code == 401
    assert ana.post("/api/v1/auth/refresh").status_code == 401


def test_refresh_rotates_and_a_stolen_old_cookie_ends_the_session(app, ana):
    stolen = ana.cookies.get("lanework_session")
    assert ana.auth("refresh", {}).status_code == 200
    assert ana.cookies.get("lanework_session") != stolen

    thief = Browser(app, base_url="http://localhost")
    headers = {"Cookie": f"lanework_session={stolen}"}
    # A parallel tab losing the race is fine for a moment...
    assert thief.post("/api/v1/auth/refresh", headers=headers).status_code == 200
    with get_session_factory()() as db:
        db.query(AuthSession).update({"renewed_at": datetime.now(timezone.utc) - timedelta(minutes=5)})
        db.commit()
    # ...but later it means the cookie was copied.
    assert thief.post("/api/v1/auth/refresh", headers=headers).status_code == 401
    assert ana.auth("refresh", {}).status_code == 401


def test_session_cookie_is_out_of_reach_of_scripts_and_other_sites(anon):
    cookie = register(anon).headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie


def test_changing_password_signs_out_other_browsers(ana, anon):
    anon.auth("login", {"email": "ana@example.com", "password": PASSWORD})
    new = "another long password"
    assert ana.api("POST", "/auth/password", {"currentPassword": "x", "newPassword": new}).status_code == 422
    assert ana.api("POST", "/auth/password", {"currentPassword": PASSWORD, "newPassword": new}).status_code == 200
    assert anon.api("GET", "/projects").status_code == 401
    assert ana.api("GET", "/projects").status_code == 200


def oauth(browser, monkeypatch, profile, state=None):
    monkeypatch.setattr(auth_routes, "fetch_profile", lambda *_: profile)
    start = browser.get("/api/v1/auth/oauth/google/login", follow_redirects=False)
    query = parse_qs(urlparse(start.headers["location"]).query)
    assert query["code_challenge_method"] == ["S256"]
    res = browser.get(
        CALLBACK, params={"code": "c", "state": state or query["state"][0]}, follow_redirects=False
    )
    return res.headers["location"]


def test_oauth_joins_the_account_with_the_same_verified_email(app, ana, anon, monkeypatch):
    profile = OAuthProfile("g-1", "Ana", ("ana@example.com",))
    assert oauth(anon, monkeypatch, profile) == "http://localhost:5173/"
    assert anon.auth("refresh", {}).status_code == 200
    account = anon.ok("GET", "/auth/account")
    assert account["userId"] == ana.user_id and account["providers"] == ["google"]
    # Signed in by Google, so a forgotten password can be replaced.
    assert account["needsCurrentPassword"] is False


@pytest.mark.parametrize(
    "emails, state, error",
    [
        (("stranger@example.com",), None, "not_invited"),
        ((), None, "email_unverified"),
        (("ana@example.com",), "forged", "oauth_expired"),
    ],
)
def test_oauth_refusals(anon, monkeypatch, emails, state, error):
    location = oauth(anon, monkeypatch, OAuthProfile("g-2", "X", emails), state)
    assert location == f"http://localhost:5173/login?error={error}"
    assert anon.post("/api/v1/auth/refresh").status_code == 401


def test_unconfigured_provider_is_unavailable(anon):
    assert anon.get("/api/v1/auth/oauth/github/login").status_code == 404
    assert anon.get("/api/v1/auth/options").json()["data"]["providers"] == ["google"]


def test_removing_someone_from_the_allow_list_locks_them_out(ana):
    with get_session_factory()() as db:
        db.query(User).update({"email": "former@example.com"})
        db.commit()
    assert ana.api("GET", "/projects").status_code == 401
    assert ana.post("/api/v1/auth/refresh").status_code == 401


def test_deployed_server_refuses_unsafe_settings():
    unsafe = Settings(
        _env_file=None, APP_ENV="production", PUBLIC_URL="http://x.example", JWT_SECRET_KEY="short",
        ALLOWED_EMAILS="", SIGNUP_CODE="123", DATABASE_URL="sqlite:///x.db",
    )
    assert len(unsafe.insecure_config_errors()) == 5
    safe = Settings(
        _env_file=None, APP_ENV="production", PUBLIC_URL="", RENDER_EXTERNAL_URL="https://x.onrender.com",
        JWT_SECRET_KEY="r" * 48, ALLOWED_EMAILS="a@b.co", SIGNUP_CODE="", DATABASE_URL="postgresql://h/db",
    )
    assert safe.insecure_config_errors() == [] and not safe.password_signup_enabled
