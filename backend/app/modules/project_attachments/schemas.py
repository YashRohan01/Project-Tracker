from datetime import datetime
from typing import Optional

from pydantic import Field

from app.common.schemas.camel import CamelModel


class ProjectAttachmentSummary(CamelModel):
    """A project attachment without its file contents — what list endpoints
    return, so loading the app doesn't download every file ever uploaded."""

    id: str
    project_id: str
    title: str
    comment: Optional[str] = None
    file_name: str
    size_bytes: int
    uploaded_by_id: str
    uploaded_at: datetime


class ProjectAttachmentRead(ProjectAttachmentSummary):
    """A single project attachment including its file contents, for downloading it."""

    data_url: str


class ProjectAttachmentCreate(CamelModel):
    project_id: str
    title: str = Field(..., min_length=1, max_length=255)
    comment: Optional[str] = Field(None, max_length=2000)
    file_name: str = Field(..., min_length=1, max_length=255)
    size_bytes: int = Field(..., ge=0)
    data_url: str
