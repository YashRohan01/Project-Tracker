from typing import Optional

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.data_url import data_url_byte_size
from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.response.formatter import success_response
from app.modules.project_attachments.schemas import (
    ProjectAttachmentCreate,
    ProjectAttachmentRead,
    ProjectAttachmentSummary,
)
from app.modules.project_attachments.service import MAX_PROJECT_ATTACHMENT_BYTES, ProjectAttachmentService
from app.modules.users.models import User

router = APIRouter(tags=["Project Attachments"])


def get_project_attachment_service(db: Session = Depends(get_db)) -> ProjectAttachmentService:
    return ProjectAttachmentService(db)


@router.get("", response_model=None)
def list_project_attachments(
    project_id: Optional[str] = None,
    access: ProjectAccess = Depends(get_project_access),
    service: ProjectAttachmentService = Depends(get_project_attachment_service),
):
    attachments = service.get_all(project_id, visible_project_ids=access.visible_project_ids())
    data = [ProjectAttachmentSummary.model_validate(a).model_dump(mode="json", by_alias=True) for a in attachments]
    return success_response(data=data, message="Project attachments retrieved successfully")


@router.get("/{attachment_id}", response_model=None)
def get_project_attachment(
    attachment_id: str,
    access: ProjectAccess = Depends(get_project_access),
    service: ProjectAttachmentService = Depends(get_project_attachment_service),
):
    attachment = service.get_by_id(attachment_id)
    access.assert_member(attachment.project_id, missing="Attachment not found.")
    data = ProjectAttachmentRead.model_validate(attachment).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Project attachment retrieved successfully")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_project_attachment(
    payload: ProjectAttachmentCreate,
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    service: ProjectAttachmentService = Depends(get_project_attachment_service),
):
    access.assert_member(payload.project_id)
    size_bytes = data_url_byte_size(payload.data_url, MAX_PROJECT_ATTACHMENT_BYTES)
    attachment = service.create(payload, actor_id=actor.id, size_bytes=size_bytes)
    data = ProjectAttachmentSummary.model_validate(attachment).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Project attachment created successfully")


@router.delete("/{attachment_id}", response_model=None)
def delete_project_attachment(
    attachment_id: str,
    access: ProjectAccess = Depends(get_project_access),
    service: ProjectAttachmentService = Depends(get_project_attachment_service),
):
    attachment = service.get_by_id(attachment_id)
    access.assert_member(attachment.project_id, missing="Attachment not found.")
    service.delete(attachment_id)
    return success_response(data=None, message="Project attachment deleted successfully")
