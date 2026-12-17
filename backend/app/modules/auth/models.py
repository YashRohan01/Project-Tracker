from datetime import datetime, timezone

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.common.db.base import Base, UTCDateTime, UUIDPrimaryKeyMixin


class OAuthIdentity(Base, UUIDPrimaryKeyMixin):
    """A Google or GitHub account that can sign in as one of our users."""

    __tablename__ = "oauth_identities"
    __table_args__ = (UniqueConstraint("provider", "subject"),)

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    # The provider's own permanent account id. Emails there can change hands.
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class AuthSession(Base, UUIDPrimaryKeyMixin):
    """One signed-in browser. Deleting the row signs it out immediately."""

    __tablename__ = "auth_sessions"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # How this session signed in: "password", "google" or "github".
    method: Mapped[str] = mapped_column(String(20), nullable=False)
    # SHA-256 of the cookie's secret; the secret itself is never stored. It is
    # replaced on each renewal, and the one before is kept to spot a stolen copy.
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    previous_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    renewed_at: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime(timezone=True), nullable=False)
