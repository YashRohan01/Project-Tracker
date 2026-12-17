from datetime import datetime
from typing import Optional

from pydantic import Field, model_validator

from app.common.schemas.camel import CamelModel


class AttachmentSummary(CamelModel):
    """An attachment without its file contents — what list endpoints return,
    so loading the app doesn't download every file ever uploaded."""

    id: str
    ticket_id: str
    name: str
    file_name: str
    comment: Optional[str] = None
    size_bytes: int
    uploaded_by_id: str
    uploaded_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _default_file_name(cls, values):
        # Rows uploaded before file_name existed only have `name`, which was the file's name.
        if not isinstance(values, dict) and getattr(values, "file_name", None) is None:
            data = {field: getattr(values, field) for field in cls.model_fields if field != "file_name"}
            data["file_name"] = values.name
            return data
        return values


class AttachmentRead(AttachmentSummary):
    """A single attachment including its file contents, for downloading it."""

    data_url: str


class AttachmentCreate(CamelModel):
    ticket_id: str
    name: str = Field(..., min_length=1, max_length=255)
    file_name: Optional[str] = Field(None, max_length=255)
    comment: Optional[str] = Field(None, max_length=2000)
    size_bytes: int = Field(..., ge=0)
    data_url: str
