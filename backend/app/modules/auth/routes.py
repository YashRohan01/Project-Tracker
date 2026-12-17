import hmac
import logging
import secrets

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.common.config.settings import get_settings
from app.common.db.session import get_db
from app.common.deps.auth import get_current_session, get_current_user
from app.common.errors.exceptions import AppError, NotFoundError, UnauthorizedError
from app.common.response.formatter import success_response
from app.common.security.rate_limit import RateLimiter, client_ip
from app.common.security.secrets_box import encrypt
from app.modules.auth.models import AuthSession
from app.modules.auth.oauth import PROVIDERS, OAuthError, Provider, build_authorize_url, fetch_profile
from app.modules.auth.schemas import GithubTokenUpdate, LoginRequest, PasswordChange, RegisterRequest
from app.modules.auth.service import AuthService
from app.modules.auth.sessions import end_session, renew_session, start_session
from app.modules.auth.tokens import create_access_token
from app.modules.github.client import GitHubApiError, GitHubClient
from app.modules.users.models import User

logger = logging.getLogger("lanework.auth.routes")

router = APIRouter(tags=["Auth"])

SESSION_COOKIE = "lanework_session"
OAUTH_COOKIE = "lanework_oauth"
COOKIE_PATH = "/api/v1/auth"

_FIFTEEN_MIN = 15 * 60
# Failed attempts only. The per-email limit holds even against many IPs.
_failures_by_ip = RateLimiter(limit=20, window_seconds=_FIFTEEN_MIN)
_failures_by_email = RateLimiter(limit=10, window_seconds=_FIFTEEN_MIN)
_signup_failures = RateLimiter(limit=20, window_seconds=60 * 60)


def get_auth_service(db: Session = Depends(get_db)) -> AuthService:
    return AuthService(db)


# --- cookies ---


def _set_session_cookie(response: Response, value: str) -> None:
    settings = get_settings()
    response.set_cookie(
        SESSION_COOKIE,
        value,
        max_age=settings.session_expire_days * 24 * 60 * 60,
        path=COOKIE_PATH,
        httponly=True,
        secure=not settings.is_local_dev,
        samesite="strict",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        SESSION_COOKIE, path=COOKIE_PATH, httponly=True, secure=not get_settings().is_local_dev, samesite="strict"
    )


def _sign_in(db: Session, response: Response, user: User, method: str) -> dict:
    session, cookie = start_session(db, user, method)
    _set_session_cookie(response, cookie)
    return {"accessToken": create_access_token(user.id, session.id)}


# --- password sign-in ---


@router.get("/options")
def sign_in_options():
    """What the login page should offer."""
    settings = get_settings()
    return success_response(
        data={
            "providers": [name for name, p in PROVIDERS.items() if p.is_configured],
            "passwordSignup": settings.password_signup_enabled,
            "signupCodeRequired": bool(settings.signup_code),
        }
    )


@router.post("/register", status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    service: AuthService = Depends(get_auth_service),
):
    ip_key = client_ip(request)
    _failures_by_ip.check(ip_key)
    _signup_failures.check("all")
    try:
        user = service.register(payload.name, payload.email, payload.password, payload.signup_code)
    except AppError as exc:
        if exc.status_code == 403:
            _failures_by_ip.hit(ip_key)
            _signup_failures.hit("all")
        raise
    return success_response(data=_sign_in(db, response, user, "password"), message="Account created")


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    service: AuthService = Depends(get_auth_service),
):
    ip_key, email_key = client_ip(request), payload.email.strip().lower()
    _failures_by_ip.check(ip_key)
    _failures_by_email.check(email_key)
    try:
        user = service.login(payload.email, payload.password)
    except UnauthorizedError:
        _failures_by_ip.hit(ip_key)
        _failures_by_email.hit(email_key)
        raise
    _failures_by_email.reset(email_key)
    return success_response(data=_sign_in(db, response, user, "password"), message="Signed in")


# --- session ---


@router.post("/refresh")
def refresh_session(request: Request, response: Response, db: Session = Depends(get_db)):
    """Trades the httpOnly session cookie for a short-lived access token."""
    renewed = renew_session(db, request.cookies.get(SESSION_COOKIE, ""))
    user = db.get(User, renewed[0].user_id) if renewed else None
    if not renewed or not user or not get_settings().is_email_allowed(user.email):
        raise UnauthorizedError("You're signed out. Please log in.")
    session, cookie = renewed
    if cookie:
        _set_session_cookie(response, cookie)
    return success_response(data={"accessToken": create_access_token(user.id, session.id)}, message="Session renewed")


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    # Works from the cookie, so it still signs out if the access token has expired.
    renewed = renew_session(db, request.cookies.get(SESSION_COOKIE, ""))
    if renewed:
        end_session(db, renewed[0].id)
    _clear_session_cookie(response)
    return success_response(message="Signed out")


