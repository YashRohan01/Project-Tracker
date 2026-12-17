from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.common.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "users"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    # Always stored lower-case.
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    public_url: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    avatar_color: Mapped[str] = mapped_column(String(20), nullable=False)
    # NULL for someone who has only ever signed in with Google or GitHub.
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Their read-only GitHub token, encrypted (see common/security/secrets_box.py).
    github_token_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    github_login: Mapped[str | None] = mapped_column(String(100), nullable=True)
