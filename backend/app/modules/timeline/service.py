from typing import List, Optional, Set

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.timeline.models import TimelineEntry


class TimelineService:
    def __init__(self, db: Session):
        self.db = db

    def get_all(
        self,
        ticket_id: Optional[str] = None,
        project_id: Optional[str] = None,
        visible_project_ids: Optional[Set[str]] = None,
    ) -> List[TimelineEntry]:
        """`visible_project_ids` limits results to tickets in those projects."""
        from app.modules.tickets.models import Ticket

        stmt = select(TimelineEntry).order_by(TimelineEntry.timestamp.asc())
        needs_ticket_join = visible_project_ids is not None or (project_id and not ticket_id)
        if needs_ticket_join:
            stmt = stmt.join(Ticket, Ticket.id == TimelineEntry.ticket_id)
        if ticket_id:
            stmt = stmt.where(TimelineEntry.ticket_id == ticket_id)
        elif project_id:
            stmt = stmt.where(Ticket.project_id == project_id)
        if visible_project_ids is not None:
            stmt = stmt.where(Ticket.project_id.in_(visible_project_ids))
        return list(self.db.scalars(stmt).all())

    def record(self, ticket_id: str, type: str, actor_id: str, details: str) -> TimelineEntry:
        entry = TimelineEntry(ticket_id=ticket_id, type=type, actor_id=actor_id, details=details)
        self.db.add(entry)
        self.db.flush()
        return entry