# --- Google / GitHub sign-in ---


def _get_provider(name: str) -> Provider:
    provider = PROVIDERS.get(name)
    if not provider or not provider.is_configured:
        raise NotFoundError("That sign-in method isn't available.")
    return provider


@router.get("/oauth/{provider_name}/login")
def oauth_login(provider_name: str):
    provider = _get_provider(provider_name)
    state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(64)
    response = RedirectResponse(build_authorize_url(provider, state, verifier), status_code=302)
    # Lax, not strict: the provider's redirect back to us has to carry it.
    response.set_cookie(
        OAUTH_COOKIE,
        f"{provider.name}.{state}.{verifier}",
        max_age=600,
        path=f"{COOKIE_PATH}/oauth",
        httponly=True,
        secure=not get_settings().is_local_dev,
        samesite="lax",
    )
    return response


@router.get("/oauth/{provider_name}/callback")
def oauth_callback(
    provider_name: str,
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
    db: Session = Depends(get_db),
    service: AuthService = Depends(get_auth_service),
):
    provider = _get_provider(provider_name)
    site = get_settings().site_url
    try:
        if error:
            raise OAuthError("oauth_cancelled")
        saved = request.cookies.get(OAUTH_COOKIE, "").split(".")
        # The state proves this browser started the sign-in itself.
        if (
            len(saved) != 3
            or saved[0] != provider.name
            or not code
            or not hmac.compare_digest(saved[1].encode(), state.encode())
        ):
            raise OAuthError("oauth_expired")
        user = service.login_with_oauth(provider.name, fetch_profile(provider, code, saved[2]))
        response = RedirectResponse(f"{site}/", status_code=302)
        # Only the cookie is set here. The page then asks /refresh for its
        # access token, so no credential ever appears in a URL.
        _sign_in(db, response, user, provider.name)
    except OAuthError as exc:
        # A fixed code, never the provider's text: the login page has the wording.
        response = RedirectResponse(f"{site}/login?error={exc.code}", status_code=302)
    response.delete_cookie(OAUTH_COOKIE, path=f"{COOKIE_PATH}/oauth")
    return response


# --- the signed-in person's own account ---


def _account(user: User, session: AuthSession, service: AuthService) -> dict:
    return {
        "userId": user.id,
        "hasPassword": user.password_hash is not None,
        "needsCurrentPassword": user.password_hash is not None and session.method == "password",
        "providers": service.providers_of(user),
        "githubLogin": user.github_login,
    }


@router.get("/account")
def get_account(
    user: User = Depends(get_current_user),
    session: AuthSession = Depends(get_current_session),
    service: AuthService = Depends(get_auth_service),
):
    return success_response(data=_account(user, session, service))


@router.post("/password")
def change_password(
    payload: PasswordChange,
    user: User = Depends(get_current_user),
    session: AuthSession = Depends(get_current_session),
    service: AuthService = Depends(get_auth_service),
):
    key = f"password:{user.id}"
    _failures_by_email.check(key)
    try:
        service.set_password(user, session, payload.current_password, payload.new_password)
    except AppError:
        _failures_by_email.hit(key)
        raise
    return success_response(data=_account(user, session, service), message="Password saved")


@router.put("/github-token")
def save_github_token(
    payload: GithubTokenUpdate,
    user: User = Depends(get_current_user),
    session: AuthSession = Depends(get_current_session),
    db: Session = Depends(get_db),
    service: AuthService = Depends(get_auth_service),
):
    token = payload.token.strip()
    try:
        user.github_login = GitHubClient(token).get_login()
    except GitHubApiError as exc:
        raise AppError(f"GitHub didn't accept that token: {exc.message}", status_code=422) from exc
    user.github_token_encrypted = encrypt(token)
    db.commit()
    return success_response(data=_account(user, session, service), message="GitHub connected")


@router.delete("/github-token")
def remove_github_token(
    user: User = Depends(get_current_user),
    session: AuthSession = Depends(get_current_session),
    db: Session = Depends(get_db),
    service: AuthService = Depends(get_auth_service),
):
    user.github_token_encrypted = None
    user.github_login = None
    db.commit()
    return success_response(data=_account(user, session, service), message="GitHub disconnected")
