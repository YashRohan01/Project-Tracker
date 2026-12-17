from typing import List, Optional

from pydantic import Field

from app.common.schemas.camel import CamelModel


class StageRead(CamelModel):
    id: str
    project_id: str
    owner_ticket_id: Optional[str] = None
    name: str
    order: int


class StageCreate(CamelModel):
    project_id: str
    owner_ticket_id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=100)
    insert_index: Optional[int] = None


class StageUpdate(CamelModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)


class StageReorder(CamelModel):
    project_id: str
    owner_ticket_id: Optional[str] = None
    ordered_stage_ids: List[str]
