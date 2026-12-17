from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.common.db.base import Base, UUIDPrimaryKeyMixin


class Stage(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "stages"

    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # NULL = the project's own top-level board. Set = this stage belongs to a
    # story's or epic's own drill-down board instead (seeded as a copy of the
    # project's stages the first time that board is opened, then managed
    # independently, apart from picking up stages later added to the project's
    # board — see StageService.get_or_seed_for_ticket and .create).
    owner_ticket_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("tickets.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    order: Mapped[int] = mapped_column("position", Integer, nullable=False, default=0)
