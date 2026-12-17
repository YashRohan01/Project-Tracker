from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.db.session import get_db
from app.common.response.formatter import success_response
from app.modules.timeline.schemas import TimelineEntryRead
from app.modules.timeline.service import TimelineService

router = APIRouter(tags=["Timeline"])


def get_timeline_service(db: Session = Depends(get_db)) -> TimelineService:
    return TimelineService(db)


@router.get("", response_model=None)
def list_timeline(
    ticket_id: Optional[str] = None,
    project_id: Optional[str] = None,
    access: ProjectAccess = Depends(get_project_access),
    service: TimelineService = Depends(get_timeline_service),
):
    entries = service.get_all(
        ticket_id=ticket_id, project_id=project_id, visible_project_ids=access.visible_project_ids()
    )
    data = [TimelineEntryRead.model_validate(e).model_dump(mode="json", by_alias=True) for e in entries]
    return success_response(data=data, message="Timeline retrieved successfully")
