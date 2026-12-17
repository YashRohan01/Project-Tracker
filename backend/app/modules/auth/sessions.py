"""Signed-in browsers: created at sign-in, renewed by cookie, ended at sign-out."""

import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.common.config.settings import get_settings
from app.modules.auth.models import AuthSession
from app.modules.users.models import User

logger = logging.getLogger("lanework.auth.sessions")

# Two tabs can renew at the same moment with the same cookie; the one that
# loses the race presents the just-replaced secret, which is not theft.
ROTATION_GRACE = timedelta(seconds=30)


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def _matches(secret: str, token_hash: str | None) -> bool:
    return token_hash is not None and hmac.compare_digest(_hash(secret), token_hash)


def _expiry(now: datetime) -> datetime:
    return now + timedelta(days=get_settings().session_expire_days)


def start_session(db: Session, user: User, method: str) -> tuple[AuthSession, str]:
    """Returns the session and the cookie value that renews it."""
    now = datetime.now(timezone.utc)
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at < now))
    secret = secrets.token_urlsafe(32)
    session = AuthSession(user_id=user.id, method=method, token_hash=_hash(secret), expires_at=_expiry(now))
    db.add(session)
    db.commit()
    return session, f"{session.id}.{secret}"


def renew_session(db: Session, cookie: str) -> tuple[AuthSession, str | None] | None:
    """Checks a session cookie and replaces its secret. The new cookie value is
    None when a parallel renewal already replaced it. None overall: signed out."""
    session_id, _, secret = cookie.partition(".")
    # Locked so that two renewals at once can't both replace the secret.
    session = db.get(AuthSession, session_id, with_for_update=True)
    now = datetime.now(timezone.utc)
    if not session or not secret or session.expires_at < now:
        return None

    if _matches(secret, session.token_hash):
        new_secret = secrets.token_urlsafe(32)
        session.previous_token_hash = session.token_hash
        session.token_hash = _hash(new_secret)
        session.renewed_at = now
        session.expires_at = _expiry(now)
        db.commit()
        return session, f"{session.id}.{new_secret}"

    if _matches(secret, session.previous_token_hash):
        if now - session.renewed_at <= ROTATION_GRACE:
            db.commit()
            return session, None
        # An old secret showing up later means two parties hold this cookie.
        logger.warning("Reused session cookie for user %s; ending that session", session.user_id)
        db.delete(session)
        db.commit()
    return None


def end_session(db: Session, session_id: str) -> None:
    db.execute(delete(AuthSession).where(AuthSession.id == session_id))
    db.commit()


def end_other_sessions(db: Session, user_id: str, keep_session_id: str) -> None:
    """Doesn't commit: the caller does, together with what prompted it."""
    db.execute(delete(AuthSession).where(AuthSession.user_id == user_id, AuthSession.id != keep_session_id))
