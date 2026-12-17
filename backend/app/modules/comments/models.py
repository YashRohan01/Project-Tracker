from datetime import datetime, timezone

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.common.db.base import Base, UTCDateTime, UUIDPrimaryKeyMixin


class Comment(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "comments"

    ticket_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False)
    # Set on a reply: the comment it answers, which may itself be a reply.
    parent_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    format: Mapped[str] = mapped_column(String(10), nullable=False, default="text")
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    # When its author last changed the text; NULL if it was never edited.
    edited_at: Mapped[datetime | None] = mapped_column(UTCDateTime(timezone=True), nullable=True)


class CommentReaction(Base):
    """One person's emoji reaction to a comment. A person gets one reaction per
    comment (see CommentService.add_reaction); the key also allows older data
    that predates that rule."""

    __tablename__ = "comment_reactions"

    comment_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("comments.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    emoji: Mapped[str] = mapped_column(String(16), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
