from datetime import datetime, timezone

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.common.db.base import Base, UTCDateTime, UUIDPrimaryKeyMixin


class TimelineEntry(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "timeline_entries"

    ticket_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False, default="")
    timestamp: Mapped[datetime] = mapped_column(
        UTCDateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
