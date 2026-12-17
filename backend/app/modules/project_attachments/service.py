from typing import List, Optional, Set

from sqlalchemy import select
from sqlalchemy.orm import Session, defer

from app.common.errors.exceptions import NotFoundError
from app.modules.project_attachments.models import ProjectAttachment
from app.modules.project_attachments.schemas import ProjectAttachmentCreate

MAX_PROJECT_ATTACHMENT_BYTES = 5 * 1024 * 1024


class ProjectAttachmentService:
    def __init__(self, db: Session):
        self.db = db

    def get_all(
        self, project_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[ProjectAttachment]:
        """Attachments without their file contents (not loaded from the DB at
        all). `visible_project_ids` limits results to those projects."""
        stmt = (
            select(ProjectAttachment)
            .options(defer(ProjectAttachment.data_url))
            .order_by(ProjectAttachment.uploaded_at.asc())
        )
        if project_id:
            stmt = stmt.where(ProjectAttachment.project_id == project_id)
        if visible_project_ids is not None:
            stmt = stmt.where(ProjectAttachment.project_id.in_(visible_project_ids))
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, attachment_id: str) -> ProjectAttachment:
        attachment = self.db.get(ProjectAttachment, attachment_id)
        if not attachment:
            raise NotFoundError(f"Project attachment with ID '{attachment_id}' not found.")
        return attachment

    def create(self, payload: ProjectAttachmentCreate, actor_id: str, size_bytes: int) -> ProjectAttachment:
        """`size_bytes` is the server-measured size; the payload's own claim is ignored."""
        attachment = ProjectAttachment(
            project_id=payload.project_id,
            title=payload.title,
            comment=payload.comment,
            file_name=payload.file_name,
            size_bytes=size_bytes,
            uploaded_by_id=actor_id,
            data_url=payload.data_url,
        )
        self.db.add(attachment)
        self.db.commit()
        self.db.refresh(attachment)
        return attachment

    def delete(self, attachment_id: str) -> None:
        attachment = self.get_by_id(attachment_id)
        self.db.delete(attachment)
        self.db.commit()
