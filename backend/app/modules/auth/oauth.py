"""Sign-in with Google and GitHub (OAuth 2 authorization code flow with PKCE)."""

import base64
import hashlib
import logging
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.common.config.settings import get_settings

logger = logging.getLogger("lanework.auth.oauth")


class OAuthError(Exception):
    """`code` is one the login page has a message for."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class OAuthProfile:
    subject: str
    name: str
    # Only addresses the provider has verified belong to this person, best first.
    emails: tuple[str, ...]


@dataclass(frozen=True)
class Provider:
    name: str
    authorize_url: str
    token_url: str
    scope: str

    @property
    def credentials(self) -> tuple[str, str]:
        s = get_settings()
        if self.name == "google":
            return s.google_client_id, s.google_client_secret
        return s.github_client_id, s.github_client_secret

    @property
    def is_configured(self) -> bool:
        return all(self.credentials)

    @property
    def redirect_uri(self) -> str:
        return f"{get_settings().site_url}/api/v1/auth/oauth/{self.name}/callback"


PROVIDERS = {
    "google": Provider(
        name="google",
        authorize_url="https://accounts.google.com/o/oauth2/v2/auth",
        token_url="https://oauth2.googleapis.com/token",
        scope="openid email profile",
    ),
    "github": Provider(
        name="github",
        authorize_url="https://github.com/login/oauth/authorize",
        token_url="https://github.com/login/oauth/access_token",
        scope="read:user user:email",
    ),
}


def build_authorize_url(provider: Provider, state: str, verifier: str) -> str:
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    params = {
        "client_id": provider.credentials[0],
        "redirect_uri": provider.redirect_uri,
        "response_type": "code",
        "scope": provider.scope,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    if provider.name == "google":
        params["prompt"] = "select_account"
    return f"{provider.authorize_url}?{urlencode(params)}"


def fetch_profile(provider: Provider, code: str, verifier: str) -> OAuthProfile:
    client_id, client_secret = provider.credentials
    try:
        with httpx.Client(timeout=15.0, headers={"Accept": "application/json"}) as client:
            res = client.post(
                provider.token_url,
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": provider.redirect_uri,
                    "code_verifier": verifier,
                },
            )
            token = res.json().get("access_token") if res.status_code < 400 else None
            if not token:
                logger.warning("%s refused the sign-in code (status %s)", provider.name, res.status_code)
                raise OAuthError("oauth_failed")
            client.headers["Authorization"] = f"Bearer {token}"
            return _google_profile(client) if provider.name == "google" else _github_profile(client)
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.warning("%s sign-in failed: %s", provider.name, type(exc).__name__)
        raise OAuthError("oauth_failed") from exc


def _google_profile(client: httpx.Client) -> OAuthProfile:
    info = client.get("https://openidconnect.googleapis.com/v1/userinfo").raise_for_status().json()
    email = (info.get("email") or "").strip().lower()
    verified = info.get("email_verified") in (True, "true")
    return OAuthProfile(
        subject=str(info["sub"]),
        name=info.get("name") or email.split("@")[0],
        emails=(email,) if email and verified else (),
    )


def _github_profile(client: httpx.Client) -> OAuthProfile:
    info = client.get("https://api.github.com/user").raise_for_status().json()
    emails = client.get("https://api.github.com/user/emails").raise_for_status().json()
    verified = sorted((e for e in emails if e.get("verified")), key=lambda e: not e.get("primary"))
    return OAuthProfile(
        subject=str(info["id"]),
        name=info.get("name") or info["login"],
        emails=tuple(e["email"].strip().lower() for e in verified),
    )
