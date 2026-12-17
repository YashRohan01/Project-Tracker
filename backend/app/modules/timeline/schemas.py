from datetime import datetime
from typing import Literal

from app.common.schemas.camel import CamelModel

TimelineEntryType = Literal["stage_change", "comment", "field_edit", "created"]


class TimelineEntryRead(CamelModel):
    id: str
    ticket_id: str
    type: TimelineEntryType
    actor_id: str
    details: str
    timestamp: datetime
