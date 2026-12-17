from datetime import datetime
from typing import List, Literal, Optional

from pydantic import Field

from app.common.schemas.camel import CamelModel

IssueType = Literal["epic", "story", "task", "bug", "release"]
Priority = Literal["Low", "Medium", "High"]


class TicketRead(CamelModel):
    id: str
    key: str
    project_id: str
    stage_id: str
    type: IssueType
    title: str
    description: str
    priority: Priority
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    reporter_id: str
    assigned_to_ids: List[str] = Field(default_factory=list)
    report_to_id: Optional[str] = None
    epic_id: Optional[str] = None
    story_id: Optional[str] = None
    parent_id: Optional[str] = None
    release_id: Optional[str] = None
    linked_ticket_ids: List[str] = Field(default_factory=list)
    story_points: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    labels: List[str] = Field(default_factory=list)


class TicketCreate(CamelModel):
    project_id: str
    stage_id: str
    type: IssueType
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field("", max_length=100_000)
    priority: Priority = "Medium"
    start_date: Optional[str] = Field(None, max_length=64)
    due_date: Optional[str] = Field(None, max_length=64)
    assigned_to_ids: List[str] = Field(default_factory=list)
    report_to_id: Optional[str] = None
    epic_id: Optional[str] = None
    story_id: Optional[str] = None
    parent_id: Optional[str] = None
    release_id: Optional[str] = None
    linked_ticket_ids: List[str] = Field(default_factory=list)
    story_points: Optional[int] = None
    labels: List[str] = Field(default_factory=list)


class TicketUpdate(CamelModel):
    stage_id: Optional[str] = None
    type: Optional[IssueType] = None
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=100_000)
    priority: Optional[Priority] = None
    start_date: Optional[str] = Field(None, max_length=64)
    due_date: Optional[str] = Field(None, max_length=64)
    assigned_to_ids: Optional[List[str]] = None
    report_to_id: Optional[str] = None
    epic_id: Optional[str] = None
    story_id: Optional[str] = None
    parent_id: Optional[str] = None
    release_id: Optional[str] = None
    linked_ticket_ids: Optional[List[str]] = None
    story_points: Optional[int] = None
    labels: Optional[List[str]] = None
    note: Optional[str] = Field(None, max_length=500)
