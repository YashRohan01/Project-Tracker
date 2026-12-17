from datetime import datetime, timezone

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.common.config.settings import get_settings
from app.common.db.session import get_db
from app.common.errors.exceptions import UnauthorizedError
from app.modules.auth.models import AuthSession
from app.modules.auth.tokens import decode_access_token
from app.modules.users.models import User


def get_current_session(
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> AuthSession:
    """The signed-in browser behind this request, proven by its access token.

    The token has to be validly signed and unexpired, and its session must
    still exist, so signing out takes effect at once rather than when the token
    runs out. Anything less is a 401."""
    if not authorization or not authorization.startswith("Bearer "):
        raise UnauthorizedError("Authentication required. Please log in.")
    claims = decode_access_token(authorization[len("Bearer ") :].strip())
    session = db.get(AuthSession, claims["sid"]) if claims else None
    if not session or session.user_id != claims["sub"] or session.expires_at < datetime.now(timezone.utc):
        raise UnauthorizedError("Your session has ended. Please log in again.")
    return session


def get_current_user(
    session: AuthSession = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> User:
    user = db.get(User, session.user_id)
    if not user or not get_settings().is_email_allowed(user.email):
        raise UnauthorizedError("This account no longer has access.")
    return user
