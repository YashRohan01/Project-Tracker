from typing import List, Optional, Set

from sqlalchemy import select
from sqlalchemy.orm import Session, defer

from app.common.errors.exceptions import NotFoundError
from app.modules.attachments.models import Attachment
from app.modules.attachments.schemas import AttachmentCreate
from app.modules.tickets.models import Ticket
from app.modules.timeline.service import TimelineService

MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024


class AttachmentService:
    def __init__(self, db: Session):
        self.db = db
        self.timeline = TimelineService(db)

    def get_all(
        self, ticket_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[Attachment]:
        """Attachments without their file contents (not loaded from the DB at
        all). `visible_project_ids` limits results to tickets in those projects
       ."""
        stmt = select(Attachment).options(defer(Attachment.data_url)).order_by(Attachment.uploaded_at.asc())
        if ticket_id:
            stmt = stmt.where(Attachment.ticket_id == ticket_id)
        if visible_project_ids is not None:
            stmt = stmt.join(Ticket, Ticket.id == Attachment.ticket_id).where(
                Ticket.project_id.in_(visible_project_ids)
            )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, attachment_id: str) -> Attachment:
        attachment = self.db.get(Attachment, attachment_id)
        if not attachment:
            raise NotFoundError(f"Attachment with ID '{attachment_id}' not found.")
        return attachment

    def create(self, payload: AttachmentCreate, actor_id: str, size_bytes: int) -> Attachment:
        """`size_bytes` is the server-measured size; the payload's own claim is ignored."""
        attachment = Attachment(
            ticket_id=payload.ticket_id,
            name=payload.name,
            file_name=payload.file_name or payload.name,
            comment=(payload.comment or "").strip() or None,
            size_bytes=size_bytes,
            uploaded_by_id=actor_id,
            data_url=payload.data_url,
        )
        self.db.add(attachment)
        self.db.flush()

        self.timeline.record(
            ticket_id=attachment.ticket_id,
            type="field_edit",
            actor_id=actor_id,
            details=f"attached {attachment.name}",
        )
        self.db.commit()
        self.db.refresh(attachment)
        return attachment

    def delete(self, attachment_id: str) -> None:
        attachment = self.get_by_id(attachment_id)
        self.db.delete(attachment)
        self.db.commit()
