from typing import Optional

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.data_url import data_url_byte_size
from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.errors.exceptions import NotFoundError
from app.common.response.formatter import success_response
from app.modules.attachments.schemas import AttachmentCreate, AttachmentRead, AttachmentSummary
from app.modules.attachments.service import MAX_ATTACHMENT_BYTES, AttachmentService
from app.modules.tickets.models import Ticket
from app.modules.users.models import User

router = APIRouter(tags=["Attachments"])


def get_attachment_service(db: Session = Depends(get_db)) -> AttachmentService:
    return AttachmentService(db)


def _get_ticket(db: Session, ticket_id: str) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if not ticket:
        raise NotFoundError(f"Ticket with ID '{ticket_id}' not found.")
    return ticket


@router.get("", response_model=None)
def list_attachments(
    ticket_id: Optional[str] = None,
    access: ProjectAccess = Depends(get_project_access),
    service: AttachmentService = Depends(get_attachment_service),
):
    attachments = service.get_all(ticket_id, visible_project_ids=access.visible_project_ids())
    data = [AttachmentSummary.model_validate(a).model_dump(mode="json", by_alias=True) for a in attachments]
    return success_response(data=data, message="Attachments retrieved successfully")


@router.get("/{attachment_id}", response_model=None)
def get_attachment(
    attachment_id: str,
    db: Session = Depends(get_db),
    access: ProjectAccess = Depends(get_project_access),
    service: AttachmentService = Depends(get_attachment_service),
):
    attachment = service.get_by_id(attachment_id)
    access.assert_member(_get_ticket(db, attachment.ticket_id).project_id, missing="Attachment not found.")
    data = AttachmentRead.model_validate(attachment).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Attachment retrieved successfully")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_attachment(
    payload: AttachmentCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    service: AttachmentService = Depends(get_attachment_service),
):
    access.assert_member(_get_ticket(db, payload.ticket_id).project_id, missing="Ticket not found.")
    size_bytes = data_url_byte_size(payload.data_url, MAX_ATTACHMENT_BYTES)
    attachment = service.create(payload, actor_id=actor.id, size_bytes=size_bytes)
    data = AttachmentSummary.model_validate(attachment).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Attachment created successfully")


@router.delete("/{attachment_id}", response_model=None)
def delete_attachment(
    attachment_id: str,
    db: Session = Depends(get_db),
    access: ProjectAccess = Depends(get_project_access),
    service: AttachmentService = Depends(get_attachment_service),
):
    attachment = service.get_by_id(attachment_id)
    access.assert_member(_get_ticket(db, attachment.ticket_id).project_id, missing="Attachment not found.")
    service.delete(attachment_id)
    return success_response(data=None, message="Attachment deleted successfully")
